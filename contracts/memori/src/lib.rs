#![no_std]
//! Memori: what the game remembers about a player, as an NFT in their own wallet.
//!
//! One wallet holds at most one memory. Only its owner can write it, it cannot be
//! given away or sold, and everything in it is public, so nothing personal belongs
//! here: no names, no addresses. Signing in anywhere is enough to get it back.
//!
//! What it says is the player's own word. It is a saved game, not proof of a purchase.
//!
//! The read side follows SEP-50 (Non-Fungible Tokens, version 0.2.0), so wallets can
//! show it. The transfer side exists because SEP-50 asks for it, and always refuses.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Bytes, Env, String, Vec,
};

pub const MAX_CLOTHES: u32 = 24;
/// One top and one pair of trousers.
pub const MAX_WORN: u32 = 2;
pub const MAX_SIZE_NAME: u32 = 12;
/// Centimetres. Far beyond any person.
pub const MAX_CM: u32 = 400;

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 90 * DAY_LEDGERS;

/// Numbered from 301, apart from the errors of the two shops, which surface
/// through the same app.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NoMemory = 301,
    BadMemory = 302,
    /// A memory stays with whoever lived it.
    Bound = 303,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Character {
    Man = 0,
    Woman = 1,
}

/// The same kinds as in the clothes shop.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Kind {
    Tee = 0,
    Shirt = 1,
    Sweater = 2,
    Trousers = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Garment {
    pub kind: Kind,
    /// 0xRRGGBB
    pub rgb: u32,
    pub size: String,
    /// All the way around the cloth and from top to hem, in centimetres.
    pub around: u32,
    pub length: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Memory {
    pub character: Character,
    pub clothes: Vec<Garment>,
    /// Which of `clothes` they have on.
    pub worn: Vec<u32>,
    /// One bit for each place in the city. The game knows which is which.
    pub places: u32,
    /// One bit for each finished mission, the same way.
    pub missions: u32,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Count,
    /// Token by owner, and the other way around.
    Token(Address),
    Owner(u32),
    Memory(u32),
}

#[contractevent(data_format = "single-value")]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub token_id: u32,
}

#[contractevent(data_format = "single-value")]
pub struct Metadata {
    pub token_id: u32,
}

#[contractevent(data_format = "single-value")]
pub struct Burn {
    #[topic]
    pub from: Address,
    pub token_id: u32,
}

#[contract]
pub struct Memori;

#[contractimpl]
impl Memori {
    /// Writes the whole memory, over the last one if there was any. Returns the token.
    pub fn save(env: Env, owner: Address, memory: Memory) -> Result<u32, Error> {
        owner.require_auth();
        check(&memory)?;
        let known: Option<u32> = env.storage().persistent().get(&Key::Token(owner.clone()));
        let token_id = known.unwrap_or_else(|| {
            let next = env.storage().instance().get(&Key::Count).unwrap_or(0u32) + 1;
            env.storage().instance().set(&Key::Count, &next);
            next
        });
        keep(&env, &Key::Token(owner.clone()), &token_id);
        keep(&env, &Key::Owner(token_id), &owner);
        keep(&env, &Key::Memory(token_id), &memory);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        if known.is_none() {
            Mint { to: owner, token_id }.publish(&env);
        } else {
            Metadata { token_id }.publish(&env);
        }
        Ok(token_id)
    }

    /// Erases the memory and the token with it.
    pub fn forget(env: Env, owner: Address) -> Result<(), Error> {
        owner.require_auth();
        let token_id = Self::token_of(env.clone(), owner.clone()).ok_or(Error::NoMemory)?;
        for key in [Key::Token(owner.clone()), Key::Owner(token_id), Key::Memory(token_id)] {
            env.storage().persistent().remove(&key);
        }
        Burn { from: owner, token_id }.publish(&env);
        Ok(())
    }

    /// What the game asks when someone signs in. Nothing for a wallet without a memory.
    pub fn memory_of(env: Env, owner: Address) -> Option<Memory> {
        let token_id = Self::token_of(env.clone(), owner)?;
        env.storage().persistent().get(&Key::Memory(token_id))
    }

    pub fn token_of(env: Env, owner: Address) -> Option<u32> {
        env.storage().persistent().get(&Key::Token(owner))
    }

    // ---- SEP-50: reading ----

    pub fn balance(env: Env, owner: Address) -> u32 {
        Self::token_of(env, owner).is_some() as u32
    }

    pub fn owner_of(env: Env, token_id: u32) -> Address {
        env.storage()
            .persistent()
            .get(&Key::Owner(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoMemory))
    }

