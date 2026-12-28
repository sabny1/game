#![no_std]
//! Griya: the coins of the game, and who owns which house in town.
//!
//! Coins are play money. They come from this contract only: some to start with,
//! some for each mission, some for a race against another player. They cannot be
//! sent to anybody, or one person with many wallets would be rich at once, and
//! they cannot be changed into anything else. Real goods are paid for elsewhere.
//!
//! They also buy parts for the car, motorbikes and cars, which stay with whoever bought them.
//! Two players can put coins aside for something between them: a race that the winner takes, or
//! the fare of a motorbike taxi. The contract holds them until the referee says how it ended,
//! and gives them back when nobody says anything.
//! A house has one owner at most. The office sets the prices. The deed is an NFT that
//! the Akte contract keeps; this one has it made out in the same call that takes the coins.
//! One percent of every price goes to the project's own account of coins, the rest is gone.

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, Address,
    Bytes, BytesN, Env, Map, String, Vec,
};

/// Seven decimals, like every other amount in the game. One coin is worth one dollar there.
pub const COIN: i128 = 1_0000000;
/// What a new player starts with.
pub const START: i128 = 200 * COIN;
/// It was 50 until 28 December 2026. Whoever joined before that may take the rest, once.
pub const EXTRA: i128 = START - 50 * COIN;
/// A race never pays more than this, whatever the referee signs.
pub const MAX_PRIZE: i128 = 40 * COIN;
/// Races that pay, for one player on one day (UTC).
pub const RACES_A_DAY: u32 = 10;
pub const MAX_HOMES: u32 = 3;
pub const MAX_PRICE: i128 = 1_000_000 * COIN;
pub const MAX_MISSIONS: u32 = 32;
/// What a passenger from the town pays, how many of them on one day (UTC), and seconds between two.
/// The contract cannot see a ride, so it pays little, and seldom.
pub const RIDE: i128 = 4 * COIN;
pub const RIDES_A_DAY: u32 = 10;
pub const RIDE_GAP: u64 = 40;
/// The most that one player puts aside for one deal, and deals for one player on one day.
pub const MAX_STAKE: i128 = 25 * COIN;
pub const DEALS_A_DAY: u32 = 20;
/// Seconds the other one has to say yes, and until everything goes back to where it came from.
pub const ANSWER: u64 = 180;
pub const HOLD: u64 = 1200;
/// Parts, and vehicles, have numbers below this: one bit each. A browser counts exactly up to 53 of them.
pub const MAX_PARTS: u32 = 52;

const DAY: u64 = 86_400;
const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 501, apart from the errors of our other contracts.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    AlreadyJoined = 501,
    NotJoined = 502,
    NotForSale = 503,
    Taken = 504,
    PriceChanged = 505,
    TooPoor = 506,
    TooManyHomes = 507,
    NoSuchMission = 508,
    AlreadyPaid = 509,
    BadPrize = 510,
    EnoughRaces = 511,
    BadPrice = 512,
    StaysWithYou = 513,
    NotOpen = 514,
    AlreadyOpen = 515,
    HaveIt = 516,
    EnoughRides = 517,
    TooSoon = 518,
    BadStake = 519,
    NoSuchDeal = 520,
    NotYours = 521,
    EnoughDeals = 522,
    TooLate = 523,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Player {
    pub coins: i128,
    /// One bit for each mission that was paid.
    pub missions: u32,
    /// The last race that was paid, and how many on that day.
    pub race: u64,
    pub day: u64,
    pub races: u32,
}

/// Rides and deals of one player: the last ride, and how many of each on that day.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Work {
    pub last: u64,
    pub day: u64,
    pub rides: u32,
    pub deals: u32,
}

/// Coins that two players put aside. In a race both put in the same; a fare comes from the passenger alone.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deal {
    pub from: Address,
    pub with: Address,
    pub stake: i128,
    pub race: bool,
    /// The other one said yes.
    pub on: bool,
    pub since: u64,
}

