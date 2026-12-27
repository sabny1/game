//! Tried against the real Toko, so a change in its shapes shows up here.
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events, MockAuth, MockAuthInvoke},
    vec, IntoVal,
};
use toko::{Toko, TokoClient};

const USDC: i128 = 10_000_000;

struct World {
    env: Env,
    lemari: LemariClient<'static>,
    toko: TokoClient<'static>,
    token: token::TokenClient<'static>,
    seller: Address,
    kas: Address,
    buyer: Address,
    shop: u32,
}

/// A tee and trousers, both in two colours. Only the tee is sold for the game,
/// at 1 USDC. The buyer holds 10 USDC.
fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let token = token::TokenClient::new(&env, &asset.address());
    let kas = Address::generate(&env);
    let toko = TokoClient::new(&env, &env.register(Toko, (asset.address(), kas.clone())));
    let lemari = LemariClient::new(&env, &env.register(Lemari, (asset.address(), toko.address.clone(), kas.clone())));
    let (seller, buyer) = (Address::generate(&env), Address::generate(&env));
    token::StellarAssetClient::new(&env, &asset.address()).mint(&buyer, &(10 * USDC));

    let text = |t: &str| String::from_str(&env, t);
    let shop = toko.open_shop(&seller, &text("Toko Uji"), &BytesN::from_array(&env, &[4; 65]));
    for (name, kind) in [("Tee", toko::Kind::Tee), ("Trousers", toko::Kind::Trousers)] {
        toko.add_product(
            &shop,
            &toko::Product {
                name: text(name),
                kind,
                price: 9 * USDC,
                colours: vec![
                    &env,
                    toko::Colour { name: text("Black"), rgb: 0x1b1b1d },
                    toko::Colour { name: text("Cream"), rgb: 0xe5dcc6 },
                ],
                sizes: vec![&env, toko::Size { name: text("M"), around: 112, length: 70 }],
                // Sold out for real, which is no matter in the game.
                stock: vec![&env, 0, 0],
            },
        );
    }
    lemari.set_price(&shop, &0, &USDC);
    World { env, lemari, toko, token, seller, kas, buyer, shop }
}

impl World {
    fn try_buy(&self, product: u32, colour: u32, max: i128) -> Option<Error> {
        self.lemari
            .try_buy(&self.buyer, &self.shop, &product, &colour, &max)
            .err()
            .map(|e| e.unwrap())
    }

    /// (buyer, seller with the project's share, contract) balances in whole USDC.
    fn balances(&self) -> (i128, i128, i128) {
        let of = |who: &Address| self.token.balance(who);
        (of(&self.buyer) / USDC, (of(&self.seller) + of(&self.kas)) / USDC, of(&self.lemari.address) / USDC)
    }
}

#[test]
fn a_piece_is_paid_and_owned_at_once() {
    let w = world();
    assert_eq!(w.lemari.pieces_of(&w.buyer), vec![&w.env]);
    w.lemari.buy(&w.buyer, &w.shop, &0, &1, &USDC);
    assert!(!w.env.events().all().events().is_empty());
    assert_eq!(w.balances(), (9, 1, 0));
    assert_eq!(w.lemari.pieces_of(&w.buyer), vec![&w.env, Piece { shop: w.shop, product: 0, colour: 1 }]);
    // The real shelves and orders are untouched.
    assert_eq!(w.toko.get_shop(&w.shop).order_count, 0);
}

#[test]
fn nobody_pays_twice_for_the_same_piece() {
    let w = world();
    w.lemari.buy(&w.buyer, &w.shop, &0, &0, &USDC);
    assert_eq!(w.try_buy(0, 0, USDC), Some(Error::AlreadyYours));
    assert_eq!(w.balances(), (9, 1, 0));
    // Another colour is another piece.
    w.lemari.buy(&w.buyer, &w.shop, &0, &1, &USDC);
    assert_eq!(w.lemari.pieces_of(&w.buyer).len(), 2);
}

#[test]
fn refuses_what_is_not_for_sale() {
    let w = world();
    assert_eq!(w.lemari.prices(&w.shop), vec![&w.env, USDC, 0]);
    assert_eq!(w.try_buy(1, 0, USDC), Some(Error::NotForSale));
    assert_eq!(w.try_buy(9, 0, USDC), Some(Error::NotForSale));
    assert_eq!(w.try_buy(0, 2, USDC), Some(Error::NoSuchColour));
    w.toko.set_open(&w.shop, &false);
    assert_eq!(w.try_buy(0, 0, USDC), Some(Error::ShopClosed));
    assert_eq!(w.balances(), (10, 0, 0));
}

#[test]
fn a_price_that_rose_is_not_paid() {
    let w = world();
    w.lemari.set_price(&w.shop, &0, &(2 * USDC));
    assert_eq!(w.try_buy(0, 0, USDC), Some(Error::PriceChanged));
    assert_eq!(w.balances(), (10, 0, 0));
}

#[test]
fn what_is_no_longer_sold_stays_with_its_owner() {
    let w = world();
    w.lemari.buy(&w.buyer, &w.shop, &0, &0, &USDC);
    w.lemari.set_price(&w.shop, &0, &0);
    assert_eq!(w.try_buy(0, 1, USDC), Some(Error::NotForSale));
    assert_eq!(w.lemari.pieces_of(&w.buyer).len(), 1);
}

#[test]
fn somebody_without_the_money_gets_nothing() {
    let w = world();
    let poor = Address::generate(&w.env);
    assert!(w.lemari.try_buy(&poor, &w.shop, &0, &0, &USDC).is_err());
    assert!(w.lemari.pieces_of(&poor).is_empty());
}

#[test]
fn refuses_odd_prices_and_products() {
    let w = world();
    for price in [-1, MAX_PRICE + 1] {
        assert_eq!(w.lemari.try_set_price(&w.shop, &0, &price).err().unwrap().unwrap(), Error::BadPrice);
    }
    assert!(w.lemari.try_set_price(&w.shop, &9, &USDC).is_err());
    assert!(w.lemari.try_set_price(&9, &0, &USDC).is_err());
}

#[test]
fn only_the_seller_sets_prices_and_only_the_buyer_spends() {
    let w = world();
    let thief = Address::generate(&w.env);
    w.env.set_auths(&[]);
    w.env.mock_auths(&[MockAuth {
        address: &thief,
        invoke: &MockAuthInvoke {
            contract: &w.lemari.address,
            fn_name: "set_price",
            args: (w.shop, 0u32, 1i128).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.lemari.try_set_price(&w.shop, &0, &1).is_err());
    assert!(w.lemari.try_buy(&w.buyer, &w.shop, &0, &0, &USDC).is_err());
    assert_eq!(w.lemari.price_of(&w.shop, &0), USDC);
    assert_eq!(w.balances(), (10, 0, 0));
}

#[test]
fn one_percent_of_a_sale_goes_to_the_project() {
    let w = world();
    w.lemari.buy(&w.buyer, &w.shop, &0, &1, &USDC);
    assert_eq!(w.token.balance(&w.kas), USDC / 100);
    assert_eq!(w.token.balance(&w.seller), USDC - USDC / 100);
    assert_eq!(w.token.balance(&w.buyer), 9 * USDC);
}
