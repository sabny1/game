// Helpers shared by the testnet scripts.
import { Keypair } from "@stellar/stellar-sdk";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createKedai } from "../src/chain/kedai.ts";
import { createLemari } from "../src/chain/lemari.ts";
import { createSealKeys, publicPoint } from "../src/chain/slip.ts";
import { createToko } from "../src/chain/toko.ts";

export { SHOP_NAME, SHOP_RACKS as DEMO_RACKS } from "../src/shop/samples.ts";

export const DEPLOYMENT_FILE = "src/config/deployment.json";
export const SPEC_FILE = "src/config/kedai-spec.json";

export const USDC_UNIT = 10_000_000n;

export const DEMO_MENU = [
  { name: "Kopi Susu Gula Aren", price: 25_000_000n, stock: 40 },
  { name: "Americano", price: 20_000_000n, stock: 40 },
  { name: "Cappuccino", price: 30_000_000n, stock: 25 },
  { name: "Matcha Latte", price: 35_000_000n, stock: 12 },
];

export const TOKO_FILE = "src/config/toko.json";
export const TOKO_SPEC_FILE = "src/config/toko-spec.json";

export const LEMARI_FILE = "src/config/lemari.json";
export const LEMARI_SPEC_FILE = "src/config/lemari-spec.json";

export const MEMORI_FILE = "src/config/memori.json";
export const MEMORI_SPEC_FILE = "src/config/memori-spec.json";

export const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
/** `npm run judge` sets KEEP_PROOF, so that a check leaves no changed files behind. */
export const writeJson = (path, value) =>
  process.env.KEEP_PROOF || writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/**
 * Loads a testnet key from .secrets/, creating it on first use. The folder is
 * git-ignored and the key is never printed.
 */
export function localKey(name) {
  const path = `.secrets/${name}.json`;
  if (existsSync(path)) return Keypair.fromSecret(readJson(path).testnetSecret);
  const key = Keypair.random();
  mkdirSync(".secrets", { recursive: true });
  writeFileSync(path, JSON.stringify({ testnetSecret: key.secret() }), { mode: 0o600 });
  return key;
}

export function loadKedai() {
  const deployment = readJson(DEPLOYMENT_FILE);
  return { deployment, kedai: createKedai(deployment.contractId, readJson(SPEC_FILE)) };
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function loadToko() {
  const deployment = readJson(TOKO_FILE);
  return { deployment, toko: createToko(deployment.contractId, readJson(TOKO_SPEC_FILE)) };
}

export function loadLemari() {
  const deployment = readJson(LEMARI_FILE);
  return { deployment, lemari: createLemari(deployment.contractId, readJson(LEMARI_SPEC_FILE)) };
}

/** The key that opens address slips sent to the demo shop. Kept like the keys above, never printed. */
export async function sealKeys(name) {
  const path = `.secrets/${name}.json`;
  if (!existsSync(path)) {
    const fresh = await createSealKeys(true);
    mkdirSync(".secrets", { recursive: true });
    writeFileSync(path, JSON.stringify(await crypto.subtle.exportKey("jwk", fresh.privateKey)), { mode: 0o600 });
  }
  const { d, ...open } = readJson(path);
  const load = (key, uses) => crypto.subtle.importKey("jwk", { ...key, key_ops: uses }, { name: "ECDH", namedCurve: "P-256" }, uses.length === 0, uses);
  const [privateKey, publicKey] = await Promise.all([load({ d, ...open }, ["deriveBits"]), load(open, [])]);
  return { privateKey, publicPoint: await publicPoint(publicKey) };
}
