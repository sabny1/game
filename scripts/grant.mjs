// Sends the deed of the villa and the paper of every vehicle, all of them NFTs, to one wallet:
// that of the game's owner. What they have already is left out. Takes a public address, never a key.
//
//   node scripts/grant.mjs G...
import { StrKey } from "@stellar/stellar-sdk";
import { txUrl } from "../src/chain/network.ts";
import { akte, bpkb, griya } from "../src/config/griya.ts";
import { SALE } from "../src/game/fleet.ts";
import { VILLA } from "../src/online/homes.ts";
import { NO_NAME } from "../src/chain/akte.ts";
import { localKey } from "./lib.mjs";

const [address] = process.argv.slice(2);
if (!StrKey.isValidEd25519PublicKey(address ?? "")) throw new Error("Give the public address of a wallet, starting with G.");
const office = localKey("griya-office");
if (!(await akte.deeds()).has(VILLA)) console.log("The villa", txUrl((await griya.grantHouse(office, address, VILLA, NO_NAME)).hash));
const has = new Set((await bpkb.vehicles(address)).values());
const missing = SALE.map(({ part }) => part).filter((part) => !has.has(part));
// A few at a time: one transaction may only touch so much.
for (let i = 0; i < missing.length; i += 6) console.log(`${Math.min(i + 6, missing.length)} of ${missing.length}`, txUrl((await griya.grantVehicles(office, address, missing.slice(i, i + 6))).hash));
const houses = [...(await akte.deeds())].filter(([, { owner }]) => owner === address).map(([id]) => id);
console.log("Houses", houses.join(", "), "| vehicles", (await bpkb.vehicles(address)).size, "of", SALE.length);
process.exit(0);
