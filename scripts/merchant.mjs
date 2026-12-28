// Staffs the city's coffee shop: accepts new orders and marks them ready.
//
//   npm run merchant
//
// It never completes an order. Only the buyer's pickup code or confirmation
// releases the payment. Orders it does not reach in time stay refundable.
import { describeError } from "../src/chain/calls.ts";
import { coffeeDesk, serve } from "../src/shop/counter.ts";
import { loadKedai, localKey, sleep } from "./lib.mjs";

const POLL_MS = 4_000;

const { deployment, kedai } = loadKedai();
const merchant = localKey("merchant");
const shopId = deployment.shopId;
const shop = await kedai.getShop(shopId);
if (shop.owner !== merchant.publicKey()) {
  console.error(
    `Shop ${shopId} belongs to someone else, so this computer cannot staff it.\n` +
      "Open your own shop on the /merchant page, or run npm run deploy:testnet.",
  );
  process.exit(1);
}

console.log(`${shop.name} is staffed. Press Ctrl+C to stop.`);
const desk = coffeeDesk(kedai, shopId, merchant);
const begun = new Map();

for (;;) {
  try {
    await serve(desk, begun, console.log);
  } catch (error) {
    console.error("Retrying:", describeError(error));
  }
  await sleep(POLL_MS);
}
