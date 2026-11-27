// Genera lib/pdf-assets.js con el logo y los íconos del PDF en data URL, para armar el PDF en el servidor
// (Cloudflare Workers no lee archivos de public/). Córrelo cuando cambie public/img/logo.png o public/img/redes/*.png:
//   node scripts/build-pdf-assets.mjs
import { readFileSync, writeFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const png = (ruta) => "data:image/png;base64," + readFileSync(new URL(ruta, raiz)).toString("base64");
const ICONOS = ["whatsapp", "telefono", "email", "web", "instagram", "facebook", "tiktok"];
const assets = { logo: png("public/img/logo.png"), iconos: Object.fromEntries(ICONOS.map((k) => [k, png(`public/img/redes/${k}.png`)])) };
writeFileSync(new URL("lib/pdf-assets.js", raiz),
  "// Generado por scripts/build-pdf-assets.mjs a partir de public/img. No lo edites a mano.\n" +
  `export const ASSETS = ${JSON.stringify(assets)};\n`);
console.log(`lib/pdf-assets.js: logo y ${ICONOS.length} íconos`);
