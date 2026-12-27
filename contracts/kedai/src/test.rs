extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    vec, IntoVal,
};

const USDC: i128 = 10_000_000;

struct World {
    env: Env,
    kedai: KedaiClient<'static>,
    token: token::TokenClient<'static>,
    merchant: Address,
    kas: Address,
    buyer: Address,
    shop: u32,
    code: Bytes,
    hash: BytesN<32>,
}

/// One shop: latte at 4 USDC (stock 5), americano at 3 USDC (stock 2).
/// The buyer holds 100 USDC.
fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let token = token::TokenClient::new(&env, &asset.address());
    let kas = Address::generate(&env);
    let kedai = KedaiClient::new(&env, &env.register(Kedai, (asset.address(), kas.clone())));
    let merchant = Address::generate(&env);
    let buyer = Address::generate(&env);
    token::StellarAssetClient::new(&env, &asset.address()).mint(&buyer, &(100 * USDC));

    let shop = kedai.open_shop(&merchant, &String::from_str(&env, "Kedai Uji"));
    kedai.add_item(&shop, &String::from_str(&env, "Latte"), &(4 * USDC), &5);
    kedai.add_item(&shop, &String::from_str(&env, "Americano"), &(3 * USDC), &2);

    let code = Bytes::from_slice(&env, b"a-long-random-pickup-code");
    let hash = env.crypto().sha256(&code).to_bytes();
    World { env, kedai, token, merchant, kas, buyer, shop, code, hash }
}

impl World {
    fn lines(&self, lines: &[(u32, u32)]) -> Vec<Line> {
        let mut out = vec![&self.env];
        for (item, qty) in lines {
            out.push_back(Line { item: *item, qty: *qty });
        }
        out
    }

    /// Two lattes and one americano: 11 USDC.
    fn place(&self) -> u32 {
        let lines = self.lines(&[(0, 2), (1, 1)]);
        self.kedai.place(&self.buyer, &self.shop, &lines, &(11 * USDC), &self.hash)
    }

    fn try_place(&self, lines: &[(u32, u32)], max_total: i128) -> Option<Error> {
        self.kedai
            .try_place(&self.buyer, &self.shop, &self.lines(lines), &max_total, &self.hash)
            .err()
            .map(|e| e.unwrap())
    }

    fn wait(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }

    fn status(&self, number: u32) -> Status {
        self.kedai.get_order(&self.shop, &number).status
    }

    fn stock(&self, item: u32) -> u32 {
        self.kedai.get_item(&self.shop, &item).stock
    }

    /// (buyer, merchant with the project's share, contract) balances in whole USDC.
    fn balances(&self) -> (i128, i128, i128) {
        (
            self.token.balance(&self.buyer) / USDC,
            (self.token.balance(&self.merchant) + self.token.balance(&self.kas)) / USDC,
            self.token.balance(&self.kedai.address) / USDC,
        )
    }
}

#[test]
fn pickup_code_releases_payment() {
    let w = world();
    let n = w.place();
    assert_eq!(w.balances(), (89, 0, 11));
    assert_eq!((w.stock(0), w.stock(1)), (3, 1));

    w.kedai.accept(&w.shop, &n);
    w.kedai.ready(&w.shop, &n);
    assert_eq!(w.balances(), (89, 0, 11));

    w.kedai.complete(&w.shop, &n, &w.code);
    assert_eq!(w.balances(), (89, 11, 0));
    assert_eq!(w.status(n), Status::Completed);
}

#[test]
fn wrong_code_pays_nobody() {
    let w = world();
    let n = w.place();
    w.kedai.accept(&w.shop, &n);
    w.kedai.ready(&w.shop, &n);
    let guess = Bytes::from_slice(&w.env, b"guess");
    let result = w.kedai.try_complete(&w.shop, &n, &guess);
    assert_eq!(result, Err(Ok(Error::WrongCode)));
    assert_eq!(w.balances(), (89, 0, 11));
}

#[test]
fn buyer_can_confirm_without_code() {
    let w = world();
    let n = w.place();
    assert_eq!(w.kedai.try_confirm(&w.shop, &n), Err(Ok(Error::WrongStatus)));
    w.kedai.accept(&w.shop, &n);
    w.kedai.ready(&w.shop, &n);
    w.kedai.confirm(&w.shop, &n);
    assert_eq!(w.balances(), (89, 11, 0));
}

#[test]
fn reject_refunds_and_restocks() {
    let w = world();
    let n = w.place();
    w.kedai.reject(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (5, 2));
    assert_eq!(w.status(n), Status::Rejected);
}

