#![no_std]
//! Toko: an on-chain clothes shop whose goods travel by post.
//!
//! Products, prices and stock per colour and size live in this contract. A
//! buyer's payment is held here until the parcel arrives. Deadlines run in days,
//! and a buyer who is unhappy with what came can stop the payout.
//!
//! The delivery address never comes here. The buyer encrypts it for the seller
//! and hands it over outside the chain; this contract keeps only the hash of
//! that encrypted slip, so the seller can tell which order a slip belongs to.
//!
//! Every exit from an order pays out exactly once, because each one first moves
//! the order into a final status.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env, String, Vec,
};

const DAY: u64 = 24 * 60 * 60;
/// Seconds a seller has to pack a new order.
pub const PACK_WINDOW: u64 = 2 * DAY;
/// Seconds a seller has to send a packed order.
pub const SHIP_WINDOW: u64 = 3 * DAY;
/// Seconds a buyer has to confirm or object, counted from the day of sending.
pub const ARRIVE_WINDOW: u64 = 14 * DAY;

pub const MAX_PRODUCTS: u32 = 24;
pub const MAX_COLOURS: u32 = 6;
pub const MAX_SIZES: u32 = 8;
pub const MAX_LINES: u32 = 8;
pub const MAX_QTY: u32 = 10;
pub const MAX_NAME: u32 = 40;
/// Upper bound for one price. Keeps every order total far from overflow.
pub const MAX_PRICE: i128 = 1_000_000_0000000;

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 201, apart from the coffee shop's errors and the payment
/// token's, which all surface through the same app.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    ShopNotFound = 201,
    ProductNotFound = 202,
    OrderNotFound = 203,
    BadName = 204,
    BadPrice = 205,
    ShelvesFull = 206,
    EmptyOrder = 207,
    TooManyLines = 208,
    BadQuantity = 209,
    DuplicateLine = 210,
    OutOfStock = 211,
    PriceChanged = 212,
    WrongStatus = 213,
    BadVariants = 214,
    TooEarly = 215,
    TooLate = 216,
    ShopClosed = 217,
    BadTracking = 218,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Shop {
    pub owner: Address,
    pub name: String,
    pub open: bool,
    /// The seller's public key (P-256, uncompressed) for sealing address slips.
    pub seal: BytesN<65>,
    pub product_count: u32,
    pub order_count: u32,
}

/// What a product is, so the game knows how to hang it and where it is worn.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Kind {
    Tee = 0,
    Shirt = 1,
    Sweater = 2,
    Trousers = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Colour {
    pub name: String,
    /// 0xRRGGBB
    pub rgb: u32,
}

/// One row of the size chart, in centimetres.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Size {
    pub name: String,
    /// All the way around the chest, or around the waist for trousers.
    pub around: u32,
    pub length: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Product {
    pub name: String,
    pub kind: Kind,
    pub price: i128,
    pub colours: Vec<Colour>,
    pub sizes: Vec<Size>,
    /// Every size of the first colour, then of the second, and so on.
    pub stock: Vec<u32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub product: u32,
    pub colour: u32,
    pub size: u32,
    pub qty: u32,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Placed = 0,
    Packed = 1,
    Shipped = 2,
    /// The buyer objected. The money stays here until one side gives in.
    Disputed = 3,
    /// The buyer has the parcel, seller paid.
    Received = 4,
    /// Seller gave the money back.
    Returned = 5,
    /// Cancelled, or the seller missed a deadline. Buyer refunded.
    Refunded = 6,
    /// The buyer said nothing for the whole arrival window, seller paid.
    Settled = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub shop: u32,
    pub number: u32,
    pub buyer: Address,
    pub lines: Vec<Line>,
    pub total: i128,
    pub status: Status,
    /// sha256 of the encrypted address slip. The slip itself never comes here.
    pub slip_hash: BytesN<32>,
    /// Courier and tracking number. Empty until the parcel is sent.
    pub tracking: String,
    pub placed_at: u64,
    /// When the current status expires. Meaningless in a dispute or once final.
    pub deadline: u64,
}

#[contracttype]
enum Key {
    Token,
    ShopCount,
    Shop(u32),
    Product(u32, u32),
    Order(u32, u32),
}

#[contractevent]
pub struct ShopOpened {
    #[topic]
    pub shop: u32,
    pub owner: Address,
}

#[contractevent]
pub struct ProductChanged {
    #[topic]
    pub shop: u32,
    pub product: u32,
    pub price: i128,
}

#[contractevent]
pub struct OrderChanged {
    #[topic]
    pub shop: u32,
    #[topic]
    pub number: u32,
    pub status: Status,
    pub total: i128,
}

