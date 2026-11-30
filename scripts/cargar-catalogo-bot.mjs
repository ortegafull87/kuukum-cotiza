// Carga el catálogo de Kumi desde Odoo en esta Mac y lo guarda en el KV (bot:catalogo), sin pasar por el Worker.
// Para cuando el Worker no alcanza a cargarlo en su límite de CPU (plan gratis) o el catálogo quedó viejo.
// Lee ODOO_URL y ODOO_API_KEY de .dev.vars; los Ajustes salen del mismo KV («config»). No imprime datos del catálogo.
// Uso: node scripts/cargar-catalogo-bot.mjs [--preview|--produccion] [--dry-run]   (por omisión --preview = staging)
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { cargarCatalogo } from "../lib/catalogo.js";
import { getConfig } from "../lib/core.js";

const ids = { preview: "9e35be5a71c14d96b9b45d53ae36cad0", produccion: "b37bc3ef3eda4c3baedd14643aecdd50" };   // wrangler.toml
const ambiente = process.argv.includes("--produccion") ? "produccion" : "preview";
const seco = process.argv.includes("--dry-run");
const env = { ...process.env };
for (const l of readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/); if (m && !env[m[1]]) env[m[1]] = m[2];
}
if (!env.ODOO_URL || !env.ODOO_API_KEY) { console.error("Faltan ODOO_URL u ODOO_API_KEY en .dev.vars."); process.exit(1); }

const kv = (...a) => execFileSync("npx", ["wrangler", "kv", ...a, "--namespace-id", ids[ambiente], "--remote"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const guardada = kv("key", "get", "config");
// Los mismos Ajustes que ve el Worker (valores por omisión + lo guardado).
const config = await getConfig({ KK: { get: async () => (guardada.trim() ? JSON.parse(guardada) : null) } });
const cat = await cargarCatalogo(env, config, null);
if (!cat.productos || !cat.productos.length) { console.error("Odoo no regresó productos: no se guarda nada."); process.exit(1); }
console.log(`${ambiente}: ${cat.productos.length} productos (${Math.round(JSON.stringify(cat).length / 1024)} KB), armado ${cat.at}`);
if (seco) { console.log("--dry-run: no se guardó."); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), "catalogo-bot-"));
try {
  writeFileSync(join(dir, "c.json"), JSON.stringify(cat));
  kv("key", "put", "bot:catalogo", "--path", join(dir, "c.json"));   // sin vencimiento, igual que el Worker
  console.log("Guardado en bot:catalogo.");
} finally { rmSync(join(dir, "c.json"), { force: true }); rmSync(dir, { recursive: true, force: true }); }
