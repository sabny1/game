extern crate std;

use super::*;
use akte::{Akte, AkteClient, Deed};
use bpkb::{Bpkb, BpkbClient, Model};
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    vec, IntoVal,
};

struct World {
    env: Env,
    griya: GriyaClient<'static>,
    akte: AkteClient<'static>,
    bpkb: BpkbClient<'static>,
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
    let akte = AkteClient::new(&env, &env.register(Akte, (admin.clone(), griya.address.clone())));
    griya.set_akte(&akte.address);
    let bpkb = BpkbClient::new(&env, &env.register(Bpkb, (admin, griya.address.clone())));
    griya.set_bpkb(&bpkb.address);
    let model = |car| Model { title: soroban_sdk::String::from_str(&env, "Test"), car, power: 9, top: 90 };
    bpkb.set_models(&Map::from_array(&env, [(13, model(false)), (51, model(true))]));
    griya.set_rewards(&vec![&env, 25 * COIN, 0]);
    let mut prices = Map::new(&env);
    for (house, coins) in [(1, 20), (2, 40), (3, 10), (4, 5), (5, 1)] {
        prices.set(house, coins * COIN);
    }
    griya.set_prices(&prices);
    World { env, griya, akte, bpkb, kas, referee }
}

impl World {
    /// Somebody from the days when everybody began with 50 coins.
    fn newcomer(&self) -> Address {
        let player = Address::generate(&self.env);
        self.env.as_contract(&self.griya.address, || keep(&self.env, &player, &Player { coins: 50 * COIN, ..FRESH }));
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
fn starts_everybody_with_two_hundred_coins_once() {
    let w = world();
    let player = Address::generate(&w.env);
    assert_eq!(w.griya.balance(&player), 0);
    assert_eq!(w.griya.join(&player), 200 * COIN);
    assert_eq!(w.griya.try_join(&player), Err(Ok(Error::AlreadyJoined)));
    // There is nothing left to top up.
    assert!(w.griya.is_full(&player));
    assert_eq!(w.griya.try_top_up(&player), Err(Ok(Error::AlreadyPaid)));
    assert_eq!(w.griya.balance(&player), 200 * COIN);
}

#[test]
fn whoever_joined_with_fifty_gets_the_rest_once() {
    let w = world();
    let (player, poor) = (w.newcomer(), w.newcomer());
    assert!(!w.griya.is_full(&player));
    assert_eq!(w.griya.top_up(&player), 200 * COIN);
    assert_eq!(w.griya.try_top_up(&player), Err(Ok(Error::AlreadyPaid)));
    assert_eq!(w.griya.try_join(&player), Err(Ok(Error::AlreadyJoined)));
    // It comes on top of what is left, and everything else about them stays.
    w.griya.claim_mission(&poor, &0);
    w.griya.buy(&poor, &2, &(40 * COIN), &77);
    assert_eq!(w.griya.top_up(&poor), (50 + 25 - 40 + 150) * COIN);
    assert_eq!(w.griya.try_claim_mission(&poor, &0), Err(Ok(Error::AlreadyPaid)));
    // Not for a stranger, and nobody takes it for somebody else.
    assert_eq!(w.griya.try_top_up(&Address::generate(&w.env)), Err(Ok(Error::NotJoined)));
    let other = w.newcomer();
    w.env.set_auths(&[]);
    assert!(w.griya.try_top_up(&other).is_err());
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
    w.griya.set_parts(&Map::from_array(&w.env, [(0, 40 * COIN), (5, 20 * COIN), (51, COIN)]));
    assert_eq!(w.griya.try_set_parts(&Map::from_array(&w.env, [(52, COIN)])), Err(Ok(Error::BadPrice)));
    assert_eq!(w.griya.try_buy_part(&player, &3, &(99 * COIN)), Err(Ok(Error::NotForSale)));
    assert_eq!(w.griya.try_buy_part(&player, &0, &(39 * COIN)), Err(Ok(Error::PriceChanged)));
    assert_eq!(w.griya.buy_part(&player, &0, &(40 * COIN)), 10 * COIN);
    assert_eq!((w.griya.parts_of(&player), w.griya.balance(&w.kas)), (1, 40 * COIN / 100));
    assert_eq!(w.griya.try_buy_part(&player, &0, &(40 * COIN)), Err(Ok(Error::HaveIt)));
    assert_eq!(w.griya.try_buy_part(&player, &5, &(20 * COIN)), Err(Ok(Error::TooPoor)));
    w.griya.set_developer(&developer, &true);
    assert_eq!(w.griya.buy_part(&developer, &51, &0), 50 * COIN);
    assert_eq!(w.griya.parts_of(&developer), 1u64 << 51);
    let nobody = Address::generate(&w.env);
    assert_eq!(w.griya.try_buy_part(&nobody, &0, &(40 * COIN)), Err(Ok(Error::NotJoined)));
}

impl World {
    fn wait(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }
    fn verdict(&self, deal: u64, to: Option<&Address>) -> BytesN<64> {
        let words: std::vec::Vec<u8> = self.griya.deal_words(&deal, &to.cloned()).iter().collect();
        BytesN::from_array(&self.env, &self.referee.sign(&words).to_bytes())
    }
    fn settle(&self, deal: u64, to: Option<&Address>) -> Option<Error> {
        self.griya.try_settle_deal(&deal, &to.cloned(), &self.verdict(deal, to)).err().map(|e| e.unwrap())
    }
    /// All the coins of these players and of the project.
    fn all(&self, players: &[&Address]) -> i128 {
        players.iter().map(|p| self.griya.balance(p)).sum::<i128>() + self.griya.balance(&self.kas)
    }
}

#[test]
fn pays_rides_a_little_and_seldom() {
    let w = world();
    let player = w.newcomer();
    assert_eq!(w.griya.claim_ride(&player), 54 * COIN);
    assert_eq!(w.griya.try_claim_ride(&player), Err(Ok(Error::TooSoon)));
    for _ in 1..RIDES_A_DAY {
        w.wait(RIDE_GAP);
        w.griya.claim_ride(&player);
    }
    w.wait(RIDE_GAP);
    assert_eq!(w.griya.try_claim_ride(&player), Err(Ok(Error::EnoughRides)));
    assert_eq!(w.griya.balance(&player), 90 * COIN);
    w.wait(DAY);
    assert_eq!(w.griya.claim_ride(&player), 94 * COIN);
    assert_eq!(w.griya.try_claim_ride(&Address::generate(&w.env)), Err(Ok(Error::NotJoined)));
}

#[test]
fn holds_the_stakes_of_a_race_for_the_winner() {
    let w = world();
    let (a, b) = (w.newcomer(), w.newcomer());
    assert_eq!(w.griya.open_deal(&a, &b, &1, &(10 * COIN), &true), 40 * COIN);
    // Nothing can be won before the other one is in.
    assert_eq!(w.settle(1, Some(&a)), Some(Error::NotOpen));
    assert_eq!(w.griya.try_accept_deal(&b, &1, &(5 * COIN)), Err(Ok(Error::PriceChanged)));
    assert_eq!(w.griya.try_accept_deal(&a, &1, &(10 * COIN)), Err(Ok(Error::NotYours)));
    assert_eq!(w.griya.accept_deal(&b, &1, &(10 * COIN)), 40 * COIN);
    assert_eq!(w.griya.try_accept_deal(&b, &1, &(10 * COIN)), Err(Ok(Error::AlreadyOpen)));
    // Nobody backs out of a race that is on.
    assert_eq!(w.griya.try_cancel_deal(&a, &1), Err(Ok(Error::TooSoon)));
    assert_eq!(w.settle(1, Some(&w.newcomer())), Some(Error::NotYours));
    assert_eq!(w.settle(1, Some(&b)), None);
    assert_eq!(w.griya.balance(&a), 40 * COIN);
    assert_eq!(w.griya.balance(&b), 60 * COIN - COIN / 5);
    assert_eq!(w.all(&[&a, &b]), 100 * COIN);
    assert_eq!(w.settle(1, Some(&b)), Some(Error::NoSuchDeal));
}

#[test]
#[should_panic]
fn a_verdict_for_one_is_not_a_verdict_for_the_other() {
    let w = world();
    let (a, b) = (w.newcomer(), w.newcomer());
    w.griya.open_deal(&a, &b, &1, &(10 * COIN), &true);
    w.griya.accept_deal(&b, &1, &(10 * COIN));
    w.griya.settle_deal(&1, &Some(a), &w.verdict(1, Some(&b)));
}

#[test]
fn gives_everything_back_when_nothing_came_of_it() {
    let w = world();
    let (a, b) = (w.newcomer(), w.newcomer());
    // Changed their mind before the yes.
    w.griya.open_deal(&a, &b, &1, &(10 * COIN), &true);
    assert_eq!(w.griya.try_cancel_deal(&w.newcomer(), &1), Err(Ok(Error::NotYours)));
    w.griya.cancel_deal(&a, &1);
    assert_eq!(w.griya.balance(&a), 50 * COIN);
    // Too late for a yes.
    w.griya.open_deal(&a, &b, &2, &(10 * COIN), &true);
    w.wait(ANSWER + 1);
    assert_eq!(w.griya.try_accept_deal(&b, &2, &(10 * COIN)), Err(Ok(Error::TooLate)));
    w.griya.cancel_deal(&b, &2);
    // The referee was never heard of again.
    w.griya.open_deal(&a, &b, &3, &(10 * COIN), &true);
    w.griya.accept_deal(&b, &3, &(10 * COIN));
    w.wait(HOLD);
    w.griya.cancel_deal(&b, &3);
    // A draw.
    w.griya.open_deal(&a, &b, &4, &(10 * COIN), &true);
    w.griya.accept_deal(&b, &4, &(10 * COIN));
    assert_eq!(w.settle(4, None), None);
    assert_eq!((w.griya.balance(&a), w.griya.balance(&b)), (50 * COIN, 50 * COIN));
    assert_eq!(w.griya.balance(&w.kas), 0);
}

#[test]
fn a_fare_comes_from_the_passenger_alone() {
    let w = world();
    let (passenger, driver) = (w.newcomer(), w.newcomer());
    w.griya.open_deal(&passenger, &driver, &9, &(5 * COIN), &false);
    assert_eq!(w.griya.accept_deal(&driver, &9, &(5 * COIN)), 50 * COIN);
    assert_eq!(w.settle(9, Some(&driver)), None);
    assert_eq!(w.griya.balance(&passenger), 45 * COIN);
    assert_eq!(w.griya.balance(&driver), 55 * COIN - COIN / 20);
    // Back to the passenger only, when the ride was broken off.
    w.griya.open_deal(&passenger, &driver, &10, &(5 * COIN), &false);
    w.griya.accept_deal(&driver, &10, &(5 * COIN));
    assert_eq!(w.settle(10, None), None);
    assert_eq!(w.griya.balance(&passenger), 45 * COIN);
    assert_eq!(w.all(&[&passenger, &driver]), 100 * COIN);
}

#[test]
fn keeps_deals_small_few_and_between_two_players() {
    let w = world();
    let (a, b) = (w.newcomer(), w.newcomer());
    for bad in [0, -COIN, COIN - 1, MAX_STAKE + 1] {
        assert_eq!(w.griya.try_open_deal(&a, &b, &1, &bad, &true), Err(Ok(Error::BadStake)));
    }
    assert_eq!(w.griya.try_open_deal(&a, &a, &1, &COIN, &true), Err(Ok(Error::BadStake)));
    assert_eq!(w.griya.try_open_deal(&a, &Address::generate(&w.env), &1, &COIN, &true), Err(Ok(Error::NotJoined)));
    w.griya.open_deal(&a, &b, &1, &COIN, &true);
    assert_eq!(w.griya.try_open_deal(&b, &a, &1, &COIN, &true), Err(Ok(Error::AlreadyOpen)));
    w.griya.cancel_deal(&a, &1);
    for deal in 2..=DEALS_A_DAY as u64 {
        w.griya.open_deal(&a, &b, &deal, &COIN, &true);
        w.griya.cancel_deal(&a, &deal);
    }
    assert_eq!(w.griya.try_open_deal(&a, &b, &99, &COIN, &true), Err(Ok(Error::EnoughDeals)));
    w.griya.open_deal(&b, &a, &99, &MAX_STAKE, &true);
    w.griya.cancel_deal(&b, &99);
    w.griya.open_deal(&b, &a, &100, &MAX_STAKE, &true);
    assert_eq!(w.griya.balance(&b), 25 * COIN);
}

#[test]
fn only_the_office_changes_the_code() {
    let w = world();
    w.env.set_auths(&[]);
    assert!(w.griya.try_upgrade(&BytesN::from_array(&w.env, &[1; 32])).is_err());
}

#[test]
fn a_vehicle_is_a_paper_that_can_change_hands() {
    let w = world();
    let (player, friend) = (w.newcomer(), w.newcomer());
    w.griya.set_parts(&Map::from_array(&w.env, [(13, 20 * COIN), (5, 20 * COIN)]));
    assert_eq!(w.griya.buy_part(&player, &13, &(20 * COIN)), 30 * COIN);
    w.griya.buy_part(&player, &5, &(20 * COIN));
    assert_eq!(w.griya.parts_of(&player), 1 << 13 | 1 << 5);
    assert_eq!(w.griya.try_buy_part(&player, &13, &(20 * COIN)), Err(Ok(Error::HaveIt)));
    // The motorbike goes with its paper; what the workshop fitted stays.
    w.bpkb.transfer(&player, &friend, &1);
    assert_eq!((w.griya.parts_of(&player), w.griya.parts_of(&friend)), (1 << 5, 1 << 13));
}

#[test]
fn the_office_can_give_a_house_and_vehicles() {
    let w = world();
    let owner = Address::generate(&w.env);
    w.griya.grant_house(&owner, &900, &7);
    w.griya.grant_vehicles(&owner, &vec![&w.env, 13, 51, 5]);
    // Twice changes nothing, and a part is not a vehicle.
    w.griya.grant_vehicles(&owner, &vec![&w.env, 13, 51]);
    assert_eq!((w.akte.owner_of(&900), w.bpkb.balance(&owner)), (owner.clone(), 2));
    assert_eq!(w.griya.parts_of(&owner), 1 << 13 | 1 << 51);
    assert!(w.griya.try_grant_house(&owner, &900, &7).is_err());
    w.env.set_auths(&[]);
    assert!(w.griya.try_grant_vehicles(&owner, &vec![&w.env, 13]).is_err());
}
