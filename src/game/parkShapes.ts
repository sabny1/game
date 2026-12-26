// What the parks are built of: paths, benches, flower beds, pavilions, courts and swings.
import { createRandom, CURB_HEIGHT, type Town } from "./layout.ts";
import { courtSize, fromPark, type Park, PARKS, RING } from "./parks.ts";
import type { Point } from "./roads.ts";
import { Solids } from "./solids.ts";

const STONE = "#b8b0a0";
const EDGING = "#8d8779";
const TIMBER = "#6b4a2f";
const IRON = "#23302b";
const SIDES = 26;

/** Pavilion posts, swing frames and the like, to walk around. */
export function parkPosts(): (Point & { radius: number })[] {
  return PARKS.flatMap((park) => {
    if (park.kind === "grove") return [];
    if (park.kind === "court") {
      const { w, l } = courtSize(park.radius);
      const goal = Math.min(1.5, w * 0.4);
      return [-1, 1].flatMap((side) => [-goal, goal].map((x) => ({ ...fromPark(park, x, side * l), radius: 0.08 })));
    }
    if (park.kind === "garden") {
      if (park.radius < 15) return [{ ...fromPark(park, 0, 0), radius: 1.35 }];
      return [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ ...fromPark(park, x * 1.9, z * 1.9), radius: 0.12 })));
    }
    const s = playSize(park);
    return [
      ...[-1.9, 1.9].map((x) => ({ ...fromPark(park, x, -s), radius: 0.25 })),
      { ...fromPark(park, -s, s * 0.35), radius: 0.85 },
      { ...fromPark(park, -s, s * 0.35 + 1.5), radius: 0.5 },
      { ...fromPark(park, s, s * 0.45), radius: 0.3 },
    ];
  });
}
const playSize = ({ radius }: Park) => Math.min(4, radius * 0.27);

