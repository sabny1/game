// The people around the player. There is a fixed number of them; whoever is left behind
// is used again further on. Each has something to do that fits the place and the hour,
// watches out for the player's car, and crosses the road at the zebra. Plain data and
// maths, so that tests can run it; Crowd.tsx draws it.
import { createPath, createRandom, CURB_HEIGHT, forward, type Path, type Point, roadDistance } from "./layout.ts";
import { type Doing, isMoving, JOINT, JOINTS, pose, RHYTHM, turnTo } from "./poses.ts";
import type { Obstacle } from "./ride.ts";
import type { PlaceKind, Spot, SpotKind, Zebra } from "./spots.ts";

// ---- Who they are ----

const DARK = ["#1b1c1f", "#26282d", "#2a3340", "#3b2a26"];
const EARTHY = ["#4a5138", "#6d4a33", "#7a6a50", "#3f4c4a", "#5b2b28"];
const PALE = ["#cfc7b6", "#b9b2a3", "#c7b79a", "#9aa39b"];

export interface Look {
  model: string;
  share: number;
  /** For the shirt, or for the scarf of "yati". One white: the shirt keeps its own print. */
  colours: string[];
  /** Under this height the trousers show. 0: a skirt, shorts or a long shirt. */
  hem: number;
  /** Carries a bag on the shoulder, so both hands are never free. */
  bag?: true;
  /** Seen only at these hours. */
  hours?: [number, number];
}
/** Mostly students, a few neighbours. */
export const LOOKS: Look[] = [
  // Pale prints need a dark shirt.
  { model: "raka", share: 0.08, colours: [...DARK, ...EARTHY], hem: 0.82 },
  { model: "bima", share: 0.07, colours: ["#6d4a33", "#7a3a30", "#4a5138", "#50606b", "#8a7752"], hem: 0.8 },
  { model: "dito", share: 0.07, colours: [...DARK, ...EARTHY], hem: 0.82 },
  { model: "nadia", share: 0.08, colours: DARK, hem: 0.84 },
  { model: "sari", share: 0.08, colours: [...PALE, ...EARTHY], hem: 0.86, bag: true },
  { model: "kiki", share: 0.07, colours: [...PALE, "#5b2b28", "#4a5138"], hem: 0.86 },
  { model: "slamet", share: 0.05, colours: ["#50606b", "#7a6a50", "#8d8778", "#5b3a34"], hem: 0.82 },
  { model: "yati", share: 0.05, colours: ["#8a6f5c", "#8b5a5a", "#b9b2a3", "#5f6b5a"], hem: 0 },
  // Pupils in uniform, a student with a backpack, a man in batik and a parking attendant.
  { model: "rangga", share: 0.06, colours: ["#ffffff"], hem: 0.8, hours: [6, 18.5] },
  { model: "putri", share: 0.05, colours: ["#ffffff"], hem: 0.78, hours: [6, 18.5] },
  { model: "yusuf", share: 0.06, colours: ["#ffffff"], hem: 0.84 },
  { model: "tono", share: 0.04, colours: ["#ffffff"], hem: 0.82 },
  { model: "joko", share: 0.02, colours: ["#ffffff"], hem: 0.8 },
  { model: "eko", share: 0.06, colours: [...DARK, "#5b2b28", "#4a5138"], hem: 0 },
  { model: "dewi", share: 0.05, colours: [...PALE, "#8fa3b5"], hem: 0.86, bag: true },
  { model: "lina", share: 0.05, colours: [...EARTHY, ...PALE], hem: 0.84 },
  { model: "ahmad", share: 0.03, colours: ["#d9d5cb", "#b9b2a3", "#8d9a8c"], hem: 0 },
  { model: "wati", share: 0.03, colours: ["#c98f8f", "#b9b2a3", "#8fa3a0"], hem: 0 },
];
/** Brighter or darker, and warmer or colder, than the trousers were made. */
const TROUSERS = [[1, 0], [0.72, 0.03], [1.28, 0.05], [0.95, 0.13], [1.12, -0.09]] as const;
/** Nobody has a double within this many metres when they appear. */
export const TWIN_GAP = 12;

// ---- When they are out ----

type Curve = readonly (readonly [hour: number, share: number])[];
const at = (curve: Curve, hour: number) => {
  for (let i = 1; i < curve.length; i++) {
    const [[h0, v0], [h1, v1]] = [curve[i - 1]!, curve[i]!];
    if (hour <= h1) return v0 + ((v1 - v0) * (hour - h0)) / (h1 - h0);
  }
  return curve[curve.length - 1]![1];
};
/** How many of the places for something are taken, by the hour. */
const TAKEN: Record<SpotKind | "walk", Curve> = {
  walk: [[0, 0.06], [4, 0.04], [5, 0.3], [6.5, 0.6], [8.5, 0.62], [11, 0.4], [13, 0.26], [15, 0.55], [16.5, 1], [18.5, 0.95], [20, 0.8], [22, 0.34], [24, 0.06]],
  train: [[0, 0], [4.8, 0], [5.6, 0.85], [7.5, 0.8], [9.5, 0.12], [11, 0], [15, 0], [16.5, 0.45], [17.8, 0.2], [19, 0], [24, 0]],
  sit: [[0, 0.05], [5, 0.05], [7, 0.3], [10, 0.32], [13, 0.2], [16, 0.62], [18, 0.75], [20, 0.8], [22, 0.35], [24, 0.05]],
  wait: [[0, 0.03], [5, 0.1], [6.5, 0.7], [8, 0.6], [11, 0.3], [13, 0.25], [15.5, 0.7], [18, 0.7], [20, 0.35], [22, 0.1], [24, 0.03]],
  shop: [[0, 0], [7.5, 0], [10, 0.45], [13, 0.3], [16, 0.7], [19, 0.95], [21, 0.6], [22, 0.05], [24, 0]],
  sweep: [[0, 0], [4.8, 0], [5.6, 0.9], [7.5, 0.7], [9, 0.15], [15, 0.05], [16.2, 0.5], [17.4, 0.4], [18.2, 0], [24, 0]],
  chat: [[0, 0.04], [5, 0.03], [7, 0.25], [10, 0.25], [13, 0.14], [16, 0.6], [18, 0.75], [20, 0.8], [22, 0.4], [24, 0.04]],
  eat: [[0, 0.05], [5, 0], [7, 0.5], [9, 0.35], [12, 0.45], [14, 0.15], [17, 0.6], [19, 1], [21, 0.95], [22.5, 0.35], [24, 0.05]],
  sell: [[0, 0.1], [5, 0], [6.5, 0.7], [9, 0.6], [14, 0.4], [16, 0.9], [18, 1], [22, 1], [23, 0.2], [24, 0.1]],
  lane: [[0, 0.02], [5, 0.05], [7, 0.4], [12, 0.2], [16, 0.7], [20, 0.7], [22, 0.25], [24, 0.02]],
};
/** What a place adds to that. */
const DRAW: Record<PlaceKind, Partial<Record<SpotKind | "walk", Curve>>> = {
  street: {},
  // The boulevard is for joggers in the morning and for strolling before sunset; at night it falls quiet.
  ijen: { walk: [[0, 1], [6, 1.5], [8.5, 1.3], [11, 0.9], [16, 1.15], [18.5, 0.9], [20, 0.45], [24, 0.5]], chat: [[0, 0.7], [17, 1], [20, 0.4], [24, 0.4]] },
  kayutangan: { walk: [[0, 1], [6, 0.7], [15, 1], [18.5, 1.5], [21.5, 1.6], [24, 1]], chat: [[0, 1], [15, 1], [19, 1.25], [22, 1.6], [24, 1]] },
  park: { walk: [[0, 1], [16, 1.1], [24, 1]], sit: [[0, 1], [16, 1.2], [20, 0.9], [24, 0.6]] },
};
export function taken(kind: SpotKind | "walk", place: PlaceKind, hour: number): number {
  const more = DRAW[place][kind];
  return Math.min(1, at(TAKEN[kind], hour) * (more ? at(more, hour) : 1));
}
/** Of those who go along the pavement, how many run. */
export const joggers = (hour: number, place: PlaceKind) => at([[0, 0], [4.8, 0.1], [5.4, 0.62], [7.5, 0.55], [9, 0.14], [10.5, 0], [15.3, 0.02], [16.5, 0.16], [18.3, 0.08], [19.5, 0], [24, 0]], hour) * (place === "ijen" || place === "park" ? 1 : 0.55);

