// Every texture is drawn here at start-up. Nothing is downloaded.
import * as THREE from "three";
import { isLowPower } from "./world.ts";

const loaders = [false, true].map((flip) => {
  const loader = new THREE.ImageBitmapLoader();
  loader.setOptions({ imageOrientation: flip ? "flipY" : "none", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  return loader;
});
/** Half as wide and high takes a quarter of the memory, and on a phone nobody can tell. */
export async function shrunk<T extends ImageBitmap | HTMLImageElement>(image: T, most: number): Promise<T | ImageBitmap> {
  if (image.width <= most) return image;
  try {
    const small = await createImageBitmap(image, { resizeWidth: most, resizeHeight: Math.round((image.height * most) / image.width), resizeQuality: "medium", premultiplyAlpha: "none", colorSpaceConversion: "none" });
    if ("close" in image) image.close();
    return small;
  } catch {
    // Older browsers cannot resize; then it stays as it is.
    return image;
  }
}
/** Whoever asks for the same picture again gets the same one: it is unpacked, and kept, only once. */
const loaded = new Map<string, THREE.Texture>();
/**
 * A picture from a file, unpacked away from the page. The usual loader does that while drawing.
 * With `most` phones get it no wider than that, in dots. A page that takes too much memory is
 * shut by the iPhone without a word, so there the picture also goes once the graphics card has it.
 */
export function loadTexture(url: string, flip = true, most = Infinity): THREE.Texture {
  const key = `${url} ${flip} ${most}`;
  const known = loaded.get(key);
  if (known) return known;
  const texture = new THREE.Texture();
  loaded.set(key, texture);
  texture.flipY = false;
  loaders[Number(flip)]!.load(url, (image) => {
    void (isLowPower ? shrunk(image, most) : Promise.resolve(image)).then((ready) => {
      if (isLowPower) texture.onUpdate = () => ready.close();
      texture.image = ready;
      texture.needsUpdate = true;
    });
  });
  return texture;
}

export const SIGN_FONT = '"Overpass Variable", "Arial Narrow", sans-serif';

/** With `once` it is never painted again: phones get it half as wide, and let go of the canvas. */
function draw(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  once = false,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const size = once && isLowPower ? 0.5 : 1;
  canvas.width = width * size;
  canvas.height = height * size;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(size, size);
  paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  if (size < 1) texture.onUpdate = () => (canvas.width = canvas.height = 0);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** One picture drawn for one board. */
export const signCanvas = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D, width: number, height: number) => void) =>
  draw(width, height, (ctx) => paint(ctx, width, height));

// Every name is made up or simply says what is sold. No real business is shown.
const STRIPS = [
  ["TOKO BUKU", "Alat tulis · Buku pelajaran", "#1d5f9c", "#ffffff"],
  ["SALON", "Potong · Creambath · Rias", "#d2437a", "#fff3f7"],
  ["APOTEK", "Resep dokter & obat bebas", "#ffffff", "#168049"],
  ["PENJAHIT", "Jas · Kebaya · Permak", "#f4f1e8", "#7c2b22"],
  ["FOTOKOPI", "Jilid · Laminating · Print", "#f7d21e", "#b01f1f"],
  ["BENGKEL", "Servis · Oli · Ban", "#20242b", "#ffb21c"],
  ["WARUNG NASI", "Rawon · Soto · Pecel", "#c62f22", "#ffe9a8"],
  ["ELEKTRONIK", "TV · Kipas · Servis", "#f2f2f0", "#1b4fa3"],
  ["TOKO ROTI", "Hangat tiap pagi", "#8a4f22", "#ffe8bd"],
  ["OPTIK", "Periksa mata gratis", "#0f7f86", "#ffffff"],
  ["LAUNDRY", "Kiloan · Selimut · Jas", "#39a4d8", "#ffffff"],
  ["KUNCI & STEMPEL", "Bisa ditunggu", "#ffe11b", "#1c1c1c"],
  ["MAINAN ANAK", "Grosir & eceran", "#ea5b1f", "#fff6d8"],
  ["BIBIT TANAMAN", "Pupuk · Pot · Bunga", "#2e7a3a", "#f3ffe0"],
  ["PANGKAS RAMBUT", "Dewasa & anak", "#f4f4f1", "#c2252a"],
  ["ALAT TULIS", "Kantor & sekolah", "#1b8f5a", "#fffbe0"],
  ["TOKO KAIN", "Batik · Katun · Sprei", "#7a1f3d", "#ffe3c2"],
  ["TOKO BESI", "Paku · Pipa · Cat tembok", "#2b5f8f", "#ffe45c"],
  ["TOKO EMAS", "Jual · Beli · Tukar", "#b8901f", "#fffbe9"],
  ["SEPATU & TAS", "Obral tiap hari", "#e0231f", "#ffffff"],
  ["JAM & ARLOJI", "Ganti baterai di sini", "#1f2f55", "#f1d890"],
  ["ES CAMPUR", "Segar sejak pagi", "#e75b8b", "#fffbe6"],
  ["TOKO JAMU", "Beras kencur · Kunir asem", "#38702f", "#ffe98a"],
  ["SERVIS HP", "LCD · Baterai · Charger", "#101317", "#4fd2ff"],
  ["KACA & CERMIN", "Potong sesuai ukuran", "#dfe9ec", "#1f4b66"],
  ["TOKO SEPEDA", "Baru · Bekas · Suku cadang", "#f4f1ea", "#d2391f"],
  ["DEPOT BAKSO", "Bakso · Mi ayam", "#f3b61b", "#8c1a14"],
  ["PERCETAKAN", "Undangan · Spanduk · Nota", "#5b2a86", "#ffffff"],
  ["KERAMIK & CAT", "Lantai · Dinding · Atap", "#e9ecee", "#20548c"],
  ["TOKO KUE", "Lapis · Lumpur · Risoles", "#fbe9d2", "#a23a56"],
  ["AKI & DINAMO", "Setrum · Tukar tambah", "#d4201c", "#fff000"],
  ["DISEWAKAN", "Hubungi pemilik", "#f5f5f2", "#c2161b"],
] as const;
const BOARDS = [
  ["KOPI TUBRUK", "Panas, kental, pas.", "#3a1d12", "#ffd58a", "#a85a24"],
  ["MI PEDAS", "Berani level berapa?", "#d6241c", "#ffffff", "#ffb800"],
  ["SEMEN KUAT", "Rumah kokoh turun-temurun", "#1f4f8f", "#ffffff", "#8fb7e6"],
  ["TEH MELATI", "Teman sore keluarga", "#2f7a3e", "#fff7d6", "#b9d86a"],
  ["RUANG IKLAN", "Disewakan", "#e8e6df", "#8c8a83", "#d6d4cc"],
  ["SARUNG TENUN", "Motif baru tiap musim", "#5a1f4c", "#ffe2b8", "#c2548d"],
  ["CAT TEMBOK", "Tahan hujan, tahan panas", "#f2f0ea", "#1d3f7a", "#e4582b"],
  ["", "", "#dedbd2", "#8c8a83", "#cfccc2"],
] as const;
const BLADES = [
  ["OPTIK", "#0f7f86"], ["SALON", "#c2306a"], ["KOPI", "#4a2a1a"], ["APOTEK", "#168049"], ["FOTO", "#e0a412"],
  ["HOTEL", "#1f3f7f"], ["BATIK", "#7a1f3d"], ["KUE", "#c9562b"], ["JAMU", "#38702f"], ["KACA", "#4b7f96"],
  ["TAS", "#c42a22"], ["BUKU", "#1d5f9c"], ["GIGI", "#3a8fb7"], ["KAIN", "#6b2f7a"], ["TEH", "#4d7a2c"],
  ["ARLOJI", "#24324f"], ["SEPATU", "#b7352c"], ["ROTI", "#8a4f22"], ["LAS", "#2b2f36"], ["CAT", "#d06a1c"],
] as const;

const SHEET = 2048;
/** Where each kind of sign sits: columns, cell size and the height it starts at. */
const LAYOUT = {
  strip: { columns: 4, w: 512, h: 116, top: 0, count: STRIPS.length },
  board: { columns: 4, w: 512, h: 310, top: 928, count: BOARDS.length },
  blade: { columns: 20, w: 102, h: 256, top: 1548, count: BLADES.length },
} as const;
export type SignKind = keyof typeof LAYOUT;
const corner = (kind: SignKind, i: number) => {
  const { columns, w, h, top, count } = LAYOUT[kind];
  const n = i % count;
  return { x: (n % columns) * w, y: top + Math.floor(n / columns) * h, w, h };
};

/** Sign i as [u0, v0, u1, v1]. */
export function signUv(kind: SignKind, i: number): [number, number, number, number] {
  const { x, y, w, h } = corner(kind, i);
  return [(x + 1) / SHEET, 1 - (y + h - 1) / SHEET, (x + w - 1) / SHEET, 1 - (y + 1) / SHEET];
}

/** Sun and rain on printed plastic. */
function fade(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const wash = ctx.createLinearGradient(x, y, x, y + h);
  wash.addColorStop(0, "rgba(255,250,235,0.16)");
  wash.addColorStop(0.7, "rgba(255,250,235,0.02)");
  wash.addColorStop(1, "rgba(40,32,24,0.22)");
  ctx.fillStyle = wash;
  ctx.fillRect(x, y, w, h);
  for (let k = 0; k < 14; k++) {
    const at = (Math.sin(seed * 7.3 + k * 2.1) * 0.5 + 0.5) * w;
    ctx.fillStyle = `rgba(50,42,34,${0.03 + (k % 4) * 0.02})`;
    ctx.fillRect(x + at, y, 2 + (k % 3) * 2, h * (0.3 + ((k * 0.37) % 0.7)));
  }
}

/** Shop signs, advertisements and hanging signs in one texture. */
export function signAtlas() {
  return draw(SHEET, SHEET, (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    STRIPS.forEach(([text, line, back, front], i) => {
      const { x, y, w, h } = corner("strip", i);
      ctx.fillStyle = back;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = front;
      if (i % 3 === 0) ctx.fillRect(x, y + h - 14, w, 14);
      if (i % 3 === 1) {
        ctx.beginPath();
        ctx.arc(x + 52, y + h / 2, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = back;
        ctx.font = `800 42px ${SIGN_FONT}`;
        ctx.fillText(text[0]!, x + 52, y + h / 2 + 3);
        ctx.fillStyle = front;
      }
      const middle = x + (i % 3 === 1 ? 300 : w / 2);
      ctx.font = `800 ${text.length > 11 ? 48 : 60}px ${SIGN_FONT}`;
      ctx.fillText(text, middle, y + 44, i % 3 === 1 ? 390 : 480);
      ctx.font = `600 22px ${SIGN_FONT}`;
      ctx.fillText(line, middle, y + 86, 400);
      fade(ctx, x, y, w, h, i);
    });
    BOARDS.forEach(([text, line, back, front, mark], i) => {
      const { x, y, w, h } = corner("board", i);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = back;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = mark;
      ctx.beginPath();
      ctx.arc(x + w * (i % 2 ? 0.86 : 0.12), y + h * 0.8, h * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = front;
      ctx.font = `800 76px ${SIGN_FONT}`;
      ctx.fillText(text, x + w / 2, y + h * 0.42, w - 50);
      ctx.font = `600 32px ${SIGN_FONT}`;
      ctx.fillText(line, x + w / 2, y + h * 0.66, w - 70);
      // Sheets of printed plastic, joined.
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      for (let k = 1; k < 4; k++) ctx.fillRect(x + (w * k) / 4, y, 2, h);
      ctx.fillRect(x, y + h / 2, w, 2);
      ctx.restore();
      fade(ctx, x, y, w, h, i + 40);
    });
    BLADES.forEach(([text, back], i) => {
      const { x, y, w, h } = corner("blade", i);
      ctx.fillStyle = back;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#fffdf4";
      const step = Math.min(56, (h - 24) / text.length);
      ctx.font = `800 ${Math.round(step * 1.05)}px ${SIGN_FONT}`;
      [...text].forEach((letter, k) => ctx.fillText(letter, x + w / 2, y + h / 2 + (k - (text.length - 1) / 2) * step + 2));
      fade(ctx, x, y, w, h, i + 70);
    });
  }, true);
}

export const PLATE_COLUMNS = 4;
/** Street name plates in a grid, white on the green of road signs. */
export function streetNames(names: readonly string[]) {
  const [w, h] = [512, 100];
  return draw(w * PLATE_COLUMNS, Math.ceil(names.length / PLATE_COLUMNS) * h, (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    names.forEach((name, i) => {
      const [x, y] = [(i % PLATE_COLUMNS) * w, Math.floor(i / PLATE_COLUMNS) * h];
      ctx.fillStyle = "#0b5a4c";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = ctx.fillStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
      ctx.font = `800 ${name.length > 18 ? 42 : 54}px ${SIGN_FONT}`;
      ctx.fillText(name.toUpperCase(), x + w / 2, y + h / 2 + 4, w - 46);
    });
  }, true);
}

/** Painted curb stones with chipped paint, repeating every two metres. */
export function curbTexture() {
  // Cast concrete. Paint comes from the vertex colours.
  const texture = draw(256, 64, (ctx) => {
    ctx.fillStyle = "#e6e1d8";
    ctx.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 1500; i++) {
      const grey = 95 + Math.random() * 110;
      ctx.fillStyle = `rgba(${grey},${grey * 0.96},${grey * 0.9},${Math.random() * 0.4})`;
      const size = Math.random() * 6;
      ctx.fillRect(Math.random() * 256, Math.random() * 64, size * 1.6, size * 0.6);
    }
    // Tyres scrape the edge, and dirt gathers in the gutter.
    ctx.fillStyle = "rgba(38, 33, 28, 0.6)";
    ctx.fillRect(0, 57, 256, 7);
    ctx.fillStyle = "rgba(38, 33, 28, 0.28)";
    ctx.fillRect(0, 44, 256, 13);
    ctx.fillStyle = "rgba(30, 26, 22, 0.7)";
    for (const x of [0, 128]) ctx.fillRect(x, 0, 2, 64);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** A canvas that is redrawn while the game runs, such as a price board. */
export function liveTexture(width: number, height: number) {
  const texture = draw(width, height, () => {});
  const ctx = (texture.image as HTMLCanvasElement).getContext("2d")!;
  return {
    texture,
    redraw(paint: (ctx: CanvasRenderingContext2D) => void) {
      paint(ctx);
      texture.needsUpdate = true;
    },
  };
}
