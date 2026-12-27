extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    vec, IntoVal,
};

const USDC: i128 = 10_000_000;

struct World {
    env: Env,
    toko: TokoClient<'static>,
    token: token::TokenClient<'static>,
    seller: Address,
    kas: Address,
    buyer: Address,
    shop: u32,
    slip: BytesN<32>,
}

fn product(env: &Env, name: &str, price: i128, stock: &[u32]) -> Product {
    let text = |t: &str| String::from_str(env, t);
    let size = |t: &str, around| Size { name: text(t), around, length: 70 };
    Product {
        name: text(name),
        kind: Kind::Tee,
        price,
        colours: vec![
            env,
            Colour { name: text("Black"), rgb: 0x1b1b1d },
            Colour { name: text("Cream"), rgb: 0xe5dcc6 },
        ],
        sizes: vec![env, size("M", 112), size("L", 118)],
        stock: Vec::from_slice(env, stock),
    }
}

/// One shop: a tee at 12 USDC and a shirt at 20 USDC, each in two colours and
/// two sizes. The buyer holds 100 USDC.
fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let token = token::TokenClient::new(&env, &asset.address());
    let kas = Address::generate(&env);
    let toko = TokoClient::new(&env, &env.register(Toko, (asset.address(), kas.clone())));
    let seller = Address::generate(&env);
    let buyer = Address::generate(&env);
    token::StellarAssetClient::new(&env, &asset.address()).mint(&buyer, &(100 * USDC));

    let seal = BytesN::from_array(&env, &[4; 65]);
    let shop = toko.open_shop(&seller, &String::from_str(&env, "Toko Uji"), &seal);
    toko.add_product(&shop, &product(&env, "Tee", 12 * USDC, &[5, 4, 3, 2]));
    toko.add_product(&shop, &product(&env, "Shirt", 20 * USDC, &[1, 1, 0, 1]));
    let slip = BytesN::from_array(&env, &[7; 32]);
    World { env, toko, token, seller, kas, buyer, shop, slip }
}

impl World {
    /// (product, colour, size, quantity)
    fn lines(&self, lines: &[(u32, u32, u32, u32)]) -> Vec<Line> {
        let mut out = vec![&self.env];
        for (product, colour, size, qty) in lines {
            out.push_back(Line { product: *product, colour: *colour, size: *size, qty: *qty });
        }
        out
    }

    /// Two cream tees in L and one black shirt in M: 44 USDC.
    fn place(&self) -> u32 {
        let lines = self.lines(&[(0, 1, 1, 2), (1, 0, 0, 1)]);
        self.toko.place(&self.buyer, &self.shop, &lines, &(44 * USDC), &self.slip)
    }

    fn shipped(&self) -> u32 {
        let n = self.place();
        self.toko.pack(&self.shop, &n);
        self.toko.ship(&self.shop, &n, &String::from_str(&self.env, "JNE 0123"));
        n
    }

    fn try_place(&self, lines: &[(u32, u32, u32, u32)], max_total: i128) -> Option<Error> {
        self.toko
            .try_place(&self.buyer, &self.shop, &self.lines(lines), &max_total, &self.slip)
            .err()
            .map(|e| e.unwrap())
    }

    fn wait(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }

    fn status(&self, number: u32) -> Status {
        self.toko.get_order(&self.shop, &number).status
    }

    fn stock(&self, product: u32) -> std::vec::Vec<u32> {
        self.toko.get_product(&self.shop, &product).stock.iter().collect()
    }

    /// (buyer, seller with the project's share, contract) balances in whole USDC.
    fn balances(&self) -> (i128, i128, i128) {
        (
            self.token.balance(&self.buyer) / USDC,
            (self.token.balance(&self.seller) + self.token.balance(&self.kas)) / USDC,
            self.token.balance(&self.toko.address) / USDC,
        )
    }
}

#[test]
fn seller_is_paid_when_the_parcel_arrives() {
    let w = world();
    let n = w.shipped();
    assert_eq!(w.balances(), (56, 0, 44));
    assert_eq!((w.stock(0), w.stock(1)), (std::vec![5, 4, 3, 0], std::vec![0, 1, 0, 1]));
    let order = w.toko.get_order(&w.shop, &n);
    assert_eq!(order.tracking, String::from_str(&w.env, "JNE 0123"));
    assert_eq!(order.slip_hash, w.slip);

    w.toko.receive(&w.shop, &n);
    assert_eq!(w.env.auths()[0].0, w.buyer);
    assert_eq!(w.balances(), (56, 44, 0));
    assert_eq!(w.status(n), Status::Received);
}

