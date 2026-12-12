// Pruebas de importar a Odoo desde Cotiza (Fase 4 del Stock Synchronizer): reglas de fórmula sobre costo en el catálogo,
// las 3 rutas de importar con sincronizador y KV falsos, y la lógica pura de la revisión. Sin red.
// Uso: npm run test:importar
import assert from "node:assert/strict";
import { precioFormula, tramosDeReglas, sumarTramos, reglasTecnica } from "../lib/precios.js";
import { onRequestGet as catalogo } from "../functions/api/catalogo.js";
import { onRequestPost as revisar } from "../functions/api/consulta/importar/revisar.js";
import { onRequestPost as crear } from "../functions/api/consulta/importar/index.js";
import { onRequestPost as avance } from "../functions/api/consulta/importar/[folio].js";
import { decisiones, formInicial } from "../public/js/importar.js";

let n = 0;
const t = async (nombre, fn) => { await fn(); n++; console.log("ok  " + nombre); };
const M = (m) => -Math.round((m / (100 - m)) * 1e6) / 1e4;                     // margen sobre venta → descuento de Odoo
const PLANTILLA = [[0, 40], [20, 38], [50, 35], [100, 32], [200, 29], [300, 26], [500, 23]]
  .map(([q, m]) => ({ compute_price: "formula", base: "standard_price", min_quantity: q, price_discount: M(m) }));

await t("precioFormula igual que Odoo: margen 40% ⇒ costo ÷ 0.6; redondeo, cargo, márgenes", () => {
  assert.equal(precioFormula({ price_discount: M(40) }, 28.9), 48.17);
  assert.equal(precioFormula({ price_discount: M(23) }, 28.9), 37.53);
  assert.equal(precioFormula({ price_discount: M(40), price_round: 0.5 }, 28.9), 48);
  assert.equal(precioFormula({ price_markup: 50, price_surcharge: 1 }, 10), 16);
  assert.equal(precioFormula({ price_discount: M(40), price_max_margin: 5 }, 28.9), 33.9);
});
await t("tramosDeReglas: fórmula por corte con el costo; en el mismo corte la fija manda", () => {
  assert.deepEqual(tramosDeReglas(PLANTILLA, 28.9).map((x) => x[0]), [0, 20, 50, 100, 200, 300, 500]);
  assert.deepEqual(tramosDeReglas(PLANTILLA, 28.9)[0], [0, 48.17]);
  const conFija = [...PLANTILLA, { compute_price: "fixed", min_quantity: 20, fixed_price: 40 }];
  assert.deepEqual(tramosDeReglas(conFija, 28.9)[1], [20, 40]);
  assert.deepEqual(tramosDeReglas([{ min_quantity: 5, fixed_price: 8 }], 1), [[5, 8]]);   // fija sin compute_price (datos viejos)
  assert.deepEqual(tramosDeReglas([{ compute_price: "formula", base: "list_price", min_quantity: 0, price_discount: 10 }], 5), []);
});

