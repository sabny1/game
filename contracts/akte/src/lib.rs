#![no_std]
//! Akte: the deed of a house in town, as an NFT in its owner's wallet.
//!
//! The number of a token is the number of its house, so a house has one deed at most.
//! Only the office, which is the Griya contract, makes them out. After that a deed
//! belongs to its owner, who may give it to somebody else.
//!
//! Follows SEP-50 (Non-Fungible Tokens, version 0.2.0). Description and picture are
//! made here on the spot: nothing to host, nothing to lose.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Bytes, Env, Map, String,
};

/// Houses for one owner, so that there are some left for the others.
pub const MAX_HOMES: u32 = 3;
pub const MAX_TITLE: u32 = 40;
/// The name of an owner who has not said it yet.
pub const NO_NAME: u32 = u32::MAX;

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 601, apart from the errors of our other contracts.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NoDeed = 601,
    Taken = 602,
    TooManyHomes = 603,
    NotYours = 604,
    NotAllowed = 605,
    BadPlan = 606,
    BadDate = 607,
}

/// What stands on the deed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plan {
    /// Street and number in the game. Letters, digits, spaces and full stops.
    pub title: String,
    /// Square metres of ground, and of all floors together.
    pub land: u32,
    pub built: u32,
    pub floors: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deed {
    pub owner: Address,
    /// The owner's name in town. A number, so that nobody can write something rude on a wall.
    pub name: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Approval {
    pub approved: Address,
    pub until: u32,
}

#[contracttype]
enum Key {
    Admin,
    Office,
    Deeds,
    Plan(u32),
    Approval(u32),
    Operator(Address, Address),
}

#[contractevent(data_format = "single-value")]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub token_id: u32,
}
#[contractevent(data_format = "single-value")]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub token_id: u32,
}
#[contractevent]
pub struct Approve {
    #[topic]
    pub owner: Address,
    #[topic]
    pub token_id: u32,
    pub approved: Address,
    pub live_until_ledger: u32,
}
#[contractevent]
pub struct ApproveForAll {
    #[topic]
    pub owner: Address,
    pub operator: Address,
    pub live_until_ledger: u32,
}

#[contract]
pub struct Akte;