export function planParkPieces(benches: Town["benches"]) {
  const ground = new Solids();
  const lines = new Solids();
  const built = new Solids();
  const roofs = new Solids();
  const random = createRandom(77);

  /** A strip of ground between two circles; one with no hole is a disc. */
  const ring = (inner: number, outer: number, y: number, colour: string, on = ground) => {
    for (let k = 0; k < SIDES; k++) {
      const [a, b] = [(k / SIDES) * Math.PI * 2, ((k + 1) / SIDES) * Math.PI * 2];
      const [p, q] = [[Math.sin(a), Math.cos(a)], [Math.sin(b), Math.cos(b)]] as const;
      if (inner === 0) on.face([[0, y, 0], [p[0] * outer, y, p[1] * outer], [q[0] * outer, y, q[1] * outer]], colour);
      else on.face([[p[0] * inner, y, p[1] * inner], [p[0] * outer, y, p[1] * outer], [q[0] * outer, y, q[1] * outer], [q[0] * inner, y, q[1] * inner]], colour);
    }
  };
  const flatBox = (x0: number, x1: number, z0: number, z1: number, y: number, colour: string, on = ground) =>
    on.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], colour);

  PARKS.forEach((park, index) => {
    const { x, z, radius, facing, path, kind } = park;
    if (kind === "grove") return;
    const frame = { x, y: CURB_HEIGHT, z, facing };
    for (const solids of [ground, lines, built, roofs]) solids.at(frame);

    if (kind === "court") {
      const { w, l } = courtSize(radius);
      const [field, border] = index % 2 ? ["#2f6b52", "#8f4a35"] : ["#2d5f86", "#3f7a56"];
      flatBox(-w - 2, w + 2, -l - 1.2, l + 1.2, 0.012, border);
      flatBox(-w, w, -l, l, 0.02, field);
      flatBox(-1, 1, l + 1.2, path, 0.012, STONE);
      // Lines: outline, half way, circle, and the two boxes.
      const white = "#e9e6dc";
      for (const s of [-1, 1]) {
        flatBox(s * w - 0.04, s * w + 0.04, -l, l, 0.026, white, lines);
        flatBox(-w, w, s * l - 0.04, s * l + 0.04, 0.026, white, lines);
        const [bw, bl] = [w * 0.62, l * 0.24];
        flatBox(-bw, bw, s * (l - bl) - 0.04, s * (l - bl) + 0.04, 0.026, white, lines);
        for (const t of [-1, 1]) flatBox(t * bw - 0.04, t * bw + 0.04, Math.min(s * l, s * (l - bl)), Math.max(s * l, s * (l - bl)), 0.026, white, lines);
        // A goal, its frame striped like in every futsal hall.
        const goal = Math.min(1.5, w * 0.4);
        for (const t of [-goal, goal]) {
          for (let k = 0; k < 5; k++) built.box([0.09, 0.4, 0.09], [t, 0.2 + k * 0.4, s * l], k % 2 ? "#c23b2c" : "#efece4");
          built.box([0.05, 0.05, 0.9], [t, 0.05, s * (l + 0.45)], "#d8d5cc");
          built.face([[t - 0.02, 1.95, s * l], [t + 0.02, 1.95, s * l], [t + 0.02, 0.05, s * (l + 0.9)], [t - 0.02, 0.05, s * (l + 0.9)]], "#d8d5cc");
        }
        built.box([goal * 2 + 0.09, 0.09, 0.09], [0, 2.0, s * l], "#efece4").box([goal * 2, 0.05, 0.05], [0, 0.05, s * (l + 0.9)], "#d8d5cc");
      }
      ring(Math.min(1.8, w * 0.35) - 0.08, Math.min(1.8, w * 0.35), 0.026, white, lines);
      flatBox(-w, w, -0.04, 0.04, 0.026, white, lines);
      return;
    }

    // A path from the street to a round one, with short ones across.
    const round = radius * RING;
    const wide = radius > 15 ? 1 : 0.8;
    flatBox(-wide - 0.1, wide + 0.1, round, path, 0.01, EDGING);
    flatBox(-wide, wide, round, path, 0.016, STONE);
    ring(round - wide - 0.1, round + wide + 0.1, 0.01, EDGING);
    ring(round - wide, round + wide, 0.016, STONE);
    const middle = kind === "garden" ? Math.min(4, radius * 0.26) : playSize(park) + 1.6;
    for (const side of [-1, 1]) flatBox(-wide, wide, Math.min(side * middle, side * round), Math.max(side * middle, side * round), 0.013, STONE);
    if (kind === "garden") for (const side of [-1, 1]) flatBox(Math.min(side * middle, side * round), Math.max(side * middle, side * round), -wide, wide, 0.013, STONE);
    // Brick pillars mark the way in.
    for (const side of [-1, 1]) built.box([0.42, 1.15, 0.42], [side * (wide + 0.4), 0.575, radius - 0.3], "#8a4b36", "d").box([0.54, 0.1, 0.54], [side * (wide + 0.4), 1.2, radius - 0.3], "#cfc8b8");

    if (kind === "garden") {
      ring(0, middle, 0.018, "#a99f8d");
      if (radius >= 15) {
        // An open pavilion with a tiled roof, as in any village square.
        built.box([4.6, 0.3, 4.6], [0, 0.15, 0], "#9d8f7d", "d");
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) built.box([0.16, 2.5, 0.16], [sx * 1.9, 1.55, sz * 1.9], TIMBER).box([0.34, 0.22, 0.34], [sx * 1.9, 0.41, sz * 1.9], "#b7ae9c");
        for (const s of [-1, 1]) built.box([4.1, 0.16, 0.12], [0, 2.78, s * 1.9], TIMBER).box([0.12, 0.16, 4.1], [s * 1.9, 2.78, 0], TIMBER);
        built.face([[-2.6, 2.8, -2.6], [2.6, 2.8, -2.6], [2.6, 2.8, 2.6], [-2.6, 2.8, 2.6]], "#5a4029");
        roofs.roof(5.4, 5.4, 2.8, 1.75, "#9a4a30");
      } else {
        built.drum(1.3, 0.5, [0, 0, 0], "#b9ae9b", 14);
        built.drum(1.12, 0.02, [0, 0.5, 0], "#3a2c1e", 14);
      }
      // Four beds of flowers between the paths.
      for (let bed = 0; bed < 4; bed++) {
        const a = (bed + 0.5) * (Math.PI / 2);
        const [bx, bz] = [Math.sin(a) * (round - wide) * 0.7, Math.cos(a) * (round - wide) * 0.7];
        const size = Math.min(1.5, radius * 0.09);
        built.drum(size, 0.14, [bx, 0, bz], "#a59a87", 12).drum(size - 0.12, 0.02, [bx, 0.13, bz], "#33271a", 12);
        const petals = ["#d8433c", "#e9b32c", "#e6e1d3", "#b64a8c", "#e07a2f"][(index + bed) % 5]!;
        for (let k = 0; k < 26; k++) {
          const [turn, far] = [k * 2.4, Math.sqrt((k + 0.5) / 26) * (size - 0.2)];
          const [fx, fz] = [bx + Math.sin(turn) * far, bz + Math.cos(turn) * far];
          const high = 0.3 + random() * 0.16;
          const [tx, tz, r] = [(random() - 0.5) * 0.07, (random() - 0.5) * 0.07, 0.065 + random() * 0.03];
          const [ux, uz] = [Math.sin(turn) * 0.13, Math.cos(turn) * 0.13];
          built.face([[fx - ux, high * 0.75, fz - uz], [fx, 0.14, fz], [fx + ux, high * 0.75, fz + uz], [fx, high, fz]], "#3f5a22");
          built.face([[fx - r, high - tx, fz + r], [fx + r, high + tx, fz + r], [fx + r, high + tz, fz - r], [fx - r, high - tz, fz - r]], petals);
        }
      }
      return;
    }

    // Sand, swings, a slide and a seesaw.
    const s = playSize(park);
    ring(0, middle, 0.018, "#c9b083");
    ring(middle, middle + 0.16, 0.02, "#8a4b36");
    const [red, yellow, blue] = ["#c2402f", "#e0ac2b", "#2f6fa3"];
    for (const x of [-1.9, 1.9]) {
      for (const t of [-1, 1]) built.face([[x - 0.05, 0, -s + t * 0.75 + 0.05], [x + 0.05, 0, -s + t * 0.75 + 0.05], [x + 0.05, 2.3, -s + 0.05], [x - 0.05, 2.3, -s + 0.05]], red).face([[x + 0.05, 0, -s + t * 0.75 - 0.05], [x - 0.05, 0, -s + t * 0.75 - 0.05], [x - 0.05, 2.3, -s - 0.05], [x + 0.05, 2.3, -s - 0.05]], red);
      built.box([0.05, 0.05, 0.8], [x, 1.1, -s], red);
    }
    built.box([4, 0.09, 0.09], [0, 2.3, -s], yellow);
    for (const x of [-0.85, 0.85]) {
      built.box([0.5, 0.05, 0.22], [x, 0.5, -s], blue);
      for (const t of [-0.22, 0.22]) built.box([0.02, 1.78, 0.02], [x + t, 1.4, -s], "#4a4a48");
    }
    const [tx, tz] = [-s, s * 0.35];
    for (const px of [-0.5, 0.5]) for (const pz of [-0.5, 0.5]) built.box([0.09, 2.3, 0.09], [tx + px, 1.15, tz + pz], blue);
    built.box([1.1, 0.08, 1.1], [tx, 1.25, tz], yellow);
    roofs.roof(1.4, 1.4, 2.3, 0.6, red);
    // The chute runs towards the entrance; the ladder is behind.
    built.face([[tx - 0.3, 0.16, tz + 2.3], [tx + 0.3, 0.16, tz + 2.3], [tx + 0.3, 1.27, tz + 0.5], [tx - 0.3, 1.27, tz + 0.5]], yellow);
    built.face([[tx + 0.3, 0.1, tz + 2.3], [tx - 0.3, 0.1, tz + 2.3], [tx - 0.3, 1.2, tz + 0.5], [tx + 0.3, 1.2, tz + 0.5]], yellow);
    for (const side of [-0.32, 0.32]) {
      built.face([[tx + side + 0.03, 0.12, tz + 2.3], [tx + side + 0.03, 1.22, tz + 0.5], [tx + side + 0.03, 1.46, tz + 0.5], [tx + side + 0.03, 0.34, tz + 2.3]], red);
      built.face([[tx + side - 0.03, 1.22, tz + 0.5], [tx + side - 0.03, 0.12, tz + 2.3], [tx + side - 0.03, 0.34, tz + 2.3], [tx + side - 0.03, 1.46, tz + 0.5]], red);
      built.box([0.05, 1.25, 0.05], [tx + side, 0.62, tz - 0.75], red);
    }
    for (let k = 1; k < 5; k++) built.box([0.6, 0.04, 0.05], [tx, k * 0.26, tz - 0.75], "#d8d5cc");
    built.box([0.2, 0.5, 0.3], [s, 0.25, s * 0.45], blue);
    built.face([[s - 0.13, 0.32, s * 0.45 + 1.5], [s + 0.13, 0.32, s * 0.45 + 1.5], [s + 0.13, 0.76, s * 0.45 - 1.5], [s - 0.13, 0.76, s * 0.45 - 1.5]], yellow);
    built.face([[s + 0.13, 0.27, s * 0.45 + 1.5], [s - 0.13, 0.27, s * 0.45 + 1.5], [s - 0.13, 0.71, s * 0.45 - 1.5], [s + 0.13, 0.71, s * 0.45 - 1.5]], yellow);
  });

  for (const bench of benches) {
    built.at({ x: bench.x, y: CURB_HEIGHT, z: bench.z, facing: bench.facing });
    for (const side of [-0.62, 0.62]) built.box([0.06, 0.42, 0.4], [side, 0.21, 0], IRON, "d").box([0.06, 0.46, 0.06], [side, 0.65, -0.2], IRON);
    for (const z of [-0.13, 0, 0.13]) built.box([1.5, 0.035, 0.11], [0, 0.44, z], TIMBER);
    for (const y of [0.62, 0.77]) built.box([1.5, 0.1, 0.03], [0, y, -0.16], TIMBER);
  }
  return { ground: ground.build(), lines: lines.build(), built: built.build(), roofs: roofs.build() };
}
