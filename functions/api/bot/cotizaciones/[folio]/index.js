// GET /api/bot/cotizaciones/<folio> — estado de una cotización de Kumi en Odoo: { folio, estado, vence, vencida, procede }.
// Kumi lo usa para borrar los archivos del diseño cuando la cotización no procede (cancelada o vencida sin aprobar).
import { json, fail } from "../../../../../lib/core.js";
import { odoo, leerOrden } from "../../../../../lib/odoo.js";
import { cotizacionDeKumi, estadoCotizacionBot } from "../../../../../lib/bot-cotizacion.js";

export async function onRequestGet({ params, env, data }) {
  const rec = await cotizacionDeKumi(env, params.folio);
  if (!rec) return fail("No existe esa cotización de Kumi.", 404);
  data.log.folio = rec.q.folio;
  try {
    const so = await leerOrden(odoo(env, data.log), rec.odooId, ["state", "validity_date"]);
    const hoy = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);   // fecha de México (UTC-6)
    return json({ folio: rec.q.folio, ...estadoCotizacionBot(so, rec.q, hoy) });
  } catch (e) {
    return fail(e.message, 502);
  }
}