// ---------- Catálogo con un producto importado (pieza + técnica, reglas de fórmula) ----------
const GORRA = 800, AROS = 598, LASER = 589;
const db = {
  "product.product": [
    { id: 901, display_name: "[KG005N] Gorra California (Negro)", default_code: "KG005N", list_price: 48.17, standard_price: 28.9, x_prov_costo_centavos: 3352, taxes_id: [14], product_tmpl_id: [GORRA, "Gorra California"], categ_id: [20, "Gorras"], product_template_attribute_value_ids: [], sale_ok: true, active: true },
    { id: 902, display_name: "[KG005M] Gorra California (Azul Marino)", default_code: "KG005M", list_price: 48.17, standard_price: 30, taxes_id: [14], product_tmpl_id: [GORRA, "Gorra California"], categ_id: [20, "Gorras"], product_template_attribute_value_ids: [], sale_ok: true, active: true },
    { id: 903, display_name: "[KP021N] Bolígrafo Aros (Negro)", default_code: "KP021N", list_price: 31, standard_price: 22.41, x_prov_costo_centavos: 931, taxes_id: [14], product_tmpl_id: [AROS, "Bolígrafo Aros"], categ_id: [16, "Bolígrafos"], product_template_attribute_value_ids: [], sale_ok: true, active: true },
    { id: 700, display_name: "[KP001N] Bolígrafo Basic (Negro)", default_code: "KP001N", list_price: 10, standard_price: 6, taxes_id: [14], product_tmpl_id: [400, "Bolígrafo Basic"], categ_id: [16, "Bolígrafos"], product_template_attribute_value_ids: [], sale_ok: true, active: true }
  ],
  "product.template": [
    { id: GORRA, x_precio_desglose: true, x_tecnica_ids: [LASER] },
    { id: AROS, x_precio_desglose: true, x_tecnica_ids: [LASER] },
    { id: 400, x_precio_desglose: false, x_tecnica_ids: [] },
    { id: LASER, name: "[KV002] Personalización · Grabado láser chico", description_sale: "Grabado láser", list_price: 23.97, standard_price: 14.38, sale_ok: true }
  ],
  "product.pricelist.item": [
    ...PLANTILLA.map((r) => ({ ...r, product_tmpl_id: [GORRA, ""] })),
    ...PLANTILLA.map((r) => ({ ...r, product_tmpl_id: [LASER, ""] })),
    { product_tmpl_id: [AROS, ""], compute_price: "fixed", min_quantity: 20, fixed_price: 14 },
    { product_tmpl_id: [400, ""], compute_price: "fixed", min_quantity: 50, fixed_price: 10 }
  ]
};
const cumple = (r, d) => d.every(([f, op, v]) => {
  if (["pricelist_id", "applied_on", "active", "sale_ok", "attribute_id.create_variant", "ptav_active", "price_extra", "x_sku_letra", "attribute_id", "product_code"].includes(f)) return true;
  if (f === "compute_price") return v.includes(r.compute_price || "fixed");
  const x = Array.isArray(r[f]) ? r[f][0] : r[f];
  return op === "=" ? x === v : op === "in" ? v.includes(x) : op === "!=" ? x !== v : true;
});
globalThis.fetch = async (url, o) => {
  const [model, method] = url.split("/json/2/")[1].split("/");
  const { domain = [] } = JSON.parse(o.body);
  const rows = method === "search_read" ? (db[model] || []).filter((r) => cumple(r, domain)) : [];
  return new Response(JSON.stringify(rows), { status: 200 });
};
const pedir = async (q = "") => (await (await catalogo({ request: new Request("http://x/api/catalogo" + q), env: { ODOO_URL: "http://odoo" }, data: { config: { pricelist_id: 1 }, log: null } })).json());

await t("catálogo: producto importado con reglas de fórmula ⇒ precio del color más caro (igual que tienda) + costo real por color", async () => {
  const { productos } = await pedir();
  const negro = productos.find((p) => p.id === 901), marino = productos.find((p) => p.id === 902);
  assert.equal(negro.k, "901-tec589");
  assert.equal(negro.n, "Gorra California (Negro) · Grabado láser");
  const tec = reglasTecnica(tramosDeReglas(PLANTILLA, 14.38), 23.97);
  // Ambos colores usan el costo máximo del modelo (30, Azul Marino) para empatar con la tienda.
  assert.deepEqual(negro.t, sumarTramos(tramosDeReglas(PLANTILLA, 30), tec));
  assert.equal(negro.t[0][1], 73.97);                // 50.00 + 23.97 = (30 + 14.38) ÷ 0.6
  assert.equal(negro.p, 73.97);
  assert.deepEqual(marino.t, negro.t);               // mismo precio en todos los colores del modelo
  assert.equal(negro.c, 43.28);                      // costo real de SU color = pieza 28.90 + técnica 14.38 (para "Tu ganancia")
  assert.equal(marino.c, 44.38);                     // fórmula sin x_prov_costo_centavos también suma técnica
  assert.equal(productos.find((p) => p.id === 903).c, 22.41); // vinculado con precio fijo: standard_price ya incluye técnica (no suma dos veces)
  assert.equal(productos.find((p) => p.id === 700).c, 6);   // los de siempre: su costo tal cual
  assert.deepEqual(productos.find((p) => p.id === 700).t, [[50, 10]]);   // los de siempre, igual
});
await t("catálogo ?tmpl= trae solo ese producto (completar una línea pendiente)", async () => {
  let dominio = null;
  const f0 = globalThis.fetch;
  globalThis.fetch = async (url, o) => { if (url.includes("product.product/search_read")) dominio = JSON.parse(o.body).domain; return f0(url, o); };
  await pedir("?tmpl=800");
  globalThis.fetch = f0;
  assert.deepEqual(dominio.at(-1), ["product_tmpl_id", "=", 800]);
});

