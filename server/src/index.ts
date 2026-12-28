// The town's server: one room for everybody, on Cloudflare. It holds nothing longer than people
// are there, and writes nothing down. The rules are in room.ts.
import { DurableObject } from "cloudflare:workers";
import griya from "../../src/config/griya.json" with { type: "json" };
import { BEAT, type FromServer, parseFromPlayer } from "../../src/online/protocol.ts";
import { proves, toHex } from "../../src/online/number.ts";
import { makePrize, makeVerdict, refereeKey } from "./prize.ts";
import { Room } from "./room.ts";

interface Env {
  CITY: DurableObjectNamespace<City>;
  /** Secret key that signs prizes. Set with "wrangler secret put REFEREE", never in a file that is shared. */
  REFEREE?: string;
  /** Sites that may connect, by the end of their host name, with commas between them. */
  HOSTS: string;
}

/** Messages from one player in a second, far more than the game sends. */
const MOST_WORDS = 36;
const MOST_LINES = 130;

export class City extends DurableObject<Env> {
  private lines = new Map<number, WebSocket>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private key: Promise<CryptoKey> | null = null;
  private room = new Room({
    send: (id, message: FromServer) => {
      try {
        this.lines.get(id)?.send(JSON.stringify(message));
      } catch {
        // On its way out: the close event comes next.
      }
    },
    nonce: () => toHex(crypto.getRandomValues(new Uint8Array(16))),
    proven: (proof, nonce) => proves(proof, nonce, Date.now()),
    prize: async (who, race, coins) => {
      if (!this.env.REFEREE) return null;
      this.key ??= refereeKey(this.env.REFEREE);
      return makePrize(await this.key, griya.contractId, who, race, coins);
    },
    verdict: async (deal, to) => {
      if (!this.env.REFEREE) return null;
      this.key ??= refereeKey(this.env.REFEREE);
      return makeVerdict(await this.key, griya.contractId, deal, to);
    },
  });

  override async fetch(): Promise<Response> {
    if (this.lines.size >= MOST_LINES) return new Response("Full", { status: 503 });
    const [theirs, ours] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    ours.accept();
    const id = this.room.number();
    this.lines.set(id, ours);
    let [second, words] = [0, 0];
    ours.addEventListener("message", ({ data }) => {
      const now = Date.now();
      if (now - second > 1000) [second, words] = [now, 0];
      if (++words > MOST_WORDS) return ours.close(1008, "Too much");
      const message = parseFromPlayer(data);
      if (message) this.room.hear(id, message, now);
    });
    const gone = () => {
      if (!this.lines.delete(id)) return;
      this.room.leave(id, Date.now());
      if (this.lines.size || !this.timer) return;
      // Nobody left: without a timer the room costs nothing.
      clearInterval(this.timer);
      this.timer = null;
    };
    ours.addEventListener("close", gone);
    ours.addEventListener("error", gone);
    this.timer ??= setInterval(() => this.room.beat(Date.now()), BEAT);
    return new Response(null, { status: 101, webSocket: theirs });
  }
}

const allowed = (origin: string | null, hosts: string) => {
  if (!origin || !URL.canParse(origin)) return false;
  const { hostname } = new URL(origin);
  return hosts.split(",").some((host) => hostname === host || hostname.endsWith(`.${host}`));
};

export default {
  async fetch(request, env): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("The town of Ngalamverse is awake.\n");
    if (!allowed(request.headers.get("Origin"), env.HOSTS)) return new Response("Not from here", { status: 403 });
    return env.CITY.get(env.CITY.idFromName("malang")).fetch(request);
  },
} satisfies ExportedHandler<Env>;
