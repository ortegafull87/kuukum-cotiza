import { json, fail } from "../../lib/core.js";
import { cargarCatalogo, MARKUP_PERSONALIZACION } from "../../lib/catalogo.js";

export { MARKUP_PERSONALIZACION };

// Catálogo de la app (con costos y códigos de proveedor: solo para usuarios con sesión). La lógica vive en lib/catalogo.js.
export async function onRequestGet({ env, data }) {
  try {
    return json(await cargarCatalogo(env, data.config, data.log));
  } catch (e) {
    return fail(e.message, 502);
  }
}