// ---------- Rutas de importar (sincronizador y KV falsos) ----------
function kvFalso() { const m = new Map(); return { m, get: async (k, tipo) => (m.has(k) ? (tipo === "json" ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } }; }
function mundo(responder) {
  const llamadas = [];
  globalThis.fetch = async (url, o) => { llamadas.push({ url, o }); return responder(url, o); };
  const env = { SYNC_ACCESS_CLIENT_ID: "id", SYNC_ACCESS_CLIENT_SECRET: "sec", KK: kvFalso() };
  return { env, llamadas, data: { log: {} } };
}
const req = (body) => new Request("http://x", { method: "POST", body: JSON.stringify(body) });

await t("revisar: llama al sincronizador con el token, guarda la ficha 24 h y no la regresa", async () => {
  const w = mundo(async () => Response.json({ proveedor: "doble-vela", modelo: "GL5010", colores: [], ficha: { encontrado: true, fotos: [{ url: "https://doblevela.com/a.jpg" }, { url: "https://malo.com/x.jpg" }] } }));
  const r = await revisar({ request: req({ provider: "doble-vela", modelo: "GL5010" }), env: w.env, data: w.data });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.ficha, undefined);
  assert.equal(w.llamadas[0].url, "https://sync.techkum.link/v1/importar/revisar");
  assert.equal(w.llamadas[0].o.headers["CF-Access-Client-Id"], "id");
  const ficha = JSON.parse(w.env.KK.m.get("ficha:doble-vela:GL5010"));
  assert.deepEqual(ficha.fotos.map((f) => f.url), ["https://doblevela.com/a.jpg"]);
});
await t("revisar: proveedor sin conector ⇒ 400; sincronizador caído ⇒ 424; 422 pasa el mensaje", async () => {
  let w = mundo(async () => Response.json({}));
  assert.equal((await revisar({ request: req({ provider: "stocksur", modelo: "X" }), env: w.env, data: w.data })).status, 400);
  w = mundo(async () => { throw new Error("sin red"); });
  assert.equal((await revisar({ request: req({ provider: "doble-vela", modelo: "X" }), env: w.env, data: w.data })).status, 424);
  w = mundo(async () => Response.json({ error: "Ese modelo ya no está" }, { status: 422 }));
  const r = await revisar({ request: req({ provider: "doble-vela", modelo: "X" }), env: w.env, data: w.data });
  assert.equal(r.status, 422); assert.match((await r.json()).error, /ya no está/);
});
await t("crear y avance: folio; al terminar se borra el cruce «ya en Odoo» guardado", async () => {
  const w = mundo(async (url) => url.endsWith("/v1/importar")
    ? Response.json({ folio: "IMP-20261209-AB12", estado: "en_curso", avance: 0 }, { status: 202 })
    : Response.json({ folio: "IMP-20261209-AB12", estado: "lista", proveedor: "doble-vela", modelo: "GL5010", avance: 100 }));
  w.env.KK.m.set("odoo-cruce:doble-vela:GL5010", "{}");
  const c = await (await crear({ request: req({ provider: "doble-vela", modelo: "GL5010", decisiones: { colores: [] } }), env: w.env, data: w.data })).json();
  assert.equal(c.folio, "IMP-20261209-AB12");
  assert.equal(JSON.parse(w.llamadas[0].o.body).origen, "cotiza");
  const a = await avance({ params: { folio: "IMP-20261209-AB12" }, env: w.env, data: w.data });
  assert.equal((await a.json()).estado, "lista");
  assert.equal(w.llamadas[1].url, "https://sync.techkum.link/v1/importaciones/IMP-20261209-AB12/avanzar");
  assert.equal(w.env.KK.m.has("odoo-cruce:doble-vela:GL5010"), false);
  assert.equal((await avance({ params: { folio: "../x" }, env: w.env, data: w.data })).status, 400);
});