    pub fn name(env: Env) -> String {
        String::from_str(&env, "Mampir Memory")
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "MEMORI")
    }

    /// The description and the picture, made here on the spot: nothing to host, nothing to lose.
    pub fn token_uri(env: Env, token_id: u32) -> String {
        let memory: Memory = env
            .storage()
            .persistent()
            .get(&Key::Memory(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoMemory));
        data_uri(&env, "application/json", &describe(&env, token_id, &memory)).to_string()
    }

    pub fn get_approved(env: Env, token_id: u32) -> Option<Address> {
        Self::owner_of(env, token_id);
        None
    }

    pub fn is_approved_for_all(_env: Env, _owner: Address, _operator: Address) -> bool {
        false
    }

    // ---- SEP-50: giving away, which a memory does not do ----

    pub fn transfer(env: Env, _from: Address, _to: Address, _token_id: u32) {
        panic_with_error!(&env, Error::Bound)
    }

    pub fn transfer_from(env: Env, _spender: Address, _from: Address, _to: Address, _token_id: u32) {
        panic_with_error!(&env, Error::Bound)
    }

    pub fn approve(env: Env, _approver: Address, _approved: Address, _token_id: u32, _live_until_ledger: u32) {
        panic_with_error!(&env, Error::Bound)
    }

    pub fn approve_for_all(env: Env, _owner: Address, _operator: Address, _live_until_ledger: u32) {
        panic_with_error!(&env, Error::Bound)
    }
}

fn keep<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
}

fn check(memory: &Memory) -> Result<(), Error> {
    let Memory { clothes, worn, .. } = memory;
    let mut good = clothes.len() <= MAX_CLOTHES && worn.len() <= MAX_WORN;
    for garment in clothes.iter() {
        good &= garment.rgb <= 0xff_ffff
            && (1..=MAX_SIZE_NAME).contains(&garment.size.len())
            && (1..=MAX_CM).contains(&garment.around)
            && (1..=MAX_CM).contains(&garment.length);
    }
    let (mut tops, mut bottoms) = (0, 0);
    for index in worn.iter() {
        match clothes.get(index) {
            Some(Garment { kind: Kind::Trousers, .. }) => bottoms += 1,
            Some(_) => tops += 1,
            None => good = false,
        }
    }
    if good && tops <= 1 && bottoms <= 1 {
        Ok(())
    } else {
        Err(Error::BadMemory)
    }
}

// ---- Words and picture ----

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

fn add_colour(to: &mut Bytes, rgb: u32) {
    to.push_back(b'#');
    for shift in [20, 16, 12, 8, 4, 0] {
        to.push_back(b"0123456789abcdef"[(rgb >> shift & 15) as usize]);
    }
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
fn describe(env: &Env, token_id: u32, memory: &Memory) -> Bytes {
    let mut json = Bytes::new(env);
    add(&mut json, "{\"name\":\"Mampir Memory #");
    add_number(&mut json, token_id);
    add(&mut json, "\",\"description\":\"A saved game of Mampir in Malang. It stays with its owner and cannot be traded.\",\"image\":\"");
    json.append(&data_uri(env, "image/svg+xml", &draw(env, memory)));
    add(&mut json, "\",\"attributes\":[{\"trait_type\":\"Character\",\"value\":\"");
    add(&mut json, match memory.character {
        Character::Man => "Rangga",
        Character::Woman => "Nadia",
    });
    add(&mut json, "\"},{\"trait_type\":\"Clothes\",\"value\":");
    add_number(&mut json, memory.clothes.len());
    add(&mut json, "},{\"trait_type\":\"Places visited\",\"value\":");
    add_number(&mut json, memory.places.count_ones());
    add(&mut json, "},{\"trait_type\":\"Missions finished\",\"value\":");
    add_number(&mut json, memory.missions.count_ones());
    add(&mut json, "}]}");
    json
}

/// An evening sky, what they have on, and a lit lamp for every place they have been.
fn draw(env: &Env, memory: &Memory) -> Bytes {
    // What they came in, unless they wear something of the shop's.
    let (mut top, mut bottom) = match memory.character {
        Character::Man => (0x34363c, 0x4d6284),
        Character::Woman => (0xa8423a, 0x9aa1ab),
    };
    for garment in memory.worn.iter().filter_map(|index| memory.clothes.get(index)) {
        match garment.kind {
            Kind::Trousers => bottom = garment.rgb,
            _ => top = garment.rgb,
        }
    }
    let mut svg = Bytes::new(env);
    add(&mut svg, "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 400\"><linearGradient id=\"s\" x2=\"0\" y2=\"1\"><stop stop-color=\"#3b3560\"/><stop offset=\".62\" stop-color=\"#b5637a\"/><stop offset=\"1\" stop-color=\"#eea37c\"/></linearGradient><path fill=\"url(#s)\" d=\"M0 0h300v400H0z\"/><path stroke=\"#fbfaf6\" stroke-opacity=\".5\" stroke-width=\"3\" stroke-linejoin=\"round\" fill=\"");
    add_colour(&mut svg, bottom);
    add(&mut svg, "\" d=\"M104 205h92l10 155h-44l-12-105-12 105H94z\"/><path stroke=\"#fbfaf6\" stroke-opacity=\".5\" stroke-width=\"3\" stroke-linejoin=\"round\" fill=\"");
    add_colour(&mut svg, top);
    add(&mut svg, "\" d=\"M122 78q28 20 56 0l40 18 26 66-34 14-10-24v66H100v-66l-10 24-34-14 26-66z\"/>");
    for lamp in 0..memory.places.count_ones() {
        add(&mut svg, "<circle r=\"6\" cy=\"");
        add_number(&mut svg, 28 + lamp / 12 * 20);
        add(&mut svg, "\" cx=\"");
        add_number(&mut svg, 30 + lamp % 12 * 21);
        add(&mut svg, "\" fill=\"#ffd27a\"/>");
    }
    add(&mut svg, "</svg>");
    svg
}

#[cfg(test)]
mod test;
