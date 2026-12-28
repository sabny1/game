// Plays the seller of the city's clothes shop: packs new orders and marks them sent.
//
//   npm run seller
//
// Nothing is really sent. The tracking note says so, and only the buyer's own
// confirmation pays the shop, since no order here ever gets as old as two weeks.
import { describeError } from "../src/chain/calls.ts";
import { clothesDesk, serve } from "../src/shop/counter.ts";
import { loadToko, localKey, sleep } from "./lib.mjs";

const POLL_MS = 5_000;

const { deployment, toko } = loadToko();
const seller = localKey("toko-seller");
const { shopId } = deployment;
const shop = await toko.getShop(shopId);
if (shop.owner !== seller.publicKey()) {
  console.error(`Shop ${shopId} belongs to someone else. Open your own on the /seller page, or run npm run deploy:toko.`);
  process.exit(1);
}

console.log(`${shop.name} is staffed. Press Ctrl+C to stop.`);
const desk = clothesDesk(toko, shopId, seller);
const begun = new Map();

for (;;) {
  try {
    await serve(desk, begun, console.log);
  } catch (error) {
    console.error("Retrying:", describeError(error));
  }
  await sleep(POLL_MS);
}
