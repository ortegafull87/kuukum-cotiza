import { odoo } from "./odoo.js";
import { indexarProveedores } from "./proveedores.js";
import { sumarTramos, nombreTecnica, reglasTecnica, tramosDeReglas } from "./precios.js";

// Regla de Kuu Kum para personalizaciones (técnicas como Láser): precio = costo de la técnica + 25 %.
// En Odoo el extra de la técnica guarda el PRECIO; el costo se saca de aquí para que el margen salga bien.
export const MARKUP_PERSONALIZACION = 0.25;
export const CAMPOS_EXISTENCIA = ["x_prov_estado", "x_disp_proveedor", "x_llegada_fecha", "x_existencia_actualizada"];
const ATTR_COLOR = 10;   // atributo COLOR de Odoo
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const m2oId = (v) => (Array.isArray(v) ? v[0] : v) || null;

// Catálogo compartido entre Cotiza (/api/catalogo) y Kumi (/api/bot/*).
// Productos vendibles de Odoo, sin gastos internos ni precios capturados mal.
// Incluye fórmulas sobre costo (importados / USB), pieza + técnica (x_precio_desglose), técnicas no_variant y ?tmpl=<id>.
export async function cargarCatalogo(env, config, log, { tmplSolo = null } = {}) {
  const call = odoo(env, log);
  const rows = await call("product.product", "search_read", {
    domain: [["sale_ok", "=", true], ["active", "=", true], ...(tmplSolo ? [["product_tmpl_id", "=", tmplSolo]] : [])],
    fields: ["id", "display_name", "default_code", "x_sku_anterior", "list_price", "standard_price", "taxes_id",
      "product_tmpl_id", "categ_id", "product_template_attribute_value_ids", "sale_delay", ...CAMPOS_EXISTENCIA],
    limit: 2000
  });
  const skip = new Set(String(config.excluir_codigos || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));
  const tmplIds = [...new Set(rows.map((r) => m2oId(r.product_tmpl_id)).filter(Boolean))];
  const tecnicas = new Map();   // template -> [{ ptav, n, extra }]
  if (tmplIds.length) {
    const ptavs = await call("product.template.attribute.value", "search_read", {
      domain: [["product_tmpl_id", "in", tmplIds], ["attribute_id.create_variant", "=", "no_variant"],
        ["ptav_active", "=", true], ["price_extra", ">", 0]],
      fields: ["id", "name", "product_tmpl_id", "price_extra"],
      limit: 5000
    });
    for (const t of ptavs) {
      const tid = m2oId(t.product_tmpl_id);
      if (!tecnicas.has(tid)) tecnicas.set(tid, []);
      tecnicas.get(tid).push({ ptav: t.id, n: String(t.name).trim(), extra: Number(t.price_extra) || 0 });
    }
  }
  // Tramos por volumen (lista de precios de Odoo, reglas del producto): fijas y de fórmula sobre costo.
  const CAMPOS_REGLA = ["product_tmpl_id", "min_quantity", "compute_price", "fixed_price", "base", "price_discount", "price_markup",
    "price_surcharge", "price_round", "price_min_margin", "price_max_margin"];
  const reglasDe = new Map();
  const leerReglas = async (ids) => (ids.length ? call("product.pricelist.item", "search_read", {
    domain: [["pricelist_id", "=", Number(config.pricelist_id) || 1], ["applied_on", "=", "1_product"],
      ["compute_price", "in", ["fixed", "formula"]], ["product_tmpl_id", "in", ids]],
    fields: CAMPOS_REGLA, limit: 5000
  }) : []);
  for (const it of await leerReglas(tmplIds)) {
    const tid = m2oId(it.product_tmpl_id);
    if (!reglasDe.has(tid)) reglasDe.set(tid, []);
    reglasDe.get(tid).push(it);
  }
  const tramosDe = (tid, costo) => tramosDeReglas(reglasDe.get(tid), costo);
  // Precio pieza + técnica (casilla x_precio_desglose): los tramos del producto son solo la pieza. Se ofrece una
  // opción por técnica vendible de x_tecnica_ids con los tramos ya sumados (sin IVA), y no la pieza sola.
  const opcionesTec = new Map();
  if (tmplIds.length) {
    try {
      const tmpls = await call("product.template", "search_read", {
        domain: [["id", "in", tmplIds], ["x_precio_desglose", "=", true]], fields: ["id", "x_tecnica_ids"], limit: 2000
      });
      const servIds = [...new Set(tmpls.flatMap((t) => t.x_tecnica_ids || []))];
      const servs = servIds.length ? await call("product.template", "search_read", {
        domain: [["id", "in", servIds], ["sale_ok", "=", true]], fields: ["id", "name", "description_sale", "list_price", "standard_price"], limit: 500
      }) : [];
      const reglasServ = new Map();
      for (const it of await leerReglas(servs.map((x) => x.id))) {
        const tid = m2oId(it.product_tmpl_id);
        if (!reglasServ.has(tid)) reglasServ.set(tid, []);
        reglasServ.get(tid).push(it);
      }
      for (const t of tmpls) {
        const ops = (t.x_tecnica_ids || []).map((id) => servs.find((x) => x.id === id)).filter(Boolean)
          .map((sv) => ({ s: sv.id, n: nombreTecnica(sv.name, sv.description_sale),
            tec: reglasTecnica(tramosDeReglas(reglasServ.get(sv.id), sv.standard_price), sv.list_price), costo: Number(sv.standard_price) || 0 }));
        opcionesTec.set(t.id, ops);
      }
    } catch (e) {
      console.error("catalogo: precio pieza + técnica no disponible: " + e.message);
      opcionesTec.clear();
    }
  }
  // Códigos de proveedor (pestaña Compra → Proveedores): solo para buscar en Cotiza y mostrarlos a Eunice.
  const prov = [];
  if (tmplIds.length) {
    prov.push(...await call("product.supplierinfo", "search_read", {
      domain: [["product_tmpl_id", "in", tmplIds], ["product_code", "!=", false]],
      fields: ["id", "partner_id", "product_id", "product_tmpl_id", "product_code"],
      limit: 5000
    }));
  }
  const provDe = indexarProveedores(prov);
  // Letras del SKU (viven en Odoo, campo x_sku_letra) para la guía de SKU, y color de cada variante.
  const tablas = { categorias: [], colores: [] };
  const letraCat = new Map(), colorDe = new Map();
  try {
    const cats = await call("product.category", "search_read", { domain: [["x_sku_letra", "!=", false]], fields: ["id", "name", "x_sku_letra"], limit: 200 });
    const vals = await call("product.attribute.value", "search_read", { domain: [["attribute_id", "=", ATTR_COLOR]], fields: ["id", "name", "html_color", "x_sku_letra"], limit: 500 });
    const ptavIds = [...new Set(rows.flatMap((r) => r.product_template_attribute_value_ids || []))];
    const ptavs = ptavIds.length ? await call("product.template.attribute.value", "search_read", {
      domain: [["id", "in", ptavIds], ["attribute_id", "=", ATTR_COLOR]], fields: ["id", "product_attribute_value_id"], limit: 5000
    }) : [];
    const orden = (l) => (/\d/.test(l) ? "~" : "") + l;
    for (const c of cats) { const l = String(c.x_sku_letra).trim().toUpperCase(); letraCat.set(c.id, l); tablas.categorias.push({ l, n: String(c.name) }); }
    const valor = new Map();
    for (const v of vals) {
      const col = { n: String(v.name), hex: v.html_color || "" };
      if (v.x_sku_letra) { col.l = String(v.x_sku_letra).trim().toUpperCase(); tablas.colores.push({ l: col.l, n: col.n, hex: col.hex }); }
      valor.set(v.id, col);
    }
    const cmp = (a, b) => (orden(a.l) < orden(b.l) ? -1 : orden(a.l) > orden(b.l) ? 1 : 0);
    tablas.categorias.sort(cmp);
    tablas.colores.sort(cmp);
    const colPtav = new Map(ptavs.map((t) => [t.id, valor.get(m2oId(t.product_attribute_value_id))]));
    for (const r of rows) {
      const col = (r.product_template_attribute_value_ids || []).map((id) => colPtav.get(id)).find(Boolean);
      if (col) colorDe.set(r.id, col);
    }
  } catch (e) {
    console.error("catalogo: letras SKU no disponibles: " + e.message);
    tablas.categorias = []; tablas.colores = []; letraCat.clear(); colorDe.clear();
  }
  const extras = (r) => {
    const o = {};
    const tid = m2oId(r.product_tmpl_id);
    if (tid) o.tpl = tid;
    const cat = Array.isArray(r.categ_id) ? String(r.categ_id[1]).split(" / ").pop().trim() : "";
    if (cat) o.cat = cat;
    if (r.x_sku_anterior && r.x_sku_anterior !== r.default_code) o.ant = r.x_sku_anterior;
    const pv = provDe(r);
    if (pv.length) o.prov = pv;
    const l = letraCat.get(m2oId(r.categ_id));
    if (l) o.catL = l;
    const col = colorDe.get(r.id);
    if (col) o.col = col;
    if (Number(r.sale_delay) > 0) o.dias = Number(r.sale_delay);
    const ex = {};
    for (const k of CAMPOS_EXISTENCIA) if (r[k] !== undefined && r[k] !== false && r[k] !== null) ex[k] = r[k];
    if (Object.keys(ex).length) o.ex = ex;
    return o;
  };
  const out = [], revisar = [];
  for (const r of rows) {
    if (r.default_code && skip.has(String(r.default_code).toUpperCase())) continue;
    if (r.default_code === "KK-LIBRE") continue;
    const p = Number(r.list_price) || 0, c = Number(r.standard_price) || 0;
    const nombre = String(r.display_name).replace(/^\[[^\]]+\]\s*/, "").trim();
    if (p <= 1 || (c > 0 && p / c > 20)) { revisar.push({ id: r.id, n: nombre, p, c }); continue; }
    const iva = (r.taxes_id || []).length > 0;
    const code = r.default_code || undefined;
    const tid = m2oId(r.product_tmpl_id);
    const opsTec = opcionesTec.get(tid);
    const esFormula = (reglasDe.get(tid) || []).some((x) => x.compute_price === "formula");
    const ops = opsTec && opsTec.map((o) => ({ s: o.s, n: o.n, costo: o.costo, t: sumarTramos(tramosDe(tid, c), o.tec) })).filter((o) => o.t.length);
    if (ops && !ops.length) { revisar.push({ id: r.id, n: nombre, p, c, motivo: "Precio pieza + técnica sin técnica con precio de venta" }); continue; }
    if (ops) {
      const ex = extras(r);
      for (const o of ops) {
        out.push({ k: `${r.id}-tec${o.s}`, id: r.id, n: `${nombre} · ${o.n}`, p: o.t[0][1], c: esFormula ? r2(c + o.costo) : c, iva, code, t: o.t, min: o.t[0][0] || undefined, ...ex });
      }
      continue;
    }
    const tr = tramosDe(tid, c);
    if (tr && tr.length) {
      out.push({ k: String(r.id), id: r.id, n: nombre, p, c, iva, code, t: tr, min: tr[0][0] || undefined, ...extras(r) });
      continue;
    }
    const ex = extras(r);
    out.push({ k: String(r.id), id: r.id, n: nombre, p, c, iva, code, ...ex });
    for (const t of tecnicas.get(tid) || []) {
      out.push({ k: `${r.id}-${t.ptav}`, id: r.id, ptav: t.ptav, n: `${nombre} · ${t.n}`,
        p: r2(p + t.extra), c: r2(c + t.extra / (1 + MARKUP_PERSONALIZACION)), iva, code, ...ex });
    }
  }
  return { productos: out, revisar, tablas, at: new Date().toISOString() };
}

