// Staffs the city's coffee shop: accepts new orders and marks them ready.
//
//   npm run merchant
//
// It never completes an order. Only the buyer's pickup code or confirmation
// releases the payment. Orders it does not reach in time stay refundable.
import { describeError } from "../src/chain/calls.ts";
import { STATUS } from "../src/chain/kedai.ts";
import { formatUsdc } from "../src/chain/money.ts";
import { txUrl } from "../src/chain/network.ts";
import { loadKedai, localKey, sleep } from "./lib.mjs";

const POLL_MS = 4_000;
const BREW_SECONDS = 15;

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
const acceptedAt = new Map();

async function serve(order) {
  const label = `#${order.number} (${formatUsdc(order.total)} USDC)`;
  const now = Date.now();
  if (now / 1000 > Number(order.deadline)) return; // The buyer can take a refund.
  if (order.status === STATUS.Placed) {
    const { hash } = await kedai.accept(merchant, shopId, order.number);
    acceptedAt.set(order.number, now);
    console.log(`${label} accepted ${txUrl(hash)}`);
  } else if (
    order.status === STATUS.Accepted &&
    now - (acceptedAt.get(order.number) ?? 0) > BREW_SECONDS * 1000
  ) {
    const { hash } = await kedai.ready(merchant, shopId, order.number);
    console.log(`${label} ready ${txUrl(hash)}`);
  }
}

for (;;) {
  try {
    // One at a time: every transaction uses the merchant's next sequence number.
    for (const order of (await kedai.recentOrders(shopId)).reverse()) await serve(order);
  } catch (error) {
    console.error("Retrying:", describeError(error));
  }
  await sleep(POLL_MS);
}