// ---------- Revisión (lógica del teléfono) ----------
const P = {
  nombreSugerido: "Gorra California", categoriaProveedor: "GORRAS", categoriaSugerida: { id: 20 },
  tecnicas: [{ id: 589, costo: 14.38 }, { id: 592, costo: 0 }],
  colores: [
    { sku: "GL5010-02", colorProveedor: "Negro", importable: true, sugerido: { id: 14, letra: "N" }, motivo: null },
    { sku: "GL5010-09", colorProveedor: "Azul royal", importable: true, sugerido: { id: 50, letra: null }, motivo: "sin_letra" },
    { sku: "GL5010-01", colorProveedor: "Blanco", importable: false, sugerido: { id: 13, letra: "B" }, motivo: "sin_precio" }
  ],
  coloresOdoo: [{ id: 14, nombre: "Negro" }, { id: 96, nombre: "Azul" }]
};
await t("revisión: propuesta inicial, alias de lo que ella reasignó y problemas", () => {
  const f = formInicial(P, 589);
  assert.deepEqual(f.colores, { "GL5010-02": 14, "GL5010-09": 0, "GL5010-01": 0 });
  assert.deepEqual(f.tecnicas, [589]);
  assert.deepEqual(formInicial(P, 592).tecnicas, []);            // técnica sin costo no se preselecciona
  f.colores["GL5010-09"] = 96;
  const { problemas, decisiones: d } = decisiones(P, f);
  assert.deepEqual(problemas, []);
  assert.deepEqual(d.colores, [{ sku: "GL5010-02", colorId: 14 }, { sku: "GL5010-09", colorId: 96 }]);
  assert.deepEqual(d.alias.colores, [{ colorId: 96, texto: "Azul royal" }]);
  assert.equal(d.alias.categoria, null);
  f.colores["GL5010-09"] = 14; f.tecnicas = [];
  assert.equal(decisiones(P, f).problemas.length, 2);              // mismo color de Odoo + sin técnica
});

await t("revisión: crear un color que no existe en Odoo (código de 1 o 2)", () => {
  const Q = { ...P, colores: [...P.colores, { sku: "GL5010-11", colorProveedor: "AQUA", hex: "#00C2C7", importable: true, sugerido: null, motivo: "no_existe", nuevo: { nombre: "Aqua", letra: "AQ", hex: null } }],
    coloresOdoo: [{ id: 14, nombre: "Negro", letra: "N" }, { id: 96, nombre: "Azul", letra: "A" }] };
  const f = formInicial(Q, 589);
  assert.equal(f.colores["GL5010-11"], 0);                                   // no se crea si ella no lo elige
  assert.deepEqual(f.nuevos["GL5010-11"], { nombre: "Aqua", letra: "AQ", hex: "#00c2c7" });   // hex del proveedor
  f.colores["GL5010-11"] = "nuevo";
  let r = decisiones(Q, f);
  assert.deepEqual(r.problemas, []);
  assert.deepEqual(r.decisiones.colores.at(-1), { sku: "GL5010-11", nuevo: { nombre: "Aqua", letra: "AQ", hex: "#00c2c7" } });
  assert.equal(r.decisiones.alias.colores.length, 0);                        // el alias lo pone el sincronizador al crearlo
  f.nuevos["GL5010-11"].letra = "N";
  assert.match(decisiones(Q, f).problemas.join(" "), /ya es de Negro/);
  f.nuevos["GL5010-11"] = { nombre: "negro", letra: "NG", hex: "#000000" };
  assert.match(decisiones(Q, f).problemas.join(" "), /ya existe en Odoo/);
  f.nuevos["GL5010-11"] = { nombre: "Aqua", letra: "AQX", hex: "#000000" };
  assert.match(decisiones(Q, f).problemas.join(" "), /1 o 2/);
});

await t("revisión (Fase 6.5): agregar colores a modelo ya importado sin pedir categoría ni técnicas", () => {
  const A = {
    modo: "agregar_colores",
    existente: { tmplId: 500, nombre: "Termo Bagan", kp: "KR018", lineaColorId: 99, colorIdsYa: [14], skusOdooYa: ["KR018N"] },
    nombreSugerido: "Termo Bagan", tecnicas: [], categorias: [],
    colores: [
      { sku: "BAG-AQ", colorProveedor: "AQUA", hex: "#00c2c7", importable: true, sugerido: null, motivo: "no_existe", nuevo: { nombre: "Aqua", letra: "AQ", hex: "#00c2c7" } },
    ],
    coloresOdoo: [{ id: 14, nombre: "Negro", letra: "N" }, { id: 96, nombre: "Azul", letra: "A" }],
  };
  const f = formInicial(A, null);
  f.colores["BAG-AQ"] = "nuevo";
  const r = decisiones(A, f);
  assert.deepEqual(r.problemas, []);
  assert.deepEqual(r.decisiones, {
    modo: "agregar_colores", nombre: "Termo Bagan",
    colores: [{ sku: "BAG-AQ", nuevo: { nombre: "Aqua", letra: "AQ", hex: "#00c2c7" } }],
    alias: { colores: [], categoria: null },
  });
  // Rechaza asignar un color ya presente en el producto
  f.colores["BAG-AQ"] = 14;
  assert.match(decisiones(A, f).problemas.join(" "), /ya existe en este producto/);
});

console.log(`\n${n} pruebas OK`);
