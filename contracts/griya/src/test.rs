extern crate std;

use super::*;
use akte::{Akte, AkteClient, Deed};
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    vec, IntoVal,
};

struct World {
    env: Env,
    griya: GriyaClient<'static>,
    akte: AkteClient<'static>,
    kas: Address,
    referee: SigningKey,
}

/// Two missions, of which the second pays nothing, and houses 1 to 5 at 20, 40, 10, 5 and 1 coins.
fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_800_000_000);
    let referee = SigningKey::from_bytes(&[7; 32]);
    let (admin, kas) = (Address::generate(&env), Address::generate(&env));
    let key = BytesN::from_array(&env, &referee.verifying_key().to_bytes());
    let griya = GriyaClient::new(&env, &env.register(Griya, (admin.clone(), key, kas.clone())));
    let akte = AkteClient::new(&env, &env.register(Akte, (admin, griya.address.clone())));
    griya.set_akte(&akte.address);
    griya.set_rewards(&vec![&env, 25 * COIN, 0]);
    let mut prices = Map::new(&env);
    for (house, coins) in [(1, 20), (2, 40), (3, 10), (4, 5), (5, 1)] {
        prices.set(house, coins * COIN);
    }
    griya.set_prices(&prices);
    World { env, griya, akte, kas, referee }
}

impl World {
    fn newcomer(&self) -> Address {
        let player = Address::generate(&self.env);
        self.griya.join(&player);
        player
    }
    fn sign(&self, player: &Address, race: u64, prize: i128) -> BytesN<64> {
        let words: std::vec::Vec<u8> = self.griya.race_words(player, &race, &prize).iter().collect();
        BytesN::from_array(&self.env, &self.referee.sign(&words).to_bytes())
    }
    fn win(&self, player: &Address, race: u64) -> Option<Error> {
        let prize = 20 * COIN;
        self.griya.try_claim_race(player, &race, &prize, &self.sign(player, race, prize)).err().map(|e| e.unwrap())
    }
    fn buy(&self, player: &Address, house: u32, max: i128) -> Option<Error> {
        self.griya.try_buy(player, &house, &max, &77).err().map(|e| e.unwrap())
    }
}

#[test]
fn starts_everybody_with_fifty_coins_once() {
    let w = world();
    let player = Address::generate(&w.env);
    assert_eq!(w.griya.balance(&player), 0);
    assert_eq!(w.griya.join(&player), 50 * COIN);
    assert_eq!(w.griya.try_join(&player), Err(Ok(Error::AlreadyJoined)));
    assert_eq!(w.griya.balance(&player), 50 * COIN);
}

#[test]
fn pays_each_mission_once() {
    let w = world();
    let player = w.newcomer();
    assert_eq!(w.griya.claim_mission(&player, &0), 75 * COIN);
    assert_eq!(w.griya.try_claim_mission(&player, &0), Err(Ok(Error::AlreadyPaid)));
    for missing in [1, 2, 32, u32::MAX] {
        assert_eq!(w.griya.try_claim_mission(&player, &missing), Err(Ok(Error::NoSuchMission)));
    }
    let stranger = Address::generate(&w.env);
    assert_eq!(w.griya.try_claim_mission(&stranger, &0), Err(Ok(Error::NotJoined)));
}

#[test]
fn pays_a_race_once_and_only_ten_a_day() {
    let w = world();
    let player = w.newcomer();
    assert_eq!(w.win(&player, 10), None);
    assert_eq!(w.griya.balance(&player), 70 * COIN);
    // The same one again, and an older one.
    assert_eq!(w.win(&player, 10), Some(Error::AlreadyPaid));
    assert_eq!(w.win(&player, 9), Some(Error::AlreadyPaid));
    for race in 11..20 {
        assert_eq!(w.win(&player, race), None);
    }
    assert_eq!(w.win(&player, 20), Some(Error::EnoughRaces));
    w.env.ledger().with_mut(|ledger| ledger.timestamp += DAY);
    assert_eq!(w.win(&player, 20), None);
}

