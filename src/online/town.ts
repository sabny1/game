// This player's line to the server, and what it says about the others. Without a server, or when
// the line drops, the game simply goes on alone.
import { setBehind } from "../game/clock.ts";
import { saleOf } from "../game/fleet.ts";
import { create } from "zustand";
import { messageOf, useAccount } from "../account/account.ts";
import { ONLINE_URL } from "../config/online.ts";
import { useTuning } from "../game/car-parts.ts";
import { live, useWorld } from "../game/world.ts";
import { paceOf } from "../game/walk.ts";
import { useWardrobe } from "../shop/wardrobe.ts";
import { forgetProof, prove } from "./identity.ts";
import { myName, nameOf } from "./names.ts";
import { type Arena, type At, BEAT, CALM, type CallStep, type FromPlayer, type FromServer, IN_CAR, LINES, type Look, ON_BIKE, ON_FOOT, PILLION, SEATED, VERSION, type VoiceStep, type Why } from "./protocol.ts";
import { isPillion } from "../ojek/behind.ts";
import { createTrack, type Track } from "./track.ts";

export interface Other {
  id: number;
  name: number;
  look: Look;
  racing: boolean;
  /** Address, while their phone is on. */
  phone: string | null;
  mic: boolean;
}
type Line = "off" | "joining" | "on" | "full" | "lost";
interface Online {
  line: Line;
  people: Record<number, Other>;
  /** Who wants to race, until when. */
  asked: { from: number; until: number; stake: number } | null;
  /** Whom this player asked. */
  waiting: number | null;
  /** Who has the closed streets, and by performance.now() when they start. */
  arena: (Omit<Arena, "wait"> & { start: number }) | null;
  /** Something to read for a moment. */
  news: string | null;
  /** This player's own number: `off` until the wallet said yes once. */
  phone: "off" | "asking" | "on";
}
export const useOnline = create<Online>(() => ({ line: "off", people: {}, asked: null, waiting: null, arena: null, news: null, phone: "off" }));
const set = useOnline.setState;

/** Read in frame loops. */
export const others = {
  tracks: new Map<number, Track>(),
  /** What somebody just said, and until when it hangs over their head. */
  lines: new Map<number, { text: string; until: number }>(),
};
export const nameOfPlayer = (id: number) => id === you ? "You" : nameOf(useOnline.getState().people[id]?.name ?? -1);

/** What the race wants to hear about: race.ts. */
export const ears = { race: null as ((message: Extract<FromServer, { t: "race" | "gate" | "end" | "stake" | "line" }>) => void) | null, gone: null as (() => void) | null, may: null as (() => boolean) | null,
  /** Rides between players (hail.ts), and voices of the street (openmic.ts). */
  ride: null as ((message: Extract<FromServer, { t: "job" | "ride" | "rode" }>) => void) | null, mic: null as ((message: Extract<FromServer, { t: "voice" }>) => void) | null,
  /** And the phone: phonebook.ts, call.ts. */
  text: null as ((from: string, name: number, text: string) => void) | null, sent: null as ((ref: number, ok: boolean) => void) | null,
  call: null as ((message: Extract<FromServer, { t: "call" }>) => void) | null };

let hush = 0;
export function tell(news: string, seconds = 5) {
  set({ news });
  clearTimeout(hush);
  hush = window.setTimeout(() => set({ news: null }), seconds * 1000);
}

// ---- What the others see of this player ----

const round = (v: number, by: number) => Math.round(v * by) / by;
/** Null where nobody can see them, such as on the title screen. */
export function whereNow(): At | null {
  const { mode, away } = useWorld.getState();
  if (mode === "title" || away) return null;
  const make = (x: number, z: number, heading: number, how: At[3], speed = 0, steer = 0, lift = 0): At =>
    [round(x, 100), round(z, 100), round(Math.atan2(Math.sin(heading), Math.cos(heading)), 1000), how, round(speed, 10), round(steer, 100), round(Math.max(0, Math.min(6, lift)), 100)];
  const { walker, ride, car, sat } = live;
  if (isPillion()) return make(walker.x, walker.z, walker.facing, PILLION);
  if (mode === "riding") return make(ride.x, ride.z, ride.heading, ON_BIKE, ride.speed, ride.steer * 0.4);
  if (mode === "driving") return make(car.x, car.z, car.heading, IN_CAR, car.speed, car.wheels);
  return make(walker.x, walker.z, walker.facing, sat ? SEATED : ON_FOOT, paceOf(walker), 0, walker.lift);
}
function lookNow(): Look {
  const { top, bottom } = useWardrobe.getState();
  return {
    woman: useAccount.getState().character === "woman",
    bike: saleOf(live.ride.spec.id).part,
    car: saleOf(live.car.spec.id).part,
    paint: useTuning.getState().fit.paint ?? null,
    top: top && [top.kind, top.rgb],
    bottom: bottom && [bottom.kind, bottom.rgb],
  };
}

// ---- The line ----

let socket: WebSocket | null = null;
let beat = 0;
let again = 0;
let tries = 0;
/** In town at some time since the page was opened. */
let been = false;
/** Milliseconds between two tries while the town is full. */
const KNOCKS = 20_000;
let said = { at: "", look: "" };

