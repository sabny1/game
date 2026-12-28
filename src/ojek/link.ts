// The only place where the taxi touches money: the play rupiah in the pocket, and OJIR from the
// Griya contract for each passenger brought home.
import { useAccount } from "../account/account.ts";
import { earn, spend, stock } from "../game/fuel.ts";
import { claimRide, usePurse } from "../online/purse.ts";
import { RIDE_PAY, RIDES_A_DAY } from "../online/rewards.ts";

export { RIDE_PAY, RIDES_A_DAY };

export const pocket = () => stock.cash;
export { earn, spend };
/** The contract pays only who has taken their first coins. */
export const canCollect = () => useAccount.getState().kind !== "guest" && usePurse.getState().purse !== null && !usePurse.getState().busy;
/** A wallet of their own would ask for a signature in the middle of the street. */
export const collectsAlone = () => useAccount.getState().kind === "google" && canCollect();
/** One ride, on Stellar testnet. True once it is paid. */
export const collectRide = claimRide;