#[contract]
pub struct Toko;

#[contractimpl]
impl Toko {
    /// `token` is the only asset this deployment accepts, `kas` gets one percent of every sale.
    pub fn __constructor(env: Env, token: Address, kas: Address) {
        kas::open(&env, &kas);
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().set(&Key::ShopCount, &0u32);
    }

    // ---- Seller: shelves ----

    /// Anyone may open a shop. Returns its id.
    pub fn open_shop(
        env: Env,
        owner: Address,
        name: String,
        seal: BytesN<65>,
    ) -> Result<u32, Error> {
        owner.require_auth();
        check_name(&name)?;
        let id: u32 = Self::shop_count(env.clone());
        env.storage().instance().set(&Key::ShopCount, &(id + 1));
        let shop = Shop {
            owner: owner.clone(),
            name,
            open: true,
            seal,
            product_count: 0,
            order_count: 0,
        };
        save(&env, &Key::Shop(id), &shop);
        ShopOpened { shop: id, owner }.publish(&env);
        Ok(id)
    }

    pub fn set_open(env: Env, shop_id: u32, open: bool) -> Result<(), Error> {
        let mut shop = owned_shop(&env, shop_id)?;
        shop.open = open;
        save(&env, &Key::Shop(shop_id), &shop);
        Ok(())
    }

    /// A new key for address slips, for a seller who lost the old one.
    pub fn set_seal(env: Env, shop_id: u32, seal: BytesN<65>) -> Result<(), Error> {
        let mut shop = owned_shop(&env, shop_id)?;
        shop.seal = seal;
        save(&env, &Key::Shop(shop_id), &shop);
        Ok(())
    }

    /// Puts a product on the shelves and returns its index.
    pub fn add_product(env: Env, shop_id: u32, product: Product) -> Result<u32, Error> {
        let mut shop = owned_shop(&env, shop_id)?;
        if shop.product_count >= MAX_PRODUCTS {
            return Err(Error::ShelvesFull);
        }
        check_name(&product.name)?;
        check_price(product.price)?;
        check_variants(&product)?;
        let index = shop.product_count;
        shop.product_count += 1;
        save(&env, &Key::Shop(shop_id), &shop);
        store_product(&env, shop_id, index, &product);
        Ok(index)
    }