const send = (message: FromPlayer) => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
};
/** Metres: a little more than the server's CLOSE, so that both are awake before they see each other. */
const HEEDS = 300;
/** Milliseconds: whoever stands still says so now and then, or the server takes them for gone (SILENT in server/src/index.ts). */
const STILL_HERE = 30_000;
let spoke = 0;
let last: At | null = null;
let quiet = 0;
/** Whether something goes on that the server has to see closely, such as a race. */
let minds: (() => boolean) | null = null;
export const mindMe = (when: () => boolean) => void (minds = when);
function report() {
  const at = whereNow();
  if (useOnline.getState().line !== "on") return;
  if (last && performance.now() - spoke > STILL_HERE) tellWhere(at ?? last);
  if (!at) return;
  const look = lookNow();
  const words = { at: at.join(), look: JSON.stringify(look) };
  if (words.look !== said.look) {
    send({ t: "look", look });
    said.look = words.look;
  }
  if (words.at === said.at) return;
  // With nobody around, once in a while is enough: the server's free plan counts every word.
  const alone = !minds?.() && !Object.values(useOnline.getState().people).some(({ id }) => { const now = others.tracks.get(id)?.now; return now && Math.hypot(now.x - at[0], now.z - at[1]) < HEEDS; });
  if (alone && ++quiet % CALM) return;
  tellWhere(at);
  said = words;
}
function tellWhere(at: At) {
  send({ t: "at", at });
  [last, spoke] = [at, performance.now()];
}

function hear(message: FromServer) {
  const { people } = useOnline.getState();
  const now = performance.now();
  switch (message.t) {
    case "hi":
      setBehind(message.now - Date.now());
      others.tracks.clear();
      for (const { id, at } of message.people) others.tracks.set(id, createTrack(at, now));
      tries = 0;
      been = true;
      ({ you, nonce } = message);
      void switchPhoneOn(false);
      return set({ line: "on", people: Object.fromEntries(message.people.map(({ at: _, ...one }) => [one.id, one])) });
    case "full":
      drop();
      again = window.setTimeout(connect, KNOCKS);
      // Whoever was in town already and lost the line plays on meanwhile. Nobody else does, see Full in ui/Online.tsx.
      return set({ line: been ? "lost" : "full" });
    case "in": {
      const { at, ...one } = message.person;
      others.tracks.set(one.id, createTrack(at, now));
      set({ people: { ...people, [one.id]: one } });
      return tell(`${nameOf(one.name)} is in town`);
    }
    case "out": {
      const { [message.id]: _, ...rest } = people;
      others.tracks.delete(message.id);
      others.lines.delete(message.id);
      const { asked, waiting } = useOnline.getState();
      return set({ people: rest, asked: asked?.from === message.id ? null : asked, waiting: waiting === message.id ? null : waiting });
    }
    case "s":
      for (const [id, ...at] of message.all) others.tracks.get(id)?.push(at, now);
      return;
    case "look": {
      const one = people[message.id];
      return one && set({ people: { ...people, [message.id]: { ...one, look: message.look } } });
    }
    case "say":
      return void others.lines.set(message.id, { text: LINES[message.line] ?? "", until: now + 5000 });
    case "ask":
      // In the middle of something: the other hears it at once.
      if (!ears.may?.()) return send({ t: "answer", to: message.from, yes: false });
      return set({ asked: { from: message.from, until: Date.now() + 20_000, stake: message.stake } });
    case "no": {
      const { asked, waiting } = useOnline.getState();
      if (asked?.from === message.from) set({ asked: null });
      if (waiting !== message.from) return;
      if (message.why !== "soon") set({ waiting: null });
      return tell(WHYS[message.why].replace("%", nameOfPlayer(message.from)));
    }
    case "arena":
      return set({ arena: message.race && { a: message.race.a, b: message.race.b, stake: message.race.stake, start: now + message.race.wait } });
    case "stake":
    case "line":
    case "race":
      set({ asked: null, waiting: null });
      return ears.race?.(message);
    case "gate":
    case "end":
      return ears.race?.(message);
    case "phone": {
      if (message.id !== you) {
        const one = people[message.id];
        return one && set({ people: { ...people, [message.id]: { ...one, phone: message.who } } });
      }
      // Refused, or open in another window that is newer.
      if (!message.who && useOnline.getState().phone === "asking") forgetProof();
      return set({ phone: message.who ? "on" : "off" });
    }
    case "mic": {
      const one = people[message.id];
      return one && set({ people: { ...people, [message.id]: { ...one, mic: message.on } } });
    }
    case "voice":
      return ears.mic?.(message);
    case "job":
    case "ride":
    case "rode":
      return ears.ride?.(message);
    case "text":
      return ears.text?.(message.from, message.name, message.text);
    case "sent":
      return ears.sent?.(message.ref, message.ok);
    case "call":
      return ears.call?.(message);
  }
}
let [you, nonce] = [0, ""];
/** Turns the player's number on. A wallet app of their own asks them once in a month, and only with `ask`. */
export async function switchPhoneOn(ask: boolean): Promise<void> {
  if (useOnline.getState().phone !== "off" || !nonce) return;
  const asked = nonce;
  set({ phone: "asking" });
  const proof = await prove(asked, ask).catch((error: unknown) => (tell(messageOf(error), 8), null));
  // Another connection has another question.
  if (asked !== nonce) return;
  if (!proof) return set({ phone: "off" });
  send({ t: "phone", ...proof });
}
const WHYS: Record<Why, string> = {
  no: "% does not want to race now",
  gone: "% left the town",
  busy: "% is busy with somebody else",
  late: "% did not answer",
  soon: "Wait for the answer to your last invitation",
  day: "Stakes are for race nights, from 20.00 to 03.00",
  guest: "Both of you have to be signed in to race for OJIR",
  line: "Too many pairs are waiting for the streets. Try again in a few minutes",
};

