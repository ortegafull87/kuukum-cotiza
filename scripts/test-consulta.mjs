// Pruebas de la consulta de proveedores (0.4.29): lógica pura + las 3 rutas y /api/health con Platform, sincronizador,
// Odoo y KV falsos (sin red). Uso: node scripts/test-consulta.mjs
import assert from "node:assert/strict";
import { costoDe, costoReal, edadStock, agruparModelos, cruceOdoo, claveSku, vistaStock, fichaSegura, colorDeVariante, nombreTecnica, avisoDeOdoo } from "../lib/consulta.js";
import { onRequestGet as buscar } from "../functions/api/consulta/buscar.js";
import { onRequestGet as modelo } from "../functions/api/consulta/modelo.js";
import { onRequestPost as refrescar } from "../functions/api/consulta/refrescar.js";
import { onRequest as health } from "../functions/api/health.js";
import { costoReal as costoRealCliente, varianteFicha, nombreColor, hace } from "../public/js/consulta.js";

let n = 0;
const t = async (nombre, fn) => { await fn(); n++; console.log("ok  " + nombre); };

// ---------- Lógica pura ----------
await t("costoDe: con IVA, sin IVA y sin indicar", () => {
  assert.deepEqual(costoDe({ amountMinor: 2900, taxIncluded: true }).sinIva, 25);
  assert.equal(costoDe({ amountMinor: 2900, taxIncluded: true }).conIva, 29);
  assert.equal(costoDe({ amountMinor: 2500, taxIncluded: false }).conIva, 29);
  const n0 = costoDe({ amountMinor: 1000, taxIncluded: null });
  assert.equal(n0.conIva, null); assert.equal(n0.sinIva, null); assert.equal(n0.tal, 10);
  assert.equal(costoDe(null), null);
});
await t("costoReal: pieza sin IVA + técnica; sin costo de técnica ⇒ null", () => {
  assert.deepEqual(costoReal({ sinIva: 25 }, 5), { sinIva: 30, conIva: 34.8 });
  assert.equal(costoReal({ sinIva: 25 }, 0), null);
  assert.equal(costoReal({ sinIva: null }, 5), null);
  assert.deepEqual(costoRealCliente({ sinIva: 25 }, 5), { sinIva: 30, conIva: 34.8 });
});
await t("edadStock y vistaStock: > 2 h es viejo; sin revisar ⇒ UNKNOWN con null, nunca 0", () => {
  const ahora = Date.parse("2026-12-08T20:00:00Z");
  assert.equal(edadStock({ lastCheckedAt: "2026-12-08T19:00:00Z" }, ahora).vieja, false);
  assert.equal(edadStock({ lastCheckedAt: "2026-12-08T17:00:00Z" }, ahora).vieja, true);
  assert.equal(edadStock({ lastCheckedAt: null }, ahora).vieja, true);
  const v = vistaStock(null);
  assert.equal(v.status, "UNKNOWN"); assert.equal(v.quantity, null);
  assert.equal(vistaStock({ status: "UNKNOWN", quantity: null, lastCheckedAt: null }).quantity, null);
});
await t("agruparModelos: un renglón por modelo, exactos primero", () => {
  const g = agruparModelos([
    { provider: "doble-vela", sku: "GL5010-07", parentSku: "GL5010", name: "Bolígrafo Zeta", price: { amountMinor: 1000, taxIncluded: true } },
    { provider: "doble-vela", sku: "GL5010-11", parentSku: "GL5010", name: "Bolígrafo Zeta", price: { amountMinor: 900, taxIncluded: true } },
    { provider: "promo-opcion", sku: "ANF 065 A", parentSku: "ANF 065", name: "Agenda Alfa" }
  ], new Set(["GL5010"]));
  assert.equal(g.length, 2);
  assert.equal(g[0].modelo, "GL5010"); assert.equal(g[0].colores, 2); assert.equal(g[0].costoMin, 9);
});
await t("cruceOdoo: por código de proveedor sin espacios; fila de plantilla usa su variante", () => {
  const filas = [{ product_code: "ANF065A", product_id: [10, "x"], product_tmpl_id: [5, "t"] }, { product_code: "ANF 065 N", product_id: false, product_tmpl_id: [6, "t"] }];
  const vars = [{ id: 10, default_code: "KPB0101", product_tmpl_id: [5, "t"] }, { id: 11, default_code: "KPB0102", product_tmpl_id: [6, "t"] }];
  const c = cruceOdoo(["ANF 065 A", "ANF 065 N", "ANF 065 V"], filas, vars);
  assert.equal(c[claveSku("ANF 065 A")].kp, "KPB0101");
  assert.equal(c[claveSku("ANF 065 N")].kp, "KPB0102");
  assert.equal(c[claveSku("ANF 065 V")], undefined);
});
await t("Odoo: nombre de técnica limpio y aviso corto (límite de velocidad, HTML)", () => {
  assert.equal(nombreTecnica("[KV002] Personalización · Grabado láser chico (hasta 5×5 cm)"), "Grabado láser chico (hasta 5×5 cm)");
  assert.match(avisoDeOdoo("Odoo product.product.search_read: <html><head><title>Rate limit exceeded</title>"), /ocupado/);
  const a = avisoDeOdoo("Odoo x: <html><body>" + "z".repeat(400) + "</body></html>");
  assert.ok(!a.includes("<") && a.length < 170);
});
await t("fichaSegura: solo fotos de dominios permitidos por la CSP", () => {
  const f = fichaSegura({ encontrado: true, fotos: [{ url: "https://doblevela.com/images/large/a.jpg" }, { url: "https://evil.example/x.jpg" }, { url: "http://doblevela.com/x.jpg" }] });
  assert.equal(f.fotos.length, 1);
});
await t("cliente: color de variante, ficha por código de color y tiempo", () => {
  assert.equal(colorDeVariante("07 - AMARILLO"), "AMARILLO");
  const fi = { variantes: [{ sku: "A020030", color: "Amarillo", hex: "#ff0", codigoColor: "07" }, { sku: "A020035", color: "Azul marino", hex: "#002", codigoColor: null }] };
  assert.equal(varianteFicha(fi, { sku: "GL5010-07", color: "AMARILLO" }).sku, "A020030");
  assert.equal(varianteFicha(fi, { sku: "GL5010-11", color: "AZUL MARINO" }).sku, "A020035");
  assert.equal(nombreColor({ variantes: [{ sku: "ANF 065 A", color: "Azul", hex: "#00f" }] }, { sku: "ANF 065 A", color: "ANF 065 A" }), "Azul");
  assert.equal(nombreColor(null, { sku: "X-1", color: null }), "X-1");
  assert.equal(hace(null), "nunca revisado"); assert.equal(hace(3 * 3600), "hace 3 h");
});

