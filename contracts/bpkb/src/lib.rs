#![no_std]
//! Bpkb: the ownership paper of a motorbike or a car in the game, as an NFT in its owner's wallet.
//!
//! Only the showroom, which is the Griya contract, makes them out: one for every vehicle sold.
//! After that a paper belongs to its owner. Who gives it to somebody else gives the vehicle away.
//!
//! Follows SEP-50 (Non-Fungible Tokens, version 0.2.0). Description and picture are made here on
//! the spot, as for the deeds of houses in contracts/akte.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Bytes, BytesN, Env, Map, String, Vec,
};

/// Papers for one owner: they are read together, so there cannot be any number of them.
pub const MAX_VEHICLES: u32 = 40;
pub const MAX_TITLE: u32 = 40;

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 651, apart from the errors of our other contracts.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NoPaper = 651,
    NoModel = 652,
    TooMany = 653,
    NotYours = 654,
    NotAllowed = 655,
    BadModel = 656,
    BadDate = 657,
}

/// What stands on the paper.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Model {
    /// Its name in the game. Letters, digits, spaces and full stops.
    pub title: String,
    pub car: bool,
    /// Horsepower, and kilometres an hour.
    pub power: u32,
    pub top: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Paper {
    pub owner: Address,
    /// The number of its model in the showroom.
    pub model: u32,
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
    /// Papers made out so far.
    Count,
    Model(u32),
    Paper(u32),
    Owned(Address),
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
pub struct Bpkb;

#[contractimpl]
impl Bpkb {
    /// `admin` describes the models, `office` sells them.
    pub fn __constructor(env: Env, admin: Address, office: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Office, &office);
    }
    pub fn upgrade(env: Env, wasm: BytesN<32>) {
        admin(&env).require_auth();
        env.deployer().update_current_contract(soroban_sdk::ContractExecutable::Wasm(wasm));
    }

    pub fn set_models(env: Env, models: Map<u32, Model>) -> Result<(), Error> {
        admin(&env).require_auth();
        for (number, model) in models.iter() {
            if !plain(&model.title) {
                return Err(Error::BadModel);
            }
            keep(&env, &Key::Model(number), &model);
        }
        Ok(())
    }

    /// Makes out the paper of a vehicle that was sold, and says its number.
    pub fn mint(env: Env, to: Address, model: u32) -> Result<u32, Error> {
        let office: Address = env.storage().instance().get(&Key::Office).unwrap();
        office.require_auth();
        if Self::model(env.clone(), model).is_none() {
            return Err(Error::NoModel);
        }
        let mut own = owned(&env, &to);
        if own.len() >= MAX_VEHICLES {
            return Err(Error::TooMany);
        }
        let token_id = env.storage().instance().get(&Key::Count).unwrap_or(0u32) + 1;
        env.storage().instance().set(&Key::Count, &token_id);
        own.push_back(token_id);
        keep(&env, &Key::Owned(to.clone()), &own);
        keep(&env, &Key::Paper(token_id), &Paper { owner: to.clone(), model });
        Mint { to, token_id }.publish(&env);
        Ok(token_id)
    }

    /// Every vehicle of somebody: the number of the paper, and the model.
    pub fn vehicles(env: Env, owner: Address) -> Map<u32, u32> {
        let mut all = Map::new(&env);
        for token_id in owned(&env, &owner).iter() {
            all.set(token_id, paper(&env, token_id).model);
        }
        all
    }
    /// One bit for each model that somebody has.
    pub fn models_of(env: Env, owner: Address) -> u64 {
        Self::vehicles(env, owner).values().iter().fold(0, |bits, model| if model < 64 { bits | 1 << model } else { bits })
    }
    pub fn model(env: Env, number: u32) -> Option<Model> {
        env.storage().persistent().get(&Key::Model(number))
    }

    // ---- SEP-50 ----

    pub fn balance(env: Env, owner: Address) -> u32 {
        owned(&env, &owner).len()
    }
    pub fn owner_of(env: Env, token_id: u32) -> Address {
        paper(&env, token_id).owner
    }
    pub fn transfer(env: Env, from: Address, to: Address, token_id: u32) {
        from.require_auth();
        hand_over(&env, from, to, token_id);
    }
    pub fn transfer_from(env: Env, spender: Address, from: Address, to: Address, token_id: u32) {
        spender.require_auth();
        let allowed = spender == from
            || Self::get_approved(env.clone(), token_id) == Some(spender.clone())
            || Self::is_approved_for_all(env.clone(), from.clone(), spender);
        if !allowed {
            panic_with_error!(&env, Error::NotAllowed);
        }
        hand_over(&env, from, to, token_id);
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
        String::from_str(&env, "Ngalamverse Vehicle")
    }
    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "BPKB")
    }
    pub fn token_uri(env: Env, token_id: u32) -> String {
        let model = Self::model(env.clone(), paper(&env, token_id).model).unwrap_or_else(|| panic_with_error!(&env, Error::NoModel));
        data_uri(&env, "application/json", &describe(&env, token_id, &model)).to_string()
    }
}

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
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
fn owned(env: &Env, owner: &Address) -> Vec<u32> {
    env.storage().persistent().get(&Key::Owned(owner.clone())).unwrap_or(Vec::new(env))
}
fn paper(env: &Env, token_id: u32) -> Paper {
    env.storage().persistent().get(&Key::Paper(token_id)).unwrap_or_else(|| panic_with_error!(env, Error::NoPaper))
}
fn hand_over(env: &Env, from: Address, to: Address, token_id: u32) {
    let Paper { owner, model } = paper(env, token_id);
    if owner != from {
        panic_with_error!(env, Error::NotYours);
    }
    if from != to {
        let (mut had, mut has) = (owned(env, &from), owned(env, &to));
        if has.len() >= MAX_VEHICLES {
            panic_with_error!(env, Error::TooMany);
        }
        if let Some(at) = had.first_index_of(token_id) {
            had.remove(at);
        }
        has.push_back(token_id);
        keep(env, &Key::Owned(from.clone()), &had);
        keep(env, &Key::Owned(to.clone()), &has);
        keep(env, &Key::Paper(token_id), &Paper { owner: to.clone(), model });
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
fn describe(env: &Env, token_id: u32, model: &Model) -> Bytes {
    let mut json = Bytes::new(env);
    add(&mut json, "{\"name\":\"");
    json.append(&bytes_of(&model.title));
    add(&mut json, "\",\"description\":\"The ownership paper of a ");
    add(&mut json, if model.car { "car" } else { "motorbike" });
    add(&mut json, " in the game Ngalamverse. A vehicle in a game, not a real one.\",\"image\":\"");
    json.append(&data_uri(env, "image/svg+xml", &draw(env, model)));
    add(&mut json, "\",\"attributes\":[");
    for (i, (what, value)) in [("Paper", token_id), ("Horsepower", model.power), ("Top speed km/h", model.top)].into_iter().enumerate() {
        add(&mut json, if i == 0 { "{\"trait_type\":\"" } else { ",{\"trait_type\":\"" });
        add(&mut json, what);
        add(&mut json, "\",\"value\":");
        add_number(&mut json, value);
        add(&mut json, "}");
    }
    add(&mut json, "]}");
    json
}

/// A sheet of blue paper with a car or a motorbike from the side.
fn draw(env: &Env, model: &Model) -> Bytes {
    let mut svg = Bytes::new(env);
    add(&mut svg, "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 400\"><path fill=\"#e4ecf1\" d=\"M0 0h300v400H0z\"/><path fill=\"none\" stroke=\"#24516b\" stroke-width=\"3\" d=\"M12 12h276v376H12z\"/><path fill=\"#8fa3ad\" d=\"M30 226h240v6H30z\"/>");
    add(&mut svg, if model.car {
        "<path fill=\"#b3130c\" d=\"M42 208c0-22 12-28 44-32 20-20 38-30 72-30 30 0 46 12 60 28 30 4 42 12 42 34z\"/><path fill=\"#22343d\" d=\"M104 176c14-14 28-20 50-20v20zm60-20c18 0 28 8 38 20h-38z\"/><g fill=\"#1a1d1f\"><circle cx=\"92\" cy=\"208\" r=\"20\"/><circle cx=\"212\" cy=\"208\" r=\"20\"/></g><g fill=\"#b9c2c7\"><circle cx=\"92\" cy=\"208\" r=\"10\"/><circle cx=\"212\" cy=\"208\" r=\"10\"/></g>"
    } else {
        "<g fill=\"none\" stroke=\"#1a1d1f\" stroke-width=\"9\"><circle cx=\"88\" cy=\"198\" r=\"26\"/><circle cx=\"216\" cy=\"198\" r=\"26\"/></g><path fill=\"none\" stroke=\"#4b5960\" stroke-width=\"7\" d=\"M216 198 186 122h-22M88 198l44-14\"/><path fill=\"#b3130c\" d=\"M74 150l54-2 16-14h40l10 24-26 34h-44l-18-28z\"/><path fill=\"#22343d\" d=\"M70 142h58l-6 12H78z\"/>"
    });
    add(&mut svg, "<g font-family=\"serif\" text-anchor=\"middle\" fill=\"#1d3440\"><text x=\"150\" y=\"52\" font-size=\"22\">BPKB</text><text x=\"150\" y=\"74\" font-size=\"13\">Vehicle ownership paper</text><text x=\"150\" y=\"288\" font-size=\"22\">");
    svg.append(&bytes_of(&model.title));
    add(&mut svg, "</text><text x=\"150\" y=\"318\" font-size=\"15\">");
    add_number(&mut svg, model.power);
    add(&mut svg, " hp, ");
    add_number(&mut svg, model.top);
    add(&mut svg, " km/h</text><text x=\"150\" y=\"364\" font-size=\"13\">Ngalamverse</text></g></svg>");
    svg
}

#[cfg(test)]
mod test;
