// Prints for the students' shirts and bags. All of them are our own drawings.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const out = "assets/build/students";
mkdirSync(out, { recursive: true });
const face = `font-family="Arial Black, Arial" font-weight="900" text-anchor="middle"`;
const sheets = {
  // Four numbers every student in town knows: its area code.
  "print-code": `<text x="256" y="250" font-size="172" ${face} fill="#e9e2d2" textLength="450" lengthAdjust="spacingAndGlyphs">0341</text>
    <text x="256" y="306" font-size="36" ${face} fill="#d9542b" letter-spacing="9">KOTA DINGIN</text>
    <path d="M40 208 L150 92 L200 140 L272 60 L352 146 L394 112 L472 208" transform="translate(0 -84)" fill="none" stroke="#e9e2d2" stroke-width="9"/>`,
  "print-night": `<circle cx="256" cy="170" r="118" fill="#d8b23c"/><circle cx="300" cy="142" r="104" fill="#1a1b1f"/>
    <text x="256" y="356" font-size="62" ${face} fill="#ece7da" letter-spacing="4">KELAS MALAM</text>
    <text x="256" y="404" font-size="30" ${face} fill="#ece7da" letter-spacing="7">bangun jam sepuluh</text>`,
  // The back of the shop's own shirt: roofs of a kampung alley under a lamp.
  "print-gang": `<g fill="none" stroke="#d9542b" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"><path d="M70 300 V188 L132 138 L194 188 V300 M318 300 V170 L380 116 L442 170 V300 M194 300 L236 214 H276 L318 300 M132 232 V262 M380 214 V252"/><path d="M194 188 Q256 226 318 170"/></g><circle cx="256" cy="214" r="12" fill="#d8b23c"/>
    <text x="250" y="372" font-size="56" ${face} fill="#d9542b" letter-spacing="4" word-spacing="22">MASUK GANG</text>
    <text x="256" y="412" font-size="24" ${face} fill="#d9542b" letter-spacing="8">pelan pelan saja</text>`,
  "print-tote": `<g fill="none" stroke="#1d1c1a" stroke-width="11" stroke-linejoin="round" stroke-linecap="round"><path d="M150 190 h170 v84 a60 60 0 0 1 -60 60 h-50 a60 60 0 0 1 -60 -60 z"/><path d="M320 206 h26 a30 30 0 0 1 0 62 h-28"/><path d="M196 150 q-16 -26 0 -50 M236 150 q-16 -26 0 -50 M276 150 q-16 -26 0 -50"/></g>
    <text x="256" y="420" font-size="54" ${face} fill="#1d1c1a">tugas nanti</text>`,
};
for (const [name, body] of Object.entries(sheets)) {
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">${body}</svg>`)).png().toFile(`${out}/${name}.png`);
}
