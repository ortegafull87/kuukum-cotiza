// POST /api/consulta/importar/revisar {provider, modelo} — revisión antes de importar (Fase 4 del sincronizador):
// colores del proveedor con el color de Odoo propuesto, categoría, técnicas y lo que no se puede importar.
// Tarda ~10 s con Doble Vela (lee la página del proveedor). Nada se escribe todavía.
import { json, fail } from "../../../../lib/core.js";
import { sincronizador, fichaSegura, claveSku, CON_CONECTOR, anotarSalud } from "../../../../lib/consulta.js";

export async function onRequestPost({ request, env, data }) {
  const b = await request.json().catch(() => null);
  const provider = String((b && b.provider) || "").trim(), modelo = String((b && b.modelo) || "").trim();
  if (!provider || !modelo) return fail("Falta proveedor o modelo.");
  if (!CON_CONECTOR.includes(provider)) return fail("Este proveedor todavía no se puede importar.", 400);
  data.log.folio = `importar/revisar: ${provider} ${modelo}`;
  try {
    const { status, j } = await sincronizador(env, "/v1/importar/revisar", { body: { provider, modelo, origen: "cotiza" } });
    await anotarSalud(env, "sincronizador", status !== 502, j.error || "");
    if (status !== 200) return fail(j.error || `No se pudo revisar (${status})`, status === 422 ? 422 : 424);
    if (j.ficha && j.ficha.encontrado) {
      const ficha = { ...fichaSegura(j.ficha), guardada: new Date().toISOString() };
      await env.KK.put(`ficha:${provider}:${claveSku(modelo)}`, JSON.stringify(ficha), { expirationTtl: 24 * 3600 }).catch(() => {});
    }
    delete j.ficha;
    return json(j);
  } catch (e) {
    await anotarSalud(env, "sincronizador", false, e.message);
    return fail("No se pudo revisar: " + e.message, 424);
  }
}
