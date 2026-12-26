// Plays the seller of the city's clothes shop: packs new orders and marks them sent.
//
//   npm run seller
//
// Nothing is really sent. The tracking note says so, and only the buyer's own
// confirmation pays the shop, since no order here ever gets as old as two weeks.
import { describeError } from "../src/chain/calls.ts";
import { formatUsdc } from "../src/chain/money.ts";
import { txUrl } from "../src/chain/network.ts";
import { PARCEL } from "../src/chain/toko.ts";
import { loadToko, localKey, sleep } from "./lib.mjs";

const POLL_MS = 5_000;
const PACK_SECONDS = 20;
const NOTE = "DEMO, no real parcel";

const { deployment, toko } = loadToko();
const seller = localKey("toko-seller");
const { shopId } = deployment;
const shop = await toko.getShop(shopId);
if (shop.owner !== seller.publicKey()) {
  console.error(`Shop ${shopId} belongs to someone else. Open your own on the /seller page, or run npm run deploy:toko.`);
  process.exit(1);
}

console.log(`${shop.name} is staffed. Press Ctrl+C to stop.`);
const packedAt = new Map();

async function serve(order) {
  const label = `#${order.number} (${formatUsdc(order.total)} USDC)`;
  const now = Date.now();
  if (now / 1000 > Number(order.deadline)) return; // The buyer can take a refund.
  if (order.status === PARCEL.Placed) {
    const { hash } = await toko.pack(seller, shopId, order.number);
    packedAt.set(order.number, now);
    console.log(`${label} packed ${txUrl(hash)}`);
  } else if (order.status === PARCEL.Packed && now - (packedAt.get(order.number) ?? 0) > PACK_SECONDS * 1000) {
    const { hash } = await toko.ship(seller, shopId, order.number, NOTE);
    console.log(`${label} marked as sent ${txUrl(hash)}`);
  }
}

for (;;) {
  try {
    // One at a time: every transaction uses the seller's next sequence number.
    for (const order of (await toko.recentOrders(shopId)).reverse()) await serve(order);
  } catch (error) {
    console.error("Retrying:", describeError(error));
  }
  await sleep(POLL_MS);
}
