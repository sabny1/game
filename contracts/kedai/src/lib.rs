#![no_std]
//! Kedai: an on-chain shop counter.
//!
//! A shop's menu, prices and stock live in this contract. A buyer's payment is
//! held here from the moment the order is placed until the goods change hands,
//! which the merchant proves with a secret only the buyer had.
//!
//! Every exit from an order pays out exactly once, because each one first moves
//! the order into a final status.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Bytes,
    BytesN, Env, String, Vec,
};

/// Seconds a merchant has to accept a new order.
pub const ACCEPT_WINDOW: u64 = 30 * 60;
/// Seconds a merchant has to finish an accepted order.
pub const PREPARE_WINDOW: u64 = 2 * 60 * 60;
/// Seconds a buyer has to collect a finished order.
pub const PICKUP_WINDOW: u64 = 24 * 60 * 60;

pub const MAX_ITEMS: u32 = 12;
pub const MAX_LINES: u32 = 8;
pub const MAX_QTY: u32 = 20;
pub const MAX_NAME: u32 = 40;
/// Upper bound for one price. Keeps every order total far from overflow.
pub const MAX_PRICE: i128 = 1_000_000_0000000;

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 101 so they cannot be mistaken for the payment token's errors,
/// which surface through the same calls.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    ShopNotFound = 101,
    ItemNotFound = 102,
    OrderNotFound = 103,
    BadName = 104,
    BadPrice = 105,
    MenuFull = 106,
    EmptyOrder = 107,
    TooManyLines = 108,
    BadQuantity = 109,
    DuplicateLine = 110,
    OutOfStock = 111,
    PriceChanged = 112,
    WrongStatus = 113,
    WrongCode = 114,
    TooEarly = 115,
    TooLate = 116,
    ShopClosed = 117,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Shop {
    pub owner: Address,
    pub name: String,
    pub open: bool,
    pub item_count: u32,
    pub order_count: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Item {
    pub name: String,
    pub price: i128,
    pub stock: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub item: u32,
    pub qty: u32,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Placed = 0,
    Accepted = 1,
    Ready = 2,
    /// Goods handed over, merchant paid.
    Completed = 3,
    /// Merchant declined, buyer refunded.
    Rejected = 4,
    /// Merchant missed a deadline, buyer refunded.
    Refunded = 5,
    /// Buyer never collected, merchant paid.
    NoShow = 6,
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
    /// sha256 of the pickup code. The code itself stays with the buyer.
    pub code_hash: BytesN<32>,
    pub placed_at: u64,
    /// When the current status expires. Meaningless once the order is final.
    pub deadline: u64,
}

#[contracttype]
enum Key {
    Token,
    ShopCount,
    Shop(u32),
    Item(u32, u32),
    Order(u32, u32),
}

#[contractevent]
pub struct ShopOpened {
    #[topic]
    pub shop: u32,
    pub owner: Address,
}

#[contractevent]
pub struct MenuChanged {
    #[topic]
    pub shop: u32,
    pub item: u32,
    pub price: i128,
    pub stock: u32,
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
pub struct Kedai;

#[contractimpl]
impl Kedai {
    /// `token` is the only asset this deployment accepts, `kas` gets one percent of every sale.
    pub fn __constructor(env: Env, token: Address, kas: Address) {
        kas::open(&env, &kas);
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().set(&Key::ShopCount, &0u32);
    }

    // ---- Merchant: menu ----

    /// Anyone may open a shop. Returns its id.
    pub fn open_shop(env: Env, owner: Address, name: String) -> Result<u32, Error> {
        owner.require_auth();
        check_name(&name)?;
        let id: u32 = Self::shop_count(env.clone());
        env.storage().instance().set(&Key::ShopCount, &(id + 1));
        let shop = Shop {
            owner: owner.clone(),
            name,
            open: true,
            item_count: 0,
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

    /// Adds a menu item and returns its index.
    pub fn add_item(
        env: Env,
        shop_id: u32,
        name: String,
        price: i128,
        stock: u32,
    ) -> Result<u32, Error> {
        let mut shop = owned_shop(&env, shop_id)?;
        if shop.item_count >= MAX_ITEMS {
            return Err(Error::MenuFull);
        }
        check_name(&name)?;
        check_price(price)?;
        let index = shop.item_count;
        shop.item_count += 1;
        save(&env, &Key::Shop(shop_id), &shop);
        save(&env, &Key::Item(shop_id, index), &Item { name, price, stock });
        MenuChanged { shop: shop_id, item: index, price, stock }.publish(&env);
        Ok(index)
    }

    pub fn set_item(
        env: Env,
        shop_id: u32,
        index: u32,
        price: i128,
        stock: u32,
    ) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        check_price(price)?;
        let mut item = Self::get_item(env.clone(), shop_id, index)?;
        item.price = price;
        item.stock = stock;
        save(&env, &Key::Item(shop_id, index), &item);
        MenuChanged { shop: shop_id, item: index, price, stock }.publish(&env);
        Ok(())
    }

    // ---- Buyer ----

    /// Places an order and moves its payment into the contract.
    ///
    /// The contract prices the order itself. `max_total` protects the buyer
    /// from a price that rose after they saw the menu.
    pub fn place(
        env: Env,
        buyer: Address,
        shop_id: u32,
        lines: Vec<Line>,
        max_total: i128,
        code_hash: BytesN<32>,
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
            if lines.iter().take(position).any(|l| l.item == line.item) {
                return Err(Error::DuplicateLine);
            }
            let mut item = Self::get_item(env.clone(), shop_id, line.item)?;
            if item.stock < line.qty {
                return Err(Error::OutOfStock);
            }
            total += item.price * i128::from(line.qty);
            item.stock -= line.qty;
            save(&env, &Key::Item(shop_id, line.item), &item);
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
            code_hash,
            placed_at: now,
            deadline: now + ACCEPT_WINDOW,
        };
        store_order(&env, &order);
        payment_token(&env).transfer(&buyer, env.current_contract_address(), &total);
        Ok(number)
    }

    /// Buyer releases payment without the code, for example if it was lost.
    pub fn confirm(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        order.buyer.require_auth();
        if order.status != Status::Ready {
            return Err(Error::WrongStatus);
        }
        pay_merchant(&env, order, Status::Completed)
    }

    /// Buyer takes back an order that nobody has accepted yet.
    pub fn cancel(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        order.buyer.require_auth();
        if order.status != Status::Placed {
            return Err(Error::WrongStatus);
        }
        pay_back_buyer(&env, order, Status::Refunded)
    }

    /// Returns the payment after the merchant missed a deadline.
    ///
    /// Open to anyone on purpose: funds can only go back to the buyer.
    pub fn refund(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status != Status::Placed && order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() <= order.deadline {
            return Err(Error::TooEarly);
        }
        pay_back_buyer(&env, order, Status::Refunded)
    }

    // ---- Merchant: orders ----

    pub fn accept(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        advance(&env, shop_id, number, Status::Placed, Status::Accepted, PREPARE_WINDOW)
    }

    pub fn ready(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        advance(&env, shop_id, number, Status::Accepted, Status::Ready, PICKUP_WINDOW)
    }

    /// Declines an order that is not ready yet. Refunds in the same call.
    pub fn reject(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status != Status::Placed && order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        pay_back_buyer(&env, order, Status::Rejected)
    }

    /// Hands over the order: the buyer's code releases the payment.
    pub fn complete(env: Env, shop_id: u32, number: u32, code: Bytes) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status != Status::Ready {
            return Err(Error::WrongStatus);
        }
        if env.crypto().sha256(&code).to_bytes() != order.code_hash {
            return Err(Error::WrongCode);
        }
        pay_merchant(&env, order, Status::Completed)
    }

    /// Pays the merchant for a finished order that nobody collected in time.
    pub fn claim_no_show(env: Env, shop_id: u32, number: u32) -> Result<(), Error> {
        owned_shop(&env, shop_id)?;
        let order = Self::get_order(env.clone(), shop_id, number)?;
        if order.status != Status::Ready {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() <= order.deadline {
            return Err(Error::TooEarly);
        }
        pay_merchant(&env, order, Status::NoShow)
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

    pub fn get_item(env: Env, shop_id: u32, index: u32) -> Result<Item, Error> {
        let key = Key::Item(shop_id, index);
        env.storage().persistent().get(&key).ok_or(Error::ItemNotFound)
    }

    pub fn get_menu(env: Env, shop_id: u32) -> Result<Vec<Item>, Error> {
        let shop = Self::get_shop(env.clone(), shop_id)?;
        let mut menu = Vec::new(&env);
        for index in 0..shop.item_count {
            menu.push_back(Self::get_item(env.clone(), shop_id, index)?);
        }
        Ok(menu)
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
    let shop = Kedai::get_shop(env.clone(), shop_id)?;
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

fn payment_token(env: &Env) -> token::TokenClient<'_> {
    token::TokenClient::new(env, &Kedai::token(env.clone()))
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

fn advance(
    env: &Env,
    shop_id: u32,
    number: u32,
    from: Status,
    to: Status,
    window: u64,
) -> Result<(), Error> {
    owned_shop(env, shop_id)?;
    let mut order = Kedai::get_order(env.clone(), shop_id, number)?;
    if order.status != from {
        return Err(Error::WrongStatus);
    }
    let now = env.ledger().timestamp();
    // Past the deadline the buyer is owed a refund, so the merchant cannot
    // extend the order any more.
    if now > order.deadline {
        return Err(Error::TooLate);
    }
    order.status = to;
    order.deadline = now + window;
    store_order(env, &order);
    Ok(())
}

fn pay_merchant(env: &Env, mut order: Order, status: Status) -> Result<(), Error> {
    let shop = Kedai::get_shop(env.clone(), order.shop)?;
    order.status = status;
    store_order(env, &order);
    kas::pay(env, &payment_token(env), &env.current_contract_address(), &shop.owner, order.total);
    Ok(())
}

fn pay_back_buyer(env: &Env, mut order: Order, status: Status) -> Result<(), Error> {
    for line in order.lines.iter() {
        let mut item = Kedai::get_item(env.clone(), order.shop, line.item)?;
        item.stock = item.stock.saturating_add(line.qty);
        save(env, &Key::Item(order.shop, line.item), &item);
    }
    order.status = status;
    store_order(env, &order);
    payment_token(env).transfer(&env.current_contract_address(), &order.buyer, &order.total);
    Ok(())
}

#[cfg(test)]
mod test;