#[test]
fn buyer_cancels_only_before_the_merchant_accepts() {
    let w = world();
    let n = w.place();
    w.kedai.cancel(&w.shop, &n);
    assert_eq!(w.env.auths()[0].0, w.buyer);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (5, 2));
    assert_eq!(w.status(n), Status::Refunded);
    assert_eq!(w.kedai.try_cancel(&w.shop, &n), Err(Ok(Error::WrongStatus)));

    let accepted = w.place();
    w.kedai.accept(&w.shop, &accepted);
    assert_eq!(w.kedai.try_cancel(&w.shop, &accepted), Err(Ok(Error::WrongStatus)));
}

#[test]
fn unanswered_order_refunds_only_after_deadline() {
    let w = world();
    let n = w.place();
    w.wait(ACCEPT_WINDOW);
    assert_eq!(w.kedai.try_refund(&w.shop, &n), Err(Ok(Error::TooEarly)));
    w.wait(1);
    // The merchant can no longer pick the order up once a refund is due.
    assert_eq!(w.kedai.try_accept(&w.shop, &n), Err(Ok(Error::TooLate)));
    w.kedai.refund(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (5, 2));
}

#[test]
fn accepted_but_never_ready_refunds() {
    let w = world();
    let n = w.place();
    w.kedai.accept(&w.shop, &n);
    w.wait(PREPARE_WINDOW + 1);
    assert_eq!(w.kedai.try_ready(&w.shop, &n), Err(Ok(Error::TooLate)));
    w.kedai.refund(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));
}

#[test]
fn no_show_pays_merchant_only_after_deadline() {
    let w = world();
    let n = w.place();
    w.kedai.accept(&w.shop, &n);
    w.kedai.ready(&w.shop, &n);
    assert_eq!(w.kedai.try_claim_no_show(&w.shop, &n), Err(Ok(Error::TooEarly)));
    w.wait(PICKUP_WINDOW + 1);
    assert_eq!(w.kedai.try_refund(&w.shop, &n), Err(Ok(Error::WrongStatus)));
    w.kedai.claim_no_show(&w.shop, &n);
    assert_eq!(w.balances(), (89, 11, 0));
    assert_eq!(w.status(n), Status::NoShow);
}

#[test]
fn final_orders_never_pay_twice() {
    let w = world();
    let done = w.place();
    w.kedai.accept(&w.shop, &done);
    w.kedai.ready(&w.shop, &done);
    w.kedai.complete(&w.shop, &done, &w.code);
    // A second order keeps funds in the contract that a double payout could take.
    let lines = w.lines(&[(0, 3)]);
    let open = w.kedai.place(&w.buyer, &w.shop, &lines, &(12 * USDC), &w.hash);
    w.wait(PICKUP_WINDOW * 3);

    let wrong = Err(Ok(Error::WrongStatus));
    assert_eq!(w.kedai.try_complete(&w.shop, &done, &w.code), wrong);
    assert_eq!(w.kedai.try_confirm(&w.shop, &done), wrong);
    assert_eq!(w.kedai.try_refund(&w.shop, &done), wrong);
    assert_eq!(w.kedai.try_reject(&w.shop, &done), wrong);
    assert_eq!(w.kedai.try_claim_no_show(&w.shop, &done), wrong);

    w.kedai.refund(&w.shop, &open);
    assert_eq!(w.kedai.try_refund(&w.shop, &open), wrong);
    assert_eq!(w.balances(), (89, 11, 0));
}

#[test]
fn price_rise_after_browsing_fails_the_order() {
    let w = world();
    w.kedai.set_item(&w.shop, &0, &(9 * USDC), &5);
    assert_eq!(w.try_place(&[(0, 1)], 4 * USDC), Some(Error::PriceChanged));
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!(w.stock(0), 5);
}

#[test]
fn bad_carts_are_refused() {
    let w = world();
    let plenty = 1_000 * USDC;
    assert_eq!(w.try_place(&[], plenty), Some(Error::EmptyOrder));
    assert_eq!(w.try_place(&[(0, 0)], plenty), Some(Error::BadQuantity));
    assert_eq!(w.try_place(&[(0, MAX_QTY + 1)], plenty), Some(Error::BadQuantity));
    assert_eq!(w.try_place(&[(1, 3)], plenty), Some(Error::OutOfStock));
    assert_eq!(w.try_place(&[(0, 1), (0, 1)], plenty), Some(Error::DuplicateLine));
    assert_eq!(w.try_place(&[(9, 1)], plenty), Some(Error::ItemNotFound));
    assert_eq!(w.try_place(&[(0, 1); 9], plenty), Some(Error::TooManyLines));
    assert_eq!(w.balances(), (100, 0, 0));
}

