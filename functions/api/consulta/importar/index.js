// POST /api/consulta/importar {provider, modelo, decisiones} — abre la importación (Fase 4). Responde el folio y su
// avance; el teléfono pregunta el avance cada 3 s (POST /api/consulta/importar/<folio>), y cada pregunta corre un paso.
import { json, fail } from "../../../../lib/core.js";
import { sincronizador, CON_CONECTOR, anotarSalud } from "../../../../lib/consulta.js";

export async function onRequestPost({ request, env, data }) {
  const b = await request.json().catch(() => null);
  const provider = String((b && b.provider) || "").trim(), modelo = String((b && b.modelo) || "").trim();
  if (!provider || !modelo || !b.decisiones) return fail("Faltan datos de la importación.");
  if (!CON_CONECTOR.includes(provider)) return fail("Este proveedor todavía no se puede importar.", 400);
  data.log.folio = `importar: ${provider} ${modelo}`;
  try {
    const { status, j } = await sincronizador(env, "/v1/importar", { body: { provider, modelo, decisiones: b.decisiones, origen: "cotiza" }, ms: 15000 });
    if (status !== 200 && status !== 202) return fail(j.error || `No se pudo importar (${status})`, status === 400 ? 400 : 424);
    await anotarSalud(env, "sincronizador", true);
    return json(j);
  } catch (e) {
    await anotarSalud(env, "sincronizador", false, e.message);
    return fail("No se pudo importar: " + e.message, 424);
  }
}