#[test]
fn believes_only_the_referee() {
    let w = world();
    let (winner, other) = (w.newcomer(), w.newcomer());
    let signed = w.sign(&winner, 10, 20 * COIN);
    // For somebody else, for more coins, and for another race.
    assert!(w.griya.try_claim_race(&other, &10, &(20 * COIN), &signed).is_err());
    assert!(w.griya.try_claim_race(&winner, &10, &(30 * COIN), &signed).is_err());
    assert!(w.griya.try_claim_race(&winner, &11, &(20 * COIN), &signed).is_err());
    // Even a referee cannot give away a fortune.
    let much = MAX_PRIZE + 1;
    assert_eq!(w.griya.try_claim_race(&winner, &10, &much, &w.sign(&winner, 10, much)), Err(Ok(Error::BadPrize)));
    // A new referee makes the old one worthless.
    let fresh = SigningKey::from_bytes(&[8; 32]).verifying_key().to_bytes();
    w.griya.set_referee(&BytesN::from_array(&w.env, &fresh));
    assert!(w.griya.try_claim_race(&winner, &10, &(20 * COIN), &signed).is_err());
    assert_eq!(w.griya.balance(&winner), 50 * COIN);
}

#[test]
fn sells_a_house_to_one_owner() {
    let w = world();
    let (first, second) = (w.newcomer(), w.newcomer());
    assert_eq!(w.buy(&first, 9, COIN), Some(Error::NotForSale));
    assert_eq!(w.buy(&first, 1, 19 * COIN), Some(Error::PriceChanged));
    assert_eq!(w.griya.buy(&first, &1, &(20 * COIN), &77), 30 * COIN);
    assert_eq!(w.akte.deeds().get(1), Some(Deed { owner: first.clone(), name: 77 }));
    assert_eq!(w.buy(&second, 1, 20 * COIN), Some(Error::Taken));
    assert_eq!(w.griya.balance(&second), 50 * COIN);
    assert_eq!(w.buy(&first, 2, 40 * COIN), Some(Error::TooPoor));
}

#[test]
fn leaves_houses_for_the_others() {
    let w = world();
    let player = w.newcomer();
    for house in [3, 4, 5] {
        assert_eq!(w.buy(&player, house, 10 * COIN), None);
    }
    assert_eq!(w.buy(&player, 1, 20 * COIN), Some(Error::TooManyHomes));
}

#[test]
fn keeps_the_owner_when_a_house_leaves_the_market() {
    let w = world();
    let player = w.newcomer();
    w.buy(&player, 1, 20 * COIN);
    w.griya.set_prices(&Map::from_array(&w.env, [(1, 0), (2, 0)]));
    assert!(w.akte.has_deed(&1));
    assert_eq!(w.buy(&player, 2, 40 * COIN), Some(Error::NotForSale));
    assert_eq!(w.griya.try_set_prices(&Map::from_array(&w.env, [(1, -1)])), Err(Ok(Error::BadPrice)));
}

#[test]
fn never_passes_coins_on() {
    let w = world();
    let (rich, friend) = (w.newcomer(), w.newcomer());
    assert_eq!(w.griya.try_transfer(&rich, &friend, &COIN), Err(Ok(Error::StaysWithYou)));
}

#[test]
fn asks_the_right_person() {
    let w = world();
    let (player, thief) = (w.newcomer(), Address::generate(&w.env));
    let args = (player.clone(), 1u32, 20 * COIN, 1u32);
    let by_thief = MockAuth {
        address: &thief,
        invoke: &MockAuthInvoke { contract: &w.griya.address, fn_name: "buy", args: args.into_val(&w.env), sub_invokes: &[] },
    };
    assert!(w.griya.mock_auths(&[by_thief]).try_buy(&player, &1, &(20 * COIN), &1).is_err());
    w.env.set_auths(&[]);
    assert!(w.griya.try_set_prices(&Map::from_array(&w.env, [(1, COIN)])).is_err());
    assert!(w.griya.try_set_rewards(&vec![&w.env, COIN]).is_err());
    assert!(w.griya.try_set_referee(&BytesN::from_array(&w.env, &[1; 32])).is_err());
    assert!(w.griya.try_join(&thief).is_err());
}