#[contractimpl]
impl Akte {
    /// `admin` draws the plans, `office` sells the houses.
    pub fn __constructor(env: Env, admin: Address, office: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Office, &office);
    }

    pub fn set_plans(env: Env, plans: Map<u32, Plan>) -> Result<(), Error> {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        for (house, plan) in plans.iter() {
            if !plain(&plan.title) {
                return Err(Error::BadPlan);
            }
            keep(&env, &Key::Plan(house), &plan);
        }
        Ok(())
    }

    /// Makes out the deed of a house that has none yet.
    pub fn mint(env: Env, to: Address, token_id: u32, name: u32) -> Result<(), Error> {
        let office: Address = env.storage().instance().get(&Key::Office).unwrap();
        office.require_auth();
        let mut deeds = Self::deeds(env.clone());
        if deeds.contains_key(token_id) {
            return Err(Error::Taken);
        }
        if homes(&deeds, &to) >= MAX_HOMES {
            return Err(Error::TooManyHomes);
        }
        deeds.set(token_id, Deed { owner: to.clone(), name });
        keep(&env, &Key::Deeds, &deeds);
        Mint { to, token_id }.publish(&env);
        Ok(())
    }

    /// The name on the plate. A deed that changed hands has none until its new owner says it.
    pub fn set_name(env: Env, token_id: u32, name: u32) {
        let mut deeds = Self::deeds(env.clone());
        let Deed { owner, .. } = deed(&env, &deeds, token_id);
        owner.require_auth();
        deeds.set(token_id, Deed { owner, name });
        keep(&env, &Key::Deeds, &deeds);
    }

    /// Every house that has an owner.
    pub fn deeds(env: Env) -> Map<u32, Deed> {
        env.storage().persistent().get(&Key::Deeds).unwrap_or(Map::new(&env))
    }
    pub fn has_deed(env: Env, token_id: u32) -> bool {
        Self::deeds(env).contains_key(token_id)
    }
    pub fn plan(env: Env, token_id: u32) -> Option<Plan> {
        env.storage().persistent().get(&Key::Plan(token_id))
    }

    // ---- SEP-50 ----

    pub fn balance(env: Env, owner: Address) -> u32 {
        homes(&Self::deeds(env), &owner)
    }
    pub fn owner_of(env: Env, token_id: u32) -> Address {
        deed(&env, &Self::deeds(env.clone()), token_id).owner
    }
    pub fn transfer(env: Env, from: Address, to: Address, token_id: u32) {
        from.require_auth();
        move_deed(&env, from, to, token_id);
    }
    pub fn transfer_from(env: Env, spender: Address, from: Address, to: Address, token_id: u32) {
        spender.require_auth();
        let allowed = spender == from
            || Self::get_approved(env.clone(), token_id) == Some(spender.clone())
            || Self::is_approved_for_all(env.clone(), from.clone(), spender);
        if !allowed {
            panic_with_error!(&env, Error::NotAllowed);
        }
        move_deed(&env, from, to, token_id);
    }
    pub fn approve(env: Env, approver: Address, approved: Address, token_id: u32, live_until_ledger: u32) {
        approver.require_auth();
        let owner = Self::owner_of(env.clone(), token_id);
        if approver != owner && !Self::is_approved_for_all(env.clone(), owner.clone(), approver) {
            panic_with_error!(&env, Error::NotAllowed);
        }
        let key = Key::Approval(token_id);
        // Approving oneself takes an approval back.
        if approved == owner {
            env.storage().temporary().remove(&key);
        } else {
            lend(&env, &key, &Approval { approved: approved.clone(), until: live_until_ledger }, live_until_ledger);
        }
        Approve { owner, token_id, approved, live_until_ledger }.publish(&env);
    }
    pub fn approve_for_all(env: Env, owner: Address, operator: Address, live_until_ledger: u32) {
        owner.require_auth();
        let key = Key::Operator(owner.clone(), operator.clone());
        if live_until_ledger == 0 {
            env.storage().temporary().remove(&key);
        } else {
            lend(&env, &key, &live_until_ledger, live_until_ledger);
        }
        ApproveForAll { owner, operator, live_until_ledger }.publish(&env);
    }
    pub fn get_approved(env: Env, token_id: u32) -> Option<Address> {
        Self::owner_of(env.clone(), token_id);
        let known: Option<Approval> = env.storage().temporary().get(&Key::Approval(token_id));
        known.filter(|a| a.until >= env.ledger().sequence()).map(|a| a.approved)
    }
    pub fn is_approved_for_all(env: Env, owner: Address, operator: Address) -> bool {
        let until: Option<u32> = env.storage().temporary().get(&Key::Operator(owner, operator));
        until.is_some_and(|until| until >= env.ledger().sequence())
    }
    pub fn name(env: Env) -> String {
        String::from_str(&env, "Ngalamverse Deed")
    }
    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "AKTE")
    }
    pub fn token_uri(env: Env, token_id: u32) -> String {
        Self::owner_of(env.clone(), token_id);
        let plan = Self::plan(env.clone(), token_id).unwrap_or(Plan {
            title: String::from_str(&env, "House"),
            land: 0,
            built: 0,
            floors: 1,
        });
        data_uri(&env, "application/json", &describe(&env, token_id, &plan)).to_string()
    }
}

fn keep<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}
/// Something that ends by itself.
fn lend<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V, until: u32) {
    let now = env.ledger().sequence();
    if until < now || until > env.ledger().max_live_until_ledger() {
        panic_with_error!(env, Error::BadDate);
    }
    env.storage().temporary().set(key, value);
    env.storage().temporary().extend_ttl(key, until - now, until - now);
}
fn homes(deeds: &Map<u32, Deed>, owner: &Address) -> u32 {
    deeds.values().iter().filter(|deed| deed.owner == *owner).count() as u32
}
fn deed(env: &Env, deeds: &Map<u32, Deed>, token_id: u32) -> Deed {
    deeds.get(token_id).unwrap_or_else(|| panic_with_error!(env, Error::NoDeed))
}
fn move_deed(env: &Env, from: Address, to: Address, token_id: u32) {
    let mut deeds = Akte::deeds(env.clone());
    if deed(env, &deeds, token_id).owner != from {
        panic_with_error!(env, Error::NotYours);
    }
    if from != to {
        if homes(&deeds, &to) >= MAX_HOMES {
            panic_with_error!(env, Error::TooManyHomes);
        }
        deeds.set(token_id, Deed { owner: to.clone(), name: NO_NAME });
        keep(env, &Key::Deeds, &deeds);
    }
    env.storage().temporary().remove(&Key::Approval(token_id));
    Transfer { from, to, token_id }.publish(env);
}

// ---- Words and picture ----

fn bytes_of(text: &String) -> Bytes {
    Bytes::from(text.clone())
}
/// Safe to stand in JSON and in a picture as it is.
fn plain(text: &String) -> bool {
    (1..=MAX_TITLE).contains(&text.len())
        && bytes_of(text).iter().all(|c| c.is_ascii_alphanumeric() || c == b' ' || c == b'.')
}
fn add(to: &mut Bytes, text: &str) {
    to.extend_from_slice(text.as_bytes());
}
fn add_number(to: &mut Bytes, number: u32) {
    let mut digits = [0u8; 10];
    let (mut at, mut left) = (digits.len(), number);
    loop {
        at -= 1;
        digits[at] = b'0' + (left % 10) as u8;
        left /= 10;
        if left == 0 {
            break;
        }
    }
    to.extend_from_slice(&digits[at..]);
}