// ---- What they do ----

export type Mood = "calm" | "look" | "back" | "dive" | "glare";
type Job =
  | { kind: "walk"; walk: number; distance: number; way: 1 | -1; aside: number; leader?: Person }
  | { kind: "spot"; spot: number; since: number }
  /** On the way to a spot, or from it to the pavement. */
  | { kind: "go"; to: Point; then: Job; hurry?: boolean }
  | { kind: "cross"; zebra: number; from: 0 | 1; stage: "come" | "wait" | "over"; since: number }
  /** Under a roof until the rain is over. */
  | { kind: "shelter"; heading: number }
  /** Directed by an event in moments.ts. */
  | { kind: "act" };

export interface Person extends Point {
  active: boolean;
  /** Index in LOOKS. */
  model: number;
  colour: string;
  look: number;
  shade: number;
  warm: number;
  height: number;
  girth: number;
  /** Metres a second at an easy pace. */
  easy: number;
  /** This person's own clock is this far ahead. */
  ahead: number;
  heading: number;
  lift: number;
  doing: Doing;
  /** Whom they are with. */
  group: number;
  job: Job;
  mood: Mood;
  moodTime: number;
  /** Stepped aside, in metres. */
  ox: number;
  oz: number;
  sx: number;
  sz: number;
  /** Where the car is they look at. */
  eye: Point | null;
  /** Metres a second right now. */
  pace: number;
  beat: number;
  row: Float32Array;
  prop: Prop | null;
  /** Holds an umbrella when it rains; the others run for a roof. */
  umbrella: boolean;
  /** Seconds since they were given something new to do. */
  busy: number;
}
export type Prop = "broom" | "guitar" | "umbrella" | "phone" | "shovel" | "bowl";

/** Something on wheels that people have to watch: the player. */
export interface Threat extends Point {
  vx: number;
  vz: number;
  halfWidth: number;
  halfLength: number;
}
export interface Around {
  /** Where the player is, and where the camera is and looks. */
  x: number;
  z: number;
  eye: Point;
  look: Point;
  hour: number;
  market: boolean;
  /** 0 dry, 1 pouring. */
  rain: number;
  threat: Threat | null;
  /** Whom people walk round: the player on foot, parked vehicles. */
  avoid: readonly Point[];
  /** Where the player sits: nobody else does. */
  seat?: Point | null;
  cars: readonly { body: Obstacle; speed: number; off?: boolean }[];
}

const NEAR = 95;
const GONE = 122;
const STAGE = 24;

