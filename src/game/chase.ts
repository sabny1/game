// The camera behind the player's bike and car: it swings after the way things move rather
// than the way they point, falls back and widens with speed, and trembles a little.
import { type Point } from "./layout.ts";
import { clearWay, type planWalls, type Post } from "./walk.ts";

export interface Chase {
  yaw: number;
  /** Metres to the camera, after walls had their say. */
  back: number;
  /** 0 standing, 1 as fast as it gets. */
  rush: number;
  time: number;
  /** Metres to the right, round a post. */
  aside: number;
}
/** Degrees that the lens opens at full speed. Half of that is there at the pace of a busy street. */
const WIDEST = 14;
export const createChase = (): Chase => ({ yaw: 0, back: 4, rush: 0, time: 0, aside: 0 });

export interface Followed extends Point {
  heading: number;
  speed: number;
  /** Metres per second to the left, in a slide. */
  slide?: number;
  /** Seconds since the last knock and how hard it was, 0 to 1. */
  sinceHit: number;
  hit?: number;
}
export interface Rig {
  back: number;
  high: number;
  /** Height of the spot it looks at. */
  aim: number;
  /** How quickly it swings round. */
  quick: number;
  /** Speed at which everything is at its strongest. */
  top: number;
}
export const BIKE_RIG: Rig = { back: 3.7, high: 1.75, aim: 1.05, quick: 5.5, top: 25 };
export const CAR_RIG: Rig = { back: 5.6, high: 1.85, aim: 0.95, quick: 4.6, top: 46 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Thinner things than this may stand in the picture: they fade. */
const THICK = 0.45;
/** Thousands stand in town; only those around the player are looked at, and picked again after a few metres. */
const around = { of: null as readonly Post[] | null, count: 0, x: 0, z: 0, near: [] as Post[] };
function postsNear({ x, z }: Point, posts: readonly Post[]): readonly Post[] {
  if (posts.length < 60) return posts;
  if (around.of !== posts || around.count !== posts.length || Math.abs(x - around.x) > 4 || Math.abs(z - around.z) > 4)
    Object.assign(around, { of: posts, count: posts.length, x, z, near: posts.filter((post) => Math.abs(post.x - x) < 24 && Math.abs(post.z - z) < 24) });
  return around.near;
}

/**
 * Moves a camera at `at` out of trunks and posts. `from` is who it looks at: things too thick
 * to see through bring it closer, as walls do. Gives the free part of the way as well.
 */
export function keepClear(from: Point, at: Point, all: readonly Post[], room = 0.32) {
  const posts = postsNear(from, all);
  const [dx, dz] = [at.x - from.x, at.z - from.z];
  const long = Math.hypot(dx, dz) || 1;
  let free = 1;
  for (const post of posts) {
    if (post.radius < THICK || Math.abs(post.x - from.x) > 9 || Math.abs(post.z - from.z) > 9) continue;
    const reach = post.radius + room;
    const along = ((post.x - from.x) * dx + (post.z - from.z) * dz) / long;
    const off = Math.abs((post.x - from.x) * dz - (post.z - from.z) * dx) / long;
    // Someone who stands right against it is not behind it.
    if (off >= reach || along <= 0 || Math.hypot(post.x - from.x, post.z - from.z) < reach) continue;
    free = Math.min(free, Math.max(0.15, (along - Math.sqrt(reach * reach - off * off)) / long));
  }
  let [x, z] = [from.x + dx * free, from.z + dz * free];
  for (const post of posts) {
    const [ox, oz] = [x - post.x, z - post.z];
    const reach = post.radius + room;
    if (Math.abs(ox) > reach || Math.abs(oz) > reach) continue;
    const gap = Math.hypot(ox, oz);
    if (gap >= reach) continue;
    // Straight aside, to whichever side it is on already.
    const side = Math.sign(ox * dz - oz * dx) || 1;
    const shift = Math.sqrt(reach * reach - ((ox * dx + oz * dz) / long) ** 2) - Math.abs(ox * dz - oz * dx) / long;
    x += (dz / long) * side * shift;
    z -= (dx / long) * side * shift;
  }
  return { x, z, free };
}

/** Three waves that never line up, between -1 and 1. */
const tremble = (t: number, k: number) => (Math.sin(t * 31 + k) + Math.sin(t * 47.3 + k * 2.1) + Math.sin(t * 71.7 + k * 3.7)) / 3;

/** Where the camera goes and where it looks. `still` leaves out all shaking. */
export function stepChase(chase: Chase, body: Followed, rig: Rig, look: { yaw: number; pitch: number }, floor: number, walls: ReturnType<typeof planWalls>, posts: readonly Post[], still: boolean, dt: number) {
  const { speed, slide = 0 } = body;
  const drift = Math.abs(speed) > 3 ? Math.atan2(slide, Math.abs(speed)) : 0;
  chase.yaw += wrap(body.heading + drift * 0.55 - chase.yaw) * (1 - Math.exp(-dt * rig.quick));
  const rush = smooth(Math.min(1, Math.max(0, (Math.abs(speed) / rig.top - 0.2) / 0.8)));
  chase.rush += (rush - chase.rush) * (1 - Math.exp(-dt * 2.2));
  chase.time += dt;

  const yaw = chase.yaw + look.yaw;
  const pitch = Math.max(-0.5, Math.min(0.35, look.pitch));
  const wanted = (rig.back + chase.rush * rig.back * 0.14) * Math.cos(pitch);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const behind = { x: body.x + sin * wanted, z: body.z + cos * wanted };
  const free = wanted * Math.min(clearWay(body, behind, walls, 0.3), keepClear(body, behind, posts).free);
  chase.back = free < chase.back ? free : chase.back + (free - chase.back) * Math.min(1, dt * 3);
  const high = Math.max(0.35, rig.high - Math.tan(pitch) * wanted - chase.rush * 0.15);

  const knock = Math.max(0, 0.45 - body.sinceHit) * 2.2 * (body.hit ?? 0.5);
  const shake = still ? 0 : chase.rush * chase.rush * 0.018 + knock * 0.12;
  const t = chase.time;
  // It slides around a post instead of jumping, and comes back just as gently.
  const spot = { x: body.x + sin * chase.back, z: body.z + cos * chase.back };
  const clear = keepClear(body, spot, posts);
  const aside = (clear.x - spot.x) * cos - (clear.z - spot.z) * sin;
  chase.aside += (aside - chase.aside) * (1 - Math.exp(-dt * (Math.abs(aside) > Math.abs(chase.aside) ? 14 : 4)));
  const at = {
    x: spot.x + cos * (chase.aside + tremble(t, 1) * shake),
    y: floor + high + tremble(t, 5) * shake,
    z: spot.z - sin * (chase.aside + tremble(t, 1) * shake),
  };
  // Look over it, at the road ahead.
  const ahead = 1.2 + chase.rush * 2;
  const down = Math.atan2(at.y - floor - rig.aim, chase.back + ahead);
  return { at, yaw, pitch: -down + tremble(t, 9) * shake * 0.12, wider: WIDEST * (1 - Math.exp(-((Math.abs(speed) / (rig.top * 0.52)) ** 1.5))) };
}
