// The barista and the clothes seller of the town, on a server that is always on. It does what
// scripts/merchant.mjs and scripts/seller.mjs do on a computer. It has no public address:
// a clock wakes it, and it only reads orders from the contracts and answers them.
import { DurableObject } from "cloudflare:workers";
import type { Desk } from "../../src/shop/counter.ts";

interface Env {
  COUNTER: DurableObjectNamespace<Counter>;
  /** Testnet keys of the two shops, stored as secrets of this worker. */
  BARISTA_KEY?: string;
  SELLER_KEY?: string;
  /** Another shop than the one in the town, for a test. */
  COFFEE_SHOP?: string;
  CLOTHES_SHOP?: string;
}

/** How long until the next look at the orders: with work left, and without. */
const BUSY = 5_000;
const QUIET = 20_000;
/** One round may only ask the network for so much, and one step takes about ten questions. */
const MOST = 2;

export class Counter extends DurableObject<Env> {
  private desks: Promise<[string, Desk][]> | null = null;

  /** Called by the clock. The alarm keeps itself going, this is for the first time and after a fault. */
  async wake() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now());
  }

  override async alarm() {
    let left = false;
    try {
      const { serve } = await import("../../src/shop/counter.ts");
      this.desks ??= this.open();
      for (const [name, desk] of await this.desks) {
        try {
          const begun = (await this.ctx.storage.get<Map<number, number>>(name)) ?? new Map<number, number>();
          const before = JSON.stringify([...begun]);
          left = (await serve(desk, begun, (line) => console.log(name, line), MOST)) || left;
          if (JSON.stringify([...begun]) !== before) await this.ctx.storage.put(name, begun);
        } catch (error) {
          console.error(name, "tries again:", error instanceof Error ? error.message : error);
        }
      }
    } catch (error) {
      this.desks = null;
      console.error("The shops are not open:", error instanceof Error ? error.message : error);
    } finally {
      await this.ctx.storage.setAlarm(Date.now() + (left ? BUSY : QUIET));
    }
  }

  /** Only shops that belong to the keys. The Stellar library is big, so it is loaded here and not for the clock. */
  private async open(): Promise<[string, Desk][]> {
    const [{ Keypair }, { createKedai }, { createToko }, { coffeeDesk, clothesDesk }, kedaiAt, kedaiSpec, tokoAt, tokoSpec] = await Promise.all([
      import("@stellar/stellar-sdk"),
      import("../../src/chain/kedai.ts"),
      import("../../src/chain/toko.ts"),
      import("../../src/shop/counter.ts"),
      import("../../src/config/deployment.json"),
      import("../../src/config/kedai-spec.json"),
      import("../../src/config/toko.json"),
      import("../../src/config/toko-spec.json"),
    ]);
    const desks: [string, Desk][] = [];
    if (this.env.BARISTA_KEY) {
      const owner = Keypair.fromSecret(this.env.BARISTA_KEY.trim());
      const kedai = createKedai(kedaiAt.default.contractId, kedaiSpec.default);
      const shop = Number(this.env.COFFEE_SHOP ?? kedaiAt.default.shopId);
      if ((await kedai.getShop(shop)).owner !== owner.publicKey()) throw new Error("the coffee shop belongs to another key");
      desks.push(["coffee", coffeeDesk(kedai, shop, owner)]);
    }
    if (this.env.SELLER_KEY) {
      const owner = Keypair.fromSecret(this.env.SELLER_KEY.trim());
      const toko = createToko(tokoAt.default.contractId, tokoSpec.default);
      const shop = Number(this.env.CLOTHES_SHOP ?? tokoAt.default.shopId);
      if ((await toko.getShop(shop)).owner !== owner.publicKey()) throw new Error("the clothes shop belongs to another key");
      desks.push(["clothes", clothesDesk(toko, shop, owner)]);
    }
    if (desks.length === 0) throw new Error("no key is set");
    console.log("Open:", desks.map(([name]) => name).join(", "));
    return desks;
  }
}

export default {
  async scheduled(_event, env) {
    await env.COUNTER.getByName("town").wake();
  },
} satisfies ExportedHandler<Env>;