function connect() {
  const at = whereNow();
  if (!ONLINE_URL || socket || !at) return;
  const { kind, address } = useAccount.getState();
  set({ line: "joining" });
  let mine: WebSocket;
  try {
    mine = new WebSocket(ONLINE_URL);
  } catch {
    // An address that cannot be right will not get better.
    return set({ line: "lost" });
  }
  socket = mine;
  // A line that never opens is given up, so that the next try can begin.
  const wait = window.setTimeout(() => mine.readyState === WebSocket.CONNECTING && mine.close(), 12_000);
  mine.onopen = () => {
    clearTimeout(wait);
    said = { at: "", look: JSON.stringify(lookNow()) };
    [last, spoke] = [at, performance.now()];
    // Guests have a wallet of their own too, but prizes are for accounts that last.
    send({ t: "hello", v: VERSION, name: myName(), look: lookNow(), at, ...(kind !== "guest" && address && { who: address }) });
  };
  mine.onmessage = ({ data }) => {
    if (socket !== mine) return;
    try {
      hear(JSON.parse(String(data)) as FromServer);
    } catch {
      // Something this version does not know.
    }
  };
  mine.onclose = () => {
    if (socket !== mine) return;
    drop();
    set({ line: "lost" });
    // Again after 2, 4, 8 seconds and so on, up to a minute.
    again = window.setTimeout(connect, Math.min(60_000, 2000 * 2 ** tries++));
  };
}
function drop() {
  const old = socket;
  socket = null;
  old?.close();
  others.tracks.clear();
  others.lines.clear();
  ears.gone?.();
  nonce = "";
  set({ people: {}, asked: null, waiting: null, arena: null, phone: "off" });
}

/** Asks right away instead of waiting for the next KNOCKS. */
export function tryTown() {
  clearTimeout(again);
  connect();
}

/** Goes online for as long as somebody plays. Returns how to stop. */
export function goOnline(): () => void {
  if (!ONLINE_URL) return () => {};
  connect();
  beat = window.setInterval(report, BEAT);
  return () => {
    clearInterval(beat);
    clearTimeout(again);
    drop();
    set({ line: "off" });
  };
}

// ---- What this player can do ----

export function say(line: number) {
  send({ t: "say", line });
  others.lines.set(0, { text: LINES[line] ?? "", until: performance.now() + 5000 });
}
/** False without a line to the town. */
export function sendText(to: string, ref: number, text: string): boolean {
  if (useOnline.getState().phone !== "on") return false;
  send({ t: "text", to, ref, text });
  return true;
}
export function sendCall(to: string, call: string, step: CallStep, sdp?: string): boolean {
  if (useOnline.getState().phone !== "on") return false;
  send({ t: "call", to, call, step, ...(sdp !== undefined && { sdp }) });
  return true;
}
export function askToRace(id: number, stake = 0) {
  if (useOnline.getState().waiting !== null) return tell(WHYS.soon);
  set({ waiting: id });
  send({ t: "ask", to: id, stake });
}
export function answer(yes: boolean) {
  const { asked } = useOnline.getState();
  if (!asked) return;
  set({ asked: null });
  send({ t: "answer", to: asked.from, yes });
}
/** The stake went through. */
export const sayPaid = (deal: string) => send({ t: "paid", deal });
/** For hail.ts and openmic.ts. */
export const sendRide = (message: Extract<FromPlayer, { t: "duty" | "hail" | "job" | "aboard" | "drop" | "paid" }>) => send(message);
export const sendMic = (to: number | null, step: VoiceStep | "on" | "off", sdp?: string) => (to === null ? send({ t: "mic", on: step === "on" }) : send({ t: "voice", to, step: step as VoiceStep, ...(sdp !== undefined && { sdp }) }));
export const myId = () => you;
export const quitRace = () => send({ t: "quit" });

/** Everybody else, nearest first, with how far away they are. */
export function nearest(x: number, z: number): (Other & { far: number })[] {
  return Object.values(useOnline.getState().people)
    .map((one) => {
      const now = others.tracks.get(one.id)?.now;
      return { ...one, far: now ? Math.hypot(now.x - x, now.z - z) : Infinity };
    })
    .sort((a, b) => a.far - b.far);
}