fn data_uri(env: &Env, mime: &str, content: &Bytes) -> Bytes {
    let mut uri = Bytes::new(env);
    add(&mut uri, "data:");
    add(&mut uri, mime);
    add(&mut uri, ";base64,");
    const LETTERS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    // In pieces of 192 bytes: whole groups of three, and few trips to the host.
    let mut at = 0;
    while at < content.len() {
        let end = (at + 192).min(content.len());
        let mut piece = [0u8; 192];
        let size = (end - at) as usize;
        content.slice(at..end).copy_into_slice(&mut piece[..size]);
        let mut out = [b'='; 256];
        let groups = size.div_ceil(3);
        for g in 0..groups {
            let [a, b, c] = [piece[g * 3], piece[g * 3 + 1], piece[g * 3 + 2]].map(u32::from);
            let bits = a << 16 | b << 8 | c;
            // The last group may be short; the rest of it stays "=".
            for k in 0..(size - g * 3).min(3) + 1 {
                out[g * 4 + k] = LETTERS[(bits >> (18 - 6 * k) & 63) as usize];
            }
        }
        uri.extend_from_slice(&out[..groups * 4]);
        at = end;
    }
    uri
}

/// The metadata as SEP-50 lays it out.
fn describe(env: &Env, token_id: u32, plan: &Plan) -> Bytes {
    let mut json = Bytes::new(env);
    add(&mut json, "{\"name\":\"");
    json.append(&bytes_of(&plan.title));
    add(&mut json, "\",\"description\":\"The deed of a house in the game Ngalamverse. A house in a game, not real property.\",\"image\":\"");
    json.append(&data_uri(env, "image/svg+xml", &draw(env, plan)));
    add(&mut json, "\",\"attributes\":[");
    for (i, (what, value)) in [("House", token_id), ("Land m2", plan.land), ("Built m2", plan.built), ("Floors", plan.floors)].into_iter().enumerate() {
        add(&mut json, if i == 0 { "{\"trait_type\":\"" } else { ",{\"trait_type\":\"" });
        add(&mut json, what);
        add(&mut json, "\",\"value\":");
        add_number(&mut json, value);
        add(&mut json, "}");
    }
    add(&mut json, "]}");
    json
}

/// A sheet of paper with the house from the front, as many floors as it has.
fn draw(env: &Env, plan: &Plan) -> Bytes {
    let floors = plan.floors.clamp(1, 4);
    let top = 236 - floors * 38;
    let mut svg = Bytes::new(env);
    add(&mut svg, "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 400\"><path fill=\"#f6f1e3\" d=\"M0 0h300v400H0z\"/><path fill=\"none\" stroke=\"#8a6a3a\" stroke-width=\"3\" d=\"M12 12h276v376H12z\"/><path fill=\"#5f7f4a\" d=\"M30 236h240v14H30z\"/><path fill=\"#e9e2d0\" stroke=\"#6b5b45\" stroke-width=\"2\" d=\"M75 236V");
    add_number(&mut svg, top);
    add(&mut svg, "h150V236z\"/><path fill=\"#a9482f\" d=\"M58 ");
    add_number(&mut svg, top);
    add(&mut svg, "l42-34h100l42 34z\"/>");
    for floor in 0..floors {
        for window in 0..3u32 {
            // The door stands in the middle, downstairs.
            if floor == 0 && window == 1 {
                continue;
            }
            add(&mut svg, "<path fill=\"#3d5a66\" d=\"M");
            add_number(&mut svg, 88 + window * 50);
            add(&mut svg, " ");
            add_number(&mut svg, 208 - floor * 38);
            add(&mut svg, "h24v18h-24z\"/>");
        }
    }
    add(&mut svg, "<path fill=\"#6b3d22\" d=\"M139 204h22v32h-22z\"/><g font-family=\"serif\" text-anchor=\"middle\" fill=\"#3a2f22\"><text x=\"150\" y=\"52\" font-size=\"22\">AKTE RUMAH</text><text x=\"150\" y=\"292\" font-size=\"19\">");
    svg.append(&bytes_of(&plan.title));
    add(&mut svg, "</text><text x=\"150\" y=\"322\" font-size=\"15\">Land ");
    add_number(&mut svg, plan.land);
    add(&mut svg, " m2, built ");
    add_number(&mut svg, plan.built);
    add(&mut svg, " m2</text><text x=\"150\" y=\"364\" font-size=\"13\">Ngalamverse</text></g></svg>");
    svg
}

#[cfg(test)]
mod test;
