// POST /api/existencias — para quien alimenta la existencia de proveedor (FEEDER_TOKEN, ver _middleware.js).
// Cuerpo: { fuente, filas: [{ sku | id, disponible, llegada_fecha?, llegada_cantidad? }] } (máximo 500 filas).
// Solo escribe los 5 campos de existencia; x_existencia_actualizada la pone el servidor. Cualquier otra llave se ignora.
import { json, fail } from "../../lib/core.js";
import { odoo } from "../../lib/odoo.js";

const MAX_FILAS = 500;
const fechaOk = (s) => (typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) ? s : false);
const entero = (v) => Math.max(0, Math.round(Number(v) || 0));

export async function onRequestPost({ request, env, data }) {
  const body = await request.json().catch(() => null);
  const fuente = body && typeof body.fuente === "string" ? body.fuente.trim().slice(0, 80) : "";
  const filas = body && Array.isArray(body.filas) ? body.filas : null;
  if (!fuente || !filas) return fail("Manda { fuente, filas: [...] }.", 400);
  if (filas.length > MAX_FILAS) return fail(`Máximo ${MAX_FILAS} filas por llamada.`, 400);
  try {
    const call = odoo(env, data.log);
    const skus = [...new Set(filas.filter((f) => f && f.sku).map((f) => String(f.sku).trim()))];
    const ids = [...new Set(filas.filter((f) => f && !f.sku && Number(f.id) > 0).map((f) => Number(f.id)))];
    const porSku = new Map(), existe = new Set();
    if (skus.length) for (const r of await call("product.product", "search_read", { domain: [["default_code", "in", skus]], fields: ["id", "default_code"], limit: skus.length + 10 }))
      porSku.set(r.default_code, r.id);
    if (ids.length) for (const r of await call("product.product", "search_read", { domain: [["id", "in", ids]], fields: ["id"], limit: ids.length + 10 }))
      existe.add(r.id);
    // Hora de lectura en UTC con el formato de Odoo ("AAAA-MM-DD HH:MM:SS").
    const ahora = new Date().toISOString().slice(0, 19).replace("T", " ");
    // Filas con los mismos valores van en un solo write (menos llamadas a Odoo).
    const grupos = new Map(), noEncontrados = [];
    for (const f of filas) {
      const id = f && f.sku ? porSku.get(String(f.sku).trim()) : existe.has(Number(f && f.id)) ? Number(f.id) : null;
      if (!id) { noEncontrados.push(f && f.sku ? String(f.sku) : f && f.id); continue; }
      const vals = { x_disp_proveedor: entero(f.disponible), x_llegada_fecha: fechaOk(f.llegada_fecha),
        x_llegada_cantidad: entero(f.llegada_cantidad), x_existencia_actualizada: ahora, x_existencia_fuente: fuente };
      const llave = JSON.stringify(vals);
      if (!grupos.has(llave)) grupos.set(llave, { vals, ids: new Set() });
      grupos.get(llave).ids.add(id);
    }
    let actualizadas = 0;
    for (const { vals, ids } of grupos.values()) { await call("product.product", "write", { ids: [...ids], vals }); actualizadas += ids.size; }
    await env.KK.delete("bot:catalogo");   // Kumi ve la existencia nueva en su siguiente búsqueda
    return json({ actualizadas, no_encontrados: noEncontrados });
  } catch (e) {
    return fail(e.message, 502);
  }
}
