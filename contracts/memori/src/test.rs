extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events, MockAuth, MockAuthInvoke},
    vec, Event, IntoVal,
};
use std::string::{String as Text, ToString};

fn setup() -> (Env, MemoriClient<'static>) {
    let env = Env::default();
    env.mock_all_auths();
    let memori = MemoriClient::new(&env, &env.register(Memori, ()));
    (env, memori)
}

fn garment(env: &Env, kind: Kind, rgb: u32) -> Garment {
    Garment { kind, rgb, size: String::from_str(env, "L"), around: 118, length: 72 }
}

/// Nadia in a cream tee and olive trousers, who has been to three places.
fn memory(env: &Env) -> Memory {
    Memory {
        character: Character::Woman,
        clothes: vec![
            env,
            garment(env, Kind::Tee, 0xe5dcc6),
            garment(env, Kind::Shirt, 0x5b6d86),
            garment(env, Kind::Trousers, 0x4b5320),
        ],
        worn: vec![env, 0, 2],
        places: 0b1011,
        missions: 0b1,
    }
}

fn text(value: &String) -> Text {
    let mut bytes = std::vec![0u8; value.len() as usize];
    value.copy_into_slice(&mut bytes);
    Text::from_utf8(bytes).unwrap()
}

/// Undone by hand, so that the contract's own base64 is checked and not trusted.
fn decode(uri: &str, mime: &str) -> Text {
    let start = std::format!("data:{mime};base64,");
    let code = uri.strip_prefix(&start).expect("a data URI");
    assert_eq!(code.len() % 4, 0);
    let mut out = std::vec::Vec::new();
    for group in code.as_bytes().chunks(4) {
        let full = group.iter().filter(|c| **c != b'=').count();
        let bits = group.iter().fold(0u32, |bits, c| {
            let value = match c {
                b'A'..=b'Z' => c - b'A',
                b'a'..=b'z' => c - b'a' + 26,
                b'0'..=b'9' => c - b'0' + 52,
                b'+' => 62,
                b'/' => 63,
                b'=' => 0,
                other => panic!("{other} is no base64"),
            };
            bits << 6 | value as u32
        });
        out.extend_from_slice(&bits.to_be_bytes()[1..full]);
    }
    Text::from_utf8(out).unwrap()
}

#[test]
fn a_new_wallet_has_no_memory() {
    let (env, memori) = setup();
    let stranger = Address::generate(&env);
    assert_eq!(memori.memory_of(&stranger), None);
    assert_eq!(memori.token_of(&stranger), None);
    assert_eq!(memori.balance(&stranger), 0);
    assert_eq!(memori.try_forget(&stranger), Err(Ok(Error::NoMemory)));
}

#[test]
fn saving_again_keeps_the_same_token() {
    let (env, memori) = setup();
    let (nadia, rangga) = (Address::generate(&env), Address::generate(&env));
    let first = memory(&env);

    assert_eq!(memori.save(&nadia, &first), 1);
    assert_eq!(env.events().all(), std::vec![Mint { to: nadia.clone(), token_id: 1 }.to_xdr(&env, &memori.address)]);
    assert_eq!(memori.save(&rangga, &Memory { character: Character::Man, ..first.clone() }), 2);

    let later = Memory { places: 0b1111, worn: vec![&env, 1], ..first.clone() };
    assert_eq!(memori.save(&nadia, &later), 1);
    assert_eq!(env.events().all(), std::vec![Metadata { token_id: 1 }.to_xdr(&env, &memori.address)]);

    assert_eq!(memori.memory_of(&nadia), Some(later));
    assert_eq!(memori.memory_of(&rangga).unwrap().character, Character::Man);
    assert_eq!((memori.balance(&nadia), memori.owner_of(&1), memori.owner_of(&2)), (1, nadia, rangga));
}

#[test]
fn nobody_writes_in_someone_elses_memory() {
    let (env, memori) = setup();
    let (owner, thief) = (Address::generate(&env), Address::generate(&env));
    memori.save(&owner, &memory(&env));

    let other = Memory { places: 0, ..memory(&env) };
    let signed_by_thief = |fn_name: &'static str, args| MockAuthInvoke { contract: &memori.address, fn_name, args, sub_invokes: &[] };
    let save = signed_by_thief("save", (owner.clone(), other.clone()).into_val(&env));
    assert!(memori.mock_auths(&[MockAuth { address: &thief, invoke: &save }]).try_save(&owner, &other).is_err());
    let forget = signed_by_thief("forget", (owner.clone(),).into_val(&env));
    assert!(memori.mock_auths(&[MockAuth { address: &thief, invoke: &forget }]).try_forget(&owner).is_err());

    assert_eq!(memori.memory_of(&owner), Some(memory(&env)));
}

