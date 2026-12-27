// Says in the Griya contract who works on the game: houses are free for them, and in the game
// so are fuel and food. Takes a public address, never a key. Needs the office's own key.
//
//   node scripts/developer.mjs G...        on
//   node scripts/developer.mjs G... off    off again
import { StrKey } from "@stellar/stellar-sdk";
import { txUrl } from "../src/chain/network.ts";
import { griya } from "../src/config/griya.ts";
import { localKey } from "./lib.mjs";

const [address, off] = process.argv.slice(2);
if (!StrKey.isValidEd25519PublicKey(address ?? "")) throw new Error("Give the public address of a wallet, starting with G.");
const { hash } = await griya.setDeveloper(localKey("griya-office"), address, off !== "off");
console.log(txUrl(hash));
console.log(address, (await griya.isDeveloper(address)) ? "is a developer" : "is a player like everybody");