/// The contract that keeps the deeds: contracts/akte.
#[contractclient(name = "DeedsClient")]
pub trait Deeds {
    fn mint(env: Env, to: Address, token_id: u32, name: u32);
    fn balance(env: Env, owner: Address) -> u32;
    fn has_deed(env: Env, token_id: u32) -> bool;
}

/// The contract that keeps the papers of vehicles: contracts/bpkb.
#[contractclient(name = "PapersClient")]
pub trait Papers {
    fn mint(env: Env, to: Address, model: u32) -> u32;
    fn models_of(env: Env, owner: Address) -> u64;
}
/// Numbers of motorbikes and cars. What lies between are parts, and their owner is written down here.
const fn is_vehicle(part: u32) -> bool {
    matches!(part, 13..=30 | 40..=51)
}

#[contracttype]
enum Key {
    Admin,
    Referee,
    Rewards,
    Prices,
    Akte,
    Player(Address),
    Developer(Address),
    Parts,
    Shed(Address),
    Bpkb,
    Work(Address),
    Deal(u64),
    /// This player has had all of START.
    Full(Address),
}

#[contractevent]
pub struct Joined {
    #[topic]
    pub player: Address,
    pub coins: i128,
}

#[contractevent]
pub struct Earned {
    #[topic]
    pub player: Address,
    pub coins: i128,
}

#[contractevent]
pub struct Sold {
    #[topic]
    pub house: u32,
    #[topic]
    pub owner: Address,
    pub price: i128,
    pub fee: i128,
}

#[contractevent]
pub struct Fitted {
    #[topic]
    pub part: u32,
    #[topic]
    pub owner: Address,
    pub price: i128,
    pub fee: i128,
}

#[contractevent]
pub struct Held {
    #[topic]
    pub deal: u64,
    pub from: Address,
    pub with: Address,
    pub stake: i128,
    pub race: bool,
}

#[contractevent]
pub struct Settled {
    #[topic]
    pub deal: u64,
    /// Nobody when everything went back.
    pub to: Option<Address>,
    pub coins: i128,
    pub fee: i128,
}

#[contract]
pub struct Griya;

#[contractimpl]
impl Griya {
    /// `referee` is the public key of the game server, which saw who won. `kas` gets the
    /// project's share of every house, in coins.
    pub fn __constructor(env: Env, admin: Address, referee: BytesN<32>, kas: Address) {
        kas::open(&env, &kas);
        let store = env.storage().instance();
        store.set(&Key::Admin, &admin);
        store.set(&Key::Referee, &referee);
        store.set(&Key::Rewards, &Vec::<i128>::new(&env));
    }

    // ---- The office ----

    /// Which contract makes out the deeds. Can be said once: owners rely on it.
    pub fn set_akte(env: Env, akte: Address) -> Result<(), Error> {
        admin(&env).require_auth();
        if env.storage().instance().has(&Key::Akte) {
            return Err(Error::AlreadyOpen);
        }
        env.storage().instance().set(&Key::Akte, &akte);
        Ok(())
    }

    /// Which contract makes out the papers of vehicles. Can be said once, too.
    pub fn set_bpkb(env: Env, bpkb: Address) -> Result<(), Error> {
        admin(&env).require_auth();
        if env.storage().instance().has(&Key::Bpkb) {
            return Err(Error::AlreadyOpen);
        }
        env.storage().instance().set(&Key::Bpkb, &bpkb);
        Ok(())
    }

    /// The office gives a house that nobody has.
    pub fn grant_house(env: Env, to: Address, house: u32, name: u32) -> Result<(), Error> {
        admin(&env).require_auth();
        DeedsClient::new(&env, &Self::akte(env.clone()).ok_or(Error::NotOpen)?).mint(&to, &house, &name);
        Sold { house, owner: to, price: 0, fee: 0 }.publish(&env);
        Ok(())
    }
    /// The office gives vehicles. Those they have already are left out.
    pub fn grant_vehicles(env: Env, to: Address, vehicles: Vec<u32>) -> Result<(), Error> {
        admin(&env).require_auth();
        let has = Self::parts_of(env.clone(), to.clone());
        for part in vehicles.iter().filter(|part| is_vehicle(*part) && has & (1u64 << part) == 0) {
            papers(&env)?.mint(&to, &part);
            Fitted { part, owner: to.clone(), price: 0, fee: 0 }.publish(&env);
        }
        Ok(())
    }

