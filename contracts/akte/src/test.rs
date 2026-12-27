extern crate std;

use std::string::ToString;

use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};

struct World {
    env: Env,
    akte: AkteClient<'static>,
    owner: Address,
    friend: Address,
}

/// House 7 has a plan and belongs to `owner`.
fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    let akte = AkteClient::new(&env, &env.register(Akte, (Address::generate(&env), Address::generate(&env))));
    let plan = Plan { title: String::from_str(&env, "Jl. Besar Ijen 7"), land: 420, built: 300, floors: 2 };
    akte.set_plans(&Map::from_array(&env, [(7, plan)]));
    let (owner, friend) = (Address::generate(&env), Address::generate(&env));
    akte.mint(&owner, &7, &123);
    World { env, akte, owner, friend }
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
fn a_house_has_one_deed() {
    let w = world();
    assert_eq!(w.akte.owner_of(&7), w.owner);
    assert_eq!(w.akte.balance(&w.owner), 1);
    assert_eq!(w.akte.try_mint(&w.friend, &7, &1), Err(Ok(Error::Taken)));
    assert!(w.akte.try_owner_of(&8).is_err());
}

#[test]
fn only_the_office_makes_deeds() {
    let w = world();
    w.env.set_auths(&[]);
    assert!(w.akte.try_mint(&w.friend, &8, &1).is_err());
    assert!(w.akte.try_set_plans(&Map::new(&w.env)).is_err());
    assert!(w.akte.try_set_name(&7, &1).is_err());
    assert!(w.akte.try_transfer(&w.owner, &w.friend, &7).is_err());
}

#[test]
fn a_deed_can_be_given_away() {
    let w = world();
    assert!(w.akte.try_transfer(&w.friend, &w.owner, &7).is_err());
    w.akte.transfer(&w.owner, &w.friend, &7);
    // The old name does not stay on the wall of the new owner.
    assert_eq!(w.akte.deeds().get(7), Some(Deed { owner: w.friend.clone(), name: NO_NAME }));
    w.akte.set_name(&7, &55);
    assert_eq!(w.akte.deeds().get(7).unwrap().name, 55);
}

#[test]
fn nobody_gets_more_than_three() {
    let w = world();
    for house in [1, 2, 3] {
        w.akte.mint(&w.friend, &house, &0);
    }
    assert_eq!(w.akte.try_mint(&w.friend, &4, &0), Err(Ok(Error::TooManyHomes)));
    assert!(w.akte.try_transfer(&w.owner, &w.friend, &7).is_err());
    assert_eq!(w.akte.owner_of(&7), w.owner);
}

#[test]
fn an_approval_works_once_and_ends() {
    let w = world();
    let agent = Address::generate(&w.env);
    assert!(w.akte.try_transfer_from(&agent, &w.owner, &w.friend, &7).is_err());
    w.akte.approve(&w.owner, &agent, &7, &100);
    assert_eq!(w.akte.get_approved(&7), Some(agent.clone()));
    w.akte.transfer_from(&agent, &w.owner, &w.friend, &7);
    assert_eq!(w.akte.get_approved(&7), None);
    assert!(w.akte.try_transfer_from(&agent, &w.friend, &w.owner, &7).is_err());
    // A stranger cannot approve, and time runs out.
    assert!(w.akte.try_approve(&w.owner, &agent, &7, &100).is_err());
    w.akte.approve(&w.friend, &agent, &7, &100);
    w.env.ledger().set_sequence_number(101);
    assert_eq!(w.akte.get_approved(&7), None);
}

#[test]
fn an_operator_may_move_every_deed_until_told_otherwise() {
    let w = world();
    let agent = Address::generate(&w.env);
    w.akte.approve_for_all(&w.owner, &agent, &100);
    assert!(w.akte.is_approved_for_all(&w.owner, &agent));
    w.akte.approve_for_all(&w.owner, &agent, &0);
    assert!(!w.akte.is_approved_for_all(&w.owner, &agent));
    assert!(w.akte.try_transfer_from(&agent, &w.owner, &w.friend, &7).is_err());
}

#[test]
fn draws_the_deed() {
    let w = world();
    let uri = w.akte.token_uri(&7).to_string();
    let json = decode(uri.strip_prefix("data:application/json;base64,").unwrap());
    assert!(json.starts_with("{\"name\":\"Jl. Besar Ijen 7\","));
    assert!(json.contains("{\"trait_type\":\"Land m2\",\"value\":420}"));
    let picture = json.split("data:image/svg+xml;base64,").nth(1).unwrap().split('"').next().unwrap();
    let svg = decode(picture);
    assert!(svg.starts_with("<svg") && svg.ends_with("</svg>") && svg.contains("Jl. Besar Ijen 7"));
    // Five windows and a door on two floors.
    assert_eq!(svg.matches("h24v18h-24z").count(), 5);
    std::fs::create_dir_all("../../target/akte").unwrap();
    std::fs::write("../../target/akte/deed.svg", svg).unwrap();
}

#[test]
fn refuses_titles_that_would_break_the_picture() {
    let w = world();
    for title in ["", "<script>", "a\"b", "Jl. Besar Ijen nomor seratus dua puluh tiga"] {
        let plan = Plan { title: String::from_str(&w.env, title), land: 1, built: 1, floors: 1 };
        assert_eq!(w.akte.try_set_plans(&Map::from_array(&w.env, [(1, plan)])), Err(Ok(Error::BadPlan)));
    }
}