#[test]
fn one_percent_of_a_house_goes_to_the_project() {
    let w = world();
    let player = w.newcomer();
    assert_eq!(w.griya.buy(&player, &1, &(20 * COIN), &77), 30 * COIN);
    assert_eq!(w.griya.balance(&w.kas), COIN / 5);
    // Missions and races are not sales.
    w.griya.claim_mission(&player, &0);
    assert_eq!(w.griya.balance(&w.kas), COIN / 5);
}

#[test]
fn a_house_that_was_given_away_counts_for_its_new_owner() {
    let w = world();
    let (giver, friend) = (w.newcomer(), w.newcomer());
    for house in [3, 4, 5] {
        w.buy(&giver, house, 10 * COIN);
    }
    w.akte.transfer(&giver, &friend, &3);
    assert_eq!(w.buy(&giver, 1, 20 * COIN), None);
    assert_eq!((w.akte.balance(&giver), w.akte.balance(&friend)), (3, 1));
    assert_eq!(w.buy(&friend, 3, 10 * COIN), Some(Error::Taken));
}

#[test]
fn the_deeds_stay_with_one_contract() {
    let w = world();
    assert_eq!(w.griya.try_set_akte(&Address::generate(&w.env)), Err(Ok(Error::AlreadyOpen)));
}

#[test]
fn a_developer_gets_houses_for_nothing_and_only_them() {
    let w = world();
    let (developer, player) = (w.newcomer(), w.newcomer());
    assert!(!w.griya.is_developer(&developer));
    w.griya.set_developer(&developer, &true);
    assert!(w.griya.is_developer(&developer) && !w.griya.is_developer(&player));
    assert_eq!(w.griya.buy(&developer, &1, &0, &7), 50 * COIN);
    assert_eq!(w.griya.balance(&w.kas), 0);
    assert_eq!(w.buy(&player, 2, 0), Some(Error::PriceChanged));
    // Not theirs forever, and nobody appoints themselves.
    w.griya.set_developer(&developer, &false);
    assert_eq!(w.buy(&developer, 2, 0), Some(Error::PriceChanged));
    w.env.set_auths(&[]);
    assert!(w.griya.try_set_developer(&player, &true).is_err());
}

#[test]
fn sells_each_part_once_and_keeps_one_percent() {
    let w = world();
    let (player, developer) = (w.newcomer(), w.newcomer());
    w.griya.set_parts(&Map::from_array(&w.env, [(0, 40 * COIN), (5, 20 * COIN), (31, COIN)]));
    assert_eq!(w.griya.try_set_parts(&Map::from_array(&w.env, [(32, COIN)])), Err(Ok(Error::BadPrice)));
    assert_eq!(w.griya.try_buy_part(&player, &3, &(99 * COIN)), Err(Ok(Error::NotForSale)));
    assert_eq!(w.griya.try_buy_part(&player, &0, &(39 * COIN)), Err(Ok(Error::PriceChanged)));
    assert_eq!(w.griya.buy_part(&player, &0, &(40 * COIN)), 10 * COIN);
    assert_eq!((w.griya.parts_of(&player), w.griya.balance(&w.kas)), (1, 40 * COIN / 100));
    assert_eq!(w.griya.try_buy_part(&player, &0, &(40 * COIN)), Err(Ok(Error::HaveIt)));
    assert_eq!(w.griya.try_buy_part(&player, &5, &(20 * COIN)), Err(Ok(Error::TooPoor)));
    w.griya.set_developer(&developer, &true);
    assert_eq!(w.griya.buy_part(&developer, &31, &0), 50 * COIN);
    assert_eq!(w.griya.parts_of(&developer), 1 << 31);
    let nobody = Address::generate(&w.env);
    assert_eq!(w.griya.try_buy_part(&nobody, &0, &(40 * COIN)), Err(Ok(Error::NotJoined)));
}