#[test]
fn a_memory_cannot_change_hands() {
    let (env, memori) = setup();
    let (owner, buyer) = (Address::generate(&env), Address::generate(&env));
    memori.save(&owner, &memory(&env));
    let bound = Error::Bound.into();
    assert_eq!(memori.try_transfer(&owner, &buyer, &1).unwrap_err().unwrap(), bound);
    assert_eq!(memori.try_transfer_from(&owner, &owner, &buyer, &1).unwrap_err().unwrap(), bound);
    assert_eq!(memori.try_approve(&owner, &buyer, &1, &1000).unwrap_err().unwrap(), bound);
    assert_eq!(memori.try_approve_for_all(&owner, &buyer, &1000).unwrap_err().unwrap(), bound);
    assert_eq!(memori.get_approved(&1), None);
    assert!(!memori.is_approved_for_all(&owner, &buyer));
    assert_eq!(memori.owner_of(&1), owner);
}

#[test]
fn forgetting_leaves_nothing_and_the_number_is_not_used_again() {
    let (env, memori) = setup();
    let owner = Address::generate(&env);
    memori.save(&owner, &memory(&env));
    memori.forget(&owner);
    assert_eq!(env.events().all(), std::vec![Burn { from: owner.clone(), token_id: 1 }.to_xdr(&env, &memori.address)]);
    assert_eq!((memori.balance(&owner), memori.memory_of(&owner)), (0, None));
    assert!(memori.try_owner_of(&1).is_err() && memori.try_token_uri(&1).is_err());
    assert_eq!(memori.save(&owner, &memory(&env)), 2);
}

#[test]
fn nonsense_is_refused() {
    let (env, memori) = setup();
    let owner = Address::generate(&env);
    let good = memory(&env);
    let with = |change: &dyn Fn(&mut Garment)| {
        let mut odd = garment(&env, Kind::Tee, 0);
        change(&mut odd);
        Memory { clothes: vec![&env, odd], worn: vec![&env], ..good.clone() }
    };
    let mut full = Vec::new(&env);
    for _ in 0..=MAX_CLOTHES {
        full.push_back(garment(&env, Kind::Tee, 0));
    }
    for bad in [
        Memory { clothes: full, ..good.clone() },
        Memory { worn: vec![&env, 3], ..good.clone() },
        // Two tops at once, and the same trousers twice.
        Memory { worn: vec![&env, 0, 1], ..good.clone() },
        Memory { worn: vec![&env, 2, 2], ..good.clone() },
        with(&|g| g.rgb = 0x100_0000),
        with(&|g| g.around = 0),
        with(&|g| g.length = MAX_CM + 1),
        with(&|g| g.size = String::from_str(&env, "")),
        with(&|g| g.size = String::from_str(&env, "extra extra large")),
    ] {
        assert_eq!(memori.try_save(&owner, &bad), Err(Ok(Error::BadMemory)));
    }
    assert_eq!(memori.balance(&owner), 0);
}

#[test]
fn the_picture_and_the_words_follow_the_memory() {
    let (env, memori) = setup();
    let owner = Address::generate(&env);
    memori.save(&owner, &memory(&env));
    let json = decode(&text(&memori.token_uri(&1)), "application/json");
    assert!(json.starts_with("{\"name\":\"Mampir Memory #1\","));
    assert!(json.contains("\"trait_type\":\"Character\",\"value\":\"Nadia\""));
    assert!(json.contains("\"trait_type\":\"Clothes\",\"value\":3}"));
    assert!(json.contains("\"trait_type\":\"Places visited\",\"value\":3}"));
    assert!(json.contains("\"trait_type\":\"Missions finished\",\"value\":1}"));

    let image = json.split("\"image\":\"").nth(1).unwrap().split('"').next().unwrap();
    let svg = decode(image, "image/svg+xml");
    assert!(svg.starts_with("<svg ") && svg.ends_with("</svg>"));
    assert!(svg.contains("fill=\"#e5dcc6\"") && svg.contains("fill=\"#4b5320\""));
    assert_eq!(svg.matches("<circle").count(), 3);
}

#[test]
fn the_fullest_memory_still_fits() {
    let (env, memori) = setup();
    let owner = Address::generate(&env);
    let mut clothes = Vec::new(&env);
    for i in 0..MAX_CLOTHES {
        clothes.push_back(garment(&env, if i % 2 == 0 { Kind::Sweater } else { Kind::Trousers }, i * 1000));
    }
    let full = Memory { clothes, worn: vec![&env, 22, 23], places: u32::MAX, missions: u32::MAX, ..memory(&env) };
    memori.save(&owner, &full);
    assert_eq!(memori.memory_of(&owner), Some(full));
    assert!(decode(&text(&memori.token_uri(&1)), "application/json").ends_with("}]}"));
    assert_eq!(memori.name().to_string(), "Mampir Memory");
    assert_eq!(memori.symbol().to_string(), "MEMORI");
}
