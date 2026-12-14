import { json, fail } from "../../lib/core.js";
import { cargarCatalogo } from "../../lib/catalogo.js";
export { MARKUP_PERSONALIZACION } from "../../lib/catalogo.js";

// ?tmpl=<id>: solo ese producto (Fase 4: completar una línea "importando, precio pendiente" sin bajar todo el catálogo).
export async function onRequestGet({ request, env, data }) {
  try {
    const tmplSolo = request ? Number(new URL(request.url).searchParams.get("tmpl")) || null : null;
    return json(await cargarCatalogo(env, data.config, data.log, { tmplSolo }));
  } catch (e) {
    return fail(e.message, 502);
  }
}