#[test]
fn buyer_cancels_only_before_packing() {
    let w = world();
    let n = w.place();
    w.toko.cancel(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (std::vec![5, 4, 3, 2], std::vec![1, 1, 0, 1]));

    let packed = w.place();
    w.toko.pack(&w.shop, &packed);
    assert_eq!(w.toko.try_cancel(&w.shop, &packed), Err(Ok(Error::WrongStatus)));
}

#[test]
fn a_seller_who_never_packs_or_sends_loses_the_order() {
    let w = world();
    let n = w.place();
    w.wait(PACK_WINDOW);
    assert_eq!(w.toko.try_refund(&w.shop, &n), Err(Ok(Error::TooEarly)));
    w.wait(1);
    assert_eq!(w.toko.try_pack(&w.shop, &n), Err(Ok(Error::TooLate)));
    w.toko.refund(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));

    let packed = w.place();
    w.toko.pack(&w.shop, &packed);
    w.wait(SHIP_WINDOW + 1);
    let late = w.toko.try_ship(&w.shop, &packed, &String::from_str(&w.env, "JNE 1"));
    assert_eq!(late, Err(Ok(Error::TooLate)));
    // The failed call must not leave a tracking number behind.
    assert!(w.toko.get_order(&w.shop, &packed).tracking.is_empty());
    w.toko.refund(&w.shop, &packed);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (std::vec![5, 4, 3, 2], std::vec![1, 1, 0, 1]));
}

#[test]
fn a_silent_buyer_cannot_keep_the_seller_waiting() {
    let w = world();
    let n = w.shipped();
    w.wait(ARRIVE_WINDOW);
    assert_eq!(w.toko.try_settle(&w.shop, &n), Err(Ok(Error::TooEarly)));
    // Once it is on its way, a passed deadline no longer means a refund.
    w.wait(1);
    assert_eq!(w.toko.try_refund(&w.shop, &n), Err(Ok(Error::WrongStatus)));
    assert_eq!(w.toko.try_dispute(&w.shop, &n), Err(Ok(Error::TooLate)));
    w.toko.settle(&w.shop, &n);
    assert_eq!(w.balances(), (56, 44, 0));
    assert_eq!(w.status(n), Status::Settled);
}

#[test]
fn a_dispute_holds_the_money_until_one_side_gives_in() {
    let w = world();
    let n = w.shipped();
    w.toko.dispute(&w.shop, &n);
    w.wait(ARRIVE_WINDOW * 5);
    assert_eq!(w.toko.try_settle(&w.shop, &n), Err(Ok(Error::WrongStatus)));
    assert_eq!(w.toko.try_refund(&w.shop, &n), Err(Ok(Error::WrongStatus)));
    assert_eq!(w.balances(), (56, 0, 44));
    w.toko.give_back(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!(w.status(n), Status::Returned);
    // Those clothes are still out there, not back on the shelf.
    assert_eq!(w.stock(0), std::vec![5, 4, 3, 0]);

    let lines = w.lines(&[(0, 0, 0, 1)]);
    let other = w.toko.place(&w.buyer, &w.shop, &lines, &(12 * USDC), &w.slip);
    w.toko.pack(&w.shop, &other);
    w.toko.ship(&w.shop, &other, &String::from_str(&w.env, "JNE 2"));
    w.toko.dispute(&w.shop, &other);
    w.toko.receive(&w.shop, &other);
    assert_eq!(w.balances(), (88, 12, 0));
}

#[test]
fn giving_back_before_sending_restocks() {
    let w = world();
    let n = w.place();
    w.toko.pack(&w.shop, &n);
    w.toko.give_back(&w.shop, &n);
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (std::vec![5, 4, 3, 2], std::vec![1, 1, 0, 1]));
}

