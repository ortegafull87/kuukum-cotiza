// GET /api/consulta/modelo?provider=&modelo= — todos los colores de un modelo con costo, stock guardado y su antigüedad,
// "ya en Odoo como …", técnicas con su costo (para el costo real) y la ficha guardada (24 h) si la hay.
// Responde rápido (sin ir al proveedor); el teléfono pide /refrescar si el stock está viejo.
import { json, fail } from "../../../lib/core.js";
import { odoo } from "../../../lib/odoo.js";
import { platform, costoDe, vistaStock, colorDeVariante, cruceOdoo, claveSku, CON_CONECTOR, anotarSalud, nombreTecnica, avisoDeOdoo } from "../../../lib/consulta.js";
// Fallas de la Platform o del sincronizador responden 424 (no 5xx): Cloudflare puede reemplazar un 502 por su
// propia página y el teléfono perdería el mensaje (pasó en la primera prueba de la Fase 3).

export async function onRequestGet({ request, env, data }) {
  const u = new URL(request.url).searchParams;
  const provider = (u.get("provider") || "").trim(), modelo = (u.get("modelo") || "").trim();
  if (!provider || !modelo) return fail("Falta proveedor o modelo.");
  data.log.folio = `consulta: ${provider} ${modelo}`;
  const horas = Number(env.CONSULTA_FRESCURA_HORAS) || 2;
  let productos, porSku;
  try {
    const p = platform(env);
    productos = await p.productos({ provider, parentSku: modelo });
    if (!productos.length) productos = await p.productos({ provider, sku: modelo });
    productos = productos.filter((x) => x.provider === provider);
    if (!productos.length) return fail("Ese modelo ya no está en la lista del proveedor.", 404);
    const stock = await p.stock(provider, productos.map((x) => x.sku));
    porSku = new Map(stock.map((s) => [claveSku(s.sku), s]));
    await anotarSalud(env, "platform", true);
  } catch (e) {
    await anotarSalud(env, "platform", false, e.message);
    return fail(e.message, 424);
  }

  // Ficha guardada (24 h): para For Promotional (PDF sin colores), expande los colores de la ficha con el precio del modelo.
  const ficha = await env.KK.get(`ficha:${provider}:${claveSku(modelo)}`, "json").catch(() => null);
  if (provider === "for-promotional" && productos.length === 1 && !productos[0].variant && ficha && ficha.encontrado && (ficha.variantes || []).length) {
    const base = productos[0];
    productos = ficha.variantes.map((v) => ({ ...base, sku: v.sku, parentSku: base.sku || modelo, variant: v.color || null }));
    for (const v of ficha.variantes) {
      porSku.set(claveSku(v.sku), {
        sku: v.sku, status: v.status || "UNKNOWN", quantity: v.quantity ?? null,
        incomingQuantity: null, nextAvailabilityDate: null, lastCheckedAt: ficha.guardada || null,
      });
    }
  }

  // Odoo: ¿ya está importado? y técnicas con costo. Si Odoo falla, la consulta sigue sin esos datos.
  // odoo.com limita la velocidad: técnicas guardadas 1 h y el cruce de cada modelo 15 min en el KV.
  let enOdoo = {}, tecnicas = [], avisoOdoo = null;
  const skus = productos.map((x) => x.sku);
  const llaveCruce = `odoo-cruce:${provider}:${claveSku(modelo)}`;
  try {
    const call = odoo(env, data.log);
    const raiz = String(productos[0].parentSku || modelo).trim();
    tecnicas = await env.KK.get("odoo-tecnicas", "json").catch(() => null);
    if (!tecnicas) {
      const servs = await call("product.product", "search_read", { domain: [["type", "=", "service"], ["name", "ilike", "Personalizaci"]],
        fields: ["id", "display_name", "standard_price"], order: "name", limit: 100 });
      tecnicas = servs.map((s) => ({ id: s.id, nombre: nombreTecnica(s.display_name), costo: Number(s.standard_price) || 0 }));
      await env.KK.put("odoo-tecnicas", JSON.stringify(tecnicas), { expirationTtl: 3600 }).catch(() => {});
    }
    const guardado = await env.KK.get(llaveCruce, "json").catch(() => null);
    if (guardado) enOdoo = guardado;
    else {
      const filas = await call("product.supplierinfo", "search_read", { domain: ["|", ["product_code", "ilike", raiz], ["product_code", "ilike", claveSku(raiz)]],
        fields: ["product_code", "product_id", "product_tmpl_id"], limit: 300 });
      const vids = filas.map((f) => (Array.isArray(f.product_id) ? f.product_id[0] : f.product_id)).filter(Boolean);
      const tids = filas.filter((f) => !f.product_id).map((f) => (Array.isArray(f.product_tmpl_id) ? f.product_tmpl_id[0] : f.product_tmpl_id));
      const variantes = vids.length || tids.length ? await call("product.product", "search_read", {
        domain: ["|", ["id", "in", vids], ["product_tmpl_id", "in", tids]], fields: ["id", "default_code", "display_name", "product_tmpl_id"], limit: 500 }) : [];
      enOdoo = cruceOdoo(skus, filas, variantes);
      await env.KK.put(llaveCruce, JSON.stringify(enOdoo), { expirationTtl: 900 }).catch(() => {});
    }
  } catch (e) {
    tecnicas = tecnicas || [];
    avisoOdoo = avisoDeOdoo(e.message);
  }

  const odooUrl = (env.ODOO_URL || "").replace(/\/$/, "");
  const colores = productos.sort((a, b) => a.sku.localeCompare(b.sku, "es", { numeric: true })).map((x) => {
    const o = enOdoo[claveSku(x.sku)];
    return { sku: x.sku, variante: x.variant || null, color: colorDeVariante(x.variant), nombre: x.name, descripcion: x.description || null,
      categoria: x.category || null, costo: costoDe(x.price), stock: vistaStock(porSku.get(claveSku(x.sku)), horas),
      odoo: o ? { ...o, url: `${odooUrl}/odoo/product.template/${o.tmplId}` } : null };
  });
  return json({
    provider, modelo: productos[0].parentSku || modelo, conConector: CON_CONECTOR.includes(provider), frescuraHoras: horas,
    refrescar: CON_CONECTOR.includes(provider) && (colores.some((c) => c.stock.vieja) || !ficha),
    colores, tecnicas, avisoOdoo, ficha
  });
}
