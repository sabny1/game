// What is written in and on the workshop, painted by hand as far as a canvas can.
import * as THREE from "three";
import { SIGN_FONT } from "../game/textures.ts";

/** Made up by us. Changing it here changes it everywhere in the building. */
export const NAME = "BENGKEL RODA TEDUH";

export function picture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  paint(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function randomOf(seed: number) {
  let at = seed;
  return () => (at = (at * 16807) % 2147483647) / 2147483647;
}

/** Letters straight on the plaster. `lost` is how much of the paint the sun and rain took. */
export function paintSign(ctx: CanvasRenderingContext2D, lost: number) {
  const { width: w, height: h } = ctx.canvas;
  const random = randomOf(41);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const write = (text: string, y: number, size: number, space: number, colour: string, shade?: string) => {
    ctx.font = `800 ${size}px ${SIGN_FONT}`;
    const letters = [...text];
    const wide = letters.map((letter) => ctx.measureText(letter).width + space);
    let x = w / 2 - wide.reduce((a, b) => a + b, 0) / 2;
    letters.forEach((letter, i) => {
      ctx.save();
      // A steady hand, not a machine.
      ctx.translate(x + wide[i]! / 2, y + (random() - 0.5) * size * 0.035);
      ctx.rotate((random() - 0.5) * 0.016);
      ctx.scale(1 + (random() - 0.5) * 0.03, 1);
      if (shade) {
        ctx.fillStyle = shade;
        ctx.fillText(letter, size * 0.045, size * 0.05);
      }
      ctx.fillStyle = colour;
      ctx.fillText(letter, 0, 0);
      ctx.restore();
      x += wide[i]!;
    });
  };
  write(NAME, h * 0.41, 172, 8, "#8e2018", "#23382f");
  ctx.fillStyle = "#23382f";
  ctx.fillRect(w * 0.1, h * 0.7, w * 0.8, 9);
  write("SERVIS  ·  MESIN  ·  KAKI-KAKI  ·  LISTRIK", h * 0.845, 62, 5, "#23382f");
  // Brush marks, then what has come off.
  ctx.globalCompositeOperation = "destination-out";
  for (let k = 0; k < 260; k++) {
    ctx.globalAlpha = 0.05 + random() * 0.12;
    ctx.fillRect(random() * w, random() * h, 30 + random() * 130, 1 + random() * 3);
  }
  for (let k = 0; k < 5200 * lost; k++) {
    ctx.globalAlpha = 0.25 + random() * 0.6;
    ctx.beginPath();
    const size = random() ** 3 * 13 + 0.8;
    ctx.ellipse(random() * w, random() * h, size * (0.6 + random()), size, random() * 3, 0, 7);
    ctx.fill();
  }
  for (let k = 0; k < 46; k++) {
    const [x, wide] = [random() * w, 3 + random() * 26];
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, `rgba(0,0,0,${0.5 * lost})`);
    fade.addColorStop(0.4 + random() * 0.6, "rgba(0,0,0,0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = fade;
    ctx.fillRect(x, 0, wide, h);
  }
  ctx.globalAlpha = 0.18 + lost * 0.25;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/** December 2026: the first is a Tuesday. */
export function paintCalendar(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = "#e6dfcd";
  ctx.fillRect(0, 0, w, h);
  const air = ctx.createLinearGradient(0, 0, 0, 330);
  for (const [at, colour] of [[0, "#5a83a8"], [0.6, "#e0b183"], [1, "#f1d29d"]] as const) air.addColorStop(at, colour);
  ctx.fillStyle = air;
  ctx.fillRect(18, 18, w - 36, 312);
  const ridge = (base: number, peak: number, at: number, wide: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(18, 330);
    for (let x = 18; x <= w - 18; x += 3) ctx.lineTo(x, base - peak * Math.max(0, 1 - (Math.abs(x - at) / wide) ** 0.85) - Math.sin(x * 0.07) * 3);
    ctx.lineTo(w - 18, 330);
    ctx.fill();
  };
  ridge(238, 150, 190, 230, "#6f7f93");
  ridge(262, 90, 390, 190, "#55697a");
  for (let k = 0; k < 9; k++) {
    ctx.fillStyle = ["#5c7a35", "#7d9440", "#8fa552"][k % 3]!;
    ctx.fillRect(18, 262 + k * 7.6, w - 36, 6);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#9c2a20";
  ctx.font = `800 46px ${SIGN_FONT}`;
  ctx.fillText("DESEMBER 2026", w / 2, 390);
  ctx.font = `700 24px ${SIGN_FONT}`;
  ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"].forEach((day, k) => {
    ctx.fillStyle = k ? "#2b2b2b" : "#b0281d";
    ctx.fillText(day, 56 + k * 66.5, 432);
  });
  ctx.font = `700 34px ${SIGN_FONT}`;
  for (let day = 1; day <= 31; day++) {
    const k = day + 1;
    ctx.fillStyle = k % 7 === 0 || day === 25 ? "#b0281d" : "#2b2b2b";
    ctx.fillText(String(day), 56 + (k % 7) * 66.5, 478 + Math.floor(k / 7) * 45);
    if (day < 24) {
      ctx.strokeStyle = "rgba(30,50,130,0.65)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(40 + (k % 7) * 66.5, 480 + Math.floor(k / 7) * 45);
      ctx.lineTo(72 + (k % 7) * 66.5, 454 + Math.floor(k / 7) * 45);
      ctx.stroke();
    }
  }
  grubby(ctx, 7);
}

export function paintNotice(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = "#e3ddcc";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#9c2a20";
  ctx.lineWidth = 12;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.textAlign = "center";
  ctx.fillStyle = "#9c2a20";
  ctx.font = `800 82px ${SIGN_FONT}`;
  ctx.fillText("DILARANG", w / 2, 128);
  ctx.fillText("MEROKOK", w / 2, 212);
  ctx.fillStyle = "#26282b";
  ctx.font = `700 40px ${SIGN_FONT}`;
  ctx.fillText("Banyak bensin, Mas.", w / 2, 294);
  grubby(ctx, 23);
}

/** Thumbs, damp and dust. */
function grubby(ctx: CanvasRenderingContext2D, seed: number) {
  const { width: w, height: h } = ctx.canvas;
  const random = randomOf(seed);
  for (let k = 0; k < 90; k++) {
    const [x, y, size] = [random() * w, random() * h, 6 + random() ** 2 * 90];
    const stain = ctx.createRadialGradient(x, y, 0, x, y, size);
    stain.addColorStop(0, `rgba(70,52,30,${0.05 + random() * 0.12})`);
    stain.addColorStop(1, "rgba(70,52,30,0)");
    ctx.fillStyle = stain;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
}