    /// Changes the price and the stock. Colours and sizes stay as they are,
    /// because open orders point at them.
    pub fn set_product(
        env: Env,
        shop_id: u32,
        index: u32,
        price: i128,
        stock: Vec<u32>,
    ) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        check_price(price)?;
        let mut product = Self::get_product(env.clone(), shop_id, index)?;
        product.price = price;
        product.stock = stock;
        check_variants(&product)?;
        store_product(&env, shop_id, index, &product);
        Ok(())
    }

    // ---- Buyer ----

    /// Places an order and moves its payment into the contract.
    ///
    /// The contract prices the order itself. `max_total` protects the buyer
    /// from a price that rose after they saw the tag.
    pub fn place(
        env: Env,
        buyer: Address,
        shop_id: u32,
        lines: Vec<Line>,
        max_total: i128,
        slip_hash: BytesN<32>,
    ) -> Result<u32, Error> {
        buyer.require_auth();
        let mut shop = Self::get_shop(env.clone(), shop_id)?;
        if !shop.open {
            return Err(Error::ShopClosed);
        }
        if lines.is_empty() {
            return Err(Error::EmptyOrder);
        }
        if lines.len() > MAX_LINES {
            return Err(Error::TooManyLines);
        }

        let mut total: i128 = 0;
        for (position, line) in lines.iter().enumerate() {
            if line.qty == 0 || line.qty > MAX_QTY {
                return Err(Error::BadQuantity);
            }
            let same = |l: Line| {
                (l.product, l.colour, l.size) == (line.product, line.colour, line.size)
            };
            if lines.iter().take(position).any(same) {
                return Err(Error::DuplicateLine);
            }
            let mut product = Self::get_product(env.clone(), shop_id, line.product)?;
            let slot = variant(&product, &line)?;
            let left = product.stock.get(slot).ok_or(Error::BadVariants)?;
            if left < line.qty {
                return Err(Error::OutOfStock);
            }
            total += product.price * i128::from(line.qty);
            product.stock.set(slot, left - line.qty);
            save(&env, &Key::Product(shop_id, line.product), &product);
        }
        if total > max_total {
            return Err(Error::PriceChanged);
        }

        let number = shop.order_count;
        shop.order_count += 1;
        save(&env, &Key::Shop(shop_id), &shop);

        let now = env.ledger().timestamp();
        let order = Order {
            shop: shop_id,
            number,
            buyer: buyer.clone(),
            lines,
            total,
            status: Status::Placed,
            slip_hash,
            tracking: String::from_str(&env, ""),
            placed_at: now,
            deadline: now + PACK_WINDOW,
        };
        store_order(&env, &order);
        payment_token(&env).transfer(&buyer, env.current_contract_address(), &total);
        Ok(number)
    }

    /// Buyer takes back an order that nobody has packed yet.
    pub fn cancel(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        order.buyer.require_auth();
        if order.status != Status::Placed {
            return Err(Error::WrongStatus);
        }
        pay_back_buyer(&env, order, Status::Refunded)
    }

    /// Returns the payment after the seller missed a deadline before sending.
    ///
    /// Open to anyone on purpose: funds can only go back to the buyer.
    pub fn refund(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status != Status::Placed && order.status != Status::Packed {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() <= order.deadline {
            return Err(Error::TooEarly);
        }
        pay_back_buyer(&env, order, Status::Refunded)
    }

    /// The parcel is here and fine: the seller gets paid. Also ends a dispute
    /// in the seller's favour.
    pub fn receive(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        order.buyer.require_auth();
        if order.status != Status::Shipped && order.status != Status::Disputed {
            return Err(Error::WrongStatus);
        }
        pay_seller(&env, order, Status::Received)
    }

    /// Nothing came, or the wrong thing: stops the payout while it is still
    /// held. From here the seller can only be paid by the buyer's `receive`.
    pub fn dispute(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let mut order = Self::get_order(env.clone(), shop_id, number)?;
        order.buyer.require_auth();
        if order.status != Status::Shipped {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() > order.deadline {
            return Err(Error::TooLate);
        }
        order.status = Status::Disputed;
        store_order(&env, &order);
        Ok(())
    }

    // ---- Seller: orders ----

    pub fn pack(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        advance(&env, order, Status::Placed, Status::Packed, SHIP_WINDOW)
    }

    /// Records the courier and tracking number, which start the buyer's window.
    pub fn ship(env: Env, shop_id: u32, number: u32, tracking: String) -> Result<(), Error> {
        if tracking.is_empty() || tracking.len() > MAX_NAME {
            return Err(Error::BadTracking);
        }
        let mut order = Self::get_order(env.clone(), shop_id, number)?;
        order.tracking = tracking;
        advance(&env, order, Status::Packed, Status::Shipped, ARRIVE_WINDOW)
    }

    /// Gives the whole payment back, at any point before the order is final.
    pub fn give_back(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status as u32 >= Status::Received as u32 {
            return Err(Error::WrongStatus);
        }
        pay_back_buyer(&env, order, Status::Returned)
    }

    /// Pays the seller for a parcel the buyer neither confirmed nor disputed.
    pub fn settle(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status != Status::Shipped {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() <= order.deadline {
            return Err(Error::TooEarly);
        }
        pay_seller(&env, order, Status::Settled)
    }

    // ---- Reads ----

    /// Where the project's share goes, and how much it is in hundredths of a percent.
    pub fn kas(env: Env) -> Address {
        kas::address(&env)
    }
    pub fn fee_bps(_env: Env) -> i128 {
        kas::FEE_BPS
    }
    /// The kas moves to another wallet. Only the present one can say so.
    pub fn move_kas(env: Env, to: Address) {
        kas::hand_over(&env, &to);
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&Key::Token).unwrap()
    }

    pub fn shop_count(env: Env) -> u32 {
        env.storage().instance().get(&Key::ShopCount).unwrap_or(0)
    }

    pub fn get_shop(env: Env, shop_id: u32) -> Result<Shop, Error> {
        let key = Key::Shop(shop_id);
        env.storage().persistent().get(&key).ok_or(Error::ShopNotFound)
    }

    pub fn get_product(env: Env, shop_id: u32, index: u32) -> Result<Product, Error> {
        let key = Key::Product(shop_id, index);
        env.storage().persistent().get(&key).ok_or(Error::ProductNotFound)
    }

    pub fn get_products(env: Env, shop_id: u32) -> Result<Vec<Product>, Error> {
        let shop = Self::get_shop(env.clone(), shop_id)?;
        let mut products = Vec::new(&env);
        for index in 0..shop.product_count {
            products.push_back(Self::get_product(env.clone(), shop_id, index)?);
        }
        Ok(products)
    }

    pub fn get_order(env: Env, shop_id: u32, number: u32) -> Result<Order, Error> {
        let key = Key::Order(shop_id, number);
        env.storage().persistent().get(&key).ok_or(Error::OrderNotFound)
    }

    /// Newest orders first. `limit` is capped at 20.
    pub fn recent_orders(env: Env, shop_id: u32, limit: u32) -> Result<Vec<Order>, Error> {
        let shop = Self::get_shop(env.clone(), shop_id)?;
        let mut orders = Vec::new(&env);
        let first = shop.order_count.saturating_sub(limit.min(20));
        for number in (first..shop.order_count).rev() {
            orders.push_back(Self::get_order(env.clone(), shop_id, number)?);
        }
        Ok(orders)
    }
}

fn save<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &T) {
    let storage = env.storage().persistent();
    storage.set(key, value);
    storage.extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}

