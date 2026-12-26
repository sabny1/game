// Draws the signs, murals and advertisements of Kayutangan into one picture, and says
// where each of them hangs.
//
//   blender -b --factory-startup -P scripts/blender/row.py && node scripts/build-row-art.mjs
//
// Everything here is our own drawing with invented names. Photographs of the real street
// only told us where something hangs, how large it is, its colours and its manner.
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

/** `node scripts/build-row-art.mjs kampung` draws those of the lanes behind Kayutangan instead. */
const kampung = process.argv[2] === "kampung";
const pictures = JSON.parse(readFileSync(`assets/build/ring/pictures${kampung ? "-kampung" : ""}.json`, "utf8"));
const FAT = `font-family="Arial Black, Arial" font-weight="900"`;
const SANS = `font-family="Arial, Helvetica" font-weight="700"`;
const SERIF = `font-family="Georgia, Times New Roman" font-weight="700"`;
const HAND = `font-family="Brush Script MT, Segoe Script, cursive" font-weight="700" font-style="italic"`;

// ---- Tools. Units are centimetres; y grows downwards. ----

const rect = (x, y, w, h, fill, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
/** One line of lettering, made smaller where it would be wider than `wide`. */
function text(words, x, y, size, fill, font = FAT, { wide = 0, anchor = "middle", more = "" } = {}) {
  const each = (font.startsWith(FAT) ? 0.68 : font === HAND ? 0.45 : 0.55) * (words === words.toUpperCase() ? 1.2 : 1);
  const fits = wide ? Math.min(size, wide / (words.length * each)) : size;
  return `<text x="${x}" y="${y - (size - fits) * 0.3}" font-size="${fits}" fill="${fill}" text-anchor="${anchor}" ${font} ${more}>${words}</text>`;
}
/** A plain shop sign: ground, words, and a smaller line. */
const sign = (back, front, words, small = "", font = FAT, tone = front) => (w, h) =>
  rect(0, 0, w, h, back) +
  text(words, w / 2, h * (small ? 0.56 : 0.7), h * (small ? 0.5 : 0.58), front, font, { wide: w * 0.9 }) +
  (small ? text(small, w / 2, h * 0.86, h * 0.2, tone, SANS, { wide: w * 0.86 }) : "");
/** The name over a way into the kampung, with the lane's own name below. */
const gateName = (w, h, lane, back) =>
  rect(0, 0, w, h * 0.72, "#1b1613") + rect(w * 0.012, h * 0.03, w * 0.976, h * 0.66, back) +
  Array.from({ length: 5 }, (_, k) => rect(w * 0.012, h * (0.03 + 0.132 * (k + 1)) - 2, w * 0.976, 3, "#2a1a10", 'opacity="0.55"') + rect(w * 0.012, h * (0.05 + 0.132 * k), w * 0.976, h * 0.03, "#ffffff", `opacity="${0.02 + 0.03 * (k % 3)}"`)).join("") +
  rect(0, h * 0.76, w, h * 0.24, "#211a15") +
  text("KAMPOENG HERITAGE", w / 2, h * 0.2, h * 0.15, "#e8b93a", SANS, { wide: w * 0.8 }) +
  `<text x="${w / 2 + 3}" y="${h * 0.64 + 3}" font-size="${h * 0.44}" fill="#1b1613" text-anchor="middle" textLength="${w * 0.86}" font-family="Impact, Arial Narrow">KAJOETANGAN</text>` +
  `<text x="${w / 2}" y="${h * 0.64}" font-size="${h * 0.44}" fill="#d5dadb" text-anchor="middle" textLength="${w * 0.86}" font-family="Impact, Arial Narrow">KAJOETANGAN</text>` +
  text(lane.toUpperCase(), w / 2, h * 0.94, h * 0.15, "#e6e2d8", FAT, { wide: w * 0.94 });
function dice(seed) {
  let s = seed;
  return (a = 1, b) => {
    s = (s * 16807) % 2147483647;
    const v = s / 2147483647;
    return b === undefined ? v * a : a + v * (b - a);
  };
}
/** Loose curves of spray paint. */
function spray(x, y, w, h, colours, count, seed, thick = 5) {
  const r = dice(seed);
  let out = "";
  for (let k = 0; k < count; k++) {
    const [px, py] = [x + r(w), y + r(h)];
    const s = Math.min(w, h) * r(0.12, 0.35);
    out += `<path d="M${px} ${py} q${r(-s, s)} ${-s} ${s} ${r(-s, s)} t${r(-s, s)} ${s} t${s} ${r(-s, s)}" fill="none" stroke="${colours[k % colours.length]}" stroke-width="${thick * r(0.5, 1.4)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}
/** Uneven patches, for a painted wall that has seen some years. */
function patches(x, y, w, h, colours, count, seed, opacity = 0.7) {
  const r = dice(seed);
  let out = "";
  for (let k = 0; k < count; k++) {
    const [cx, cy, s] = [x + r(w), y + r(h), Math.min(w, h) * r(0.12, 0.4)];
    const points = Array.from({ length: 9 }, (_, i) => `${cx + Math.cos((i / 9) * 6.28) * s * r(0.6, 1.4)},${cy + Math.sin((i / 9) * 6.28) * s * r(0.5, 1.1)}`);
    out += `<polygon points="${points.join(" ")}" fill="${colours[k % colours.length]}" opacity="${opacity}"/>`;
  }
  return out;
}
let clips = 0;
const within = (x, y, w, h, body) => `<clipPath id="k${++clips}">${rect(x, y, w, h, "#000")}</clipPath><g clip-path="url(#k${clips})">${body}</g>`;
/** A wheel of open ironwork, as painted on the pillars. */
function wheel(x, y, r) {
  let out = `<circle cx="${x}" cy="${y}" r="${r}" fill="#26201f"/>`;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.283;
    out += `<circle cx="${x + Math.cos(a) * r * 0.72}" cy="${y + Math.sin(a) * r * 0.72}" r="${r * 0.17}" fill="#a87a52"/>`;
  }
  return out + `<circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="#8f6748"/><circle cx="${x}" cy="${y}" r="${r * 0.24}" fill="#26201f"/>`;
}

// ---- Faces. Nobody in particular: drawn from circles and curves. ----

/** An old man in black and white, looking straight at you. */
const elder = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M-92 120 Q-70 78 -34 74 L34 74 Q70 78 92 120 Z" fill="#17191c"/><path d="M-22 74 L0 104 L22 74 Z" fill="#c9cbcc"/>
  <path d="M-46 -34 Q-50 -92 0 -94 Q50 -92 46 -34 Q48 34 26 62 Q0 84 -26 62 Q-48 34 -46 -34 Z" fill="#d7d9d9"/>
  <path d="M46 -34 Q48 34 26 62 Q12 76 0 77 Q24 40 20 -10 Q22 -50 46 -34 Z" fill="#8f9496"/>
  <path d="M-54 -22 Q-66 -108 0 -112 Q66 -108 54 -22 Q46 -62 28 -72 Q-6 -82 -34 -66 Q-48 -54 -54 -22 Z" fill="#131518"/>
  <g fill="none" stroke="#5b6063" stroke-width="3" stroke-linecap="round"><path d="M-28 -52 q28 -8 56 0 M-24 -43 q24 -6 48 0 M-30 22 q-8 16 0 30 M30 22 q8 16 0 30"/></g>
  <path d="M-36 -26 q14 -10 27 -2 M9 -28 q14 -8 27 2" fill="none" stroke="#131518" stroke-width="7" stroke-linecap="round"/>
  <path d="M-33 -10 q11 -9 22 0 q-11 7 -22 0 M11 -10 q11 -9 22 0 q-11 7 -22 0" fill="#f4f5f5" stroke="#26292c" stroke-width="3"/>
  <circle cx="-22" cy="-10" r="4.6" fill="#131518"/><circle cx="22" cy="-10" r="4.6" fill="#131518"/>
  <path d="M-3 -10 Q-10 18 -12 24 Q0 33 12 24" fill="none" stroke="#5b6063" stroke-width="4" stroke-linecap="round"/>
  <path d="M-20 44 Q0 38 20 44 Q0 54 -20 44 Z" fill="#6d7376" stroke="#26292c" stroke-width="2.5"/></g>`;
/** A woman seen from the side a little, hair up. */
const lady = (x, y, s, skin, hair, lips, crown = "") => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M-30 58 L-40 120 L44 120 L26 56 Z" fill="${skin}"/>
  <path d="M-44 -40 Q-40 -88 6 -86 Q48 -82 46 -30 Q48 30 16 64 Q-6 82 -26 56 Q-48 20 -44 -40 Z" fill="${skin}"/>
  <path d="M-52 26 Q-74 -98 6 -104 Q72 -100 58 10 Q56 -44 30 -58 Q-20 -76 -38 -34 Q-48 -8 -52 26 Z" fill="${hair}"/><circle cx="44" cy="-92" r="27" fill="${hair}"/>
  <path d="M-34 -24 q13 -12 26 -4 M12 -28 q12 -8 24 2" fill="none" stroke="#181a1d" stroke-width="5" stroke-linecap="round"/>
  <path d="M-30 -6 q11 10 23 1 M13 -8 q11 9 22 0" fill="none" stroke="#181a1d" stroke-width="5" stroke-linecap="round"/>
  <path d="M2 -8 Q-6 14 -7 20 Q0 27 9 21" fill="none" stroke="#181a1d" stroke-opacity=".55" stroke-width="3.6" stroke-linecap="round"/>
  <path d="M-15 40 Q-6 33 1 37 Q9 33 18 40 Q2 54 -15 40 Z" fill="${lips}"/>${crown}</g>`;
/** The town's own monument, as a dark outline. */
const monument = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><path d="M-7 0 L-5 -96 L-9 -104 L0 -132 L9 -104 L5 -96 L7 0 Z"/><rect x="-14" y="-12" width="28" height="12"/><rect x="-24" y="0" width="48" height="10"/><rect x="-34" y="10" width="68" height="12"/></g>`;
const almond = (x, y, s, white, iris, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M-50 0 Q0 -42 50 0 Q0 36 -50 0 Z" fill="${white}" stroke="#1d1a24" stroke-width="5"/><circle r="17" cy="-3" fill="${iris}" stroke="#1d1a24" stroke-width="4"/><circle r="7" cy="-3" fill="#1d1a24"/><path d="M-34 -22 l-10 -14 M-14 -32 l-4 -17 M10 -33 l3 -17 M32 -24 l10 -14" stroke="#1d1a24" stroke-width="5" stroke-linecap="round"/></g>`;

// ---- What hangs where ----

const TEAL = "#2f9a93";
/** A plank that points somewhere, from both ends. */
const plank = (words, small) => (w, h) => rect(0, 0, w, h, "#6a3524") + rect(2, 2, w - 4, h - 4, "none", 'stroke="#e6c98a" stroke-width="1.2"') + text(words, w / 2, h * (small ? 0.56 : 0.68), h * 0.46, "#f4e6c4", SANS, { wide: w * 0.86 }) + (small ? text(small, w / 2, h * 0.86, h * 0.2, "#d9b878", SANS, { wide: w * 0.7 }) : "");
/** Four petals round a middle, over and over: the kawung of batik cloth. */
const kawung = (x, y, w, h, size, fill, dot) => {
  let out = "";
  for (let j = 0; j * size < h + size; j++) for (let i = 0; i * size < w + size; i++) {
    const [cx, cy] = [x + i * size, y + j * size];
    for (const [dx, dy, a] of [[-1, -1, 45], [1, -1, 135], [-1, 1, -45], [1, 1, 45]]) out += `<ellipse cx="${cx + dx * size * 0.25}" cy="${cy + dy * size * 0.25}" rx="${size * 0.29}" ry="${size * 0.16}" transform="rotate(${a} ${cx + dx * size * 0.25} ${cy + dy * size * 0.25})" fill="${fill}"/>`;
    out += `<circle cx="${cx}" cy="${cy}" r="${size * 0.05}" fill="${dot}"/>`;
  }
  return within(x, y, w, h, out);
};
const spokes = (x, y, r, stroke, thick) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${thick}"/>` + Array.from({ length: 12 }, (_, k) => `<path d="M${x} ${y} L${x + Math.cos(k * 0.5236) * r} ${y + Math.sin(k * 0.5236) * r}" stroke="${stroke}" stroke-width="${thick * 0.35}"/>`).join("") + `<circle cx="${x}" cy="${y}" r="${thick * 1.4}" fill="${stroke}"/>`;
/** Old house fronts in a row, one colour each. */
const fronts = (w, y, high, tones, seed) => {
  const r = dice(seed);
  let [out, x] = ["", -10];
  while (x < w) {
    const [wide, up, tone] = [r(60, 105), high * r(0.7, 1), tones[Math.floor(r(tones.length))]];
    out += rect(x, y - up, wide, up, tone) + `<path d="M${x - 6} ${y - up} L${x + wide / 2} ${y - up - high * 0.32} L${x + wide + 6} ${y - up} Z" fill="#8c4a34"/>`;
    for (const k of [0.16, 0.58]) out += rect(x + wide * k, y - up * 0.72, wide * 0.26, up * 0.34, "#3b4a4a") + rect(x + wide * k - 3, y - up * 0.74, 3, up * 0.38, "#f1e6cc") + rect(x + wide * (k + 0.26), y - up * 0.74, 3, up * 0.38, "#f1e6cc");
    x += wide + 3;
  }
  return out;
};

const ART = {
  "sign-tengah": sign("#5e1f27", "#f0dfb4", "Omah Tengah", "", SERIF),
  "sign-jengki": sign("#5e2a1f", "#f0dfb4", "Omah Jengki", "", SERIF),
  "sign-gendhis": sign("#f4f3ee", "#2f7f78", "Teras Sore", "", SERIF),
  "sign-jamu": sign("#7a2f2a", "#f6e3b0", "JAMU SEGAR", "", SERIF),
  "arah-1870": plank("RUMAH 1870"),
  "arah-jengki": plank("OMAH JENGKI"),
  "arah-gang4": plank("GANG 4"),
  "arah-gang6": plank("GANG 6"),
  "arah-kali": plank("KALI SUKUN"),
  "arah-pasar": plank("KAYUTANGAN"),
  "mural-delman": (w, h) => {
    const [y, s] = [h * 0.88, h / 258];
    const horse = `<g transform="translate(${w * 0.27} ${y}) scale(${s})" fill="#5a3524"><path d="M-52 -92 Q-20 -104 30 -96 Q52 -94 60 -76 L58 -40 L52 0 L43 0 L42 -42 L30 -52 L-20 -50 L-32 -30 L-30 0 L-39 0 L-46 -34 L-56 -62 Q-66 -80 -52 -92 Z"/><path d="M-44 -86 Q-62 -118 -72 -132 L-70 -146 L-80 -136 Q-100 -118 -108 -104 Q-106 -94 -94 -98 L-78 -108 Q-74 -88 -58 -70 Z"/><path d="M58 -88 Q78 -78 72 -40 Q66 -56 54 -70 Z" fill="#2b1a13"/><path d="M-70 -146 Q-50 -128 -42 -92 L-52 -94 Q-60 -118 -76 -136 Z" fill="#2b1a13"/><path d="M-18 -52 L-10 -28 L-16 0 L-8 0 L0 -30 L-4 -52 Z M20 -52 L30 -26 L24 0 L33 0 L40 -30 L34 -54 Z" fill="#432618"/><path d="M-40 -96 L-34 -52 M-100 -112 L-70 -120 M52 -80 L190 -66" stroke="#c9a24a" stroke-width="4" fill="none"/></g>`;
    const cart = `<g transform="translate(${w * 0.62} ${y}) scale(${s})"><path d="M-70 -62 L90 -62 L80 -92 L-60 -92 Z" fill="#a8352c"/><path d="M-60 -92 L-60 -98 L80 -98 L80 -92" fill="#e2b84a"/><path d="M-72 -160 Q10 -190 96 -160 L92 -150 L-68 -150 Z" fill="#2f6b5a"/><path d="M-62 -152 V-92 M84 -152 V-92" stroke="#e8dcc0" stroke-width="5"/><g fill="#2b2320"><circle cx="-34" cy="-130" r="11"/><path d="M-50 -92 Q-52 -120 -34 -120 Q-16 -120 -18 -92 Z"/><circle cx="26" cy="-132" r="11"/><path d="M8 -92 Q8 -122 26 -122 Q46 -122 44 -92 Z"/></g><path d="M-48 -136 L-20 -136 L-34 -148 Z" fill="#7a4a2a"/>${spokes(12, -40, 38, "#e0b64a", 6)}</g>`;
    return rect(0, 0, w, h, "#ecd9ad") + `<circle cx="${w * 0.8}" cy="${h * 0.32}" r="${h * 0.2}" fill="#f2b45c"/>` + fronts(w, y, h * 0.42, ["#d9b98a", "#c7a47c", "#e0c79a", "#b9c0a4"], 11) + rect(0, y, w, h - y, "#8d7a62") + horse + cart + text("KAJOETANGAN TEMPO DOELOE", w / 2, h * 0.11, h * 0.085, "#6a3524", SERIF, { wide: w * 0.7 });
  },
  "mural-batik": (w, h) => rect(0, 0, w, h, "#22364f") + kawung(0, 0, w, h, 62, "#e6d3a4", "#b5673a") + `<path d="M0 ${h * 0.62} C${w * 0.2} ${h * 0.4} ${w * 0.32} ${h * 0.88} ${w * 0.52} ${h * 0.6} S${w * 0.84} ${h * 0.42} ${w} ${h * 0.6} V${h} H0 Z" fill="#a8482f"/><path d="M0 ${h * 0.7} C${w * 0.2} ${h * 0.48} ${w * 0.32} ${h * 0.96} ${w * 0.52} ${h * 0.68} S${w * 0.84} ${h * 0.5} ${w} ${h * 0.68}" fill="none" stroke="#f0dfb4" stroke-width="6"/>` + text("batik kampung", w * 0.5, h * 0.92, h * 0.15, "#f6e8c6", HAND, { wide: w * 0.6 }),
  "mural-jendela": (w, h) => {
    const n = Math.max(1, Math.round(w / 170));
    let out = rect(0, 0, w, h, "#e3b04e") + rect(0, h * 0.78, w, h * 0.22, "#a04a34");
    for (let k = 0; k < n; k++) {
      const x = (w * (k + 0.5)) / n;
      const c = ["#2f7f78", "#a8352c", "#35577d"][k % 3];
      out += rect(x - 34, h * 0.24, 68, h * 0.44, "#f5ecd6") + rect(x - 29, h * 0.265, 27, h * 0.39, "#26383d") + rect(x + 2, h * 0.265, 27, h * 0.39, "#26383d");
      for (const s of [-1, 1]) {
        out += rect(s < 0 ? x - 68 : x + 34, h * 0.24, 34, h * 0.44, c);
        for (let j = 0; j < 9; j++) out += rect((s < 0 ? x - 68 : x + 34) + 5, h * (0.27 + j * 0.044), 24, h * 0.016, "#00000055");
      }
      out += rect(x - 44, h * 0.68, 88, h * 0.055, "#7a4a2a");
      const r = dice(31 + k);
      for (let j = 0; j < 26; j++) out += `<circle cx="${x + r(-42, 42)}" cy="${h * 0.67 - r(0, h * 0.09)}" r="${r(4, 8)}" fill="${["#3f7a45", "#5a9a50", "#e0566a", "#f3d25a", "#3f7a45"][j % 5]}"/>`;
    }
    return out;
  },
  "mural-burung": (w, h) => {
    const r = dice(77);
    let out = rect(0, 0, w, h, "#e8896a") + rect(0, 0, w, h * 0.36, "#d8677a") + rect(0, h * 0.62, w, h * 0.38, "#f2bd78") + `<circle cx="${w * 0.66}" cy="${h * 0.56}" r="${h * 0.27}" fill="#fbe3a2"/>`;
    for (const [y, dip] of [[0.24, 0.09], [0.36, 0.12]]) out += `<path d="M0 ${h * y} Q${w / 2} ${h * (y + dip)} ${w} ${h * y}" fill="none" stroke="#2a2030" stroke-width="3"/>`;
    for (let k = 0; k < 9; k++) {
      const t = 0.08 + k * 0.1 + r(-0.02, 0.02);
      const [y0, dip] = k % 2 ? [0.24, 0.09] : [0.36, 0.12];
      const [x, y, s] = [w * t, h * (y0 + dip * 2 * t * (1 - t)), h * 0.0045 * (k % 3 ? 1 : -1)];
      out += `<g transform="translate(${x} ${y}) scale(${s} ${Math.abs(s)})" fill="#2a2030"><path d="M-10 0 Q-16 -14 -4 -19 Q0 -27 8 -23 L15 -20 L8 -17 Q10 -4 -2 0 L-22 9 Z"/></g>`;
    }
    return out + `<g transform="translate(0 ${h})">${Array.from({ length: Math.ceil(w / 46) }, (_, k) => `<path d="M${k * 46 - 10} 0 V${-r(20, 52)} L${k * 46 + 14} ${-r(56, 84)} L${k * 46 + 38} ${-r(20, 52)} V0 Z" fill="#3b2a3d"/>`).join("")}</g>`;
  },
  "mural-sepeda": (w, h) => {
    const [y, s] = [h * 0.84, h / 230];
    return rect(0, 0, w, h, "#3f8073") + patches(0, 0, w, h, ["#458a7c", "#39756a", "#4c9284"], 12, 23, 0.6) + rect(0, y, w, h - y, "#cdb98e") +
      `<g transform="translate(${w * 0.3} ${y}) scale(${s})">${spokes(-58, -42, 40, "#1d1f22", 5)}${spokes(62, -42, 40, "#1d1f22", 5)}<path d="M-58 -42 L-30 -104 L34 -104 L4 -42 Z M-30 -104 L4 -42 M62 -42 L30 -122 M-58 -42 L4 -42 M-30 -104 L-35 -120 M14 -128 Q30 -132 34 -122" fill="none" stroke="#1d1f22" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><path d="M-52 -122 Q-36 -130 -18 -122 L-22 -116 H-48 Z" fill="#6a3524"/><path d="M30 -108 h34 l-5 26 h-24 Z" fill="#c99a56" stroke="#7a5226" stroke-width="3"/><g fill="#e0566a"><circle cx="38" cy="-114" r="9"/><circle cx="52" cy="-117" r="9"/><circle cx="46" cy="-126" r="8" fill="#f3d25a"/></g></g>` +
      text("alon-alon", w * 0.72, h * 0.44, h * 0.22, "#f6ecd0", HAND, { wide: w * 0.42 }) + text("asal sampai", w * 0.72, h * 0.66, h * 0.17, "#f3d25a", HAND, { wide: w * 0.42 });
  },
  "sign-roti": (w, h) => rect(0, 0, w, h, "#eceae3") + text("Roti Senja", w * 0.46, h * 0.56, h * 0.5, "#1f4a37", SERIF, { wide: w * 0.7 }) + text("PATISSERIE · SEJAK SORE", w * 0.46, h * 0.84, h * 0.17, "#1f4a37", SANS, { wide: w * 0.6 }),
  "sign-sinyal": sign("#b8262b", "#ffffff", "RUANG SINYAL"),
  "sign-pojok": (w, h) => rect(0, 0, w, h, "#b8262b") + text("Pojok Lama", w / 2, h * 0.74, h * 0.7, "#fff3dc", SERIF, { wide: w * 0.8 }),
  "sign-mart": (w, h) => rect(0, 0, w, h, "#f2f3f0") + rect(0, h * 0.7, w, h * 0.13, "#1d8a4e") + rect(0, h * 0.83, w, h * 0.17, "#2b67b5") + text("Mampir Mart", w * 0.3, h * 0.58, h * 0.56, "#1d8a4e", FAT, { wide: w * 0.36 }),
  "sign-mart-high": (w, h) => rect(0, 0, w, h, "#f2f3f0") + rect(0, 0, w, h * 0.2, "#1d8a4e") + rect(0, h * 0.8, w, h * 0.2, "#2b67b5") + text("Mampir", w / 2, h * 0.5, h * 0.26, "#1d8a4e", FAT, { wide: w * 0.86 }) + text("MART", w / 2, h * 0.72, h * 0.2, "#2b67b5", FAT),
  "sign-batik": (w, h) => rect(0, 0, w, h, "#3d2a22") + text("Batik", w * 0.12, h * 0.68, h * 0.5, "#cdbfae", SERIF) + text("Wira Kencana", w * 0.58, h * 0.72, h * 0.78, "#efe7d8", HAND, { wide: w * 0.62 }),
  "sign-sinar": (w, h) => rect(0, 0, w, h, "#dfe1df") + text("semilir", w / 2, h * 0.72, h * 0.72, "#55585b", SANS, { wide: w * 0.9 }),
  "sign-foto": (w, h) => rect(0, 0, w, h, "#d9ddd4") + text("Cahaya Studio", w * 0.44, h * 0.56, h * 0.52, "#1d6b48", HAND, { wide: w * 0.66 }) + text("CUCI CETAK · PAS FOTO", w * 0.44, h * 0.84, h * 0.2, "#39584a", SANS) + `<circle cx="${w * 0.88}" cy="${h * 0.5}" r="${h * 0.3}" fill="#1d6b48"/><circle cx="${w * 0.88}" cy="${h * 0.5}" r="${h * 0.16}" fill="#d9ddd4"/>`,
  "sign-warung": (w, h) => rect(0, 0, w, h, "#e07a24") + rect(0, h * 0.62, w, h * 0.16, "#f1efe8") + rect(0, h * 0.78, w, h * 0.22, "#c4322c") + rect(0, 0, w, h * 0.14, "#2b57a8") + text("WARUNG 24", w * 0.24, h * 0.56, h * 0.44, "#ffffff", FAT, { wide: w * 0.4 }),
  "sign-ayam": sign("#d9962f", "#5a1f14", "AYAM GEPREK BU TIK", "", FAT),
  "sign-buku": sign("#e9e7e0", "#6a4a2c", "PUSTAKA TUA", "", SERIF),
  "banner-red": (w, h) => rect(0, 0, w, h, "#c22a2c") + text("DISKON", w / 2, h * 0.5, h * 0.4, "#ffffff", FAT, { wide: w * 0.8 }) + text("ganti musim", w / 2, h * 0.8, h * 0.24, "#ffe08a", SANS),
  "sign-sarapan": (w, h) => rect(0, 0, w, h, "#7c2a22") + text("Sarapan", w / 2, h * 0.5, h * 0.44, "#f2d48c", SERIF, { wide: w * 0.8 }) + text("KAJOE TANGAN", w / 2, h * 0.8, h * 0.2, "#ffffff", SANS, { wide: w * 0.76 }),
  "sign-balai": (w, h) => rect(0, 0, w, h, "#1c5a3c") + rect(0, h * 0.62, w, h * 0.05, "#d9b64a") + text("BALAI WARGA", w / 2, h * 0.34, h * 0.24, "#f3ead0", FAT, { wide: w * 0.84 }) + text("KAUMAN MALANG", w / 2, h * 0.54, h * 0.15, "#f3ead0", SANS, { wide: w * 0.76 }) + [0.24, 0.5, 0.76].map((k) => `<circle cx="${w * k}" cy="${h * 0.82}" r="${h * 0.1}" fill="#d9b64a"/><path d="M${w * k - h * 0.05} ${h * 0.86} l${h * 0.05} ${-h * 0.09} l${h * 0.05} ${h * 0.09} z" fill="#1c5a3c"/>`).join(""),
  "sign-lawas": (w, h) => rect(0, 0, w, h, "#96221f") + `<circle cx="${w * 0.82}" cy="${h * 0.5}" r="${h * 0.32}" fill="none" stroke="#f1dfc0" stroke-width="5"/>` + text("TOKO", w * 0.36, h * 0.42, h * 0.32, "#f1dfc0", FAT) + text("LAWASAN", w * 0.36, h * 0.8, h * 0.32, "#f1dfc0", FAT, { wide: w * 0.56 }),
  "sign-kucing": (w, h) => `<g transform="translate(${w / 2} ${h * 0.33})"><circle r="${h * 0.27}" fill="#ffffff" stroke="#24262a" stroke-width="7"/><path d="M-38 -10 l-6 -42 l30 18 q14 -4 28 0 l30 -18 l-6 42 q6 48 -38 50 q-44 -2 -38 -50 z" fill="#24262a"/><circle cx="-15" cy="2" r="6" fill="#e9b949"/><circle cx="15" cy="2" r="6" fill="#e9b949"/></g>` + text("NGEONG", w / 2, h * 0.88, h * 0.24, "#dd5a26", FAT, { wide: w * 0.96 }),
  "sign-petang": sign("#5a2c22", "#f0d9b8", "Kopi Petang", "", SERIF),
  "sign-kamera": sign("#1f5a40", "#f3ead0", "KAMERA LAWAS", "", FAT),
  "sign-reklame": sign("#1d6b48", "#ffffff", "REKLAME · STEMPEL · PLAKAT", "", SANS),
  "sign-seni": sign("#c68a28", "#4a2a10", "GRIYA SENI", "", SERIF),
  "sign-elektro": sign("#b8262b", "#ffffff", "TERANG ELEKTRO"),
  "sign-motor": sign("#b8262b", "#ffffff", "MOTOR JAYA LESTARI"),
  "sign-bank": (w, h) => rect(0, 0, w, h, "#1f6f8b") + `<path d="M${h * 0.3} ${h * 0.75} l${h * 0.28} ${-h * 0.5} l${h * 0.28} ${h * 0.5} z" fill="#f2b33d"/>` + text("BANK LEMBAH", w * 0.58, h * 0.68, h * 0.5, "#ffffff", FAT, { wide: w * 0.7 }),
  graffiti: (w, h) => rect(0, 0, w, h, "#1b1c1f") + spray(w * 0.03, h * 0.1, w * 0.94, h * 0.8, ["#d6d8da", "#b8322c", "#d6d8da", "#8a8d90"], 26, 11, 8) + text("NGALAM", w * 0.5, h * 0.66, h * 0.44, "#e7e9ea", FAT, { more: `stroke="#b8322c" stroke-width="7" transform="rotate(-4 ${w / 2} ${h / 2})"`, wide: w * 0.7 }),
  "sign-dijual": (w, h) => rect(0, 0, w, h, "#e9d33a") + text("DIJUAL", w / 2, h * 0.52, h * 0.44, "#1c1c1c", FAT, { wide: w * 0.8 }) + text("hubungi pemilik", w / 2, h * 0.82, h * 0.22, "#1c1c1c", SANS),
  "ad-printer": (w, h) => rect(0, 0, w, h, "#b3202a") + `<path d="M0 ${h} Q${w * 0.5} ${h * 0.62} ${w} ${h * 0.86} V${h} Z" fill="#8c141d"/>` + text("cetak terus,", w * 0.34, h * 0.4, h * 0.15, "#ffffff", FAT, { wide: w * 0.56 }) + text("tugas beres", w * 0.34, h * 0.58, h * 0.15, "#ffd45c", FAT, { wide: w * 0.56 }) + text("tinta isi ulang GULMA", w * 0.34, h * 0.74, h * 0.07, "#ffffff", SANS) + `<g transform="translate(${w * 0.78} ${h * 0.5})"><rect x="-95" y="-60" width="190" height="110" rx="12" fill="#26282c"/><rect x="-66" y="-116" width="132" height="70" fill="#f4f4f1"/><rect x="-72" y="20" width="144" height="76" fill="#f4f4f1"/><path d="M-52 40 h96 M-52 56 h70 M-52 72 h84" stroke="#b3202a" stroke-width="7"/><circle cx="68" cy="-34" r="8" fill="#7ddc8a"/></g>`,
  hoarding: (w, h) => rect(0, 0, w, h, "#1d3f8f") + patches(0, 0, w, h, ["#2a56b8", "#17306e"], 7, 5, 0.6) + text("SEGERA HADIR", w * 0.5, h * 0.44, h * 0.24, "#ffffff", FAT, { wide: w * 0.84 }) + text("toko lampu dan alat tulis", w * 0.5, h * 0.68, h * 0.13, "#ffd45c", SANS, { wide: w * 0.8 }),
  "sign-optik": sign("#eef0f0", "#1d3f8f", "OPTIK", "PUNCAK", FAT),
  "sign-lentera": (w, h) => rect(0, 0, w, h, "#3a2417") + text("Lentera", w / 2, h * 0.56, h * 0.42, "#f0c878", HAND, { wide: w * 0.86 }) + text("KOPI DAN RUMAH", w / 2, h * 0.82, h * 0.14, "#e9dcc4", SANS, { wide: w * 0.76 }),
  "sign-batu": sign("#1d1d20", "#e9e2d2", "BATU ASA", "", SERIF),
  // A mask of our own, cut from simple shapes.
  face: (w, h) => `<g transform="translate(${w / 2} ${h / 2}) scale(${h / 300})"><path d="M-92 -60 Q-80 -140 0 -142 Q80 -140 92 -60 Q96 60 0 142 Q-96 60 -92 -60 Z" fill="#c9cacc" stroke="#26282c" stroke-width="9"/><path d="M-70 -40 q30 -26 56 0 q-28 18 -56 0 M14 -40 q30 -26 56 0 q-28 18 -56 0" fill="#26282c"/><path d="M0 -40 L-16 26 H16 Z" fill="#9b9da0"/><path d="M-40 66 q40 -22 80 0 q-40 26 -80 0" fill="#26282c"/><path d="M-60 -96 q60 -30 120 0" fill="none" stroke="#26282c" stroke-width="9"/></g>`,
  "strip-kios": sign("#5aa38f", "#f3d6de", "PERLENGKAPAN KEBUN DAN RUMAH", "", FAT),
  "sign-tiga": (w, h) => rect(0, 0, w, h, "#e8b82a") + text("TIGAPAGI", w / 2, h * 0.68, h * 0.56, "#5b3b8c", `${FAT} font-style="italic"`, { wide: w * 0.92, more: `stroke="#ffffff" stroke-width="9" paint-order="stroke"` }),
  "sign-satria": sign("#d5d1c6", "#2c2e31", "CV SAUDARA TUJUH", "", FAT),
  // Own emblem: a leaf in a six-sided ring.
  hexagon: (w, h) => `<g transform="translate(${w / 2} ${h / 2}) scale(${h / 240})"><path d="M0 -106 L92 -53 V53 L0 106 L-92 53 V-53 Z" fill="none" stroke="#26282c" stroke-width="17"/><path d="M0 58 Q-52 10 0 -62 Q52 10 0 58 Z M0 58 V-20" fill="#26282c" stroke="#c3c6c7" stroke-width="6"/></g>`,
  "sign-sanggar": (w, h) => `<path d="M${w / 2 - 52} ${h * 0.5} l52 -104 l52 104 z" fill="none" stroke="#1f2124" stroke-width="13"/><path d="M${w / 2 - 24} ${h * 0.5} v-38 h48 v38" fill="none" stroke="#1f2124" stroke-width="11"/>` + text("SANGGAR", w / 2, h * 0.76, h * 0.2, "#1f2124", FAT, { wide: w * 0.94 }),
  "sign-rupa": (w, h) => rect(0, 0, w, h, "#ecebe4") + text("aneka rupa", w / 2, h * 0.72, h * 0.6, "#5d3264", FAT, { wide: w * 0.9 }),
  "sign-bakmi": (w, h) => rect(0, 0, w, h, "#2c2b2a") + `<g transform="translate(${w * 0.13} ${h * 0.52}) scale(${h / 220})"><circle r="72" fill="#efe9da"/><path d="M-46 4 h92 q-4 44 -46 46 q-42 -2 -46 -46 z" fill="#2c2b2a"/><path d="M-30 0 q8 -34 0 -44 M-8 0 q8 -34 0 -50 M14 0 q8 -34 0 -44" fill="none" stroke="#2c2b2a" stroke-width="7"/><path d="M10 -10 L60 -62" stroke="#2c2b2a" stroke-width="7"/></g>` + text("Bakmi Pawon", w * 0.62, h * 0.48, h * 0.36, "#efe9da", SERIF, { wide: w * 0.66 }) + text("Kajoetangan", w * 0.62, h * 0.84, h * 0.36, "#efe9da", SERIF, { wide: w * 0.66 }),
  "sign-aruna": (w, h) => rect(0, 0, w, h, "#c8cbcd") + `<circle cx="${h * 0.7}" cy="${h * 0.5}" r="${h * 0.3}" fill="#1c3f7a"/><path d="M${h * 0.5} ${h * 0.6} q${h * 0.2} ${-h * 0.4} ${h * 0.4} 0" fill="none" stroke="#c8cbcd" stroke-width="11"/>` + text("BANK ARUNA", w * 0.55, h * 0.56, h * 0.44, "#1c3f7a", FAT, { wide: w * 0.66 }) + text("cabang malang", w * 0.55, h * 0.84, h * 0.2, "#3b3e42", SANS),
  "sign-riang": (w, h) => rect(0, 0, w, h, "#a8a294") + text("TOKO RIANG", w / 2, h * 0.74, h * 0.62, "#5d594e", FAT, { wide: w * 0.9 }),
  "sign-parkir": (w, h) => rect(0, 0, w, h, "#3f7a62") + text("GEDUNG PARKIR", w / 2, h * 0.48, h * 0.3, "#ffffff", FAT, { wide: w * 0.88 }) + text("KAYUTANGAN", w / 2, h * 0.8, h * 0.22, "#ffffff", SANS, { wide: w * 0.7 }),
  "sign-koperasi": (w, h) => rect(0, 0, w, h, "#1d3f8f") + rect(w * 0.06, h * 0.14, w * 0.88, h * 0.5, "#ffffff") + text("KOPERASI GN", w / 2, h * 0.5, h * 0.28, "#1d3f8f", FAT, { wide: w * 0.78 }) + text("simpan · pinjam", w / 2, h * 0.86, h * 0.18, "#ffffff", SANS),
  "strip-laut": sign("#3b9a8d", "#ffffff", "ASURANSI LAUTAN", "", SANS),
  "sign-pertokoan": (w, h) => text("PERTOKOAN", w * 0.5, h * 0.36, h * 0.32, "#f1efe6", SERIF, { wide: w * 0.6 }) + text("KAYUTANGAN", w * 0.5, h * 0.88, h * 0.52, "#f1efe6", SERIF, { wide: w * 0.98 }),
  "ad-bridge": (w, h) => rect(0, 0, w, h, "#f0d34a") + `<path d="M0 ${h * 0.5} Q${w * 0.1} ${h * 0.2} ${w * 0.22} ${h * 0.42} Q${w * 0.34} ${h * 0.1} ${w * 0.5} ${h * 0.4} Q${w * 0.68} ${h * 0.12} ${w * 0.8} ${h * 0.4} Q${w * 0.92} ${h * 0.2} ${w} ${h * 0.46} V${h} H0 Z" fill="#eef4f8"/><path d="M0 ${h * 0.8} Q${w * 0.2} ${h * 0.62} ${w * 0.42} ${h * 0.8} T${w * 0.8} ${h * 0.78} T${w} ${h * 0.76} V${h} H0 Z" fill="#2f6fc0"/><path d="M0 ${h * 0.9} Q${w * 0.25} ${h * 0.76} ${w * 0.5} ${h * 0.9} T${w} ${h * 0.88} V${h} H0 Z" fill="#1c4b96"/>` + text("SUGENG RAWUH", w * 0.5, h * 0.44, h * 0.19, "#1c3f7a", FAT, { wide: w * 0.56, more: `transform="rotate(-4 ${w / 2} ${h / 2})"` }) + text("ING KAYUTANGAN", w * 0.5, h * 0.64, h * 0.14, "#c4322c", FAT, { wide: w * 0.46, more: `transform="rotate(-4 ${w / 2} ${h / 2})"` }) + bicycle(w * 0.87, h * 0.66, h / 420) + monument(w * 0.11, h * 0.78, h / 260, "#27456f"),
  "ad-bridge-back": (w, h) => `<linearGradient id="dew" x1="0" x2="1"><stop offset="0" stop-color="#d9f1ec"/><stop offset="1" stop-color="#8fd0c4"/></linearGradient>` + rect(0, 0, w, h, "url(#dew)") + text("lali ngombe,", w * 0.36, h * 0.38, h * 0.15, "#17635a", HAND, { wide: w * 0.5 }) + text("lali seger.", w * 0.36, h * 0.58, h * 0.15, "#17635a", HAND, { wide: w * 0.5 }) + text("BANYU LERENG · air gunung", w * 0.36, h * 0.78, h * 0.07, "#17635a", SANS) + `<g transform="translate(${w * 0.8} ${h * 0.5}) scale(${h / 400})"><path d="M-34 -150 h68 v36 q34 22 34 60 v170 q0 26 -26 26 h-84 q-26 0 -26 -26 v-170 q0 -38 34 -60 z" fill="#ffffff" opacity=".85" stroke="#17635a" stroke-width="6"/><rect x="-68" y="-20" width="136" height="80" fill="#2f9a93"/><path d="M-50 40 l34 -44 l22 26 l18 -20 l30 38 z" fill="#ffffff"/></g>`,
  "sign-shelter": sign("#23347a", "#ffffff", "SHELTER KAJOETANGAN", "", SANS),
  "ad-kopi": (w, h) => rect(0, 0, w, h, "#2149b4") + `<circle cx="${w / 2}" cy="${h * 0.32}" r="${w * 0.36}" fill="none" stroke="#ffffff" stroke-width="13" stroke-dasharray="${w * 1.9} ${w * 0.3}"/>` + text("titip", w / 2, h * 0.3, h * 0.08, "#ffffff", HAND) + text("cerita", w / 2, h * 0.37, h * 0.08, "#ffffff", HAND) + text("RADIO", w / 2, h * 0.68, h * 0.09, "#ffffff", FAT, { wide: w * 0.8 }) + text("LERENG", w / 2, h * 0.77, h * 0.09, "#ffd45c", FAT, { wide: w * 0.8 }) + text("setiap malam", w / 2, h * 0.86, h * 0.045, "#ffffff", SANS),
  "ad-film": (w, h) => rect(0, 0, w, h, "#1a1417") + `<circle cx="${w / 2}" cy="${h * 0.36}" r="${w * 0.34}" fill="#c4322c"/>` + monument(w / 2, h * 0.48, w / 210, "#1a1417") + text("MALAM", w / 2, h * 0.68, h * 0.1, "#f3ead0", FAT, { wide: w * 0.84 }) + text("DI NGALAM", w / 2, h * 0.76, h * 0.07, "#c4322c", FAT, { wide: w * 0.84 }) + text("film layar tancap", w / 2, h * 0.86, h * 0.04, "#f3ead0", SANS),
  "ad-mi": (w, h) => rect(0, 0, w, h, "#1f6b3a") + [0.3, 0.62].map((k) => `<g transform="translate(${w / 2} ${h * k}) scale(${w / 330})"><ellipse rx="120" ry="78" fill="#f1efe6"/><ellipse rx="96" ry="58" fill="#e2b23e"/><path d="M-80 0 q20 -40 40 0 t40 0 t40 0 M-70 22 q20 -34 38 0 t38 0 t38 0 M-66 -22 q20 -30 36 0 t36 0 t36 0" fill="none" stroke="#a8691c" stroke-width="8"/><circle cx="30" cy="-20" r="19" fill="#c4322c"/><path d="M-60 -34 q30 -26 56 -4" stroke="#1f6b3a" stroke-width="13" fill="none"/></g>`).join("") + text("mi pangsit", w / 2, h * 0.12, h * 0.085, "#ffffff", HAND, { wide: w * 0.86 }) + text("PORSI KULI", w / 2, h * 0.84, h * 0.075, "#ffd45c", FAT, { wide: w * 0.86 }) + text("buka sampai habis", w / 2, h * 0.91, h * 0.04, "#ffffff", SANS),
  "ad-sabun": (w, h) => rect(0, 0, w, h, "#dfeaf6") + rect(0, h * 0.72, w, h * 0.28, "#3a62b8") + [0.16, 0.38, 0.62, 0.84].map((k, i) => `<rect x="${w * k - 34}" y="${h * 0.3}" width="68" height="${h * 0.4}" rx="10" fill="${["#2f9a93", "#c4322c", "#e8b82a", "#5b3b8c"][i]}"/><circle cx="${w * k}" cy="${h * 0.48}" r="19" fill="#ffffff" opacity=".8"/>`).join("") + text("RESIK RESIK", w / 2, h * 0.22, h * 0.17, "#c4322c", FAT, { wide: w * 0.8 }) + text("sabun cuci warung sebelah", w / 2, h * 0.9, h * 0.11, "#ffffff", SANS, { wide: w * 0.86 }),
  "ad-ruang": (w, h) => rect(0, 0, w, h, "#bd1f3a") + `<ellipse cx="${w / 2}" cy="${h * 0.2}" rx="${w * 0.3}" ry="${h * 0.075}" fill="#1a1417" stroke="#e8b82a" stroke-width="7"/>` + text("papan", w / 2, h * 0.22, h * 0.06, "#e8b82a", SERIF) + text("RUANG", w / 2, h * 0.48, h * 0.14, "#ffffff", FAT, { wide: w * 0.86 }) + text("KOSONG!", w / 2, h * 0.62, h * 0.14, "#ffffff", FAT, { wide: w * 0.86 }) + text("pasang di sini", w / 2, h * 0.76, h * 0.055, "#ffd45c", SANS),
  "ad-pasar": (w, h) => rect(0, 0, w, h, "#2b4da0") + rect(0, h * 0.72, w, h * 0.28, "#dd6a24") + text("PASAR", w / 2, h * 0.17, h * 0.1, "#ffe08a", FAT, { wide: w * 0.84 }) + text("MINGGU PAGI", w / 2, h * 0.26, h * 0.07, "#ffffff", FAT, { wide: w * 0.84 }) + [0.24, 0.5, 0.76].map((k, i) => `<circle cx="${w * k}" cy="${h * 0.4}" r="${w * 0.1}" fill="${["#c4322c", "#2f9a93", "#e8b82a"][i]}"/>`).join("") + `<path d="M${w * 0.14} ${h * 0.58} h${w * 0.72} l${-w * 0.08} ${h * 0.1} h${-w * 0.56} z" fill="#f1efe6"/>` + text("jajanan · bunga · loakan", w / 2, h * 0.82, h * 0.045, "#ffffff", SANS, { wide: w * 0.84 }) + text("masuk bebas", w / 2, h * 0.91, h * 0.06, "#ffffff", FAT, { wide: w * 0.7 }),
  "sign-koffie": (w, h) => rect(0, 0, w, h, "#1d4a38") + rect(6, 6, w - 12, h - 12, "none", `stroke="#e9e2cc" stroke-width="4"`) + text("KAWAN LAMA", w / 2, h * 0.36, h * 0.24, "#e9e2cc", SERIF, { wide: w * 0.86 }) + text("KOFFIE", w / 2, h * 0.68, h * 0.3, "#e9e2cc", SERIF, { wide: w * 0.7 }) + text("sejak dulu", w / 2, h * 0.88, h * 0.13, "#e9e2cc", SANS),
  "flag-koffie": (w, h) => rect(0, 0, w, h, "#17543c") + text("KOFFIE", w / 2, h * 0.6, h * 0.42, "#ffffff", FAT, { wide: w * 0.88 }) + text("tubruk · susu", w / 2, h * 0.85, h * 0.16, "#ffffff", SANS, { wide: w * 0.8 }),
  "store-print": (w, h) => rect(0, 0, w, h, "#e4e2dc") + [0.12, 0.3, 0.5, 0.68, 0.86].map((k, i) => rect(w * k - 26, h * (0.36 + (i % 2) * 0.1), 52, h * 0.5, ["#8f8a82", "#6d6a66", "#a59c8e", "#4e4c4a", "#8f8a82"][i], `rx="6"`) + rect(w * k - 20, h * (0.42 + (i % 2) * 0.1), 40, h * 0.2, "#d8d6cf")).join("") + rect(w * 0.3, h * 0.03, w * 0.4, h * 0.24, "#1d1d20") + text("DAPUR MESIN", w / 2, h * 0.2, h * 0.14, "#e9e7e0", FAT, { wide: w * 0.34 }),
  "graffiti-dark": (w, h) => rect(0, 0, w, h, "#2c3029") + patches(0, 0, w, h, ["#3c4336", "#23261f"], 8, 23, 0.7) + text("RUWET", w / 2, h * 0.64, h * 0.44, "#c4cc58", FAT, { wide: w * 0.9, more: `stroke="#181a14" stroke-width="13" paint-order="stroke" transform="rotate(-5 ${w / 2} ${h / 2})"` }) + spray(0, h * 0.2, w, h * 0.6, ["#8f9a3a", "#181a14"], 9, 27, 5),
  "graffiti-white": (w, h) => rect(0, 0, w, h, "#e6e4df") + patches(0, h * 0.6, w, h * 0.4, ["#d3cfc6", "#c2bdb2"], 9, 29, 0.6) + spray(0, h * 0.1, w, h * 0.8, ["#26282c", "#26282c", "#4a5f9c", "#b98a5a"], 30, 33, 5) + text("SAM", w * 0.17, h * 0.6, h * 0.4, "#e6e4df", FAT, { more: `stroke="#26282c" stroke-width="11" paint-order="stroke"` }) + text("AREMA", w * 0.48, h * 0.44, h * 0.3, "#8d9094", FAT, { more: `stroke="#1c1d20" stroke-width="11" paint-order="stroke"` }) + text("KERA", w * 0.83, h * 0.7, h * 0.36, "#dfe5f4", FAT, { more: `stroke="#3a4f94" stroke-width="10" paint-order="stroke"` }) + text("NGALAM", w * 0.48, h * 0.86, h * 0.2, "#e3c9a4", FAT, { more: `stroke="#7a4a22" stroke-width="7" paint-order="stroke"` }),
  "board-seni": (w, h) => rect(0, 0, w, h, "#eceae4") + text("GRIYA", w * 0.42, h * 0.44, h * 0.36, "#4a3f86", FAT, { wide: w * 0.68 }) + text("SENI", w * 0.42, h * 0.8, h * 0.36, "#4a3f86", FAT, { wide: w * 0.6 }) + `<g transform="translate(${w * 0.86} ${h * 0.56}) scale(${h / 300})"><circle r="46" fill="#f4f1ea" stroke="#26282c" stroke-width="7" stroke-dasharray="16 5"/><path d="M-16 -8 h1 M16 -8 h1 M-14 12 q14 14 28 0 M-20 46 v44 M20 46 v44" stroke="#26282c" stroke-width="8" stroke-linecap="round" fill="none"/></g>`,
  "gate-gg4": (w, h) => gateName(w, h, "Jl. Jend. Basuki Rahmat Gg. 4", "#17130f"),
  "gate-gg6": (w, h) => gateName(w, h, "Jl. Jend. Basuki Rahmat Gg. 6", "#6b3f22"),
  // Boards at the entrance of Gang 6. The seven words are a national tourism campaign; the drawings are ours.
  "sapta": (w, h) => {
    const [cx, cy, r] = [w * 0.5, w * 0.37, w * 0.36];
    const rays = Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * Math.PI * 2; const at = (q, d) => `${cx + Math.cos(a + q) * d} ${cy + Math.sin(a + q) * d}`; return `<path d="M${at(-0.2, r * 0.52)} Q${at(0.1, r * 0.72)} ${at(0.24, r * 0.86)} Q${at(0.28, r * 0.6)} ${at(0.2, r * 0.52)} Z" fill="#b8322a"/>`; }).join("");
    const words = ["AMAN", "TERTIB", "BERSIH", "SEJUK", "INDAH", "RAMAH", "KENANGAN"].map((word, k) => `<rect x="${w * 0.1}" y="${h * (0.41 + k * 0.071)}" width="${w * 0.8}" height="${h * 0.054}" rx="${h * 0.026}" fill="#f1efe8"/>` + text(word, cx, h * (0.41 + k * 0.071) + h * 0.045, h * 0.045, "#b8322a", SERIF)).join("");
    return rect(0, h * 0.17, w, h * 0.83, "#2f9161") + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f4f1ea"/>` + rays + `<circle cx="${cx}" cy="${cy}" r="${r * 0.46}" fill="none" stroke="#b8322a" stroke-width="3"/><path d="M${cx - r * 0.2} ${cy + r * 0.12} q${r * 0.2} ${r * 0.18} ${r * 0.4} 0 M${cx - r * 0.24} ${cy - r * 0.1} h${r * 0.14} M${cx + r * 0.1} ${cy - r * 0.1} h${r * 0.14}" stroke="#b8322a" stroke-width="3" fill="none"/>` + text("SAPTA PESONA", cx, h * 0.385, h * 0.06, "#d8453a", SERIF, { wide: w * 0.92 }) + words + `<circle cx="${w * 0.84}" cy="${h * 0.945}" r="${w * 0.08}" fill="#23433a"/>`;
  },
  "stones": (w, h) => {
    const roll = dice(23);
    let out = rect(0, 0, w, h, "#4b4238");
    const step = 17;
    for (let j = 0; j * step * 0.86 < h + step; j++) for (let i = 0; i * step < w + step; i++) {
      const [x, y, r] = [i * step + (j % 2) * step * 0.5 + (roll() - 0.5) * 5, j * step * 0.86 + (roll() - 0.5) * 5, step * (0.44 + roll() * 0.14)];
      const n = 6 + Math.floor(roll() * 2);
      const ring = Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2 + roll() * 0.4; const d = r * (0.84 + roll() * 0.3); return `${(x + Math.cos(a) * d).toFixed(1)},${(y + Math.sin(a) * d).toFixed(1)}`; }).join(" ");
      out += `<polygon points="${ring}" fill="${["#8d7f6a", "#9c8d75", "#7a6d5b", "#a5967d", "#857a6b"][Math.floor(roll() * 5)]}" stroke="#352e27" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    return out;
  },
  "sign-wedang": (w, h) => `<circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.49}" fill="#a3201c"/><circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.45}" fill="#d8452a"/><circle cx="${w / 2}" cy="${h * 0.46}" r="${w * 0.25}" fill="#8f1a18" stroke="#e8b93a" stroke-width="3"/><path d="M${w * 0.38} ${h * 0.42} h${w * 0.22} q0 ${h * 0.17} ${-w * 0.11} ${h * 0.17} t${-w * 0.11} ${-h * 0.17} M${w * 0.6} ${h * 0.45} q${w * 0.08} 0 ${w * 0.05} ${h * 0.05} t${-w * 0.07} ${h * 0.03}" fill="none" stroke="#f4e3b0" stroke-width="3"/>` + text("WEDANG", w / 2, h * 0.84, h * 0.13, "#f7ead0", FAT, { wide: w * 0.56 }),
  "menu-gang": (w, h) => rect(0, 0, w, h, "#23302b") + `<path d="M${w * 0.5} ${h} L${w} ${h * 0.2} V${h} Z M0 ${h * 0.7} L${w * 0.34} ${h} H0 Z" fill="#3f8a3c"/>` + text("WARUNG GANG ENAM", w / 2, h * 0.12, h * 0.09, "#e8574a", FAT, { wide: w * 0.86 }) + Array.from({ length: 9 }, (_, k) => rect(w * 0.08, h * (0.2 + k * 0.075), w * (0.4 + (k % 3) * 0.08), h * 0.028, "#d9ddd6") + rect(w * 0.76, h * (0.2 + k * 0.075), w * 0.14, h * 0.028, "#d9ddd6")).join(""),
  "emblem-tree": (w, h) => `<circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.48}" fill="#f2f0e8"/><circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.33}" fill="#2c3d74"/><circle cx="${w / 2}" cy="${h * 0.44}" r="${w * 0.2}" fill="#8fae3c"/><rect x="${w * 0.46}" y="${h * 0.55}" width="${w * 0.08}" height="${h * 0.2}" fill="#d9b23a"/>`,
  "emblem-lamp": (w, h) => rect(0, 0, w, h, "#1c1a18") + `<path d="M${w * 0.36} ${h * 0.72} L${w * 0.42} ${h * 0.42} H${w * 0.58} L${w * 0.64} ${h * 0.72} Z M${w * 0.3} ${h * 0.76} H${w * 0.7} V${h * 0.84} H${w * 0.3} Z" fill="#e6d49a"/>` + text("KAJOETANGAN", w / 2, h * 0.26, h * 0.13, "#e6d49a", SERIF, { wide: w * 0.84 }),
  "sign-sregep": (w, h) => text("sregep", w * 0.5, h * 0.66, h * 0.78, "#f2542d", FAT, { wide: w * 0.98 }) + rect(w * 0.26, h * 0.8, w * 0.18, h * 0.12, "#46b4cf") + text("bank warga", w * 0.76, h * 0.96, h * 0.2, "#f3f1ea", SANS),
  "sign-singgah": (w, h) => text("singgah", w * 0.42, h * 0.6, h * 0.62, "#3f9c3a", HAND, { wide: w * 0.8 }) + text("HOTEL", w * 0.74, h * 0.94, h * 0.28, "#4b5054", FAT),
  "gg6": (w, h) => text("Gg", w / 2, h * 0.44, h * 0.44, "#b98a35", SERIF) + text("6", w / 2, h * 0.92, h * 0.44, "#b98a35", SERIF),
  "sign-pojok": (w, h) => rect(0, 0, w, h, "#17181a") + Array.from({ length: 9 }, (_, k) => rect(0, (h * k) / 9, w, 2, "#33353a")).join("") + text("POJOK", w * 0.44, h * 0.62, h * 0.5, "#dfe1e2", SANS, { wide: w * 0.7 }) + text("ekspres", w * 0.78, h * 0.88, h * 0.24, "#e0b23a", HAND),
  "shutter-tags": (w, h) => rect(0, 0, w, h, "#24262a") + Array.from({ length: 16 }, (_, k) => rect(0, (h * k) / 16, w, 3, "#17191c")).join("") + spray(w * 0.05, h * 0.3, w * 0.9, h * 0.6, ["#b9bcbe", "#8f9396"], 22, 41, 4) + text("KERA NGALAM", w / 2, h * 0.26, h * 0.13, "#9da0a3", HAND),
  "sign-melati": (w, h) => text("TOKO MELATI", w / 2, h * 0.78, h * 0.7, "#2b2b2d", SERIF, { wide: w * 0.95 }),
  "sign-ring": (w, h) => rect(0, 0, w, h, "#3f3528") + rect(8, 8, w - 16, h - 16, "none", `stroke="#b08a45" stroke-width="6"`) + `<circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.3}" fill="none" stroke="#c9a050" stroke-width="7"/><path d="M${w / 2} ${h * 0.24} v${h * 0.52}" stroke="#c9a050" stroke-width="6"/>`,
  "umkm": (w, h) => rect(0, 0, w, h, "#1d4796") + text("UMKM", w * 0.56, h * 0.42, h * 0.28, "#ffffff", SANS) + text("KAMPUNG", w * 0.56, h * 0.76, h * 0.28, "#ffffff", SANS, { wide: w * 0.8 }),
  "sign-griya": (w, h) => text("GRIYA TABUNG", w / 2, h * 0.44, h * 0.4, "#a8803a", SERIF, { wide: w * 0.96 }) + text("KAYUTANGAN", w / 2, h * 0.9, h * 0.34, "#a8803a", SERIF, { wide: w * 0.96 }),
  "ad-malam": (w, h) => rect(0, 0, w, h, "#1c1a2a") + `<circle cx="${w * 0.5}" cy="${h * 0.56}" r="${w * 0.36}" fill="#5b2f7a"/><circle cx="${w * 0.5}" cy="${h * 0.56}" r="${w * 0.25}" fill="#e39a3b"/><circle cx="${w * 0.5}" cy="${h * 0.56}" r="${w * 0.13}" fill="#1c1a2a"/>` + text("Pasar Malam", w / 2, h * 0.17, h * 0.09, "#ffffff", HAND, { wide: w * 0.86 }) + text("TIAP JUMAT", w / 2, h * 0.28, h * 0.05, "#ffffff", SANS, { wide: w * 0.8 }) + rect(0, h * 0.84, w, h * 0.16, "#b3202a") + text("GRATIS MASUK", w / 2, h * 0.94, h * 0.055, "#ffffff", FAT, { wide: w * 0.84 }),
  "cakes-1": (w, h) => rect(0, 0, w, h, "#c5282c") + `<path d="M${w * 0.24} ${h * 0.44} a${w * 0.26} ${w * 0.26} 0 0 1 ${w * 0.52} 0 z" fill="#ffffff"/>` + text("MANGKOK", w / 2, h * 0.68, h * 0.16, "#ffffff", FAT, { wide: w * 0.84 }) + text("kue dan roti", w / 2, h * 0.84, h * 0.11, "#ffffff", SANS),
  "cakes-2": (w, h) => rect(0, 0, w, h, "#c5282c") + text("Kopi", w / 2, h * 0.45, h * 0.34, "#ffffff", HAND) + text("Tubruk", w / 2, h * 0.78, h * 0.34, "#ffffff", HAND, { wide: w * 0.86 }),
  "tag-wall": (w, h) => rect(0, 0, w, h, "#2c2e30") + text("SEMERU", w / 2, h * 0.68, h * 0.5, "#a9acad", FAT, { wide: w * 0.9, more: `stroke="#0f1011" stroke-width="12" paint-order="stroke"` }) + spray(0, h * 0.1, w, h * 0.8, ["#7d8082", "#0f1011"], 9, 51, 4),
  "sign-rotan": (w, h) => rect(0, 0, w, h, "#d9a79a") + text("ROTAN dan PANEL", w / 2, h * 0.7, h * 0.5, "#7a2420", FAT, { wide: w * 0.9 }),
  "sign-cermin": (w, h) => text("bank cermin", w / 2, h * 0.76, h * 0.7, "#5d6b80", SANS, { wide: w * 0.95 }),
  "screen": (w, h) => rect(0, 0, w, h, "#39443a") + rect(0, h * 0.5, w, h * 0.3, "#8d3b2e") + rect(0, h * 0.78, w, h * 0.22, "#1d2a63") + `<path d="M${w * 0.1} ${h * 0.7} q${w * 0.2} ${-h * 0.3} ${w * 0.45} ${-h * 0.16} t${w * 0.4} ${h * 0.1} v${h * 0.1} h${-w * 0.85} z" fill="#d9a441"/>` + text("NAIK ANGKOT", w * 0.5, h * 0.24, h * 0.15, "#ffffff", FAT, { wide: w * 0.86 }) + text("lebih irit, lebih akrab", w * 0.5, h * 0.92, h * 0.08, "#ffffff", SANS, { wide: w * 0.8 }),
  "ad-sewa": (w, h) => rect(0, 0, w, h, "#e6e8e8") + rect(w * 0.3, h * 0.06, w * 0.4, h * 0.14, "#e8c93a") + text("DISEWAKAN", w / 2, h * 0.165, h * 0.1, "#b3202a", FAT, { wide: w * 0.36 }),
  "sign-teras": (w, h) => text("Teras Semeru", w / 2, h * 0.74, h * 0.72, "#26282c", HAND, { wide: w * 0.95 }),
  "sign-hotel": (w, h) => rect(0, 0, w, h, "#7f8689") + text("singgah", w * 0.5, h * 0.56, h * 0.42, "#8ed04a", HAND, { wide: w * 0.86 }) + text("HOTEL", w * 0.66, h * 0.84, h * 0.2, "#ffffff", FAT),
  "ad-selamat": (w, h) => rect(0, 0, w, h, "#27377f") + `<path d="M0 0 H${w * 0.42} L${w * 0.26} ${h} H0 Z" fill="#7a3fa0"/>` + bicycle(w * 0.18, h * 0.62, h / 330) + text("SUGENG", w * 0.68, h * 0.42, h * 0.24, "#ffffff", FAT, { wide: w * 0.54 }) + text("RAWUH", w * 0.68, h * 0.7, h * 0.24, "#ffd45c", FAT, { wide: w * 0.54 }) + text("pesta kampung kajoetangan", w * 0.68, h * 0.88, h * 0.08, "#ffffff", SANS, { wide: w * 0.54 }),
  // The orange front: a sun and a paper heart that look back at you.
  "mural-sun": (w, h) => {
    const star = Array.from({ length: 22 }, (_, k) => {
      const a = (k / 22) * 6.2832 - 1.57;
      const r = k % 2 ? 62 : [148, 104, 126, 96, 138, 108][(k / 2) % 6];
      return `${w * 0.27 + Math.cos(a) * r},${h * 0.47 + Math.sin(a) * r}`;
    });
    return rect(0, 0, w, h, "#d4552a") + patches(0, 0, w, h, ["#dd6032", "#c94d25"], 9, 17, 0.35) + `<polygon points="${star.join(" ")}" fill="#dfba32" stroke="#6b4a12" stroke-width="5" stroke-linejoin="round"/>` + almond(w * 0.27, h * 0.48, 1.05, "#8fd2d6", "#e8d27a", -8) + `<g transform="translate(${w * 0.72} ${h * 0.38}) rotate(-10)"><path d="M0 92 L-100 -6 L-78 -84 L-6 -62 L52 -96 L98 -18 Z" fill="#c3a5d8" stroke="#2c3a86" stroke-width="15" stroke-linejoin="round"/>${almond(-2, -14, 1, "#a8dcc8", "#2b2140")}</g>` + `<g transform="translate(${w * 0.55} ${h * 0.79})"><ellipse rx="26" ry="20" fill="#7f9fd0" stroke="#2c3a86" stroke-width="5"/><path d="M-17 0 q17 -12 34 0 q-17 13 -34 0" fill="#ffffff" stroke="#1d1a24" stroke-width="4"/></g>`;
  },
  // The old shop's shutters and pillars, left to right as you walk past.
  "mural-street": (w, h) => {
    const at = [0, 0.14, 0.36, 0.48, 0.71, 0.8, 1].map((k) => k * w);
    const pillar = (a, b, seed) => within(a, 0, b - a, h, rect(a, 0, b - a, h, "#9b9484") + patches(a, h * 0.35, b - a, h * 0.65, ["#d9743c", TEAL, "#e0a08a", "#cfc8b6"], 9, seed) + wheel((a + b) / 2, h * 0.42, Math.min(34, (b - a) * 0.36)) + spray(a, h * 0.6, b - a, h * 0.3, ["#f0ece2", "#2b2826"], 5, seed + 3, 5));
    return rect(0, 0, w, h, "#b6ad9a") + pillar(at[0], at[1], 3) + within(at[0], h * 0.62, at[1], h * 0.38, rect(0, h * 0.62, at[1], h * 0.38, "#ddd8ca") + spray(6, h * 0.66, at[1] - 12, h * 0.28, ["#26201f", "#d9743c", "#26201f"], 12, 21, 5)) +
      // A green face beside the monument.
      within(at[1], h * 0.08, at[2] - at[1], h * 0.86, rect(at[1], 0, at[2] - at[1], h, "#3aa7a4") + `<path d="M${at[1]} 0 H${at[2]} V${h * 0.3} Q${(at[1] + at[2]) / 2} ${h * 0.5} ${at[1]} ${h * 0.46} Z" fill="#d8b93a"/><path d="M${at[1]} ${h * 0.7} Q${at[1] + 60} ${h * 0.2} ${at[1] + 140} ${h * 0.08}" fill="none" stroke="#6cc4a0" stroke-width="22"/>` + monument(at[1] + (at[2] - at[1]) * 0.22, h * 0.86, 1.05, "#1b2c33") + lady(at[1] + (at[2] - at[1]) * 0.68, h * 0.5, 1.12, "#63b58d", "#23202b", "#2b5f58") + `<path d="M${at[2] - 90} ${h} l70 -70 M${at[2] - 60} ${h} l60 -60 M${at[2] - 30} ${h} l30 -30" stroke="#f1efe6" stroke-width="10"/>`) +
      pillar(at[2], at[3], 8) +
      // The old man in black and white.
      within(at[3], h * 0.05, at[4] - at[3], h * 0.93, rect(at[3], 0, at[4] - at[3], h, "#2d8f8b") + patches(at[3], 0, at[4] - at[3], h, ["#37a39c", "#23746f"], 8, 14, 0.5) + elder((at[3] + at[4]) / 2, h * 0.54, 1.18)) +
      pillar(at[4], at[5], 13) +
      // A dancer with flowers in her crown.
      within(at[5], h * 0.08, w - at[5], h * 0.8, rect(at[5], 0, w - at[5], h, "#58b5b8") + `<path d="M${at[5]} 0 H${w} V${h * 0.32} L${at[5]} ${h * 0.5} Z" fill="#dcc046"/>` + spray(at[5] + 100, h * 0.1, 90, 70, ["#f6f2e6"], 5, 9, 5) + lady(at[5] + (w - at[5]) * 0.44, h * 0.54, 1.02, "#d3d6d8", "#2a2023", "#8c2f38", `<path d="M-58 -44 Q-50 -112 8 -116 Q70 -112 60 -40 Q30 -78 0 -74 Q-34 -72 -58 -44 Z" fill="#7a2b2b" stroke="#d8b93a" stroke-width="6"/><circle cx="-34" cy="-88" r="11" fill="#d8b93a"/><circle cx="4" cy="-100" r="13" fill="#d8b93a"/><circle cx="40" cy="-88" r="11" fill="#d8b93a"/>`)) +
      rect(0, h * 0.93, w, h * 0.07, "#8d8676") + patches(0, h * 0.9, w, h * 0.1, ["#a39c8b", "#766f60"], 16, 31, 0.8);
  },
  "mural-side": (w, h) => rect(0, 0, w, h, "#a39b88") + patches(0, h * 0.3, w, h * 0.7, [TEAL, "#d9743c", "#e2c14a", "#cfc8b6"], 16, 41, 0.75) + spray(w * 0.05, h * 0.3, w * 0.9, h * 0.6, ["#f0ece2", "#26201f", "#8c2f38"], 18, 5, 9) + text("ONGIS", w * 0.62, h * 0.72, h * 0.42, "#e8b82a", FAT, { more: `stroke="#23202b" stroke-width="12" paint-order="stroke" transform="rotate(-3 ${w * 0.6} ${h * 0.6})"`, wide: w * 0.36 }),
};
/** Letters that stand on a wall by themselves. */
const letters = (words, fill, font = FAT) => (w, h) => text(words, w / 2, h * 0.88, h * 1.05, fill, font, { wide: w * 0.98 });
const GREEN = "#1f7a55";
Object.assign(ART, {
  "word-masjid": letters("MASJID", GREEN), "word-jendral": letters("JENDRAL", GREEN), "word-ahmad": letters("AHMAD", GREEN), "word-yani": letters("YANI", GREEN),
  "letters-kodim": letters("KODIM 0833 / KOTA MALANG", "#d9dde0", SANS),
  "roof-kodim": (w, h) => text("KODIM", w / 2, h * 0.44, h * 0.46, "#eef0ec", SERIF, { wide: w * 0.94 }) + text("0833", w / 2, h * 0.95, h * 0.46, "#eef0ec", SERIF, { wide: w * 0.72 }),
  "sign-kodim-wall": (w, h) => rect(0, 0, w, h, "#e4e4df") + patches(0, 0, w, h, ["#d6d6d0", "#eeeeea"], 14, 6, 0.5) + text("KOMANDO RESOR MILITER 083", w / 2, h * 0.42, h * 0.24, "#15171a", FAT, { wide: w * 0.9 }) + text("KOMANDO DISTRIK MILITER 0833", w / 2, h * 0.78, h * 0.22, "#15171a", FAT, { wide: w * 0.78 }),
  "sign-rakyat": (w, h) => rect(0, 0, w, h, "#b9b2a5") + text("Bersama Rakyat", w * 0.42, h * 0.42, h * 0.36, "#c4622a", HAND, { wide: w * 0.7 }) + text("TNI Kuat", w * 0.66, h * 0.88, h * 0.36, "#24603f", HAND, { wide: w * 0.6 }),
  "ad-konser": (w, h) => rect(0, 0, w, h, "#16131c") + Array.from({ length: 16 }, (_, k) => `<path d="M${w / 2} ${h * 0.42} L${(w * k) / 7.5 - w * 0.5} ${-h * 0.1} l${w * 0.05} 0 Z" fill="#8c1f2b" opacity="0.7"/>`).join("") + text("PENTAS", w / 2, h * 0.3, h * 0.13, "#f1ece0", FAT, { wide: w * 0.86 }) + text("TEPI KALI", w / 2, h * 0.44, h * 0.13, "#e3b32a", FAT, { wide: w * 0.9 }) + Array.from({ length: 6 }, (_, k) => `<circle cx="${w * (0.15 + 0.14 * k)}" cy="${h * 0.62}" r="${w * 0.055}" fill="#0c0a10"/><path d="M${w * (0.07 + 0.14 * k)} ${h * 0.8} q${w * 0.08} ${-h * 0.18} ${w * 0.16} 0 Z" fill="#0c0a10"/>`).join("") + text("musik dari kampung", w / 2, h * 0.9, h * 0.05, "#f1ece0", SANS, { wide: w * 0.8 }),
  "ad-bazar": (w, h) => rect(0, 0, w, h, "#1c4fa1") + `<circle cx="${w / 2}" cy="${h * 0.62}" r="${w * 0.36}" fill="#e3b32a"/><path d="M${w * 0.24} ${h * 0.6} h${w * 0.52} l${-w * 0.08} ${h * 0.2} h${-w * 0.36} Z" fill="#c4322c"/><path d="M${w * 0.4} ${h * 0.55} q${-w * 0.06} ${-h * 0.06} 0 ${-h * 0.1} M${w * 0.55} ${h * 0.55} q${-w * 0.06} ${-h * 0.06} 0 ${-h * 0.1}" stroke="#ffffff" stroke-width="8" fill="none"/>` + text("BAZAR", w / 2, h * 0.2, h * 0.13, "#ffffff", FAT, { wide: w * 0.86 }) + text("MINGGU PAGI", w / 2, h * 0.31, h * 0.07, "#ffe28a", FAT, { wide: w * 0.86 }),
  // Fish scales, a sun and hills, in the manner of the long wall beside the road.
  "mural-k0": (w, h) => {
    let scales = "";
    for (let j = 0; j < 7; j++) for (let i = 0; i < 26; i++) scales += `<circle cx="${(i + (j % 2) / 2) * (w / 25)}" cy="${h * 0.42 - j * (h / 14)}" r="${w / 46}" fill="${(i + j) % 4 ? "#23262b" : "#8d9296"}" stroke="#e8e6df" stroke-width="3"/>`;
    return rect(0, 0, w, h, "#d9d5ca") + scales + `<path d="M0 ${h} L0 ${h * 0.72} Q${w * 0.2} ${h * 0.4} ${w * 0.4} ${h * 0.7} T${w * 0.75} ${h * 0.6} T${w} ${h * 0.66} V${h} Z" fill="#8c9096"/><path d="M0 ${h} V${h * 0.86} Q${w * 0.25} ${h * 0.6} ${w * 0.5} ${h * 0.84} T${w} ${h * 0.78} V${h} Z" fill="#d98a7c"/>` + Array.from({ length: 13 }, (_, k) => `<path d="M${w * 0.3} ${h * 0.75} L${w * 0.3 + Math.cos(-0.25 * k) * h * 0.62} ${h * 0.75 + Math.sin(-0.25 * k) * h * 0.62} L${w * 0.3 + Math.cos(-0.25 * k - 0.16) * h * 0.62} ${h * 0.75 + Math.sin(-0.25 * k - 0.16) * h * 0.62} Z" fill="${k % 2 ? "#e0a52c" : "#c4512c"}"/>`).join("") + almond(w * 0.1, h * 0.3, 1.1, "#f1efe6", "#4a5258", -6);
  },
  "mural-k1": (w, h) => rect(0, 0, w, h, "#2a2b30") + patches(0, 0, w, h, ["#4b3a55", "#8c2f38", "#2f5f6b"], 12, 51, 0.8) + text("JAGA", w * 0.3, h * 0.56, h * 0.5, "#e8b82a", FAT, { wide: w * 0.46, more: 'stroke="#16171a" stroke-width="16" paint-order="stroke"' }) + text("KALI KITA", w * 0.42, h * 0.9, h * 0.3, "#f1efe6", FAT, { wide: w * 0.66, more: 'stroke="#16171a" stroke-width="12" paint-order="stroke"' }) + lady(w * 0.84, h * 0.52, h / 270, "#d9a98c", "#1d1a24", "#8c2f38") + spray(w * 0.02, h * 0.06, w * 0.6, h * 0.2, ["#d98a7c", "#6cc4a0", "#f1efe6"], 10, 5, 7),
  "mural-k2": (w, h) => rect(0, 0, w, h, "#c9c3b4") + Array.from({ length: 11 }, (_, k) => `<path d="M${(w * k) / 10 - 60} ${h} Q${(w * k) / 10 - 20} ${h * 0.2} ${(w * k) / 10 + 70} ${h * (0.15 + 0.05 * (k % 3))} Q${(w * k) / 10 + 10} ${h * 0.5} ${(w * k) / 10 + 40} ${h} Z" fill="${["#c4512c", "#2f6f63", "#e0a52c", "#3b3f63"][k % 4]}" stroke="#1d1a24" stroke-width="7"/>`).join("") + elder(w * 0.5, h * 0.52, h / 290) + bicycle(w * 0.84, h * 0.7, 0.9) + monument(w * 0.14, h * 0.86, h / 170, "#1b2c33"),
});
/** The black panels beside the empty plot: pale lines, each its own leaf or wave. */
for (let k = 0; k < 4; k++)
  ART[`panel-${k}`] = (w, h) => rect(0, 0, w, h, "#212224") + Array.from({ length: 9 }, (_, i) => {
    const x = ((i + 0.5) / 9) * w;
    const lean = [18, -26, 0, 30][k] * (i % 2 ? 1 : -1);
    return `<path d="M${x} ${h * 0.92} Q${x + lean} ${h * 0.5} ${x - lean * 0.4} ${h * (0.12 + ((i * 7 + k * 3) % 5) * 0.07)}" fill="none" stroke="#c9c7bd" stroke-width="5"/><ellipse cx="${x - lean * 0.4}" cy="${h * (0.14 + ((i * 7 + k * 3) % 5) * 0.07)}" rx="${8 + ((i + k) % 3) * 4}" ry="17" fill="none" stroke="#c9c7bd" stroke-width="4" transform="rotate(${lean} ${x} ${h * 0.3})"/>`;
  }).join("");
function bicycle(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="#23262c" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><circle cx="-62" cy="34" r="42"/><circle cx="62" cy="34" r="42"/><path d="M-62 34 L-26 -34 H34 L4 34 Z M-26 -34 L4 34 M34 -34 L62 34 M34 -34 L28 -56 H52 M-40 -46 H-14"/><path d="M-24 -52 L4 -112 L40 -62" stroke="#c4322c" stroke-width="26"/><circle cx="14" cy="-146" r="21" fill="#a8714e" stroke="none"/><path d="M-10 -150 q24 -34 48 0 z" fill="#e8b82a" stroke="none"/><path d="M-24 -52 L10 -10 L4 34" stroke="#27456f" stroke-width="20"/></g>`;
}

// Jalan Gajah Mada: printed banners on fences, a few boards. All names are invented.
const menu = (back, front, name, lines, tone = "#ffffff") => (w, h) =>
  rect(0, 0, w, h, back) + rect(0, h * 0.86, w, h * 0.14, front, 'opacity="0.8"') + text(name, w / 2, h * 0.36, h * 0.3, front, FAT, { wide: w * 0.92 }) +
  lines.map((l, k) => text(l, w / 2, h * (0.56 + k * 0.15), h * 0.13, tone, SANS, { wide: w * 0.86 })).join("");
const bowl = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="46" ry="15" fill="#b5532a"/><circle cx="-14" cy="-3" r="10" fill="#6d4a35"/><circle cx="6" cy="-5" r="11" fill="#7d5840"/><circle cx="22" cy="0" r="8" fill="#6d4a35"/><path d="M-46 0 A46 44 0 0 0 46 0 Z" fill="#f2efe6"/></g>`;
Object.assign(ART, {
  "gm-melati": (w, h) => rect(0, 0, w, h, "#3f8a4a") + rect(0, 0, w, h * 0.16, "#7a2f6a") + text("MELATI PAGI", w / 2, h * 0.52, h * 0.36, "#f3d23c", FAT, { wide: w * 0.9 }) + text("rangkai bunga  papan ucapan  dekorasi", w / 2, h * 0.76, h * 0.14, "#ffffff", SANS, { wide: w * 0.9 }),
  "gm-komunitas": (w, h) => rect(0, 0, w, h, "#e9e7df") + `<circle cx="${w / 2}" cy="${h * 0.36}" r="${h * 0.25}" fill="#1f5a45"/><path d="M${w / 2 - h * 0.16} ${h * 0.4} q${h * 0.16} ${-h * 0.3} ${h * 0.32} 0 z" fill="#e9b23a"/>` + text("TEMAN JALAN", w / 2, h * 0.84, h * 0.2, "#1f5a45", FAT, { wide: w * 0.9 }),
  "gm-tini": menu("#d9b62f", "#a8232a", "BU TINI", ["nasi campur  pecel", "sayur asem  tempe"], "#3a2413"),
  "gm-pagi": menu("#2f7fc0", "#ffe05a", "SARAPAN", ["bubur  lontong sayur"]),
  "gm-kue": menu("#f1e6cf", "#a8432a", "KUE BASAH", ["lemper  onde-onde", "terima pesanan"], "#5a3a22"),
  "gm-ayam": menu("#c4302a", "#ffd23c", "AYAM KREMES", ["sambal bawang"]),
  "gm-bakso": (w, h) => rect(0, 0, w, h, "#e8c63a") + bowl(h * 0.62, h * 0.42, h / 105) + text("BAKSO PAK KARDI", w * 0.58, h * 0.52, h * 0.4, "#a8232a", FAT, { wide: w * 0.68 }) + text("mie ayam  es jeruk  kopi", w * 0.58, h * 0.84, h * 0.22, "#2a1a10", SANS, { wide: w * 0.62 }),
  "gm-kopi": (w, h) => rect(0, 0, w, h, "#2a1a12") + patches(0, 0, w, h, ["#4a2f1f", "#3a2417", "#5f3d25"], 9, 77, 0.5) + text("Seduh", w * 0.4, h * 0.42, h * 0.42, "#e9d9b8", HAND, { wide: w * 0.6 }) + text("Siang", w * 0.62, h * 0.78, h * 0.42, "#e08a2c", HAND, { wide: w * 0.6 }) + text("kopi tubruk mulai pagi", w / 2, h * 0.95, h * 0.1, "#e9d9b8", SANS, { wide: w * 0.8 }),
  "gm-teduh": menu("#b32a2c", "#ffe36b", "WARUNG TEDUH", ["di bawah pohon besar", "soto  rawon  pecel"]),
  "gm-tenda": menu("#24458f", "#ffd45c", "SEWA TENDA", ["kursi  meja  panggung"]),
  "gm-soto": menu("#e6a92c", "#7a1f1a", "SOTO SEGAR", ["daging  babat  telur"], "#3a2413"),
  "gm-kos": sign("#7a4a1c", "#f6dc94", "PONDOK KENARI"),
  "gm-wisma": sign("#f0ede4", "#3f2c25", "WISMA KENARI", "", SERIF),
  "gm-taman": (w, h) => rect(0, 0, w, h, "#120d0d") + text("KANTOR TAMAN DAN JALAN KOTA", w / 2, h * 0.7, h * 0.56, "#ff3b2f", `font-family="Consolas, monospace" font-weight="700"`, { wide: w * 0.92 }),
  "gm-loket": sign("#1f4f8a", "#ffffff", "LOKET PELAYANAN"),
  "gm-biru": sign("#2461a8", "#ffffff", "WARUNG BIRU", "buka sampai malam"),
  "gm-nasi": sign("#d9862c", "#2a1a10", "NASI JAGUNG", "sayur urap  ikan asin"),
  "gm-es": sign("#e9f2f4", "#1f7a8a", "ES DEGAN"),
  "gm-iklan": (w, h) => rect(0, 0, w, h, "#15161a") + `<circle cx="${w * 0.17}" cy="${h * 0.5}" r="${h * 0.3}" fill="none" stroke="#e8b63a" stroke-width="${h * 0.06}"/>` + text("RUANG KUMPUL", w * 0.62, h * 0.5, h * 0.28, "#e8e4d8", FAT, { wide: w * 0.66 }) + text("kopi  musik  rapat kecil", w * 0.62, h * 0.74, h * 0.14, "#e8b63a", SANS, { wide: w * 0.6 }),
  "gm-malam": menu("#4a2f1f", "#e9c25a", "ANGKRINGAN", ["buka petang"]),
  "gm-klinik": sign("#1f4f9c", "#ffffff", "KLINIK GIGI", "Sultan Agung"),
});

// ---- One sheet ----

const SHEET = 2048;
const MARGIN = 3;
const sizes = new Map();
for (const { art, size } of pictures) if (!sizes.has(art)) sizes.set(art, size);
for (const art of sizes.keys()) if (!ART[art]) throw new Error(`No drawing for ${art}`);
/** Rows of pictures of about the same height, tallest first. */
function lay(sharpness) {
  const list = [...sizes].map(([art, [w, h]]) => {
    // Small lettering needs more, large boards seen from afar need less.
    const each = sharpness * Math.min(1.5, Math.max(0.55, 1.9 / Math.sqrt(h)));
    return { art, w: Math.min(SHEET - 2 * MARGIN, Math.round(w * each)), h: Math.round(h * each) };
  }).sort((a, b) => b.h - a.h);
  let [x, y, tall] = [0, 0, 0];
  for (const p of list) {
    if (x + p.w + 2 * MARGIN > SHEET) [x, y, tall] = [0, y + tall, 0];
    Object.assign(p, { x: x + MARGIN, y: y + MARGIN });
    x += p.w + 2 * MARGIN;
    tall = Math.max(tall, p.h + 2 * MARGIN);
  }
  return y + tall <= SHEET ? list : null;
}
let sharpness = 200;
let list;
while (!(list = lay(sharpness))) sharpness -= 1;
const layers = await Promise.all(list.map(async ({ art, x, y, w, h }) => {
  const [mw, mh] = sizes.get(art).map((v) => v * 100);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${mw} ${mh}" preserveAspectRatio="none">${ART[art](mw, mh)}</svg>`;
  const input = await sharp(Buffer.from(svg)).resize(w, h, { fit: "fill" }).extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, extendWith: "copy" }).png().toBuffer();
  return { input, left: x - MARGIN, top: y - MARGIN };
}));
await sharp({ create: { width: SHEET, height: SHEET, channels: 4, background: "#00000000" } }).composite(layers).webp({ quality: 86, alphaQuality: 80 }).toFile(`public/textures/${kampung ? "kampung" : "row"}-art.webp`);

const places = new Map(list.map((p) => [p.art, p]));
const round = (v) => Math.round(v * 1e5) / 1e5;
/** Every picture: four corners in the town, anticlockwise from the lower left, and its part of the sheet. */
const plan = pictures.map(({ art, corners }) => {
  const { x, y, w, h } = places.get(art);
  return [...corners.flat(), round(x / SHEET), round(1 - (y + h) / SHEET), round((x + w) / SHEET), round(1 - y / SHEET)];
});
writeFileSync(`src/game/${kampung ? "kampung" : "row"}-art.json`, `[${plan.map((p) => JSON.stringify(p)).join(",\n")}]\n`);
console.log(`${list.length} drawings, ${plan.length} places, ${sharpness} pixels to the metre`);
