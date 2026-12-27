// What the shop at the petrol station sells: which piece stands where on its shelves, and the
// pictures on the packs. Sizes and prices are in goods.json, the models come from
// scripts/blender/goods.py. Every name and drawing is made up, and all of it costs play money.
import list from "./goods.json" with { type: "json" };
import plan from "./station.json" with { type: "json" };
import { SIGN_FONT } from "./textures.ts";

export type GoodId = keyof typeof list.goods;
export interface Good {
  shape: string;
  /** Width, height and depth in metres. Round things have no depth. */
  size: number[];
  zone: string;
  name: string;
  /** Play rupiah. */
  price: number;
  /** How much good it does, next to a whole meal, or to a rest. */
  food?: number;
  drink?: number;
}
export const GOODS = list.goods as unknown as Record<GoodId, Good>;
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

export interface Slot {
  good: GoodId;
  /** Where it stands, seen from the middle of the station, and the turn about y. */
  x: number; y: number; z: number; turn: number;
  /** The way out of the shelf. */
  outX: number; outZ: number;
  /** How many more stand behind it. */
  behind: number;
  /** Behind which door of the cold cabinets. */
  door: number;
}
const chance = (n: number) => Math.abs(Math.sin(n * 127.1 + 31.7) * 43758.5453) % 1;

/** Fills the shelves of scripts/blender/station.py from one end to the other, a few of the same side by side. */
export function planSlots(): Slot[] {
  const slots: Slot[] = [];
  plan.shelves.forEach((shelf, row) => {
    const [x0, y, z0] = shelf.from as [number, number, number];
    const [x1, , z1] = shelf.to as [number, number, number];
    const long = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
    const [outX, outZ] = [Math.sin(shelf.face), Math.cos(shelf.face)];
    const fits = GOOD_IDS.filter((id) => GOODS[id].size[1]! < shelf.high && (GOODS[id].zone === shelf.zone || (shelf.zone === "meal" && id === "wafers")));
    const door = shelf.zone === "drink" ? plan.doors.findIndex(([x]) => x0 > x! - 0.05 && x0 < x! + 0.75) : -1;
    let [at, k] = [0, shelf.zone === "drink" ? row * 3 + Math.floor(row / 10) : row];
    while (true) {
      const good = fits[k++ % fits.length]!;
      const [wide, , thick] = GOODS[good].size as [number, number, number];
      const step = wide + 0.014;
      if (at + step > long) break;
      for (let n = shelf.zone === "drink" ? 4 : 3; n > 0 && at + step <= long; n--, at += step) {
        const seed = slots.length + row * 7.3;
        const along = at + step / 2;
        const deep = (thick || wide) + 0.012;
        slots.push({
          good, y, door, outX, outZ, turn: shelf.face + (chance(seed) - 0.5) * 0.14,
          x: x0 + dx * along - outX * deep * 0.5 * (1 + chance(seed + 5) * 0.2), z: z0 + dz * along - outZ * deep * 0.5 * (1 + chance(seed + 5) * 0.2),
          behind: Math.max(0, Math.floor(shelf.deep / deep) - 1),
        });
      }
      // The last bit of the shelf stays bare rather than starting something that does not fit.
      at += 0.01;
    }
  });
  return slots;
}

// ---- The packs ----

