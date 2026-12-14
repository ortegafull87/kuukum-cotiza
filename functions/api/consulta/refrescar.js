// POST /api/consulta/refrescar {provider, modelo, skus} — pide al sincronizador la ficha y el stock fresco de UN modelo
// (sync.techkum.link/v1/consulta, token de servicio de Access de Cotiza). Guarda la ficha 24 h en el KV (solo ligas a
// las fotos, nunca las fotos) y regresa el stock releído de la Platform. Si falla, el teléfono se queda con lo guardado.
import { json, fail } from "../../../lib/core.js";
import { platform, consultarSincronizador, vistaStock, fichaSegura, claveSku, CON_CONECTOR, anotarSalud } from "../../../lib/consulta.js";
// Fallas de la Platform o del sincronizador responden 424 (no 5xx): Cloudflare puede reemplazar un 502 por su
// propia página y el teléfono perdería el mensaje (pasó en la primera prueba de la Fase 3).

const FICHA_TTL = 24 * 3600;

export async function onRequestPost({ request, env, data }) {
  const body = await request.json().catch(() => null);
  const provider = String((body && body.provider) || "").trim(), modelo = String((body && body.modelo) || "").trim();
  const skus = Array.isArray(body && body.skus) ? body.skus.map(String).filter(Boolean).slice(0, 100) : [];
  if (!provider || !modelo) return fail("Falta proveedor o modelo.");
  if (!CON_CONECTOR.includes(provider)) return fail("Este proveedor todavía no se puede actualizar en línea.", 400);
  data.log.folio = `refrescar: ${provider} ${modelo}`;
  const horas = Number(env.CONSULTA_FRESCURA_HORAS) || 2;
  const skusSync = provider === "for-promotional" ? [modelo] : skus;
  let r;
  try {
    r = await consultarSincronizador(env, { provider, modelo, skus: skusSync });
    await anotarSalud(env, "sincronizador", true);
  } catch (e) {
    await anotarSalud(env, "sincronizador", false, e.message);
    return fail("No se pudo actualizar: " + e.message, 424);
  }
  if (r.ocupado) return json({ ocupado: true });
  if (r.ficha && r.ficha.encontrado) {
    const ficha = { ...fichaSegura(r.ficha), guardada: new Date().toISOString() };
    await env.KK.put(`ficha:${provider}:${claveSku(modelo)}`, JSON.stringify(ficha), { expirationTtl: FICHA_TTL }).catch(() => {});
    r.ficha = ficha;
  }
  let stock = {};
  try {
    for (const s of await platform(env).stock(provider, skusSync)) stock[s.sku] = vistaStock(s, horas);
  } catch (e) {
    return json({ estado: r.estado, donde: r.donde, ficha: r.ficha || null, stock: {}, aviso: "Stock actualizado, pero no se pudo releer: " + e.message });
  }
  if (provider === "for-promotional" && r.ficha && r.ficha.encontrado && (r.ficha.variantes || []).length) {
    const rev = r.ficha.guardada || new Date().toISOString();
    for (const v of r.ficha.variantes) {
      stock[v.sku] = vistaStock({ sku: v.sku, status: v.status || "UNKNOWN", quantity: v.quantity ?? null, lastCheckedAt: rev }, horas);
    }
  }
  // Por qué algún color no se actualizó (variante ambigua, no la tiene el proveedor…): se muestra junto al color.
  const motivos = {};
  for (const it of r.items || []) if (it.accion !== "observacion") motivos[it.sku] = it.motivo || it.accion;
  return json({ estado: r.estado, donde: r.donde, ficha: r.ficha || null, stock, motivos });
}
