#![no_std]
//! Griya: the coins of the game, and who owns which house in town.
//!
//! Coins are play money. They come from this contract only: some to start with,
//! some for each mission, some for a race against another player. They cannot be
//! sent to anybody, or one person with many wallets would be rich at once, and
//! they cannot be changed into anything else. Real goods are paid for elsewhere.
//!
//! They also buy parts for the car, which stay with whoever bought them.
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
pub const START: i128 = 50 * COIN;
/// A race never pays more than this, whatever the referee signs.
pub const MAX_PRIZE: i128 = 40 * COIN;
/// Races that pay, for one player on one day (UTC).
pub const RACES_A_DAY: u32 = 10;
pub const MAX_HOMES: u32 = 3;
pub const MAX_PRICE: i128 = 1_000_000 * COIN;
pub const MAX_MISSIONS: u32 = 32;
/// Parts for the car have numbers below this: one bit each.
pub const MAX_PARTS: u32 = 32;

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

/// The contract that keeps the deeds: contracts/akte.
#[contractclient(name = "DeedsClient")]
pub trait Deeds {
    fn mint(env: Env, to: Address, token_id: u32, name: u32);
    fn balance(env: Env, owner: Address) -> u32;
    fn has_deed(env: Env, token_id: u32) -> bool;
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
    Garage(Address),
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

    pub fn set_referee(env: Env, referee: BytesN<32>) {
        admin(&env).require_auth();
        env.storage().instance().set(&Key::Referee, &referee);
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
        Joined { player, coins: START }.publish(&env);
        Ok(START)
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
        if garage & (1 << part) != 0 {
            return Err(Error::HaveIt);
        }
        let fee = charge(&env, &player, &mut own, price)?;
        let key = Key::Garage(player.clone());
        env.storage().persistent().set(&key, &(garage | (1 << part)));
        extend(&env, &key);
        extend(&env, &Key::Parts);
        Fitted { part, owner: player.clone(), price, fee }.publish(&env);
        Ok(own.coins)
    }

    // ---- Reading ----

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
    /// One bit for each part this player bought.
    pub fn parts_of(env: Env, player: Address) -> u32 {
        env.storage().persistent().get(&Key::Garage(player)).unwrap_or(0)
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
fn charge(env: &Env, player: &Address, own: &mut Player, price: i128) -> Result<i128, Error> {
    if own.coins < price {
        return Err(Error::TooPoor);
    }
    own.coins -= price;
    keep(env, player, own);
    let kas = kas::address(env);
    let fee = kas::fee_of(price);
    let mut till = Griya::player(env.clone(), kas.clone()).unwrap_or(FRESH);
    till.coins += fee;
    keep(env, &kas, &till);
    Ok(fee)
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
