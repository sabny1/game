extern crate std;

use std::string::ToString;

use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};

struct World {
    env: Env,
    bpkb: BpkbClient<'static>,
    owner: Address,
    friend: Address,
}

/// Model 21 is a motorbike and 42 a car. `owner` has one of each, papers 1 and 2.
fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    let bpkb = BpkbClient::new(&env, &env.register(Bpkb, (Address::generate(&env), Address::generate(&env))));
    let model = |title, car, power, top| Model { title: String::from_str(&env, title), car, power, top };
    bpkb.set_models(&Map::from_array(&env, [(21, model("Kilat 250", false, 38, 112)), (42, model("Kelud", true, 420, 256))]));
    let (owner, friend) = (Address::generate(&env), Address::generate(&env));
    assert_eq!((bpkb.mint(&owner, &21), bpkb.mint(&owner, &42)), (1, 2));
    World { env, bpkb, owner, friend }
}

fn decode(text: &str) -> std::string::String {
    const LETTERS: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let (mut held, mut bits, mut out) = (0u32, 0, std::vec::Vec::new());
    for c in text.chars().filter(|c| *c != '=') {
        held = held << 6 | LETTERS.find(c).unwrap() as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((held >> bits) as u8);
            held &= (1 << bits) - 1;
        }
    }
    std::string::String::from_utf8(out).unwrap()
}

#[test]
fn every_vehicle_sold_has_a_paper() {
    let w = world();
    assert_eq!(w.bpkb.vehicles(&w.owner), Map::from_array(&w.env, [(1, 21), (2, 42)]));
    assert_eq!(w.bpkb.models_of(&w.owner), 1 << 21 | 1 << 42);
    assert_eq!((w.bpkb.balance(&w.owner), w.bpkb.balance(&w.friend)), (2, 0));
    assert_eq!(w.bpkb.try_mint(&w.friend, &9), Err(Ok(Error::NoModel)));
    assert!(w.bpkb.try_owner_of(&3).is_err());
}

#[test]
fn only_the_showroom_makes_papers() {
    let w = world();
    w.env.set_auths(&[]);
    assert!(w.bpkb.try_mint(&w.friend, &21).is_err());
    assert!(w.bpkb.try_set_models(&Map::new(&w.env)).is_err());
    assert!(w.bpkb.try_transfer(&w.owner, &w.friend, &1).is_err());
    assert!(w.bpkb.try_upgrade(&BytesN::from_array(&w.env, &[0; 32])).is_err());
}

#[test]
fn who_gives_the_paper_away_gives_the_vehicle() {
    let w = world();
    assert!(w.bpkb.try_transfer(&w.friend, &w.owner, &1).is_err());
    w.bpkb.transfer(&w.owner, &w.friend, &1);
    assert_eq!(w.bpkb.owner_of(&1), w.friend);
    assert_eq!((w.bpkb.models_of(&w.owner), w.bpkb.models_of(&w.friend)), (1 << 42, 1 << 21));
}

#[test]
fn an_approved_one_may_move_a_paper_once() {
    let w = world();
    let until = w.env.ledger().sequence() + 100;
    assert!(w.bpkb.try_transfer_from(&w.friend, &w.owner, &w.friend, &2).is_err());
    w.bpkb.approve(&w.owner, &w.friend, &2, &until);
    assert_eq!(w.bpkb.get_approved(&2), Some(w.friend.clone()));
    w.bpkb.transfer_from(&w.friend, &w.owner, &w.friend, &2);
    assert_eq!((w.bpkb.owner_of(&2), w.bpkb.get_approved(&2)), (w.friend.clone(), None));
    w.bpkb.approve_for_all(&w.owner, &w.friend, &until);
    w.bpkb.transfer_from(&w.friend, &w.owner, &w.friend, &1);
    w.env.ledger().set_sequence_number(until + 1);
    assert!(!w.bpkb.is_approved_for_all(&w.owner, &w.friend));
}

#[test]
fn nobody_has_more_than_can_be_read() {
    let w = world();
    w.env.cost_estimate().budget().reset_unlimited();
    for _ in 0..MAX_VEHICLES {
        w.bpkb.mint(&w.friend, &21);
    }
    assert_eq!(w.bpkb.try_mint(&w.friend, &21), Err(Ok(Error::TooMany)));
    assert!(w.bpkb.try_transfer(&w.owner, &w.friend, &1).is_err());
}

#[test]
fn a_paper_describes_and_draws_itself() {
    let w = world();
    assert_eq!((w.bpkb.name().to_string(), w.bpkb.symbol().to_string()), ("Ngalamverse Vehicle".to_string(), "BPKB".to_string()));
    let json = decode(w.bpkb.token_uri(&2).to_string().strip_prefix("data:application/json;base64,").unwrap());
    assert!(json.contains("\"name\":\"Kelud\"") && json.contains("\"value\":420") && json.contains("not a real one"), "{json}");
    let image = json.split("data:image/svg+xml;base64,").nth(1).unwrap().split('"').next().unwrap();
    let svg = decode(image);
    assert!(svg.starts_with("<svg") && svg.ends_with("</svg>") && svg.contains("420 hp, 256 km/h"), "{svg}");
    let bad = Model { title: String::from_str(&w.env, "\"<x>"), car: true, power: 1, top: 1 };
    assert_eq!(w.bpkb.try_set_models(&Map::from_array(&w.env, [(1, bad)])), Err(Ok(Error::BadModel)));
}
