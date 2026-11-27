// GET /api/bot/productos?q=<texto>&cantidad=<n>&limite=<≤10> — búsqueda para Kumi, sin costos ni proveedores.
import { json, fail } from "../../../lib/core.js";
import { catalogoBot } from "../../../lib/catalogo.js";
import { buscarParaBot } from "../../../lib/bot-productos.js";

export async function onRequestGet({ request, env, data }) {
  const u = new URL(request.url);
  const q = (u.searchParams.get("q") || "").trim().slice(0, 120);
  if (!q) return fail("Falta q (texto o SKU a buscar).", 400);
  try {
    const { productos } = await catalogoBot(env, data.config, data.log);
    const horas = Number(data.config.existencia_horas_frescura) || 24;
    return json({ productos: buscarParaBot(productos, q, u.searchParams.get("cantidad"), new Date(), horas, u.searchParams.get("limite")) });
  } catch (e) {
    return fail(e.message, 502);
  }
}
