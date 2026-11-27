// Crea en Odoo (product.product) los campos de existencia de proveedor que falten. Idempotente.
//   node scripts/odoo-campos-existencia.mjs --dry-run   → solo dice qué haría
//   node scripts/odoo-campos-existencia.mjs             → los crea
// Lee ODOO_URL, ODOO_API_KEY y ODOO_DB (opcional) de .dev.vars o del entorno. Lo corre Victor, no las pruebas.
import { readFileSync, existsSync } from "node:fs";
import { CAMPOS_EXISTENCIA } from "../lib/existencias.js";

const DEF = {
  x_disp_proveedor: { ttype: "integer", field_description: "Disponible proveedor" },
  x_llegada_fecha: { ttype: "date", field_description: "Próxima llegada (fecha)" },
  x_llegada_cantidad: { ttype: "integer", field_description: "Próxima llegada (piezas)" },
  x_existencia_actualizada: { ttype: "datetime", field_description: "Existencia actualizada" },
  x_existencia_fuente: { ttype: "char", field_description: "Fuente de existencia" }
};
const seco = process.argv.includes("--dry-run");
const vars = { ...process.env };
const archivo = new URL("../.dev.vars", import.meta.url);
if (existsSync(archivo)) for (const l of readFileSync(archivo, "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/); if (m && !vars[m[1]]) vars[m[1]] = m[2];
}
if (!vars.ODOO_URL || !vars.ODOO_API_KEY) { console.error("Faltan ODOO_URL u ODOO_API_KEY (en .dev.vars o en el entorno)."); process.exit(1); }

async function call(model, method, body) {
  const headers = { "content-type": "application/json", authorization: "bearer " + vars.ODOO_API_KEY };
  if (vars.ODOO_DB) headers["x-odoo-database"] = vars.ODOO_DB;
  const r = await fetch(`${vars.ODOO_URL.replace(/\/$/, "")}/json/2/${model}/${method}`, { method: "POST", headers, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${model}.${method}: ${r.status} ${j && j.message ? j.message : ""}`);
  return j;
}

const [modelo] = await call("ir.model", "search_read", { domain: [["model", "=", "product.product"]], fields: ["id"], limit: 1 });
if (!modelo) throw new Error("No encontré el modelo product.product");
const existentes = await call("ir.model.fields", "search_read",
  { domain: [["model", "=", "product.product"], ["name", "in", CAMPOS_EXISTENCIA]], fields: ["name", "ttype"] });
const ya = new Map(existentes.map((f) => [f.name, f.ttype]));
for (const name of CAMPOS_EXISTENCIA) {
  const d = DEF[name];
  if (ya.has(name)) { console.log(`= ${name} ya existe (${ya.get(name)})${ya.get(name) !== d.ttype ? `  ⚠ se esperaba ${d.ttype}` : ""}`); continue; }
  if (seco) { console.log(`+ crearía ${name} (${d.ttype}) «${d.field_description}»`); continue; }
  const [id] = await call("ir.model.fields", "create", { vals_list: [{ model_id: modelo.id, name, ...d, store: true }] });
  console.log(`+ ${name} creado (id ${id})`);
}
console.log(seco ? "\nSolo vista previa (--dry-run): no se creó nada." : "\nListo.");
