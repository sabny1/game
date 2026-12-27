#![no_std]
//! Kas: the project's share of every sale, the same for all of our contracts.
//!
//! One percent, taken from what the seller gets. The buyer pays the price on the tag,
//! and an order that is cancelled or refunded costs nobody anything.

use soroban_sdk::{symbol_short, token::TokenClient, Address, Env, Symbol};

/// Hundredths of a percent.
pub const FEE_BPS: i128 = 100;
const KAS: Symbol = symbol_short!("KAS");

/// Rounded down, so that nobody pays more than one percent.
pub const fn fee_of(total: i128) -> i128 {
    total * FEE_BPS / 10_000
}

/// Where the fees go. Call this from the constructor.
pub fn open(env: &Env, kas: &Address) {
    env.storage().instance().set(&KAS, kas);
}
pub fn address(env: &Env) -> Address {
    env.storage().instance().get(&KAS).unwrap()
}
/// Only whoever receives the fees now can send them elsewhere.
pub fn hand_over(env: &Env, to: &Address) {
    address(env).require_auth();
    open(env, to);
}

/// Pays the seller and the fee. If the kas cannot be paid, for example because its wallet
/// does not accept the token any more, the seller gets everything: a sale never waits for us.
pub fn pay(env: &Env, token: &TokenClient, from: &Address, seller: &Address, total: i128) {
    let mut fee = fee_of(total);
    if fee > 0 && !matches!(token.try_transfer(from, address(env), &fee), Ok(Ok(()))) {
        fee = 0;
    }
    token.transfer(from, seller, &(total - fee));
}
