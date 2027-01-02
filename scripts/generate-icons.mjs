// Draws every app icon from one mark. Run: node scripts/generate-icons.mjs
// Change the file prefix when the design changes, so phones fetch the new icon.
import { Resvg } from "@resvg/resvg-js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
// The same mark is drawn in src/components/LogoBarbell.jsx.
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/icons");
const PREFIX = "dumbbell";

const plates = [
  [202, 244, 108, 24, 0],
  [166, 170, 36, 172, 18], [310, 170, 36, 172, 18],
  [118, 200, 34, 112, 17], [360, 200, 34, 112, 17],
].map(([x, y, w, h, rx]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`).join("");
const mark = (scale, fill) =>
  `<g fill="${fill}" transform="translate(256 256) scale(${scale}) translate(-256 -256)">${plates}</g>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Lifting Log">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset="1" stop-color="#059669"/></linearGradient></defs>
${body}
</svg>
`;
const tile = (rx, scale) => svg(`<rect width="512" height="512" rx="${rx}" fill="url(#bg)"/>${mark(scale, "#09090b")}`);

const rounded = tile(112, 1.15);
const square = tile(0, 1.15);      // iPhone rounds the corners itself
const maskable = tile(0, 1.08);    // Android crops to its own shape
const png = (name, source, size) => fs.writeFileSync(
  path.join(OUT, `${PREFIX}-${name}.png`),
  new Resvg(source, { fitTo: { mode: "width", value: size } }).render().asPng(),
);

fs.writeFileSync(path.join(OUT, `${PREFIX}.svg`), rounded);
png("32", tile(96, 1.4), 32);      // larger mark so it survives a browser tab
png("192", rounded, 192);
png("512", rounded, 512);
png("apple-180", square, 180);
png("maskable-192", maskable, 192);
png("maskable-512", maskable, 512);
png("badge-96", svg(mark(1.7, "#ffffff")), 96); // Android status bar: white silhouette