// ---------- Rutas con dependencias falsas ----------
const ahoraIso = new Date().toISOString();
const viejo = new Date(Date.now() - 5 * 3600e3).toISOString();
const CAT = [
  { provider: "doble-vela", sku: "GL5010-07", parentSku: "GL5010", variant: "07 - AMARILLO", name: "Bolígrafo Zeta", category: "Bolígrafos", price: { amountMinor: 1160, taxIncluded: true, priceType: "NORMAL", effectiveDate: "2026-12-01" } },
  { provider: "doble-vela", sku: "GL5010-11", parentSku: "GL5010", variant: "11 - AZUL MARINO", name: "Bolígrafo Zeta", category: "Bolígrafos", price: { amountMinor: 1160, taxIncluded: true } }
];
let STOCK = { "GL5010-07": { sku: "GL5010-07", status: "IN_STOCK", quantity: 1031, lastCheckedAt: viejo }, "GL5010-11": { sku: "GL5010-11", status: "UNKNOWN", quantity: null, lastCheckedAt: null } };
const llamadas = [];
let syncResp = null, platformCae = false;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url); llamadas.push(u.host + u.pathname);
  const j = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
  if (u.host === "api.techkum.link") {
    assert.equal(init.headers.authorization, "Bearer kk1_test.secreto");
    if (platformCae) return j({ error: { message: "caída" } }, 503);
    if (u.pathname === "/stock/v1/products") {
      const q = u.searchParams; let d = CAT;
      if (q.get("provider")) d = d.filter((p) => p.provider === q.get("provider"));
      if (q.get("sku")) d = d.filter((p) => claveSku(p.sku) === claveSku(q.get("sku")));
      if (q.get("parentSku")) d = d.filter((p) => claveSku(p.parentSku) === claveSku(q.get("parentSku")));
      if (q.get("name")) d = d.filter((p) => p.name.toLowerCase().includes(q.get("name").toLowerCase()));
      if (q.get("category")) d = d.filter((p) => (p.category || "").toLowerCase().includes(q.get("category").toLowerCase()));
      return j({ data: d, meta: {} });
    }
    if (/\/stock\/search$/.test(u.pathname)) return j({ data: JSON.parse(init.body).skus.map((s) => STOCK[s]).filter(Boolean), meta: {} });
  }
  if (u.host === "sync.techkum.link") {
    assert.equal(init.headers["CF-Access-Client-Id"], "cid.access");
    assert.equal(init.headers["CF-Access-Client-Secret"], "csecret");
    return typeof syncResp === "function" ? syncResp(JSON.parse(init.body)) : j(syncResp);
  }
  if (u.host === "kuukum.odoo.com") {
    const b = JSON.parse(init.body || "{}");
    if (u.pathname.endsWith("product.supplierinfo/search_read")) return j([{ product_code: "GL5010-07", product_id: [77, "x"], product_tmpl_id: [70, "t"] }]);
    if (u.pathname.endsWith("product.product/search_read") && JSON.stringify(b.domain).includes("service"))
      return j([{ id: 501, display_name: "[KV002] Personalización · Grabado láser", standard_price: 5 }, { id: 502, display_name: "Personalización · Serigrafía", standard_price: 0 }]);
    if (u.pathname.endsWith("product.product/search_read")) return j([{ id: 77, default_code: "KPB1234", display_name: "Bolígrafo Zeta Amarillo", product_tmpl_id: [70, "t"] }]);
  }
  throw new Error("fetch inesperado " + url);
};
const kv = () => { const m = new Map(); return { m, get: async (k, tipo) => (m.has(k) ? (tipo === "json" ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => m.delete(k) }; };
const env = { KK: kv(), PLATFORM_KEY_COTIZA: "kk1_test.secreto", SYNC_ACCESS_CLIENT_ID: "cid.access", SYNC_ACCESS_CLIENT_SECRET: "csecret",
  ODOO_URL: "https://kuukum.odoo.com", ODOO_API_KEY: "x", SESSION_SECRET: "s" };
const ctx = (url, body) => ({ request: new Request("https://cotiza.kuukum.mx/api/" + url, body ? { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}), env, data: { log: { odoo: [] } } });

await t("buscar por SKU de color: trae el modelo con todos sus colores", async () => {
  const r = await (await buscar(ctx("consulta/buscar?q=gl5010-07"))).json();
  assert.equal(r.modelos.length, 1);
  assert.deepEqual(r.modelos[0], { ...r.modelos[0], provider: "doble-vela", modelo: "GL5010", colores: 2, exacto: true, costoMin: 11.6 });
});
await t("buscar por nombre y por categoría", async () => {
  assert.equal((await (await buscar(ctx("consulta/buscar?q=zeta"))).json()).modelos.length, 1);
  assert.equal((await (await buscar(ctx("consulta/buscar?q=bolígrafos"))).json()).modelos.length, 1);
  assert.equal((await buscar(ctx("consulta/buscar?q=x"))).status, 400);
});
await t("modelo: costo con/sin IVA, stock viejo pide refresco, ya en Odoo, técnicas", async () => {
  const r = await (await modelo(ctx("consulta/modelo?provider=doble-vela&modelo=GL5010"))).json();
  assert.equal(r.colores.length, 2);
  const a = r.colores.find((c) => c.sku === "GL5010-07");
  assert.equal(a.costo.conIva, 11.6); assert.equal(a.costo.sinIva, 10);
  assert.equal(a.stock.quantity, 1031); assert.equal(a.stock.vieja, true);
  assert.equal(a.odoo.kp, "KPB1234"); assert.match(a.odoo.url, /\/odoo\/product\.template\/70$/);
  assert.equal(r.colores.find((c) => c.sku === "GL5010-11").stock.quantity, null);   // sin dato ≠ 0
  assert.equal(r.refrescar, true);
  assert.deepEqual(r.tecnicas.map((x) => x.nombre), ["Grabado láser", "Serigrafía"]);
});
await t("modelo: la segunda vez no consulta Odoo (técnicas 1 h y cruce 15 min en KV)", async () => {
  const n0 = llamadas.filter((x) => x.startsWith("kuukum.odoo.com")).length;
  const r = await (await modelo(ctx("consulta/modelo?provider=doble-vela&modelo=GL5010"))).json();
  assert.equal(llamadas.filter((x) => x.startsWith("kuukum.odoo.com")).length, n0);
  assert.equal(r.colores.find((c) => c.sku === "GL5010-07").odoo.kp, "KPB1234");
  assert.equal(r.tecnicas.length, 2);
});
await t("refrescar: llama al sincronizador con token de Access, guarda la ficha 24 h y relee el stock", async () => {
  syncResp = (b) => {
    assert.deepEqual(b, { provider: "doble-vela", modelo: "GL5010", skus: ["GL5010-07", "GL5010-11"] });
    STOCK["GL5010-07"] = { ...STOCK["GL5010-07"], quantity: 900, lastCheckedAt: ahoraIso };
    return new Response(JSON.stringify({ estado: "parcial", donde: "mac", items: [{ sku: "GL5010-07", accion: "observacion" }, { sku: "GL5010-11", accion: "conservado", motivo: "variante_ambigua" }],
      ficha: { encontrado: true, nombre: "Bolígrafo Zeta", descripcion: "Metálico", variantes: [], fotos: [{ url: "https://doblevela.com/images/large/GL5010_a.jpg" }, { url: "https://otro.example/x.jpg" }] } }), { status: 200 });
  };
  const r = await (await refrescar(ctx("consulta/refrescar", { provider: "doble-vela", modelo: "GL5010", skus: ["GL5010-07", "GL5010-11"] }))).json();
  assert.equal(r.stock["GL5010-07"].quantity, 900); assert.equal(r.stock["GL5010-07"].vieja, false);
  assert.equal(r.motivos["GL5010-11"], "variante_ambigua");
  assert.equal(r.ficha.fotos.length, 1);
  assert.ok(env.KK.m.has("ficha:doble-vela:GL5010"));
  const m = await (await modelo(ctx("consulta/modelo?provider=doble-vela&modelo=GL5010"))).json();
  assert.equal(m.ficha.descripcion, "Metálico");
});
await t("refrescar: proveedor sin conector ⇒ 400; sincronizador caído ⇒ 424 y health degraded", async () => {
  assert.equal((await refrescar(ctx("consulta/refrescar", { provider: "innovation", modelo: "X", skus: [] }))).status, 400);
  syncResp = () => new Response(JSON.stringify({ error: "No autorizado" }), { status: 401 });
  const r = await refrescar(ctx("consulta/refrescar", { provider: "doble-vela", modelo: "GL5010", skus: ["GL5010-07"] }));
  assert.equal(r.status, 424);
  assert.match((await r.json()).error, /401/);
  const h = await health({ request: new Request("https://cotiza.kuukum.mx/api/health"), env });
  assert.equal(h.status, 200); assert.deepEqual(await h.json(), { status: "degraded" });
});
await t("refrescar: 409 del sincronizador ⇒ {ocupado}", async () => {
  syncResp = () => new Response(JSON.stringify({ error: "Ya hay un refresco igual en curso" }), { status: 409 });
  assert.deepEqual(await (await refrescar(ctx("consulta/refrescar", { provider: "doble-vela", modelo: "GL5010", skus: ["GL5010-07"] }))).json(), { ocupado: true });
});
await t("health: sin llamadas externas, público solo {status}, HEAD sin cuerpo, down si falta configuración", async () => {
  const antes = llamadas.length;
  syncResp = () => new Response(JSON.stringify({ estado: "ok", items: [], ficha: null }), { status: 200 });
  await refrescar(ctx("consulta/refrescar", { provider: "doble-vela", modelo: "GL5010", skus: ["GL5010-07"] }));
  const n0 = llamadas.length;
  const h = await health({ request: new Request("https://cotiza.kuukum.mx/api/health"), env });
  assert.deepEqual(await h.json(), { status: "ok" });
  assert.equal(llamadas.length, n0);
  const hh = await health({ request: new Request("https://cotiza.kuukum.mx/api/health", { method: "HEAD" }), env });
  assert.equal(hh.status, 200); assert.equal(await hh.text(), "");
  const d = await health({ request: new Request("https://cotiza.kuukum.mx/api/health"), env: { KK: kv() } });
  assert.equal(d.status, 503);
  assert.ok(antes >= 0);
});
await t("platform caída ⇒ 424 en buscar", async () => {
  platformCae = true;
  assert.equal((await buscar(ctx("consulta/buscar?q=zeta"))).status, 424);
  platformCae = false;
});
console.log(`\n${n} pruebas OK`);
