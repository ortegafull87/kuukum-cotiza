// POST /api/consulta/importar/<folio> — corre el siguiente paso de la importación y regresa el avance (Fase 4).
// Al terminar, borra el cruce "ya en Odoo" guardado de ese modelo para que la consulta lo vea enseguida.
import { json, fail } from "../../../../lib/core.js";
import { sincronizador, claveSku } from "../../../../lib/consulta.js";

const FOLIO = /^IMP-\d{8}-[0-9A-F]{4}$/;

export async function onRequestPost({ params, env, data }) {
  const folio = String(params.folio || "");
  if (!FOLIO.test(folio)) return fail("Folio inválido.");
  data.log.folio = `importar ${folio}`;
  try {
    const { status, j } = await sincronizador(env, `/v1/importaciones/${folio}/avanzar`, { ms: 45000 });
    if (status !== 200) return fail(j.error || `No se pudo consultar el avance (${status})`, status === 404 ? 404 : 424);
    if (j.estado === "lista" || j.estado === "lista_sin_fotos") await env.KK.delete(`odoo-cruce:${j.proveedor}:${claveSku(j.modelo)}`).catch(() => {});
    return json(j);
  } catch (e) {
    return fail("No se pudo consultar el avance: " + e.message, 424);
  }
}