    pub fn set_referee(env: Env, referee: BytesN<32>) {
        admin(&env).require_auth();
        env.storage().instance().set(&Key::Referee, &referee);
    }

    /// New code for the same contract, so that coins, vehicles and houses stay with their players.
    pub fn upgrade(env: Env, wasm: BytesN<32>) {
        admin(&env).require_auth();
        env.deployer().update_current_contract(soroban_sdk::ContractExecutable::Wasm(wasm));
    }

    /// What each mission pays, in the order of the game's missions.
    pub fn set_rewards(env: Env, rewards: Vec<i128>) -> Result<(), Error> {
        admin(&env).require_auth();
        if rewards.len() > MAX_MISSIONS || rewards.iter().any(|r| !(0..=MAX_PRICE).contains(&r)) {
            return Err(Error::BadPrice);
        }
        env.storage().instance().set(&Key::Rewards, &rewards);
        Ok(())
    }

    /// Puts houses up for sale, or changes what they cost. Zero takes one off the market.
    /// Whoever owns a house keeps it.
    pub fn set_prices(env: Env, prices: Map<u32, i128>) -> Result<(), Error> {
        admin(&env).require_auth();
        let mut all = Self::prices(env.clone());
        for (house, price) in prices.iter() {
            if !(0..=MAX_PRICE).contains(&price) {
                return Err(Error::BadPrice);
            }
            if price == 0 {
                all.remove(house);
            } else {
                all.set(house, price);
            }
        }
        env.storage().persistent().set(&Key::Prices, &all);
        extend(&env, &Key::Prices);
        Ok(())
    }

    /// What the workshop asks for each part of a car. Zero takes one off the shelf.
    pub fn set_parts(env: Env, prices: Map<u32, i128>) -> Result<(), Error> {
        admin(&env).require_auth();
        let mut all = Self::parts(env.clone());
        for (part, price) in prices.iter() {
            if part >= MAX_PARTS || !(0..=MAX_PRICE).contains(&price) {
                return Err(Error::BadPrice);
            }
            if price == 0 {
                all.remove(part);
            } else {
                all.set(part, price);
            }
        }
        env.storage().persistent().set(&Key::Parts, &all);
        extend(&env, &Key::Parts);
        Ok(())
    }

    /// Says who works on the game. They try out houses and parts for nothing, and anybody can see here who
    /// does. They get no coins for it, and the most houses for one owner counts for them too.
    pub fn set_developer(env: Env, player: Address, works: bool) {
        admin(&env).require_auth();
        let key = Key::Developer(player);
        if works {
            env.storage().persistent().set(&key, &true);
            extend(&env, &key);
        } else {
            env.storage().persistent().remove(&key);
        }
    }

    // ---- Players ----

    /// The first coins, once for every wallet.
    pub fn join(env: Env, player: Address) -> Result<i128, Error> {
        player.require_auth();
        if Self::player(env.clone(), player.clone()).is_some() {
            return Err(Error::AlreadyJoined);
        }
        let fresh = Player { coins: START, ..FRESH };
        keep(&env, &player, &fresh);
        fill(&env, &player);
        Joined { player, coins: START }.publish(&env);
        Ok(START)
    }

    /// The rest of the first coins, for whoever joined when they were fewer. Once for every wallet.
    pub fn top_up(env: Env, player: Address) -> Result<i128, Error> {
        player.require_auth();
        let mut own = joined(&env, &player)?;
        if Self::is_full(env.clone(), player.clone()) {
            return Err(Error::AlreadyPaid);
        }
        fill(&env, &player);
        own.coins += EXTRA;
        keep(&env, &player, &own);
        Earned { player, coins: EXTRA }.publish(&env);
        Ok(own.coins)
    }