const FIELD = 512;
export const LABELS = FIELD * 4;
type Ctx = CanvasRenderingContext2D;

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, turn = 0) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
};
function wash(ctx: Ctx, w: number, h: number, top: string, low: string) {
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, top);
  fade.addColorStop(1, low);
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, w + 2, h + 2);
}
function words(ctx: Ctx, text: string, x: number, y: number, size: number, ink: string, { weight = 700, most, edge, tilt = 0, thick = 0.16 }: { weight?: number; most?: number; edge?: string; tilt?: number; thick?: number } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.font = `${weight} ${size}px ${SIGN_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = size * thick;
    ctx.strokeText(text, 0, 0, most);
  }
  ctx.fillStyle = ink;
  ctx.fillText(text, 0, 0, most);
  ctx.restore();
}
/** Rays from behind the name, as snacks have them. */
function rays(ctx: Ctx, x: number, y: number, far: number, colour: string) {
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = colour;
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
    ctx.lineTo(x + Math.cos(a + 0.17) * far, y + Math.sin(a + 0.17) * far);
    ctx.fill();
  }
  ctx.restore();
}
function bars(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#111111";
  for (let k = 0; k < 24; k++) if (chance(k + w) > 0.42) ctx.fillRect(x + w * 0.06 + (k * w * 0.88) / 24, y + h * 0.08, (w / 24) * (0.4 + chance(k) * 0.6), h * 0.8);
}
type Bite = (ctx: Ctx, size: number, k: number) => void;
/** A heap of whatever is inside. */
function heap(ctx: Ctx, x: number, y: number, w: number, h: number, size: number, many: number, bite: Bite) {
  for (let k = 0; k < many; k++) {
    const up = 1 - k / many;
    ctx.save();
    ctx.translate(x + (chance(k + 0.3) - 0.5) * w * (1.05 - up * 0.65), y - up * h);
    ctx.rotate((chance(k + 9) - 0.5) * 2.6);
    ctx.shadowColor = "rgb(40 14 0 / 0.55)";
    ctx.shadowBlur = size * 0.8;
    ctx.shadowOffsetY = size * 0.5;
    bite(ctx, size * (0.85 + chance(k + 4) * 0.35), k);
    ctx.restore();
  }
}
const chip = (light: string, dark: string, dots: string): Bite => (ctx, size, k) => {
  const shade = ctx.createLinearGradient(-size, -size, size, size);
  shade.addColorStop(0, light);
  shade.addColorStop(1, dark);
  ctx.fillStyle = shade;
  oval(ctx, 0, 0, size, size * (0.62 + chance(k) * 0.25));
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = dots;
  for (let n = 0; n < 9; n++) {
    oval(ctx, (chance(k * 9 + n) - 0.5) * size * 1.3, (chance(k * 5 + n + 2) - 0.5) * size * 0.8, size * 0.11, size * 0.08, n);
    ctx.fill();
  }
};
const ring: Bite = (ctx, size, k) => {
  ctx.lineWidth = size * 0.46;
  ctx.strokeStyle = k % 3 ? "#e6b45a" : "#cf9238";
  oval(ctx, 0, 0, size * 0.72, size * 0.6);
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = size * 0.1;
  ctx.strokeStyle = "rgb(255 240 190 / 0.7)";
  oval(ctx, -size * 0.06, -size * 0.09, size * 0.72, size * 0.6);
  ctx.stroke();
  ctx.fillStyle = "#24502c";
  for (let n = 0; n < 5; n++) {
    const a = n * 1.3 + k;
    oval(ctx, Math.cos(a) * size * 0.72, Math.sin(a) * size * 0.6, size * 0.09, size * 0.05, a);
    ctx.fill();
  }
};
const nut: Bite = (ctx, size) => {
  ctx.fillStyle = "#c98a45";
  oval(ctx, 0, 0, size, size * 0.62);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#e9bd7d";
  oval(ctx, -size * 0.25, -size * 0.2, size * 0.42, size * 0.2, -0.3);
  ctx.fill();
};
const wafer: Bite = (ctx, size) => {
  for (let n = 0; n < 5; n++) {
    ctx.fillStyle = n % 2 ? "#5a2c14" : "#e6b970";
    ctx.fillRect(-size * 1.3, -size * 0.5 + n * size * 0.2, size * 2.6, size * 0.21);
    ctx.shadowColor = "transparent";
  }
};
const bun: Bite = (ctx, size) => {
  const crust = ctx.createRadialGradient(-size * 0.3, -size * 0.4, size * 0.1, 0, 0, size * 1.2);
  crust.addColorStop(0, "#f3c274");
  crust.addColorStop(0.6, "#c87a2c");
  crust.addColorStop(1, "#8a4714");
  ctx.fillStyle = crust;
  oval(ctx, 0, 0, size * 1.2, size * 0.78);
  ctx.fill();
};

/** The way most bags of snacks look: welded ends, rays, a big name at a slant, a heap of it below. */
function snack(ctx: Ctx, w: number, h: number, art: { top: string; low: string; ray: string; ink: string; edge: string; ribbon: string; name: string; what: string; taste: string; grams: string; bite: Bite; size: number; many: number }) {
  wash(ctx, w, h, art.top, art.low);
  rays(ctx, w / 2, h * 0.34, h, art.ray);
  heap(ctx, w / 2, h * 0.9, w * 0.86, h * 0.27, art.size, art.many, art.bite);
  words(ctx, art.name, w / 2, h * 0.29, w * 0.27, art.ink, { weight: 900, most: w * 0.88, edge: art.edge, tilt: -0.09 });
  words(ctx, art.what, w / 2, h * 0.43, w * 0.088, art.ink, { weight: 800, most: w * 0.8, edge: art.edge, tilt: -0.09 });
  ctx.fillStyle = art.ribbon;
  ctx.beginPath();
  ctx.roundRect(w * 0.17, h * 0.5, w * 0.66, h * 0.068, h * 0.03);
  ctx.fill();
  words(ctx, art.taste, w / 2, h * 0.536, w * 0.07, "#ffffff", { weight: 700, most: w * 0.6 });
  words(ctx, art.grams, w * 0.84, h * 0.905, w * 0.052, "#ffffff", { weight: 700, edge: "rgb(0 0 0 / 0.55)" });
  // The welds are a little darker, with fine lines.
  for (const y of [0, h * 0.938]) {
    ctx.fillStyle = "rgb(0 0 0 / 0.2)";
    ctx.fillRect(0, y, w, h * 0.062);
    ctx.fillStyle = "rgb(255 255 255 / 0.16)";
    for (let k = 0; k < 7; k++) ctx.fillRect(0, y + (k * h * 0.062) / 7, w, h * 0.003);
  }
}
/** Goes all the way round something. What faces the front is in the middle. */
function sleeve(ctx: Ctx, w: number, h: number, art: { top: string; low: string; name: string; what: string; ink: string; edge?: string; band: string; more?: (ctx: Ctx, x: number) => void }) {
  wash(ctx, w, h, art.top, art.low);
  for (const x of [w / 2, 0, w]) art.more?.(ctx, x);
  ctx.fillStyle = art.band;
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  for (const x of [w / 2, w * 1.0, 0]) {
    words(ctx, art.name, x, h * 0.4, Math.min(h * 0.34, w * 0.1), art.ink, { weight: 900, most: w * 0.34, edge: art.edge });
    words(ctx, art.what, x, h * 0.66, Math.min(h * 0.13, w * 0.042), art.ink, { weight: 700, most: w * 0.32, edge: art.edge });
  }
  bars(ctx, w * 0.22, h * 0.14, w * 0.09, h * 0.24);
  ctx.fillStyle = art.ink;
  for (let k = 0; k < 7; k++) ctx.fillRect(w * 0.71, h * (0.14 + k * 0.07), w * (0.06 + chance(k) * 0.045), Math.max(0.6, h * 0.014));
}
const leaf = (ctx: Ctx, x: number, y: number, size: number, turn: number, colour: string) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.quadraticCurveTo(0, -size * 0.75, size, 0);
  ctx.quadraticCurveTo(0, size * 0.75, -size, 0);
  ctx.fill();
  ctx.restore();
};
const hills = (ctx: Ctx, x: number, w: number, h: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x - w, h);
  ctx.lineTo(x - w * 0.45, h * 0.52);
  ctx.lineTo(x - w * 0.2, h * 0.72);
  ctx.lineTo(x + w * 0.2, h * 0.36);
  ctx.lineTo(x + w, h);
  ctx.fill();
};

/** Each draws on a field of as many millimetres as the pack has. */
const ART: Record<GoodId, (ctx: Ctx, w: number, h: number) => void> = {
  tempe: (ctx, w, h) => snack(ctx, w, h, { top: "#f3b51d", low: "#c4480f", ray: "#fff0a8", ink: "#fffdf2", edge: "#7c1d08", ribbon: "#2b6a34", name: "Kripso", what: "KERIPIK TEMPE", taste: "Daun jeruk", grams: "65 g", bite: chip("#f0cf86", "#c98d3c", "#8c5a22"), size: 15, many: 34 }),
  cassava: (ctx, w, h) => snack(ctx, w, h, { top: "#c3201e", low: "#5c0a12", ray: "#ff8a55", ink: "#ffe25a", edge: "#3b0508", ribbon: "#111111", name: "Singkongo", what: "KERIPIK SINGKONG", taste: "Balado pedas", grams: "70 g", bite: chip("#ffd98a", "#e2762c", "#b01f10"), size: 16, many: 32 }),
  rings: (ctx, w, h) => snack(ctx, w, h, { top: "#1c9a78", low: "#0a4c50", ray: "#b6f5c9", ink: "#ffffff", edge: "#063a3b", ribbon: "#e2571c", name: "Gurilap", what: "CINCIN JAGUNG", taste: "Rumput laut", grams: "48 g", bite: ring, size: 13, many: 36 }),
  peanuts: (ctx, w, h) => snack(ctx, w, h, { top: "#2b57ad", low: "#132a63", ray: "#9fc4ff", ink: "#ffffff", edge: "#0c1b45", ribbon: "#d8a017", name: "Jogo", what: "KACANG PANGGANG", taste: "Bawang gurih", grams: "80 g", bite: nut, size: 6.5, many: 60 }),
  wafers: (ctx, w, h) => {
    const front = w * (118 / 163);
    wash(ctx, w, h, "#fbe7bd", "#f0b64e");
    rays(ctx, front / 2, h * 0.3, h, "#ffffff");
    heap(ctx, front / 2, h * 0.88, front * 0.72, h * 0.25, 12, 14, wafer);
    words(ctx, "Lapis", front / 2, h * 0.2, front * 0.27, "#5b1f0c", { weight: 900, edge: "#fff6dd" });
    words(ctx, "Rame", front / 2, h * 0.34, front * 0.27, "#c8321a", { weight: 900, edge: "#fff6dd" });
    words(ctx, "Wafer cokelat, 12 pcs", front / 2, h * 0.47, front * 0.08, "#5b1f0c", { weight: 700 });
    ctx.fillStyle = "#5b1f0c";
    ctx.fillRect(front, 0, w - front, h);
    words(ctx, "Lapis Rame", front + (w - front) / 2, h * 0.42, (w - front) * 0.42, "#fbe7bd", { weight: 900, tilt: -Math.PI / 2 });
    bars(ctx, front + 7, h * 0.76, w - front - 14, h * 0.13);
  },
  chocolate: (ctx, w, h) => {
    wash(ctx, w, h, "#4a2413", "#2a120a");
    ctx.fillStyle = "#d9a441";
    ctx.fillRect(0, h * 0.16, w, h * 0.012);
    ctx.fillRect(0, h * 0.83, w, h * 0.012);
    words(ctx, "Cokmil", w / 2, h * 0.47, w * 0.68, "#f6dfa9", { weight: 900, most: h * 0.52, tilt: -Math.PI / 2 });
    words(ctx, "dark milk 40 g", w * 0.86, h * 0.47, w * 0.15, "#d9a441", { weight: 600, tilt: -Math.PI / 2 });
  },
  bread: (ctx, w, h) => {
    wash(ctx, w, h, "#fdf4df", "#f7d99a");
    heap(ctx, w / 2, h * 0.88, w * 0.55, h * 0.2, 24, 5, bun);
    ctx.fillStyle = "#c2411f";
    ctx.beginPath();
    ctx.roundRect(w * 0.1, h * 0.14, w * 0.8, h * 0.33, 10);
    ctx.fill();
    words(ctx, "Roti Bantal", w / 2, h * 0.27, w * 0.15, "#fff6e0", { weight: 900, most: w * 0.74 });
    words(ctx, "isi cokelat, lembut tiap pagi", w / 2, h * 0.395, w * 0.058, "#ffd98a", { weight: 600, most: w * 0.7 });
    for (const y of [0, h * 0.938]) {
      ctx.fillStyle = "#c2411f";
      ctx.fillRect(0, y, w, h * 0.062);
    }
  },
  noodles: (ctx, w, h) =>
    sleeve(ctx, w, h, {
      top: "#fff3d8", low: "#ffd27a", name: "Mi Seruput", what: "RASA SOTO AYAM", ink: "#b3231a", edge: "#fff8e6", band: "#1f7a4d",
      more: (c, x) => {
        c.strokeStyle = "#e2a02c";
        c.lineWidth = 2.6;
        for (let k = 0; k < 6; k++) {
          c.beginPath();
          c.arc(x, h * 0.96, 14 + k * 6, Math.PI * 1.08, Math.PI * 1.92);
          c.stroke();
        }
      },
    }),
  water: (ctx, w, h) => sleeve(ctx, w, h, { top: "#e8f6fb", low: "#8fcbe4", name: "Banyu Wening", what: "AIR MINERAL 600 ml", ink: "#0f4a86", edge: "#f4fbfe", band: "#0f4a86", more: (c, x) => hills(c, x, 42, h * 0.86, "#5ea9cf") }),
  tea: (ctx, w, h) =>
    sleeve(ctx, w, h, { top: "#f6e6b4", low: "#e1b44b", name: "Teh Sore", what: "MELATI 350 ml", ink: "#5a2408", edge: "#fbf0cf", band: "#1f5d38", more: (c, x) => [[-34, 0.3, 0.5], [34, 0.28, -0.5], [-38, 0.6, -0.3], [37, 0.62, 0.4]].forEach(([dx, y, turn]) => leaf(c, x + dx!, h * y!, 8, turn!, "#2f7a45")) }),
  orange: (ctx, w, h) =>
    sleeve(ctx, w, h, {
      top: "#ffb02e", low: "#f0660f", name: "Jeruk Batu", what: "SARI JERUK 350 ml", ink: "#ffffff", edge: "#a83a06", band: "#2f7a2e",
      more: (c, x) => {
        c.fillStyle = "#ffd36a";
        for (const dx of [-36, 36]) {
          oval(c, x + dx, h * 0.55, 11, 11);
          c.fill();
        }
        leaf(c, x - 30, h * 0.3, 7, -0.6, "#2f7a2e");
        leaf(c, x + 30, h * 0.3, 7, 0.6, "#2f7a2e");
      },
    }),
  ion: (ctx, w, h) =>
    sleeve(ctx, w, h, {
      top: "#1f5fc4", low: "#0b2f78", name: "ION LARI", what: "SPORTS DRINK 500 ml", ink: "#ffffff", edge: "#0a2560", band: "#e9eef5",
      more: (c, x) => {
        c.fillStyle = "#7fd0ff";
        for (const k of [0, 1, 2]) {
          c.beginPath();
          c.moveTo(x - 40 + k * 7, h * 0.8);
          c.lineTo(x - 28 + k * 7, h * 0.12);
          c.lineTo(x - 25 + k * 7, h * 0.12);
          c.lineTo(x - 37 + k * 7, h * 0.8);
          c.fill();
        }
      },
    }),
  soda: (ctx, w, h) =>
    sleeve(ctx, w, h, {
      top: "#7c1430", low: "#3a0716", name: "Sarsa", what: "KAWI SODA 330 ml", ink: "#ffe9c2", edge: "#2a0410", band: "#d9a441",
      more: (c, x) => {
        c.fillStyle = "rgb(255 210 160 / 0.4)";
        for (let k = 0; k < 26; k++) {
          oval(c, x + (chance(k) - 0.5) * 80, h * (0.12 + chance(k + 3) * 0.7), 0.8 + chance(k + 6) * 2.2, 0.8 + chance(k + 6) * 2.2);
          c.fill();
        }
      },
    }),
  coffee: (ctx, w, h) => sleeve(ctx, w, h, { top: "#efe2c8", low: "#c79a62", name: "Melek", what: "KOPI SUSU 240 ml", ink: "#2d1408", edge: "#f6ecd9", band: "#2d1408", more: (c, x) => hills(c, x, 30, h * 0.86, "rgb(90 44 18 / 0.5)") }),
  milk: (ctx, w, h) => {
    const front = w * (62 / 104);
    wash(ctx, w, h, "#ffffff", "#d7ecfa");
    hills(ctx, front / 2, 34, h * 1.02, "#58ab5a");
    ctx.fillStyle = "#1f62b5";
    ctx.fillRect(0, 0, w, h * 0.13);
    words(ctx, "Susu", front / 2, h * 0.27, front * 0.33, "#1f62b5", { weight: 900 });
    words(ctx, "Pagi", front / 2, h * 0.44, front * 0.33, "#d8482f", { weight: 900 });
    words(ctx, "segar 250 ml", front / 2, h * 0.57, front * 0.12, "#23415f", { weight: 700 });
    ctx.fillStyle = "#1f62b5";
    ctx.fillRect(front, 0, w - front, h);
    bars(ctx, front + 8, h * 0.62, w - front - 16, h * 0.18);
    words(ctx, "Susu Pagi", front + (w - front) / 2, h * 0.32, 9, "#ffffff", { weight: 800, most: w - front - 6 });
  },
};

/** All packs side by side, four by four, with plain colours in the last field. */
export function paintLabels(ctx: Ctx) {
  GOOD_IDS.forEach((id, i) => {
    const { shape, size } = GOODS[id];
    const [w, h, d] = size.map((v) => v * 1000) as [number, number, number];
    const round = shape === "bottle" || shape === "can" || shape === "cup";
    const [wide, high] = [round ? Math.PI * w * (shape === "cup" ? 0.86 : 1) : shape === "box" || shape === "carton" ? w + d : w, shape === "bottle" ? h * 0.32 : shape === "can" ? h * 0.85 : h];
    ctx.save();
    ctx.beginPath();
    ctx.rect((i % 4) * FIELD, Math.floor(i / 4) * FIELD, FIELD, FIELD);
    ctx.clip();
    ctx.translate((i % 4) * FIELD, Math.floor(i / 4) * FIELD);
    ctx.scale(FIELD / wide, FIELD / high);
    ART[id](ctx, wide, high);
    ctx.restore();
  });
  list.swatches.forEach((colour, k) => {
    ctx.fillStyle = colour;
    ctx.fillRect(3 * FIELD + ((k % 4) * FIELD) / 4, 3 * FIELD + (Math.floor(k / 4) * FIELD) / 4, FIELD / 4, FIELD / 4);
  });
}