#[test]
fn final_orders_never_pay_twice() {
    let w = world();
    let done = w.shipped();
    w.toko.receive(&w.shop, &done);
    // A second order keeps funds in the contract that a double payout could take.
    let lines = w.lines(&[(0, 0, 0, 4)]);
    let open = w.toko.place(&w.buyer, &w.shop, &lines, &(48 * USDC), &w.slip);
    w.wait(ARRIVE_WINDOW * 3);

    let wrong = Err(Ok(Error::WrongStatus));
    assert_eq!(w.toko.try_receive(&w.shop, &done), wrong);
    assert_eq!(w.toko.try_dispute(&w.shop, &done), wrong);
    assert_eq!(w.toko.try_refund(&w.shop, &done), wrong);
    assert_eq!(w.toko.try_cancel(&w.shop, &done), wrong);
    assert_eq!(w.toko.try_give_back(&w.shop, &done), wrong);
    assert_eq!(w.toko.try_settle(&w.shop, &done), wrong);

    w.toko.refund(&w.shop, &open);
    assert_eq!(w.toko.try_refund(&w.shop, &open), wrong);
    assert_eq!(w.toko.try_give_back(&w.shop, &open), wrong);
    assert_eq!(w.balances(), (56, 44, 0));
}

#[test]
fn an_order_cannot_skip_a_step() {
    let w = world();
    let n = w.place();
    let code = String::from_str(&w.env, "JNE 3");
    let wrong = Err(Ok(Error::WrongStatus));
    assert_eq!(w.toko.try_ship(&w.shop, &n, &code), wrong);
    assert_eq!(w.toko.try_receive(&w.shop, &n), wrong);
    assert_eq!(w.toko.try_dispute(&w.shop, &n), wrong);
    assert_eq!(w.toko.try_settle(&w.shop, &n), wrong);
    w.toko.pack(&w.shop, &n);
    assert_eq!(w.toko.try_pack(&w.shop, &n), wrong);
    let empty = String::from_str(&w.env, "");
    assert_eq!(w.toko.try_ship(&w.shop, &n, &empty), Err(Ok(Error::BadTracking)));
}

#[test]
fn bad_carts_are_refused() {
    let w = world();
    let plenty = 1_000 * USDC;
    assert_eq!(w.try_place(&[], plenty), Some(Error::EmptyOrder));
    assert_eq!(w.try_place(&[(0, 0, 0, 0)], plenty), Some(Error::BadQuantity));
    assert_eq!(w.try_place(&[(0, 0, 0, MAX_QTY + 1)], plenty), Some(Error::BadQuantity));
    // Sold out in this colour and size, although others are left.
    assert_eq!(w.try_place(&[(1, 1, 0, 1)], plenty), Some(Error::OutOfStock));
    assert_eq!(w.try_place(&[(0, 0, 0, 1), (0, 0, 0, 1)], plenty), Some(Error::DuplicateLine));
    assert_eq!(w.try_place(&[(9, 0, 0, 1)], plenty), Some(Error::ProductNotFound));
    // Size 2 of colour 0 would land on another colour's stock.
    assert_eq!(w.try_place(&[(0, 0, 2, 1)], plenty), Some(Error::BadVariants));
    assert_eq!(w.try_place(&[(0, 2, 0, 1)], plenty), Some(Error::BadVariants));
    assert_eq!(w.try_place(&[(0, 0, 0, 1); 9], plenty), Some(Error::TooManyLines));
    assert_eq!(w.try_place(&[(0, 0, 0, 1)], 12 * USDC - 1), Some(Error::PriceChanged));
    assert_eq!(w.balances(), (100, 0, 0));
    assert_eq!((w.stock(0), w.stock(1)), (std::vec![5, 4, 3, 2], std::vec![1, 1, 0, 1]));

    // The same product in two sizes is a normal order.
    assert_eq!(w.try_place(&[(0, 0, 0, 1), (0, 0, 1, 1)], plenty), None);
    w.toko.set_open(&w.shop, &false);
    assert_eq!(w.try_place(&[(0, 0, 0, 1)], plenty), Some(Error::ShopClosed));
}

