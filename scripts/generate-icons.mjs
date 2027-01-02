// Draws every app icon from one mark. Run: node scripts/generate-icons.mjs
// Change the file prefix when the design changes, so phones fetch the new icon.
import { Resvg } from "@resvg/resvg-js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
// Sibling of the BodyOS icon (web/app/icon.svg there): same green tile and
// progress ring, with a dumbbell in place of the person.
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/icons");
const PREFIX = "ring";

const dumbbell = [
  [222, 245, 68, 22, 0],
  [196, 190, 30, 132, 15], [286, 190, 30, 132, 15],
  [156, 216, 26, 80, 13], [330, 216, 26, 80, 13],
].map(([x, y, w, h, rx]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="#fff"/>`).join("");
const ring = `<circle cx="256" cy="256" r="150" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="40"/>` +
  `<circle cx="256" cy="256" r="150" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round" stroke-dasharray="678.6 942.5" transform="rotate(-90 256 256)"/>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Lifting Log">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10B981"/><stop offset="1" stop-color="#047857"/></linearGradient></defs>
${body}
</svg>
`;
const tile = (rx) => svg(`<rect width="512" height="512" rx="${rx}" fill="url(#g)"/>${ring}${dumbbell}`);

const rounded = tile(112);
const square = tile(0); // iPhone and Android cut their own shape
// Android status bar: a plain white silhouette, without the ring.
const badge = svg(`<g transform="translate(256 256) scale(2.2) translate(-256 -256)">${dumbbell}</g>`);
const png = (name, source, size) => fs.writeFileSync(
  path.join(OUT, `${PREFIX}-${name}.png`),
  new Resvg(source, { fitTo: { mode: "width", value: size } }).render().asPng(),
);

fs.writeFileSync(path.join(OUT, `${PREFIX}.svg`), rounded);
png("32", rounded, 32);
png("192", rounded, 192);
png("512", rounded, 512);
png("apple-180", square, 180);
png("maskable-192", square, 192);
png("maskable-512", square, 512);
png("badge-96", badge, 96);
