// POST /api/bot/cotizaciones/<folio>/enviada — el PDF ya salió al cliente: la marca "Enviada" en Odoo si sigue en borrador.
import { json, fail } from "../../../../../lib/core.js";
import { odoo, markSent, leerOrden } from "../../../../../lib/odoo.js";
import { cotizacionDeKumi } from "../../../../../lib/bot-cotizacion.js";

export async function onRequestPost({ params, env, data }) {
  const rec = await cotizacionDeKumi(env, params.folio);
  if (!rec) return fail("No existe esa cotización de Kumi.", 404);
  data.log.folio = rec.q.folio;
  try {
    const call = odoo(env, data.log);
    const so = await leerOrden(call, rec.odooId, ["state"]);
    if (!so) return json({ estado: "eliminada" });
    // Mismas reglas que la app: solo un borrador se marca; enviada, confirmada o cancelada se dejan como están.
    if (so.state === "draft") { await markSent(call, rec.odooId); return json({ estado: "sent" }); }
    return json({ estado: so.state });
  } catch (e) {
    return fail(e.message, 502);
  }
}