fn owned_shop(env: &Env, shop_id: u32) -> Result<Shop, Error> {
    let shop = Toko::get_shop(env.clone(), shop_id)?;
    shop.owner.require_auth();
    Ok(shop)
}

fn check_name(name: &String) -> Result<(), Error> {
    if name.is_empty() || name.len() > MAX_NAME {
        return Err(Error::BadName);
    }
    Ok(())
}

fn check_price(price: i128) -> Result<(), Error> {
    if price <= 0 || price > MAX_PRICE {
        return Err(Error::BadPrice);
    }
    Ok(())
}

/// One stock number for every colour in every size, no more and no less.
fn check_variants(product: &Product) -> Result<(), Error> {
    let (colours, sizes) = (product.colours.len(), product.sizes.len());
    let known = (1..=MAX_COLOURS).contains(&colours) && (1..=MAX_SIZES).contains(&sizes);
    if !known || product.stock.len() != colours * sizes {
        return Err(Error::BadVariants);
    }
    for colour in product.colours.iter() {
        check_name(&colour.name)?;
        if colour.rgb > 0xff_ff_ff {
            return Err(Error::BadVariants);
        }
    }
    for size in product.sizes.iter() {
        check_name(&size.name)?;
        if size.around == 0 || size.around > 400 || size.length == 0 || size.length > 400 {
            return Err(Error::BadVariants);
        }
    }
    Ok(())
}

/// Where the stock of this colour and size is kept.
fn variant(product: &Product, line: &Line) -> Result<u32, Error> {
    if line.colour >= product.colours.len() || line.size >= product.sizes.len() {
        return Err(Error::BadVariants);
    }
    Ok(line.colour * product.sizes.len() + line.size)
}

fn payment_token(env: &Env) -> token::TokenClient<'_> {
    token::TokenClient::new(env, &Toko::token(env.clone()))
}

fn store_product(env: &Env, shop: u32, index: u32, product: &Product) {
    save(env, &Key::Product(shop, index), product);
    ProductChanged { shop, product: index, price: product.price }.publish(env);
}

fn store_order(env: &Env, order: &Order) {
    save(env, &Key::Order(order.shop, order.number), order);
    OrderChanged {
        shop: order.shop,
        number: order.number,
        status: order.status,
        total: order.total,
    }
    .publish(env);
}

fn advance(env: &Env, mut order: Order, from: Status, to: Status, window: u64) -> Result<(), Error> {
    owned_shop(env, order.shop)?;
    if order.status != from {
        return Err(Error::WrongStatus);
    }
    let now = env.ledger().timestamp();
    // Past the deadline the buyer is owed a refund, so the seller cannot
    // extend the order any more.
    if now > order.deadline {
        return Err(Error::TooLate);
    }
    order.status = to;
    order.deadline = now + window;
    store_order(env, &order);
    Ok(())
}

fn pay_seller(env: &Env, mut order: Order, status: Status) -> Result<(), Error> {
    let shop = Toko::get_shop(env.clone(), order.shop)?;
    order.status = status;
    store_order(env, &order);
    kas::pay(env, &payment_token(env), &env.current_contract_address(), &shop.owner, order.total);
    Ok(())
}

fn pay_back_buyer(env: &Env, mut order: Order, status: Status) -> Result<(), Error> {
    // Clothes that already left the shop are not on the shelf again.
    if order.status == Status::Placed || order.status == Status::Packed {
        for line in order.lines.iter() {
            let mut product = Toko::get_product(env.clone(), order.shop, line.product)?;
            let slot = variant(&product, &line)?;
            let left = product.stock.get(slot).unwrap_or(0);
            product.stock.set(slot, left.saturating_add(line.qty));
            save(env, &Key::Product(order.shop, line.product), &product);
        }
    }
    order.status = status;
    store_order(env, &order);
    payment_token(env).transfer(&env.current_contract_address(), &order.buyer, &order.total);
    Ok(())
}

#[cfg(test)]
mod test;
