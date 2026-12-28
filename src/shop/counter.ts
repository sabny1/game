// Who stands behind the counter of the two shops of the town: a script on a computer
// (scripts/merchant.mjs and scripts/seller.mjs) or a small server (server/src/shops.ts).
//
// It never completes an order. Only the buyer releases the payment, and what nobody
// reaches in time stays refundable.
import { describeError, type Receipt } from "../chain/calls.ts";
import { type Kedai, STATUS } from "../chain/kedai.ts";
import { formatUsdc } from "../chain/money.ts";
import { txUrl } from "../chain/network.ts";
import type { Payer } from "../chain/signer.ts";
import { PARCEL, type Toko } from "../chain/toko.ts";

interface Waiting {
  number: number;
  status: number;
  total: bigint;
  deadline: bigint;
}

/** Every order takes two steps, with a pause between them. */
export interface Desk {
  orders: () => Promise<Waiting[]>;
  first: { at: number; go: (number: number) => Promise<Receipt<unknown>>; done: string };
  second: { at: number; go: (number: number) => Promise<Receipt<unknown>>; done: string };
  pause: number;
}

/** Nothing is really sent, and the note on the parcel says so. */
const NOTE = "DEMO, no real parcel";

export const coffeeDesk = (kedai: Kedai, shop: number, owner: Payer): Desk => ({
  orders: () => kedai.recentOrders(shop),
  first: { at: STATUS.Placed, go: (number) => kedai.accept(owner, shop, number), done: "accepted" },
  second: { at: STATUS.Accepted, go: (number) => kedai.ready(owner, shop, number), done: "ready" },
  pause: 15_000,
});

export const clothesDesk = (toko: Toko, shop: number, owner: Payer): Desk => ({
  orders: () => toko.recentOrders(shop),
  first: { at: PARCEL.Placed, go: (number) => toko.pack(owner, shop, number), done: "packed" },
  second: { at: PARCEL.Packed, go: (number) => toko.ship(owner, shop, number, NOTE), done: "marked as sent" },
  pause: 20_000,
});

/**
 * Goes once through the orders, oldest first, and says whether any still needs a step.
 * `begun` remembers when the first step of an order was done. `most` limits the steps of one round.
 */
export async function serve(desk: Desk, begun: Map<number, number>, say: (line: string) => void, most = Infinity): Promise<boolean> {
  let steps = 0;
  let left = false;
  // One at a time: every transaction uses the next sequence number of the same account.
  for (const order of (await desk.orders()).reverse()) {
    const step = order.status === desk.first.at ? desk.first : order.status === desk.second.at ? desk.second : null;
    if (!step) {
      begun.delete(order.number);
      continue;
    }
    const now = Date.now();
    if (now / 1000 > Number(order.deadline)) continue; // The buyer can take a refund.
    const resting = step === desk.second && now - (begun.get(order.number) ?? 0) <= desk.pause;
    if (resting || steps >= most) {
      left = true;
      continue;
    }
    steps += 1;
    const label = `#${order.number} (${formatUsdc(order.total)} USDC)`;
    try {
      const { hash } = await step.go(order.number);
      if (step === desk.first) {
        begun.set(order.number, Date.now());
        left = true;
      }
      say(`${label} ${step.done} ${txUrl(hash)}`);
    } catch (error) {
      // The others in line do not wait for this one.
      left = true;
      say(`${label} not ${step.done} yet: ${describeError(error)}`);
    }
  }
  return left;
}
