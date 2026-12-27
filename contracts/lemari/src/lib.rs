#![no_std]
//! Lemari: the clothes of Toko, bought for the character in the game only.
//!
//! Nothing is sent, so there is no address, no stock, no escrow and no deadline.
//! The payment goes straight to the seller, and this contract remembers who
//! owns what. Names, colours and sizes stay in Toko: this contract only adds a
//! price for the game, set by the owner of that shop.
//!
//! A piece is one product in one colour, and comes in every size.

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, BytesN, Env, String, Vec,
};

/// As in Toko, so that a price stays far from overflow.
pub const MAX_PRICE: i128 = 1_000_000_0000000;
/// Pieces one player can own. Keeps the list small enough to read at once.
pub const MAX_PIECES: u32 = 96;

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 401, apart from the errors of our other contracts.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotForSale = 401,
    BadPrice = 402,
    PriceChanged = 403,
    AlreadyYours = 404,
    NoSuchColour = 405,
    ShopClosed = 406,
    WardrobeFull = 407,
}

// ---- What this contract reads from Toko. The shapes must match contracts/toko. ----

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Shop {
    pub owner: Address,
    pub name: String,
    pub open: bool,
    pub seal: BytesN<65>,
    pub product_count: u32,
    pub order_count: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Colour {
    pub name: String,
    pub rgb: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Size {
    pub name: String,
    pub around: u32,
    pub length: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Product {
    pub name: String,
    pub kind: u32,
    pub price: i128,
    pub colours: Vec<Colour>,
    pub sizes: Vec<Size>,
    pub stock: Vec<u32>,
}

/// Errors inside Toko, such as an unknown shop, end the whole call.
#[contractclient(name = "RacksClient")]
pub trait Racks {
    fn get_shop(env: Env, shop_id: u32) -> Shop;
    fn get_product(env: Env, shop_id: u32, index: u32) -> Product;
}

// ---- Lemari ----

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Piece {
    pub shop: u32,
    pub product: u32,
    pub colour: u32,
}

#[contracttype]
enum Key {
    Token,
    Toko,
    Price(u32, u32),
    Pieces(Address),
}

#[contractevent]
pub struct PriceSet {
    #[topic]
    pub shop: u32,
    pub product: u32,
    /// Zero when it is no longer sold for the game.
    pub price: i128,
}

#[contractevent]
pub struct Bought {
    #[topic]
    pub buyer: Address,
    #[topic]
    pub shop: u32,
    pub product: u32,
    pub colour: u32,
    pub price: i128,
}

#[contract]
pub struct Lemari;

#[contractimpl]
impl Lemari {
    /// `token` is the only asset accepted, `toko` the contract whose shops may sell here,
    /// and `kas` gets one percent of every sale.
    pub fn __constructor(env: Env, token: Address, toko: Address, kas: Address) {
        kas::open(&env, &kas);
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().set(&Key::Toko, &toko);
    }

    /// The owner of the shop sells a product for the game too. Zero stops the
    /// sale. Whoever has it already keeps it.
    pub fn set_price(env: Env, shop_id: u32, product: u32, price: i128) -> Result<(), Error> {
        let racks = racks(&env);
        racks.get_shop(&shop_id).owner.require_auth();
        if !(0..=MAX_PRICE).contains(&price) {
            return Err(Error::BadPrice);
        }
        racks.get_product(&shop_id, &product);
        let key = Key::Price(shop_id, product);
        if price == 0 {
            env.storage().persistent().remove(&key);
        } else {
            env.storage().persistent().set(&key, &price);
            extend(&env, &key);
        }
        PriceSet { shop: shop_id, product, price }.publish(&env);
        Ok(())
    }

    /// Pays the seller and hands over the piece, both or neither. There is
    /// nothing to wait for, so there is no refund either.
    ///
    /// `max_price` protects the buyer from a price that rose after they saw it.
    pub fn buy(
        env: Env,
        buyer: Address,
        shop_id: u32,
        product: u32,
        colour: u32,
        max_price: i128,
    ) -> Result<(), Error> {
        buyer.require_auth();
        let price = Self::price_of(env.clone(), shop_id, product);
        if price == 0 {
            return Err(Error::NotForSale);
        }
        if price > max_price {
            return Err(Error::PriceChanged);
        }
        let racks = racks(&env);
        let shop = racks.get_shop(&shop_id);
        if !shop.open {
            return Err(Error::ShopClosed);
        }
        if colour >= racks.get_product(&shop_id, &product).colours.len() {
            return Err(Error::NoSuchColour);
        }
        let mut pieces = Self::pieces_of(env.clone(), buyer.clone());
        let piece = Piece { shop: shop_id, product, colour };
        if pieces.contains(&piece) {
            return Err(Error::AlreadyYours);
        }
        if pieces.len() >= MAX_PIECES {
            return Err(Error::WardrobeFull);
        }
        pieces.push_back(piece);
        let key = Key::Pieces(buyer.clone());
        env.storage().persistent().set(&key, &pieces);
        extend(&env, &key);
        extend(&env, &Key::Price(shop_id, product));
        Bought { buyer: buyer.clone(), shop: shop_id, product, colour, price }.publish(&env);

        let token: Address = env.storage().instance().get(&Key::Token).unwrap();
        kas::pay(&env, &token::TokenClient::new(&env, &token), &buyer, &shop.owner, price);
        Ok(())
    }

    // ---- Reading ----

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

    /// Zero when it is not sold for the game.
    pub fn price_of(env: Env, shop_id: u32, product: u32) -> i128 {
        env.storage().persistent().get(&Key::Price(shop_id, product)).unwrap_or(0)
    }

    /// One price for every product of the shop, in the shop's own order.
    pub fn prices(env: Env, shop_id: u32) -> Vec<i128> {
        let count = racks(&env).get_shop(&shop_id).product_count;
        let mut prices = Vec::new(&env);
        for product in 0..count {
            prices.push_back(Self::price_of(env.clone(), shop_id, product));
        }
        prices
    }

    /// Everything this player owns, oldest first.
    pub fn pieces_of(env: Env, owner: Address) -> Vec<Piece> {
        env.storage().persistent().get(&Key::Pieces(owner)).unwrap_or(Vec::new(&env))
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&Key::Token).unwrap()
    }

    pub fn toko(env: Env) -> Address {
        env.storage().instance().get(&Key::Toko).unwrap()
    }
}

fn racks(env: &Env) -> RacksClient<'_> {
    RacksClient::new(env, &Lemari::toko(env.clone()))
}

fn extend(env: &Env, key: &Key) {
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}

#[cfg(test)]
mod test;