// Para Kumi: el mismo catálogo guardado en KV sin vencimiento (stale-while-revalidate con waitUntil),
// y una copia en memoria del isolate unos minutos para evitar lecturas repetidas a KV y pasarse de CPU.
export const BOT_FRESCO_MS = 10 * 60 * 1000;
const BOT_MEMORIA_MS = 2 * 60 * 1000;
let memoriaBot = null;   // { leido, cat }

export async function catalogoBot(env, config, log, waitUntil, ahora = Date.now()) {
  if (memoriaBot && ahora - memoriaBot.leido < BOT_MEMORIA_MS) return memoriaBot.cat;
  const hit = await env.KK.get("bot:catalogo", "json");
  if (!hit) return refrescarCatalogoBot(env, config, log, ahora);
  memoriaBot = { leido: ahora, cat: hit };
  const edad = ahora - (Date.parse(hit.at) || 0);
  if (edad > BOT_FRESCO_MS && typeof waitUntil === "function" && !(await env.KK.get("bot:catalogo:recargando"))) {
    await env.KK.put("bot:catalogo:recargando", "1", { expirationTtl: 120 });
    waitUntil(refrescarCatalogoBot(env, config, log, ahora).catch((e) => console.error("bot:catalogo: no se pudo recargar", e && e.message)));
  }
  return hit;
}

export async function refrescarCatalogoBot(env, config, log, ahora = Date.now()) {
  const cat = await cargarCatalogo(env, config, log);
  await env.KK.put("bot:catalogo", JSON.stringify(cat));
  memoriaBot = { leido: ahora, cat };
  return cat;
}

// Solo para pruebas.
export function _olvidarMemoriaBot() { memoriaBot = null; }
