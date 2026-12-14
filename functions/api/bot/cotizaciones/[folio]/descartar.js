// POST /api/bot/cotizaciones/<folio>/descartar — cancela en Odoo una cotización de Kumi que sigue sin confirmar.
// No le manda nada al cliente. Una cotización confirmada (pedido) o ya cancelada → 409.
import { json, fail } from "../../../../../lib/core.js";
import { odoo, leerOrden } from "../../../../../lib/odoo.js";
import { cotizacionDeKumi } from "../../../../../lib/bot-cotizacion.js";

export async function onRequestPost({ params, env, data }) {
  const rec = await cotizacionDeKumi(env, params.folio);
  if (!rec) return fail("No existe esa cotización de Kumi.", 404);
  data.log.folio = rec.q.folio;
  try {
    const call = odoo(env, data.log);
    const so = await leerOrden(call, rec.odooId, ["state"]);
    if (!so) return json({ error: "La cotización ya no existe en Odoo.", estado: "eliminada" }, 409);
    if (so.state !== "draft" && so.state !== "sent") return json({ error: "Solo se descarta una cotización sin confirmar.", estado: so.state }, 409);
    await call("sale.order", "action_cancel", { ids: [rec.odooId] });
    await call("sale.order", "message_post", { ids: [rec.odooId], body: "Descartada desde Chatwoot", message_type: "comment", subtype_xmlid: "mail.mt_note" });
    return json({ estado: "cancel" });
  } catch (e) {
    return fail(e.message, 502);
  }
}