#[test]
fn closed_shop_takes_no_orders_but_finishes_old_ones() {
    let w = world();
    let n = w.place();
    w.kedai.set_open(&w.shop, &false);
    assert_eq!(w.try_place(&[(0, 1)], 4 * USDC), Some(Error::ShopClosed));
    w.kedai.accept(&w.shop, &n);
    w.kedai.ready(&w.shop, &n);
    w.kedai.complete(&w.shop, &n, &w.code);
    assert_eq!(w.status(n), Status::Completed);
}

#[test]
fn menu_limits_hold() {
    let w = world();
    let name = String::from_str(&w.env, "X");
    let long = String::from_str(&w.env, "12345678901234567890123456789012345678901");
    assert_eq!(w.kedai.try_add_item(&w.shop, &long, &1, &1), Err(Ok(Error::BadName)));
    assert_eq!(w.kedai.try_add_item(&w.shop, &name, &0, &1), Err(Ok(Error::BadPrice)));
    assert_eq!(w.kedai.try_set_item(&w.shop, &0, &-1, &1), Err(Ok(Error::BadPrice)));
    for _ in 2..MAX_ITEMS {
        w.kedai.add_item(&w.shop, &name, &1, &1);
    }
    assert_eq!(w.kedai.try_add_item(&w.shop, &name, &1, &1), Err(Ok(Error::MenuFull)));
}

/// Signs `call` as `signer` only, so any other required signature is missing.
fn only(w: &World, signer: &Address, call: &'static str, args: Vec<soroban_sdk::Val>) {
    w.env.mock_auths(&[MockAuth {
        address: signer,
        invoke: &MockAuthInvoke {
            contract: &w.kedai.address,
            fn_name: call,
            args,
            sub_invokes: &[],
        },
    }]);
}

#[test]
fn only_the_owner_runs_the_shop() {
    let w = world();
    let n = w.place();
    let args: Vec<soroban_sdk::Val> = (w.shop, n).into_val(&w.env);

    only(&w, &w.buyer, "accept", args.clone());
    assert!(w.kedai.try_accept(&w.shop, &n).is_err());
    only(&w, &w.buyer, "reject", args.clone());
    assert!(w.kedai.try_reject(&w.shop, &n).is_err());
    only(&w, &w.buyer, "set_item", (w.shop, 0u32, 1i128, 1u32).into_val(&w.env));
    assert!(w.kedai.try_set_item(&w.shop, &0, &1, &1).is_err());

    only(&w, &w.merchant, "accept", args.clone());
    w.kedai.accept(&w.shop, &n);
    only(&w, &w.merchant, "ready", args.clone());
    w.kedai.ready(&w.shop, &n);

    // The merchant cannot confirm on the buyer's behalf, and the buyer cannot
    // call the merchant's handover even with the right code.
    only(&w, &w.merchant, "confirm", args);
    assert!(w.kedai.try_confirm(&w.shop, &n).is_err());
    only(&w, &w.buyer, "complete", (w.shop, n, w.code.clone()).into_val(&w.env));
    assert!(w.kedai.try_complete(&w.shop, &n, &w.code).is_err());
    assert_eq!(w.status(n), Status::Ready);
}

#[test]
fn recent_orders_are_newest_first() {
    let w = world();
    for _ in 0..3 {
        let lines = w.lines(&[(0, 1)]);
        w.kedai.place(&w.buyer, &w.shop, &lines, &(4 * USDC), &w.hash);
    }
    let orders = w.kedai.recent_orders(&w.shop, &2);
    assert_eq!(orders.len(), 2);
    assert_eq!(orders.get(0).unwrap().number, 2);
    assert_eq!(orders.get(1).unwrap().number, 1);
}

#[test]
fn one_percent_of_a_sale_goes_to_the_project() {
    let w = world();
    let n = w.place();
    // Nothing is taken while the order can still be called off.
    assert_eq!(w.token.balance(&w.kas), 0);
    w.kedai.accept(&w.shop, &n);
    w.kedai.ready(&w.shop, &n);
    w.kedai.complete(&w.shop, &n, &w.code);
    assert_eq!(w.token.balance(&w.kas), 1_100_000);
    assert_eq!(w.token.balance(&w.merchant), 11 * USDC - 1_100_000);
    assert_eq!(w.token.balance(&w.buyer), 89 * USDC);
}

#[test]
fn a_refund_costs_nobody_anything() {
    let w = world();
    let n = w.place();
    w.kedai.reject(&w.shop, &n);
    assert_eq!(w.token.balance(&w.kas), 0);
    assert_eq!(w.token.balance(&w.buyer), 100 * USDC);
}

#[test]
fn only_the_kas_moves_the_kas() {
    let w = world();
    let next = Address::generate(&w.env);
    w.kedai.move_kas(&next);
    assert_eq!(w.env.auths()[0].0, w.kas);
    assert_eq!(w.kedai.kas(), next);
    w.env.set_auths(&[]);
    assert!(w.kedai.try_move_kas(&w.merchant).is_err());
}