#[test]
fn shelves_take_only_complete_products() {
    let w = world();
    let add = |p: &Product| w.toko.try_add_product(&w.shop, p).err().map(|e| e.unwrap());
    let good = product(&w.env, "Tee", USDC, &[1, 1, 1, 1]);
    let change = |f: &dyn Fn(&mut Product)| {
        let mut p = good.clone();
        f(&mut p);
        add(&p)
    };
    assert_eq!(change(&|p| p.stock = vec![&w.env, 1, 1, 1]), Some(Error::BadVariants));
    assert_eq!(change(&|p| p.colours = vec![&w.env]), Some(Error::BadVariants));
    assert_eq!(change(&|p| p.price = 0), Some(Error::BadPrice));
    assert_eq!(change(&|p| p.name = String::from_str(&w.env, "")), Some(Error::BadName));
    let short = vec![&w.env, 1u32];
    let result = w.toko.try_set_product(&w.shop, &0, &USDC, &short);
    assert_eq!(result, Err(Ok(Error::BadVariants)));
    for _ in 2..MAX_PRODUCTS {
        assert_eq!(add(&good), None);
    }
    assert_eq!(add(&good), Some(Error::ShelvesFull));
}

/// Signs `call` as `signer` only, so any other required signature is missing.
fn only(w: &World, signer: &Address, call: &'static str, args: Vec<soroban_sdk::Val>) {
    w.env.mock_auths(&[MockAuth {
        address: signer,
        invoke: &MockAuthInvoke {
            contract: &w.toko.address,
            fn_name: call,
            args,
            sub_invokes: &[],
        },
    }]);
}

#[test]
fn each_side_can_only_do_its_own_part() {
    let w = world();
    let n = w.place();
    let args: Vec<soroban_sdk::Val> = (w.shop, n).into_val(&w.env);
    let code = String::from_str(&w.env, "JNE 4");

    only(&w, &w.seller, "cancel", args.clone());
    assert!(w.toko.try_cancel(&w.shop, &n).is_err());
    only(&w, &w.buyer, "pack", args.clone());
    assert!(w.toko.try_pack(&w.shop, &n).is_err());
    only(&w, &w.buyer, "give_back", args.clone());
    assert!(w.toko.try_give_back(&w.shop, &n).is_err());
    let seal = BytesN::from_array(&w.env, &[5; 65]);
    only(&w, &w.buyer, "set_seal", (w.shop, seal.clone()).into_val(&w.env));
    assert!(w.toko.try_set_seal(&w.shop, &seal).is_err());

    only(&w, &w.seller, "pack", args.clone());
    w.toko.pack(&w.shop, &n);
    let ship: Vec<soroban_sdk::Val> = (w.shop, n, code.clone()).into_val(&w.env);
    only(&w, &w.buyer, "ship", ship.clone());
    assert!(w.toko.try_ship(&w.shop, &n, &code).is_err());
    only(&w, &w.seller, "ship", ship);
    w.toko.ship(&w.shop, &n, &code);

    // The seller cannot say on the buyer's behalf that the parcel came.
    only(&w, &w.seller, "receive", args.clone());
    assert!(w.toko.try_receive(&w.shop, &n).is_err());
    only(&w, &w.seller, "dispute", args.clone());
    assert!(w.toko.try_dispute(&w.shop, &n).is_err());
    w.wait(ARRIVE_WINDOW + 1);
    only(&w, &w.buyer, "settle", args);
    assert!(w.toko.try_settle(&w.shop, &n).is_err());
    assert_eq!(w.status(n), Status::Shipped);
}

#[test]
fn recent_orders_are_newest_first() {
    let w = world();
    for _ in 0..3 {
        let lines = w.lines(&[(0, 0, 0, 1)]);
        w.toko.place(&w.buyer, &w.shop, &lines, &(12 * USDC), &w.slip);
    }
    let orders = w.toko.recent_orders(&w.shop, &2);
    assert_eq!(orders.len(), 2);
    assert_eq!(orders.get(0).unwrap().number, 2);
    assert_eq!(orders.get(1).unwrap().number, 1);
}

#[test]
fn one_percent_of_a_sale_goes_to_the_project() {
    let w = world();
    let n = w.shipped();
    assert_eq!(w.token.balance(&w.kas), 0);
    w.toko.receive(&w.shop, &n);
    assert_eq!(w.token.balance(&w.kas), 4_400_000);
    assert_eq!(w.token.balance(&w.seller), 44 * USDC - 4_400_000);
}

/// A real wallet can stop accepting the token at any time.
#[test]
fn the_seller_is_paid_even_if_the_kas_cannot_be() {
    let w = world();
    let closed = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
    w.toko.move_kas(&Address::from_str(&w.env, closed));
    let n = w.shipped();
    w.toko.receive(&w.shop, &n);
    assert_eq!(w.token.balance(&w.seller), 44 * USDC);
}
