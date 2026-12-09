// GET /api/consulta/buscar?q= — busca en la Platform por SKU, modelo, nombre o categoría. Un renglón por modelo.
// Solo lectura con la llave de Cotiza (prices:read + stock:read). No toca Odoo ni el sincronizador.
import { json, fail } from "../../../lib/core.js";
import { platform, agruparModelos, claveSku, anotarSalud } from "../../../lib/consulta.js";
// Fallas de la Platform o del sincronizador responden 424 (no 5xx): Cloudflare puede reemplazar un 502 por su
// propia página y el teléfono perdería el mensaje (pasó en la primera prueba de la Fase 3).

export async function onRequestGet({ request, env, data }) {
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 80);
  if (q.length < 2) return fail("Escribe al menos 2 letras.");
  data.log.folio = "consulta: " + q;
  try {
    const p = platform(env);
    const mayus = q.toUpperCase();
    const pareceSku = /\d/.test(q) && q.length <= 24;
    const [porSku, porModelo, porNombre, porCategoria] = await Promise.all([
      pareceSku ? p.productos({ sku: mayus }).catch(() => []) : [],
      pareceSku ? p.productos({ parentSku: mayus }).catch(() => []) : [],
      p.productos({ name: q }),
      pareceSku ? [] : p.productos({ category: q }).catch(() => [])
    ]);
    // Un SKU de color trae también a sus hermanos de modelo.
    const padres = [...new Set(porSku.map((x) => x.parentSku).filter(Boolean))].filter((m) => claveSku(m) !== claveSku(mayus));
    const hermanos = (await Promise.all(padres.slice(0, 3).map((m) => p.productos({ parentSku: m }).catch(() => [])))).flat();
    const exactos = new Set([...porSku, ...porModelo].map((x) => claveSku(x.parentSku || x.sku)).concat(claveSku(mayus)));
    const todos = [...porSku, ...porModelo, ...hermanos, ...porNombre, ...porCategoria];
    const modelos = agruparModelos(todos, exactos);
    await anotarSalud(env, "platform", true);
    return json({ q, modelos, total: modelos.length });
  } catch (e) {
    await anotarSalud(env, "platform", false, e.message);
    return fail(e.message, 424);
  }
}
