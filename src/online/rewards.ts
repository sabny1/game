// What each finished mission pays, in whole coins, by its number in the saved game: MISSION_BITS
// in src/missions/engine.ts. The contract keeps the same list. Only one style of workshop can be
// chosen at a time, so those three pay a little less.
export const REWARDS: readonly number[] = [10, 15, 15, 15, 10, 25, 20, 20, 20, 25, 5, 5, 5, 5, 5, 5, 5, 5, 5];
/** For bringing a passenger of the town somewhere: RIDE in contracts/griya, at most ten a day. */
export const [RIDE_PAY, RIDES_A_DAY] = [4, 10];
export const RACE_PRIZE = { won: 20, lost: 5 } as const;
/** What the contract gives every new player, and how it counts. */
export const START_COINS = 200;
/** For whoever joined when it was 50: EXTRA in contracts/griya. */
export const EXTRA_COINS = 150;
export const COIN = 10_000_000n;
export const coins = (whole: number) => BigInt(whole) * COIN;
/** 1.5 coins stay 1.5, 20 coins are 20. */
export const coinText = (amount: bigint) => String(Number((amount * 100n) / COIN) / 100);