export function createCrowd(
  { walks, spots, zebras, marketWalks = [] }: { walks: readonly Point[][]; spots: readonly Spot[]; zebras: readonly Zebra[]; marketWalks?: readonly Point[][] },
  /** Are these metres free of walls? */
  free: (x: number, z: number, room: number) => boolean,
  seed = 17,
) {
  const random = createRandom(seed);
  const lines: Path[] = [...walks, ...marketWalks].map((points) => createPath([...points]));
  const isMarketWalk = (walk: number) => walk >= walks.length;
  const places: PlaceKind[] = [];
  /** At the market there may be this many times as many. */
  const FAIR = 1.5;
  let size = 0;
  let time = 0;
  let fresh = true;
  let arrivals = 0;
  const seen: Point = { x: Infinity, z: 0 };
  let nearSpots: number[] = [];
  let nearWalks: { walk: number; distance: number }[] = [];
  let sinceFill = 0;
  let sinceLook = 0;

  const people: Person[] = [];
  const taker = new Map<number, Person>();
  const looks = new Set<number>();
  const crossing = zebras.map(() => ({ claimed: 0, rest: 0, users: 0, clear: false }));
  /** Where the pavement meets a zebra. */
  const joints = new Map<number, { zebra: number; end: 0 | 1; distance: number }[]>();
  zebras.forEach(({ ends }, zebra) => ends.forEach(({ walk, distance }, end) => joints.set(walk, [...(joints.get(walk) ?? []), { zebra, end: end as 0 | 1, distance }])));

  // Points on a coarse grid, to find what is near without looking at the whole town.
  const CELL = 48;
  const grid = <T,>(list: Iterable<readonly [Point, T]>) => {
    const cells = new Map<number, T[]>();
    const key = (x: number, z: number) => (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500;
    for (const [p, item] of list) {
      const cell = cells.get(key(p.x, p.z));
      if (cell) cell.push(item);
      else cells.set(key(p.x, p.z), [item]);
    }
    return (x: number, z: number, reach: number) => {
      const out: T[] = [];
      for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) out.push(...(cells.get((i + 500) * 1000 + j + 500) ?? []));
      return out;
    };
  };
  /** Everyone's place in the round, and how many there are. */
  const rounds = spots.map(() => [0, 1] as [number, number]);
  const together = new Map<number, number[]>();
  spots.forEach(({ group }, i) => group && together.set(group, [...(together.get(group) ?? []), i]));
  for (const list of together.values()) list.forEach((i, k) => (rounds[i] = [k, list.length]));
  const spotsNear = grid(spots.map((p, i) => [p, i] as const));
  const samples = lines.flatMap((line, walk) => Array.from({ length: Math.max(1, Math.floor(line.length / 5)) }, (_, k) => [line.at(k * 5 + 2.5), { walk, distance: k * 5 + 2.5 }] as const));
  const walksNear = grid(samples);
  // Which part of town a stretch of pavement belongs to, told by the spots beside it.
  lines.forEach((line, walk) => {
    if (isMarketWalk(walk)) return void (places[walk] = "ijen");
    const p = line.at(line.length / 2);
    let [best, place]: [number, PlaceKind] = [30, "street"];
    for (const i of spotsNear(p.x, p.z, 30)) {
      const spot = spots[i]!;
      const gap = Math.hypot(spot.x - p.x, spot.z - p.z);
      if (gap < best) [best, place] = [gap, spot.place];
    }
    places[walk] = place;
  });

  const blank = (): Person => ({
    active: false, model: 0, colour: "#ffffff", look: 0, shade: 1, warm: 0, height: 1, girth: 1, easy: 1.2, ahead: 0, x: 0, z: 0, heading: 0, lift: 0, doing: "stand", group: 0,
    job: { kind: "act" }, mood: "calm", moodTime: 0, ox: 0, oz: 0, sx: 0, sz: 0, eye: null, pace: 0, beat: 0, row: new Float32Array(JOINTS), prop: null, umbrella: false, busy: 0,
  });

  /** Gives somebody a face and clothes that nobody else around has. */
  function dress(person: Person, spot: Point, hour: number, only?: readonly string[], refuse?: (look: Look) => boolean): boolean {
    const near = LOOKS.map(() => Infinity);
    for (const other of people) if (other.active && other !== person) near[other.model] = Math.min(near[other.model]!, Math.hypot(other.x - spot.x, other.z - spot.z));
    const fits = (gap: number) => LOOKS.map((look, i) => ({ look, i })).filter(({ look, i }) => near[i]! > gap && (only ? only.includes(look.model) : look.model !== "joko" && (!look.hours || (hour > look.hours[0] && hour < look.hours[1])) && !refuse?.(look)));
    const list = [fits(TWIN_GAP * 2.5), fits(TWIN_GAP)].find(({ length }) => length);
    if (!list) return false;
    const total = list.reduce((sum, { look }) => sum + look.share, 0);
    let roll = random() * total;
    const { look, i } = list.find(({ look: { share } }) => (roll -= share) < 0) ?? list[0]!;
    const start = Math.floor(random() * 997);
    const variants = look.colours.length * TROUSERS.length;
    for (let k = 0; k < variants; k++) {
      const v = (start + k * 7) % variants;
      const key = i * 1000 + v;
      if (looks.has(key)) continue;
      const [shade, warm] = TROUSERS[v % TROUSERS.length]!;
      const tall = random() + random();
      looks.add(key);
      Object.assign(person, { model: i, look: key, colour: look.colours[Math.floor(v / TROUSERS.length)]!, shade, warm, height: 0.91 + tall * 0.08, girth: 0.93 + random() * 0.16, easy: 0.92 + random() * 0.62, ahead: random() * 60, umbrella: random() < 0.3 });
      return true;
    }
    return false;
  }

  function release(person: Person) {
    if (!person.active) return;
    person.active = false;
    looks.delete(person.look);
    leaveJob(person);
    for (const other of people) if (other.job.kind === "walk" && other.job.leader === person) delete other.job.leader;
  }
  function leaveJob({ job }: Person) {
    if (job.kind === "spot") taker.delete(job.spot);
    if (job.kind === "go") {
      if (job.then.kind === "spot") taker.delete(job.then.spot);
    }
    if (job.kind === "cross" && job.stage === "over") crossing[job.zebra]!.users--;
  }
  function take(spot: Point, hour: number, only?: readonly string[], refuse?: (look: Look) => boolean): Person | null {
    const person = people.find((p) => !p.active);
    if (!person || !dress(person, spot, hour, only, refuse)) return null;
    Object.assign(person, { active: true, x: spot.x, z: spot.z, lift: CURB_HEIGHT, mood: "calm", moodTime: 0, ox: 0, oz: 0, sx: 0, sz: 0, eye: null, pace: 0, beat: random() * 6, prop: null, busy: 0, group: 0, doing: "stand" });
    person.row.fill(0);
    person.row[JOINT.shade] = person.shade;
    person.row[JOINT.warm] = person.warm;
    return person;
  }

  // ---- What is wanted ----

  /** The same spot gives the same answer for half an hour of the game, then thinks again. */
  const chance = (i: number, turn: number) => {
    const { group } = spots[i]!;
    const s = Math.sin((group ? group * 7.13 + 311.7 : i * 12.9898) + turn * 4.1414) * 43758.5453;
    return s - Math.floor(s);
  };
  const seated = (i: number) => {
    const s = Math.sin(i * 78.233) * 24634.6345;
    return s - Math.floor(s);
  };
  let scale = 1;
  function wanted(i: number, { hour, market, rain, seat }: Around): boolean {
    const spot = spots[i]!;
    if (seat && Math.abs(spot.x - seat.x) < 0.45 && Math.abs(spot.z - seat.z) < 0.45) return false;
    if (spot.market) return market && seated(i) < (spot.kind === "sell" ? 0.97 : 0.72);
    // When it is too busy for everyone, the food stalls fill up first.
    let share = taken(spot.kind, spot.place, hour) * (spot.kind === "eat" ? 1 : scale);
    if (rain > 0.3 && spot.kind !== "sell" && spot.kind !== "shop") share *= 0.1;
    // Half of those who sit on a bench sit there alone.
    if (spot.kind === "sit" && seated(i) > 0.6) return false;
    return chance(i, Math.floor(hour * 2)) < share;
  }

  const inSight = ({ eye, look }: Around, p: Point, reach = 78) => {
    const [dx, dz] = [p.x - eye.x, p.z - eye.z];
    const gap = Math.hypot(dx, dz);
    return gap < 13 || (gap < reach && (dx * look.x + dz * look.z) / gap > 0.35);
  };

  /** Chooses what to do at a spot. */
  function settle(person: Person, i: number) {
    const spot = spots[i]!;
    taker.set(i, person);
    person.job = { kind: "spot", spot: i, since: time };
    person.group = spot.group ?? 0;
    person.busy = 0;
    // The market is on the road itself.
    person.lift = spot.market ? 0 : CURB_HEIGHT + (spot.lift ?? 0);
    const roll = seated(i + Math.floor(person.ahead));
    const { bag } = LOOKS[person.model]!;
    const doing: Record<SpotKind, Doing> = {
      sit: roll < 0.4 ? "sit-phone" : "sit",
      train: roll < 0.55 && !bag ? "jacks" : "stretch",
      wait: roll < 0.4 ? "phone" : "wait",
      shop: "shop",
      sweep: "sweep",
      chat: "chat",
      eat: "eat",
      sell: "sell",
      lane: roll < 0.5 ? "chat" : "stand",
    };
    person.doing = doing[spot.kind];
    person.prop = spot.kind === "sweep" ? "broom" : person.doing === "phone" || person.doing === "sit-phone" ? "phone" : spot.kind === "eat" ? "bowl" : null;
  }
  const facingOf = (i: number) => spots[i]!.facing + Math.PI;
  const refuseFor = (kind: SpotKind) => (look: Look) => (kind === "train" ? Boolean(look.bag) || look.model === "nadia" || look.model === "yusuf" || look.model === "tono" || look.model === "ahmad" || look.model === "wati" : kind === "sweep" || kind === "sell" ? look.model === "rangga" || look.model === "putri" || look.model === "yusuf" || Boolean(look.bag) : false);

  function fillSpot(i: number, around: Around) {
    const spot = spots[i]!;
    // The street sweepers of the boulevard wear orange.
    const only = spot.kind === "sweep" && spot.place === "ijen" ? ["joko"] : undefined;
    const person = take(spot, around.hour, only, refuseFor(spot.kind)) ?? (only && take(spot, around.hour, undefined, refuseFor(spot.kind)));
    if (!person) return;
    person.heading = facingOf(i);
    settle(person, i);
  }

  function addWalker(around: Around, anywhere: boolean) {
    const fair = around.market && random() < 0.85;
    const candidates = nearWalks.filter(({ walk }) => !isMarketWalk(walk) || fair);
    const onRoad = fair ? candidates.filter(({ walk }) => isMarketWalk(walk)) : [];
    if (onRoad.length) candidates.splice(0, Infinity, ...onRoad);
    for (let tries = 0; tries < 6 && candidates.length; tries++) {
      const { walk, distance } = candidates[Math.floor(random() * candidates.length)]!;
      if (isMarketWalk(walk) && !around.market) continue;
      const line = lines[walk]!;
      const p = line.at(distance);
      const gap = Math.hypot(p.x - around.x, p.z - around.z);
      if (gap < (anywhere ? 4 : 16) || gap > NEAR + 5 || (!anywhere && inSight(around, p))) continue;
      if (random() > taken("walk", places[walk]!, around.hour) + 0.25) continue;
      if (people.some((o) => o.active && Math.hypot(o.x - p.x, o.z - p.z) < 1.6)) continue;
      const runs = !isMarketWalk(walk) && around.rain < 0.2 && random() < joggers(around.hour, places[walk]!);
      const person = take(p, around.hour, undefined, runs ? refuseFor("train") : undefined);
      if (!person) return;
      const way = random() < 0.5 ? 1 : -1;
      // People keep to the side they walk on.
      person.job = { kind: "walk", walk, distance, way, aside: isMarketWalk(walk) ? (random() - 0.5) * 0.9 : 0.1 + random() * 0.45 };
      if (isMarketWalk(walk)) person.lift = 0;
      person.doing = runs ? "jog" : "walk";
      if (runs) person.easy = 2.2 + random() * 0.9;
      if (isMarketWalk(walk)) person.easy *= 0.72;
      person.heading = p.heading + (way > 0 ? 0 : Math.PI);
      // Every third one has company.
      if (!runs && random() < 0.34) {
        const right = forward(p.heading - Math.PI / 2);
        const side = { x: p.x - right.x * 0.7, z: p.z - right.z * 0.7 };
        const friend = take(side, around.hour);
        if (friend) {
          friend.job = { kind: "walk", walk, distance, way, aside: person.job.aside - 0.72, leader: person };
          Object.assign(friend, { doing: "walk", easy: person.easy, heading: person.heading, lift: person.lift });
          friend.group = person.group = 500000 + Math.floor(random() * 1e5);
        }
      }
      return;
    }
  }

  function look(around: Around) {
    const moved = Math.hypot(around.x - seen.x, around.z - seen.z);
    if (moved < 10) return;
    fresh ||= moved > 70;
    Object.assign(seen, { x: around.x, z: around.z });
    const close = (p: Point) => Math.hypot(p.x - around.x, p.z - around.z) < NEAR;
    const gapTo = (i: number) => Math.hypot(spots[i]!.x - around.x, spots[i]!.z - around.z);
    nearSpots = spotsNear(around.x, around.z, NEAR).filter((i) => close(spots[i]!)).sort((a, b) => gapTo(a) - gapTo(b));
    nearWalks = walksNear(around.x, around.z, NEAR).filter(({ walk, distance }) => close(lines[walk]!.at(distance)));
  }

  /** Fits the number of people to the hour, out of the player's sight. */
  function fill(around: Around) {
    const { hour, market, rain } = around;
    // Room for the events comes on top of this.
    const most = market && nearSpots.some((i) => spots[i]!.market) ? size * FAIR : size;
    scale = 1;
    const fair = most > size;
    const ask = nearSpots.reduce((sum, i) => sum + Number(!spots[i]!.market && wanted(i, around)), 0);
    const seats = most * (fair ? 0.56 : 0.68);
    scale = fair ? 0.3 : Math.min(1, seats / Math.max(1, ask));
    const metres = nearWalks.reduce((sum, { walk }) => sum + (isMarketWalk(walk) ? (market ? 9 : 0) : (fair ? 1.5 : 5) * taken("walk", places[walk]!, hour)), 0);
    let [standing, walking] = [0, 0];
    for (const person of people) {
      if (!person.active || person.job.kind === "act") continue;
      const gap = Math.hypot(person.x - around.x, person.z - around.z);
      const hidden = !inSight(around, person);
      const { job } = person;
      if (gap > GONE || (fresh && gap > 60)) {
        release(person);
        continue;
      }
      if (hidden || fresh) {
        if (job.kind === "spot" && !wanted(job.spot, around)) {
          release(person);
          continue;
        }
        if (job.kind === "walk" && isMarketWalk(job.walk) && !market) {
          release(person);
          continue;
        }
      }
      if (job.kind === "spot" || (job.kind === "go" && job.then.kind === "spot")) standing++;
      else walking++;
    }
    const goal = Math.min(most - standing, Math.round((metres / (market ? 6 : 9)) * (1 - 0.6 * rain)));
    if (walking > goal * 1.15 + 2) {
      const extra = people.filter((p) => p.active && p.job.kind === "walk" && !inSight(around, p)).slice(0, Math.ceil((walking - goal) / 3));
      extra.forEach(release);
    }
    // Whoever stands far behind the player makes room for others ahead.
    if (standing > seats * 0.93) {
      const behind = people.filter((p) => p.active && p.job.kind === "spot" && Math.hypot(p.x - around.x, p.z - around.z) > 42 && !inSight(around, p, 200));
      for (const person of behind.sort((a, b) => Math.hypot(b.x - around.x, b.z - around.z) - Math.hypot(a.x - around.x, a.z - around.z)).slice(0, 5)) {
        release(person);
        standing--;
      }
    }
    let added = 0;
    const limit = fresh ? 400 : 5;
    for (const i of nearSpots) {
      if (added >= limit || standing >= seats) break;
      if (taker.has(i) || !wanted(i, around)) continue;
      const spot = spots[i]!;
      const gap = Math.hypot(spot.x - around.x, spot.z - around.z);
      if (gap < 1.6 || (!fresh && (inSight(around, spot) || (gap > 42 && standing > seats * 0.85 && !inSight(around, spot, 200))))) continue;
      fillSpot(i, around);
      standing++;
      added++;
    }
    for (let k = walking; k < goal && added < limit; k++, added++) addWalker(around, fresh);
    if (fresh) arrivals++;
    fresh = false;
  }

  // ---- Moving about ----

  const reach = (person: Person, to: Point, speed: number, dt: number) => {
    const [dx, dz] = [to.x - person.x, to.z - person.z];
    const gap = Math.hypot(dx, dz);
    person.pace = Math.min(speed, gap / Math.max(dt, 1e-3));
    if (gap > 0.02) {
      const step = Math.min(gap, speed * dt);
      person.x += (dx / gap) * step;
      person.z += (dz / gap) * step;
      steer(person, Math.atan2(-dx, -dz), dt, 7);
    }
    return gap < 0.06;
  };
  const steer = (person: Person, heading: number, dt: number, rate: number) => {
    person.heading += turnTo(person.heading, heading) * (1 - Math.exp(-dt * rate));
  };
  const walkable = (person: Point, to: Point) => {
    const gap = Math.hypot(to.x - person.x, to.z - person.z);
    for (let s = 0.4; s < gap; s += 0.4) {
      const [x, z] = [person.x + ((to.x - person.x) * s) / gap, person.z + ((to.z - person.z) * s) / gap];
      if (!free(x, z, 0.2)) return false;
    }
    return true;
  };

  /** Somebody gets up, or stops to look at something: the street changes while the player stands still. */
  function rethink(person: Person, around: Around) {
    const { job } = person;
    if (person.mood !== "calm") return;
    if (job.kind === "walk" && !job.leader && person.doing === "walk" && !isMarketWalk(job.walk) && random() < 0.25) {
      for (const i of nearSpots) {
        const spot = spots[i]!;
        if (Math.hypot(spot.x - person.x, spot.z - person.z) > 3.4 || taker.has(i) || spot.group === undefined !== (spot.kind !== "sit") || spot.kind === "sweep" || spot.kind === "sell" || spot.kind === "train" || !wanted(i, around) || !walkable(person, spot)) continue;
        taker.set(i, person);
        person.job = { kind: "go", to: spot, then: { kind: "spot", spot: i, since: 0 } };
        return;
      }
    }
    if (job.kind === "spot" && time - job.since > 45 && random() < 0.05) {
      const spot = spots[job.spot]!;
      if (spot.market || !/sit|wait|shop|eat/.test(spot.kind)) return;
      let best: { walk: number; distance: number; x: number; z: number } | null = null;
      let near = 5;
      for (const { walk, distance } of nearWalks) {
        if (isMarketWalk(walk)) continue;
        const p = lines[walk]!.at(distance);
        const gap = Math.hypot(p.x - person.x, p.z - person.z);
        if (gap < near && walkable(person, p)) [near, best] = [gap, { walk, distance, x: p.x, z: p.z }];
      }
      if (!best) return;
      taker.delete(job.spot);
      Object.assign(person, { doing: "walk", prop: null, group: 0, lift: CURB_HEIGHT });
      person.job = { kind: "go", to: best, then: { kind: "walk", walk: best.walk, distance: best.distance, way: random() < 0.5 ? 1 : -1, aside: 0.1 + random() * 0.4 } };
    }
  }

  const strips: Obstacle[] = [];
  /** May people start over this zebra now? Never in front of a car that could not stop. */
  function safe({ x, z, heading, width }: Zebra, around: Around): boolean {
    const along = forward(heading);
    for (const { body, speed, off } of around.cars) {
      if (off) continue;
      const [dx, dz] = [x - body.x, z - body.z];
      if (Math.abs(dx) > 34 || Math.abs(dz) > 34) continue;
      const ahead = forward(body.heading);
      const front = dx * ahead.x + dz * ahead.z;
      const side = Math.abs(dx * -ahead.z + dz * ahead.x);
      if (side > width / 2 + 1.5) continue;
      // Someone already on it goes on; someone close by would have to brake hard.
      const gap = front - body.halfLength - 1.2;
      if (front > -body.halfLength - 1.3 && gap < 0.4 && Math.abs(ahead.x * along.x + ahead.z * along.z) < 0.8) return false;
      if (front > 0 && speed > 1.5 && gap < (speed * speed) / 9 + 1.5) return false;
    }
    const { threat } = around;
    if (threat) {
      const speed = Math.hypot(threat.vx, threat.vz);
      const [dx, dz] = [x - threat.x, z - threat.z];
      const front = speed > 0.5 ? (dx * threat.vx + dz * threat.vz) / speed : 0;
      if (Math.hypot(dx, dz) < width / 2 + 2 || (speed > 2 && front > 0 && front / speed < 3.4 && Math.abs((dx * threat.vz - dz * threat.vx) / speed) < width / 2 + 2)) return false;
    }
    return true;
  }

  function cross(person: Person, job: Extract<Job, { kind: "cross" }>, around: Around, dt: number) {
    const zebra = zebras[job.zebra]!;
    const state = crossing[job.zebra]!;
    const [from, to] = [zebra.ends[job.from], zebra.ends[1 - job.from]!];
    // Several people do not stand on one another's feet.
    const shift = ((person.ahead * 7) % 1.8) - 0.9;
    const along = forward(zebra.heading);
    const spot = (end: Point) => ({ x: end.x - along.z * shift, z: end.z + along.x * shift });
    if (job.stage === "come") {
      person.doing = "walk";
      if (reach(person, spot(from), person.easy, dt)) Object.assign(job, { stage: "wait", since: time });
    } else if (job.stage === "wait") {
      person.doing = "wait";
      person.pace = 0;
      steer(person, Math.atan2(-(to.x - from.x), -(to.z - from.z)), dt, 5);
      if (time - job.since > 1.2 && state.clear) {
        job.stage = "over";
        state.users++;
      } else if (time - job.since > 1 && !state.claimed && time > state.rest && safe(zebra, around)) state.claimed = time;
      // Nobody waits for ever.
      else if (time - job.since > 40) join(person, zebra.ends[job.from]);
    } else {
      person.doing = "walk";
      // The road lies lower than the pavement.
      person.lift += ((roadDistance(person.x, person.z) > 0 ? CURB_HEIGHT : 0) - person.lift) * Math.min(1, dt * 12);
      if (reach(person, spot(to), Math.max(1.35, person.easy), dt)) {
        state.users--;
        person.lift = CURB_HEIGHT;
        join(person, to);
      }
    }
  }
  const join = (person: Person, { walk, distance }: { walk: number; distance: number }) => {
    const next: Job = { kind: "walk", walk, distance, way: random() < 0.5 ? 1 : -1, aside: 0.1 + random() * 0.45 };
    const p = lines[walk]!.at(distance);
    person.doing = "walk";
    person.job = { kind: "go", to: p, then: next };
  };

  /** Zebras are held for as long as somebody is on them, but not so long that a queue grows. */
  function mind(around: Around) {
    strips.length = 0;
    zebras.forEach((zebra, k) => {
      const state = crossing[k]!;
      if (!state.claimed) return;
      const held = time - state.claimed;
      if (state.users === 0 && held > 4) {
        Object.assign(state, { claimed: 0, clear: false, rest: time + 9 });
        return;
      }
      state.clear = held > 0.5 && held < 4 && safe(zebra, around);
      strips.push({ x: zebra.x, z: zebra.z, heading: zebra.heading, halfWidth: 1.3, halfLength: zebra.width / 2 });
    });
  }

  function live(person: Person, around: Around, dt: number) {
    const { job } = person;
    if (job.kind === "walk") {
      const line = lines[job.walk]!;
      const { leader } = job;
      if (leader?.active && leader.job.kind === "walk") Object.assign(job, { distance: leader.job.distance, way: leader.job.way });
      else {
        if (leader) delete job.leader;
        const before = job.distance;
        // In the rain even strollers run.
        const pace = person.doing === "jog" ? Math.max(2.3, person.easy) : person.easy;
        job.distance += pace * job.way * dt;
        for (const { zebra, end, distance } of joints.get(job.walk) ?? []) {
          if (person.doing !== "walk" || (before - distance) * (job.distance - distance) > 0 || before === distance || random() > 0.55) continue;
          person.job = { kind: "cross", zebra, from: end, stage: "come", since: time };
          return;
        }
        if (job.distance <= 0 || job.distance >= line.length) {
          if (!inSight(around, person)) return release(person);
          job.distance = Math.max(0, Math.min(line.length, job.distance));
          job.way = job.distance > 0 ? -1 : 1;
        }
      }
      const p = line.at(job.distance);
      const right = forward(p.heading - Math.PI / 2);
      const aside = job.aside * job.way;
      person.pace = person.doing === "jog" ? Math.max(2.3, person.easy) : person.easy;
      // Turning round, people swing out to their other side.
      const to = { x: p.x + right.x * aside, z: p.z + right.z * aside };
      const gap = Math.hypot(to.x - person.x, to.z - person.z);
      const hold = gap > 2 ? 1 : 1 - Math.exp(-dt * 6);
      person.x += (to.x - person.x) * hold;
      person.z += (to.z - person.z) * hold;
      steer(person, p.heading + (job.way > 0 ? 0 : Math.PI), dt, 5);
    } else if (job.kind === "go") {
      const hurry = job.hurry ? 2.9 : person.easy;
      person.doing = job.hurry ? "jog" : "walk";
      if (reach(person, job.to, hurry, dt)) {
        if (job.then.kind === "spot") settle(person, job.then.spot);
        else if (job.then.kind === "shelter") Object.assign(person, { job: job.then, doing: "shelter", pace: 0 });
        else {
          person.job = job.then;
          person.doing = around.rain > 0.3 && !person.umbrella ? "jog" : "walk";
        }
      }
    } else if (job.kind === "shelter") steer(person, job.heading, dt, 5);
    else if (job.kind === "cross") cross(person, job, around, dt);
    else if (job.kind === "spot") {
      const spot = spots[job.spot]!;
      person.pace = 0;
      person.x += (spot.x - person.x) * (1 - Math.exp(-dt * 6));
      person.z += (spot.z - person.z) * (1 - Math.exp(-dt * 6));
      // Sweeping, they work their way along.
      steer(person, facingOf(job.spot) + (spot.kind === "sweep" ? 0.7 * Math.sin(time * 0.21 + person.ahead) : 0), dt, 4);
    }
  }

  // ---- The player's car ----

  const DODGE = { back: 0.85, dive: 2 } as const;
  /** How worried somebody should be: 0 not at all, 1 look, 2 step back, 3 jump. */
  function worry(person: Person, threat: Threat): { level: 0 | 1 | 2 | 3; side: number } {
    const [dx, dz] = [person.x + person.ox - threat.x, person.z + person.oz - threat.z];
    const far = Math.hypot(dx, dz);
    const speed = Math.hypot(threat.vx, threat.vz);
    if (far > 34) return { level: 0, side: 0 };
    // At walking pace a car is only something to look at.
    if (speed < 3) return { level: far < 5 && speed > 0.4 ? 1 : 0, side: 0 };
    const [ux, uz] = [threat.vx / speed, threat.vz / speed];
    const front = dx * ux + dz * uz;
    const across = dx * -uz + dz * ux;
    const side = across >= 0 ? 1 : -1;
    const gap = Math.abs(across) - threat.halfWidth;
    const until = (front - threat.halfLength) / speed;
    if (front < -threat.halfLength - 1) return { level: 0, side };
    if (speed > 7.5 && until < 1.05 && gap < 0.85) return { level: 3, side };
    if (speed > 5 && until < 1.75 && gap < 1.8) return { level: 2, side };
    if (until < 2.6 && gap < 7) return { level: 1, side };
    return { level: 0, side };
  }

  function react(person: Person, around: Around, dt: number) {
    const { threat } = around;
    person.moodTime += dt;
    const was = person.mood;
    const set = (mood: Mood) => {
      if (person.mood !== mood) Object.assign(person, { mood, moodTime: 0 });
    };
    if (threat) {
      const { level, side } = worry(person, threat);
      const speed = Math.hypot(threat.vx, threat.vz) || 1;
      // Sideways, out of the car's path. If there is a wall, the other way.
      const step = (metres: number) => {
        for (const s of [side, -side]) {
          const [sx, sz] = [(-threat.vz / speed) * s * metres, (threat.vx / speed) * s * metres];
          const p = { x: person.x + person.ox, z: person.z + person.oz };
          if (free(p.x + sx, p.z + sz, 0.3) && free(p.x + sx / 2, p.z + sz / 2, 0.25)) return void Object.assign(person, { sx: person.ox + sx, sz: person.oz + sz });
        }
      };
      if (level) person.eye = threat;
      if (level === 3 && was !== "dive" && !(was === "glare" && person.moodTime < 0.4)) {
        set("dive");
        step(DODGE.dive);
      } else if (level === 2 && (was === "calm" || was === "look")) {
        set("back");
        step(DODGE.back);
      } else if (level === 1 && was === "calm") set("look");
      else if (level === 0 && was === "look" && person.moodTime > 0.5) set("calm");
    } else if (was === "look") set("calm");
    if (person.mood === "dive" && person.moodTime > 0.75) set("glare");
    if (person.mood === "back" && person.moodTime > 1.5 && (!threat || worry(person, threat).level < 2)) set("calm");
    if (person.mood === "glare" && person.moodTime > 3.2) set("calm");
    if (person.mood === "calm" || person.mood === "look") {
      // Back to where they were, without haste.
      person.sx = person.sz = 0;
      giveWay(person, around);
      if (person.moodTime > 0.6 && person.mood === "calm") person.eye = null;
    }
    const rate = person.mood === "dive" ? 5.2 : person.mood === "back" ? 1.9 : 0.9;
    const [dx, dz] = [person.sx - person.ox, person.sz - person.oz];
    const gap = Math.hypot(dx, dz);
    const moved = Math.min(gap, rate * dt);
    if (gap > 1e-4) {
      person.ox += (dx / gap) * moved;
      person.oz += (dz / gap) * moved;
    }
    return { dodging: gap > 0.03, dx, dz };
  }

  /** Whoever would walk into the player, a parked car or somebody else takes a step to the side. */
  function giveWay(person: Person, around: Around) {
    if (person.job.kind !== "walk" || (person.job.leader && person.job.leader.active)) return;
    const f = forward(person.heading);
    let most = 0;
    const pass = (x: number, z: number, room: number, ahead: number) => {
      const [dx, dz] = [x - person.x, z - person.z];
      const front = dx * f.x + dz * f.z;
      if (front < -0.6 || front > ahead) return;
      const across = dx * -f.z + dz * f.x;
      const over = room - Math.abs(across);
      if (over > Math.abs(most)) most = (across > 0 ? -1 : 1) * over;
    };
    for (const { x, z } of around.avoid) if (Math.abs(x - person.x) < 2 && Math.abs(z - person.z) < 2) pass(x, z, 0.85, 1.8);
    for (const other of people) if (other !== person && other.active && Math.abs(other.x - person.x) < 1.6 && Math.abs(other.z - person.z) < 1.6 && !(other.job.kind === "walk" && other.job.leader === person)) pass(other.x + other.ox, other.z + other.oz, 0.55, 1.5);
    Object.assign(person, { sx: -f.z * most, sz: f.x * most });
  }

  const wish = new Float32Array(JOINTS);
  /** Works out how this person holds themselves, and eases into it. */
  function hold(person: Person, dodge: { dodging: boolean; dx: number; dz: number }, dt: number) {
    const t = time + person.ahead;
    let doing = person.doing;
    if (doing === "chat" && person.job.kind === "spot") {
      // One talks and the others listen, a few seconds each.
      const [place, count] = rounds[person.job.spot]!;
      if (count > 1 && Math.floor(time / 4.2 + person.group * 0.37) % count !== place) doing = "listen";
    }
    if (person.umbrella && person.prop === "umbrella" && doing === "walk") doing = "umbrella";
    if (person.mood === "back") doing = person.moodTime < 0.9 ? "startle" : doing;
    else if (person.mood === "dive") doing = "dive";
    else if (person.mood === "glare") doing = person.moodTime < 2.4 ? "glare" : "stand";
    pose(doing, t, wish);
    let pace = person.pace;
    if (person.mood === "back" || person.mood === "dive" || person.mood === "glare") pace = 0;
    if (dodge.dodging) pace = Math.max(pace, person.mood === "dive" ? 4.4 : 1.1);
    if (person.mood === "back" && !dodge.dodging) wish[JOINT.effort] = 0;
    if (!isMoving(doing) && doing !== "startle") wish[JOINT.effort] = dodge.dodging ? 0.8 : 0;
    // Effort follows the pace, so nobody marches on the spot.
    const still = isMoving(doing) ? Math.min(1, pace / 0.7) : 1;
    wish[JOINT.effort]! *= still;
    // Company: they look at each other now and then.
    if (person.group >= 500000 && person.job.kind === "walk") wish[JOINT.head] = (person.job.leader ? -1 : 1) * person.job.way * 0.55 * Math.max(0, Math.sin(time * 0.7 + (person.job.leader ? 1.5 : 0)));
    if (person.eye && (person.mood !== "calm" || person.moodTime < 0.6)) {
      const [ex, ez] = [person.eye.x - person.x - person.ox, person.eye.z - person.z - person.oz];
      wish[JOINT.head] = Math.max(-1.25, Math.min(1.25, turnTo(person.heading, Math.atan2(-ex, -ez)))) - wish[JOINT.twist]!;
      wish[JOINT.nod] = 0;
    }
    wish[JOINT.shade] = person.shade;
    wish[JOINT.warm] = person.warm;
    person.beat = (person.beat + pace * dt * (doing === "jog" || doing === "dive" ? RHYTHM.jog : RHYTHM.walk) / person.height) % (Math.PI * 2 * 64);
    const rate = 1 - Math.exp(-dt * (person.mood === "dive" || person.mood === "back" ? 13 : person.busy < 1.2 ? 4.5 : 9));
    const { row } = person;
    // Someone who just appeared is already at it.
    if (row[JOINT.shade] === person.shade && person.busy === 0 && person.pace === 0) row.set(wish);
    for (let k = 1; k < JOINTS; k++) row[k]! += (wish[k]! - row[k]!) * rate;
    row[JOINT.beat] = person.beat;
    person.busy += dt;
  }

  /** Sends somebody back into the crowd: onto the nearest pavement, or away if nobody sees it. */
  function dismiss(person: Person, around: Pick<Around, "eye" | "look">, hurry = false) {
    if (!person.active) return;
    let best: { walk: number; distance: number; x: number; z: number } | null = null;
    let near = 10;
    for (const { walk, distance } of nearWalks) {
      if (isMarketWalk(walk)) continue;
      const p = lines[walk]!.at(distance);
      const gap = Math.hypot(p.x - person.x, p.z - person.z);
      if (gap < near && walkable(person, p)) [near, best] = [gap, { walk, distance, x: p.x, z: p.z }];
    }
    person.prop = null;
    if (!best || !inSight(around as Around, person)) return release(person);
    leaveJob(person);
    person.group = 0;
    person.lift = CURB_HEIGHT;
    person.job = { kind: "go", to: best, hurry, then: { kind: "walk", walk: best.walk, distance: best.distance, way: random() < 0.5 ? 1 : -1, aside: 0.2 + random() * 0.3 } };
    person.busy = 0;
  }

  let wet = false;
  /** When rain begins some open an umbrella, some run for the nearest wall, and the others hurry on. */
  function weather(around: Around) {
    if (wet ? around.rain > 0.12 : around.rain < 0.3) return;
    wet = !wet;
    if (!wet) {
      for (const person of people) {
        if (!person.active) continue;
        if (person.prop === "umbrella") person.prop = null;
        if (person.job.kind === "shelter") dismiss(person, around);
        else if (person.job.kind === "walk" && person.doing === "jog") person.doing = "walk";
      }
      return;
    }
    const roofs = nearSpots.filter((i) => spots[i]!.kind === "shop" && !spots[i]!.market && !taker.has(i)).map((i) => spots[i]!);
    for (const person of people) {
      const { job } = person;
      if (!person.active || (job.kind !== "walk" && job.kind !== "spot")) continue;
      if (job.kind === "spot" && !/sit|train|wait|sweep|chat|lane/.test(spots[job.spot]!.kind)) continue;
      if (person.umbrella) {
        if (job.kind === "spot") dismiss(person, around);
        person.prop = "umbrella";
        continue;
      }
      let best = -1;
      let near = 18;
      roofs.forEach((roof, k) => {
        const gap = Math.hypot(roof.x - person.x, roof.z - person.z);
        if (gap < near && walkable(person, roof)) [near, best] = [gap, k];
      });
      if (best >= 0) {
        const [roof] = roofs.splice(best, 1);
        leaveJob(person);
        Object.assign(person, { prop: null, group: 0, busy: 0 });
        // Back to the wall, looking out at the rain.
        person.job = { kind: "go", to: roof!, hurry: true, then: { kind: "shelter", heading: roof!.facing } };
      } else if (job.kind === "spot") dismiss(person, around, true);
      else person.doing = "jog";
    }
  }

  return {
    people,
    zebras,
    /** What cars must stop for, besides people themselves: zebras in use. */
    strips,
    get time() {
      return time;
    },
    /** The pool: how many people there are at most. */
    setSize(next: number) {
      size = next;
      const all = Math.ceil(next * FAIR) + STAGE;
      while (people.length < all) people.push(blank());
      // Whoever has to go, goes before the list gets shorter.
      people.slice(all).forEach(release);
      people.length = all;
      fresh = true;
    },
    /** Starts afresh around the player, as after a jump across town. */
    refresh() {
      fresh = true;
    },
    step(around: Around, dt: number) {
      time += dt;
      look(around);
      if (fresh || (sinceFill += dt) > 0.3) {
        sinceFill = 0;
        fill(around);
      }
      mind(around);
      weather(around);
      const ponder = (sinceLook += dt) > 0.5;
      if (ponder) sinceLook = 0;
      for (const person of people) {
        if (!person.active) continue;
        const dodge = react(person, around, dt);
        const upset = person.mood === "back" || person.mood === "dive" || person.mood === "glare";
        if (ponder) rethink(person, around);
        if (!upset || person.job.kind === "act") live(person, around, dt);
        if (!person.active) continue;
        if (person.mood === "dive") steer(person, Math.atan2(-dodge.dx, -dodge.dz), dt, 12);
        else if (person.mood === "glare" && person.eye) steer(person, Math.atan2(-(person.eye.x - person.x), -(person.eye.z - person.z)), dt, 6);
        hold(person, dodge, dt);
        // Boots on the ground: the road is lower than the pavement.
        if (upset || person.ox || person.oz) {
          const ground = roadDistance(person.x + person.ox, person.z + person.oz) > 0 ? CURB_HEIGHT : 0;
          if (person.job.kind !== "spot" || !spots[person.job.spot]!.lift) person.lift += (ground - person.lift) * Math.min(1, dt * 10);
        }
      }
    },
    /** Someone for an event. They do as `person.doing` and its place say, until dismissed. */
    hire(spot: Point & { heading?: number }, doing: Doing, hour: number, only?: readonly string[]): Person | null {
      const person = take(spot, hour, only) ?? (only ? take(spot, hour) : null);
      if (!person) return null;
      person.job = { kind: "act" };
      person.heading = spot.heading ?? 0;
      person.doing = doing;
      return person;
    },
    /** Takes somebody out of the crowd for an event. */
    recruit(person: Person): Person {
      leaveJob(person);
      for (const other of people) if (other.job.kind === "walk" && other.job.leader === person) delete other.job.leader;
      person.job = { kind: "act" };
      person.pace = 0;
      return person;
    },
    /** Somebody comes walking along pavement `walk` to `distance`, from where the player cannot see them. */
    summon(walk: number, distance: number, around: Around, only?: readonly string[]): Person | null {
      let best: number | null = null;
      for (const near of nearWalks) {
        if (near.walk !== walk) continue;
        const gap = Math.abs(near.distance - distance);
        if (gap > 2 && gap < 75 && !inSight(around, lines[walk]!.at(near.distance)) && (best === null || gap < Math.abs(best - distance))) best = near.distance;
      }
      if (best === null) return null;
      const p = lines[walk]!.at(best);
      const person = take(p, around.hour, only) ?? (only ? take(p, around.hour) : null);
      if (!person) return null;
      const way = distance > best ? 1 : -1;
      person.job = { kind: "walk", walk, distance: best, way, aside: 0.2 };
      person.doing = "walk";
      person.heading = p.heading + (way > 0 ? 0 : Math.PI);
      return person;
    },
    /** The pavements near by, in steps of five metres. */
    pavements: () => nearWalks.filter(({ walk }) => !isMarketWalk(walk)).map(({ walk, distance }) => ({ walk, distance, place: places[walk]!, ...lines[walk]!.at(distance) })),
    free,
    /** Counts how often the player came to another part of town. */
    get arrivals() {
      return arrivals;
    },
    release,
    dismiss,
    inSight,
    wanted,
    nearSpots: () => nearSpots,
    spots,
  };
}
export type Crowd = ReturnType<typeof createCrowd>;
