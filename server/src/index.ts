// The town's server: one room for everybody, on Cloudflare. It holds nothing longer than people
// are there, and writes nothing down. The rules are in room.ts.
import { DurableObject } from "cloudflare:workers";
import griya from "../../src/config/griya.json" with { type: "json" };
import { BEAT, type FromServer, parseFromPlayer } from "../../src/online/protocol.ts";
import { proves, toHex } from "../../src/online/number.ts";
import { makePrize, makeVerdict, refereeKey } from "./prize.ts";
import { Room } from "./room.ts";
import { netOf, sourceOf } from "./source.ts";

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
/** Connections from one address. A school or a phone company puts many people behind one, so this is not small. */
const MOST_FROM_ONE = 12;
/** And from one larger IPv6 network, which anybody can rent whole. */
const MOST_FROM_NET = 36;
/** Milliseconds to say hello, and until somebody who says nothing at all is gone. The game speaks up every 30 seconds, and once a minute from a tab in the background. */
const GREETS = 15_000;
const SILENT = 150_000;
interface Line {
  socket: WebSocket;
  from: string;
  net: string;
  /** Ends it here and now. Whoever is told to go need not answer, and would keep the place. */
  drop: (why: string) => void;
  since: number;
  heard: number;
  greeted: boolean;
}

export class City extends DurableObject<Env> {
  private lines = new Map<number, Line>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private key: Promise<CryptoKey> | null = null;
  private room = new Room({
    send: (id, message: FromServer) => {
      try {
        this.lines.get(id)?.socket.send(JSON.stringify(message));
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

  /** Everybody's turn, and out with whoever only holds a place. */
  private beat() {
    const now = Date.now();
    for (const { drop, since, heard, greeted } of [...this.lines.values()]) if (greeted ? now - heard > SILENT : now - since > GREETS) drop("Silent");
    this.room.beat(now);
  }

  override async fetch(request: Request): Promise<Response> {
    if (this.lines.size >= MOST_LINES) return new Response("Full", { status: 503 });
    const from = sourceOf(request.headers.get("CF-Connecting-IP")) ?? "";
    const net = netOf(from);
    const count = (same: (line: Line) => boolean) => [...this.lines.values()].filter(same).length;
    if (from && (count((line) => line.from === from) >= MOST_FROM_ONE || count((line) => line.net === net) >= MOST_FROM_NET)) return new Response("Too many from one address", { status: 429 });
    const [theirs, ours] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    ours.accept();
    const id = this.room.number();
    const gone = () => {
      if (!this.lines.delete(id)) return;
      this.room.leave(id, Date.now());
      if (this.lines.size || !this.timer) return;
      // Nobody left: without a timer the room costs nothing.
      clearInterval(this.timer);
      this.timer = null;
    };
    const drop = (why: string) => {
      gone();
      try {
        ours.close(1008, why);
      } catch {
        // Closed already.
      }
    };
    const line: Line = { socket: ours, from, net, drop, since: Date.now(), heard: Date.now(), greeted: false };
    this.lines.set(id, line);
    let [second, words] = [0, 0];
    ours.addEventListener("message", ({ data }) => {
      if (!this.lines.has(id)) return;
      const now = Date.now();
      if (now - second > 1000) [second, words] = [now, 0];
      if (++words > MOST_WORDS) return drop("Too much");
      const message = parseFromPlayer(data);
      if (!message) return;
      line.heard = now;
      line.greeted ||= message.t === "hello";
      this.room.hear(id, message, now);
    });
    ours.addEventListener("close", gone);
    ours.addEventListener("error", gone);
    this.timer ??= setInterval(() => this.beat(), BEAT);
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