    /// Pays for a finished mission, once. The game says that it is finished: this contract
    /// cannot see it, so every mission pays a wallet only a single time.
    pub fn claim_mission(env: Env, player: Address, mission: u32) -> Result<i128, Error> {
        player.require_auth();
        let mut own = joined(&env, &player)?;
        let reward = Self::rewards(env.clone()).get(mission).filter(|r| *r > 0).ok_or(Error::NoSuchMission)?;
        let bit = 1u32 << mission;
        if own.missions & bit != 0 {
            return Err(Error::AlreadyPaid);
        }
        own.missions |= bit;
        own.coins += reward;
        keep(&env, &player, &own);
        Earned { player, coins: reward }.publish(&env);
        Ok(own.coins)
    }

    /// Pays for a race. `race` is the moment it ended, in milliseconds, so a signature works once
    /// and older ones stop working. Signed is what `race_words` says.
    pub fn claim_race(env: Env, player: Address, race: u64, prize: i128, signature: BytesN<64>) -> Result<i128, Error> {
        player.require_auth();
        let mut own = joined(&env, &player)?;
        if !(1..=MAX_PRIZE).contains(&prize) {
            return Err(Error::BadPrize);
        }
        if race <= own.race {
            return Err(Error::AlreadyPaid);
        }
        let referee: BytesN<32> = env.storage().instance().get(&Key::Referee).unwrap();
        let words = Self::race_words(env.clone(), player.clone(), race, prize);
        env.crypto().ed25519_verify(&referee, &words, &signature);
        let today = env.ledger().timestamp() / DAY;
        if own.day != today {
            own.day = today;
            own.races = 0;
        }
        if own.races >= RACES_A_DAY {
            return Err(Error::EnoughRaces);
        }
        own.races += 1;
        own.race = race;
        own.coins += prize;
        keep(&env, &player, &own);
        Earned { player, coins: prize }.publish(&env);
        Ok(own.coins)
    }

    /// Buys a house from the office. `max_price` protects from a price that rose meanwhile.
    pub fn buy(env: Env, player: Address, house: u32, max_price: i128, name: u32) -> Result<i128, Error> {
        player.require_auth();
        let mut own = joined(&env, &player)?;
        let listed = Self::prices(env.clone()).get(house).ok_or(Error::NotForSale)?;
        let price = if Self::is_developer(env.clone(), player.clone()) { 0 } else { listed };
        if price > max_price {
            return Err(Error::PriceChanged);
        }
        let deeds = DeedsClient::new(&env, &Self::akte(env.clone()).ok_or(Error::NotOpen)?);
        if deeds.has_deed(&house) {
            return Err(Error::Taken);
        }
        if deeds.balance(&player) >= MAX_HOMES {
            return Err(Error::TooManyHomes);
        }
        let fee = charge(&env, &player, &mut own, price)?;
        extend(&env, &Key::Prices);
        deeds.mint(&player, &house, &name);
        Sold { house, owner: player.clone(), price, fee }.publish(&env);
        Ok(Self::balance(env, player))
    }

    /// Buys a part for the car, once and for good.
    pub fn buy_part(env: Env, player: Address, part: u32, max_price: i128) -> Result<i128, Error> {
        player.require_auth();
        let mut own = joined(&env, &player)?;
        let listed = Self::parts(env.clone()).get(part).ok_or(Error::NotForSale)?;
        let price = if Self::is_developer(env.clone(), player.clone()) { 0 } else { listed };
        if price > max_price {
            return Err(Error::PriceChanged);
        }
        let garage = Self::parts_of(env.clone(), player.clone());
        if garage & (1u64 << part) != 0 {
            return Err(Error::HaveIt);
        }
        let fee = charge(&env, &player, &mut own, price)?;
        if is_vehicle(part) {
            papers(&env)?.mint(&player, &part);
        } else {
            let key = Key::Shed(player.clone());
            env.storage().persistent().set(&key, &(garage & PARTS_ONLY | (1u64 << part)));
            extend(&env, &key);
        }
        extend(&env, &Key::Parts);
        Fitted { part, owner: player.clone(), price, fee }.publish(&env);
        Ok(own.coins)
    }

