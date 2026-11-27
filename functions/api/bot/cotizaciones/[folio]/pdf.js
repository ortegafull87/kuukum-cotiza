// GET /api/bot/cotizaciones/<folio>/pdf — el mismo PDF que arma Cotiza, generado en el servidor.
import { fail } from "../../../../../lib/core.js";
import { cotizacionDeKumi } from "../../../../../lib/bot-cotizacion.js";
import { renderPdf } from "../../../../../lib/pdf-servidor.js";

export async function onRequestGet({ params, env, data }) {
  const rec = await cotizacionDeKumi(env, params.folio);
  if (!rec) return fail("No existe esa cotización de Kumi.", 404);
  data.log.folio = rec.q.folio;
  const bytes = await renderPdf({ ...rec.q, odoo: { name: rec.odooName } }, data.config);
  return new Response(bytes, { headers: {
    "content-type": "application/pdf",
    "content-disposition": `inline; filename="Cotizacion-${rec.q.folio}.pdf"`,
    "cache-control": "no-store"
  } });
}