    /// Pays for bringing a passenger of the town where they wanted to go. The game says that it
    /// happened, so it pays the same little amount each time.
    pub fn claim_ride(env: Env, player: Address) -> Result<i128, Error> {
        player.require_auth();
        let mut own = joined(&env, &player)?;
        let now = env.ledger().timestamp();
        let mut work = Self::work(env.clone(), player.clone());
        if now < work.last + RIDE_GAP {
            return Err(Error::TooSoon);
        }
        if work.rides >= RIDES_A_DAY {
            return Err(Error::EnoughRides);
        }
        work.rides += 1;
        work.last = now;
        write_down(&env, &player, &work);
        own.coins += RIDE;
        keep(&env, &player, &own);
        Earned { player, coins: RIDE }.publish(&env);
        Ok(own.coins)
    }

    // ---- Between two players ----

    /// Puts coins aside for a race against `with`, or as the fare for a ride with them.
    pub fn open_deal(env: Env, from: Address, with: Address, deal: u64, stake: i128, race: bool) -> Result<i128, Error> {
        from.require_auth();
        if !(COIN..=MAX_STAKE).contains(&stake) || from == with {
            return Err(Error::BadStake);
        }
        let key = Key::Deal(deal);
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyOpen);
        }
        joined(&env, &with)?;
        let left = put_aside(&env, &from, stake)?;
        let held = Deal { from: from.clone(), with: with.clone(), stake, race, on: false, since: env.ledger().timestamp() };
        env.storage().persistent().set(&key, &held);
        extend(&env, &key);
        Held { deal, from, with, stake, race }.publish(&env);
        Ok(left)
    }

    /// The other one says yes, and puts in the same for a race. `stake` is what they were told.
    pub fn accept_deal(env: Env, player: Address, deal: u64, stake: i128) -> Result<i128, Error> {
        player.require_auth();
        let mut held = Self::deal(env.clone(), deal).ok_or(Error::NoSuchDeal)?;
        if held.with != player {
            return Err(Error::NotYours);
        }
        if held.on {
            return Err(Error::AlreadyOpen);
        }
        if held.stake != stake {
            return Err(Error::PriceChanged);
        }
        if env.ledger().timestamp() > held.since + ANSWER {
            return Err(Error::TooLate);
        }
        let left = put_aside(&env, &player, if held.race { stake } else { 0 })?;
        held.on = true;
        let key = Key::Deal(deal);
        env.storage().persistent().set(&key, &held);
        extend(&env, &key);
        Ok(left)
    }

    /// Pays out what the referee signed: to one of the two, or with nobody everything goes back.
    /// Anybody may bring the signature, it says all there is to say.
    pub fn settle_deal(env: Env, deal: u64, to: Option<Address>, signature: BytesN<64>) -> Result<(), Error> {
        let held = Self::deal(env.clone(), deal).ok_or(Error::NoSuchDeal)?;
        let referee: BytesN<32> = env.storage().instance().get(&Key::Referee).unwrap();
        env.crypto().ed25519_verify(&referee, &Self::deal_words(env.clone(), deal, to.clone()), &signature);
        let Some(winner) = to else {
            give_back(&env, deal, &held);
            return Ok(());
        };
        if winner != held.from && winner != held.with {
            return Err(Error::NotYours);
        }
        // Without a yes there was no race and no ride.
        if !held.on {
            return Err(Error::NotOpen);
        }
        env.storage().persistent().remove(&Key::Deal(deal));
        let pot = if held.race { held.stake * 2 } else { held.stake };
        let fee = kas::fee_of(pot);
        add(&env, &winner, pot - fee);
        add(&env, &kas::address(&env), fee);
        Settled { deal, to: Some(winner), coins: pot - fee, fee }.publish(&env);
        Ok(())
    }

    /// Everything back to where it came from: when the other one never said yes, or when nobody
    /// said for a long time how it ended. Whoever opened it may also change their mind before the yes.
    pub fn cancel_deal(env: Env, player: Address, deal: u64) -> Result<(), Error> {
        player.require_auth();
        let held = Self::deal(env.clone(), deal).ok_or(Error::NoSuchDeal)?;
        if player != held.from && player != held.with {
            return Err(Error::NotYours);
        }
        if held.on && env.ledger().timestamp() < held.since + HOLD {
            return Err(Error::TooSoon);
        }
        give_back(&env, deal, &held);
        Ok(())
    }

    // ---- Reading ----

    pub fn deal(env: Env, deal: u64) -> Option<Deal> {
        env.storage().persistent().get(&Key::Deal(deal))
    }
    /// Rides and deals of today.
    pub fn work(env: Env, player: Address) -> Work {
        let today = env.ledger().timestamp() / DAY;
        let kept: Option<Work> = env.storage().persistent().get(&Key::Work(player));
        match kept {
            Some(work) if work.day == today => work,
            Some(work) => Work { last: work.last, day: today, rides: 0, deals: 0 },
            None => Work { last: 0, day: today, rides: 0, deals: 0 },
        }
    }
    /// The bytes a referee signs when a deal is over: a greeting, this contract, its number, and who gets it.
    pub fn deal_words(env: Env, deal: u64, to: Option<Address>) -> Bytes {
        let mut words = Bytes::from_slice(&env, b"ngalamverse deal");
        words.append(&Bytes::from(env.current_contract_address().to_string()));
        words.extend_from_array(&deal.to_be_bytes());
        match to {
            Some(winner) => words.append(&Bytes::from(winner.to_string())),
            None => words.append(&Bytes::from_slice(&env, b"nobody")),
        }
        words
    }

    /// Nothing is left to top up.
    pub fn is_full(env: Env, player: Address) -> bool {
        env.storage().persistent().has(&Key::Full(player))
    }
    pub fn player(env: Env, player: Address) -> Option<Player> {
        env.storage().persistent().get(&Key::Player(player))
    }
    pub fn rewards(env: Env) -> Vec<i128> {
        env.storage().instance().get(&Key::Rewards).unwrap()
    }
    /// What every house costs, sold or not.
    pub fn prices(env: Env) -> Map<u32, i128> {
        env.storage().persistent().get(&Key::Prices).unwrap_or(Map::new(&env))
    }
    /// What every part costs.
    pub fn parts(env: Env) -> Map<u32, i128> {
        env.storage().persistent().get(&Key::Parts).unwrap_or(Map::new(&env))
    }
    /// One bit for each part this player bought, and for each model of vehicle they have a paper of.
    pub fn parts_of(env: Env, player: Address) -> u64 {
        let parts: u64 = env.storage().persistent().get(&Key::Shed(player.clone())).unwrap_or(0);
        let vehicles = papers(&env).map_or(0, |papers| papers.models_of(&player));
        parts & PARTS_ONLY | vehicles & !PARTS_ONLY
    }
    pub fn bpkb(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Bpkb)
    }
    pub fn is_developer(env: Env, player: Address) -> bool {
        env.storage().persistent().has(&Key::Developer(player))
    }
    pub fn akte(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Akte)
    }
    /// Where the project's share goes, and how much it is in hundredths of a percent.
    pub fn kas(env: Env) -> Address {
        kas::address(&env)
    }
    pub fn fee_bps(_env: Env) -> i128 {
        kas::FEE_BPS
    }
    /// The bytes a referee signs: a greeting, this contract, the player, the race and the prize.
    /// The contract is in it, so a signature is worth nothing in another copy of this contract.
    pub fn race_words(env: Env, player: Address, race: u64, prize: i128) -> Bytes {
        let mut words = Bytes::from_slice(&env, b"ngalamverse race");
        for address in [env.current_contract_address(), player] {
            words.append(&Bytes::from(address.to_string()));
        }
        words.extend_from_array(&race.to_be_bytes());
        words.extend_from_array(&prize.to_be_bytes());
        words
    }

    // ---- As a token, for wallets and explorers ----

    pub fn balance(env: Env, id: Address) -> i128 {
        Self::player(env, id).map_or(0, |own| own.coins)
    }
    pub fn decimals(_env: Env) -> u32 {
        7
    }
    pub fn name(env: Env) -> String {
        String::from_str(&env, "Ojir")
    }
    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "OJIR")
    }
    pub fn transfer(_env: Env, _from: Address, _to: Address, _amount: i128) -> Result<(), Error> {
        Err(Error::StaysWithYou)
    }
}

const FRESH: Player = Player { coins: 0, missions: 0, race: 0, day: 0, races: 0 };

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
}
fn joined(env: &Env, player: &Address) -> Result<Player, Error> {
    Griya::player(env.clone(), player.clone()).ok_or(Error::NotJoined)
}
/// Takes the coins, and gives the project its share of them. Returns that share.
/// The bits of whatever is not a vehicle.
const PARTS_ONLY: u64 = {
    let (mut bits, mut part) = (0, 0);
    while part < MAX_PARTS {
        if !is_vehicle(part) {
            bits |= 1 << part;
        }
        part += 1;
    }
    bits
};
fn papers(env: &Env) -> Result<PapersClient<'_>, Error> {
    let at: Address = env.storage().instance().get(&Key::Bpkb).ok_or(Error::NotOpen)?;
    Ok(PapersClient::new(env, &at))
}
fn charge(env: &Env, player: &Address, own: &mut Player, price: i128) -> Result<i128, Error> {
    if own.coins < price {
        return Err(Error::TooPoor);
    }
    own.coins -= price;
    keep(env, player, own);
    let kas = kas::address(env);
    let fee = kas::fee_of(price);
    add(env, &kas, fee);
    Ok(fee)
}
/// Takes coins out of a purse for a deal, and counts the deal.
fn put_aside(env: &Env, player: &Address, stake: i128) -> Result<i128, Error> {
    let mut own = joined(env, player)?;
    if own.coins < stake {
        return Err(Error::TooPoor);
    }
    let mut work = Griya::work(env.clone(), player.clone());
    if work.deals >= DEALS_A_DAY {
        return Err(Error::EnoughDeals);
    }
    work.deals += 1;
    write_down(env, player, &work);
    own.coins -= stake;
    keep(env, player, &own);
    Ok(own.coins)
}
fn give_back(env: &Env, deal: u64, held: &Deal) {
    env.storage().persistent().remove(&Key::Deal(deal));
    add(env, &held.from, held.stake);
    if held.race && held.on {
        add(env, &held.with, held.stake);
    }
    Settled { deal, to: None, coins: held.stake, fee: 0 }.publish(env);
}
fn add(env: &Env, player: &Address, coins: i128) {
    let mut own = Griya::player(env.clone(), player.clone()).unwrap_or(FRESH);
    own.coins += coins;
    keep(env, player, &own);
}
fn write_down(env: &Env, player: &Address, work: &Work) {
    let key = Key::Work(player.clone());
    env.storage().persistent().set(&key, work);
    extend(env, &key);
}
fn fill(env: &Env, player: &Address) {
    let key = Key::Full(player.clone());
    env.storage().persistent().set(&key, &true);
    extend(env, &key);
}
fn keep(env: &Env, player: &Address, own: &Player) {
    let key = Key::Player(player.clone());
    env.storage().persistent().set(&key, own);
    extend(env, &key);
}
fn extend(env: &Env, key: &Key) {
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}

#[cfg(test)]
mod test;
