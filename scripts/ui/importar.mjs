// Prueba de pantalla de importar a Odoo (Fase 4, Playwright): estáticos de public/ en :8799 (python3 -m http.server 8799 --bind 127.0.0.1 desde public/) y /api/* simulado. Local: requiere Chrome y Playwright; ajusta las rutas de import.
import { chromium } from "/opt/npm-tools/node_modules/playwright/index.mjs";
const APP = "http://127.0.0.1:8799";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-proxy-server"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block" });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); });
let fails = 0; const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const w = (ms = 400) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `/tmp/${n}.png`, fullPage: true });
const SEAL = Buffer.alloc(32, 7).toString("base64");

const PROP = {
  proveedor: "doble-vela", modelo: "GL5010", nombreProveedor: "CALIFORNIA", nombreSugerido: "Gorra California",
  categoriaProveedor: "GORRAS", categoriaSugerida: { id: 20, nombre: "Gorras", letra: "G" },
  categorias: [{ id: 16, nombre: "Bolígrafos", letra: "P" }, { id: 20, nombre: "Gorras", letra: "G" }],
  coloresOdoo: [{ id: 14, nombre: "Negro", letra: "N" }, { id: 21, nombre: "Rojo", letra: "R" }, { id: 96, nombre: "Azul", letra: "A" }, { id: 16, nombre: "Azul Marino", letra: "M" }],
  colores: [
    { sku: "GL5010-02", colorProveedor: "Negro", hex: "#000000", costo: { neto: 28.9 }, importable: true, sugerido: { id: 14, letra: "N" }, motivo: null },
    { sku: "GL5010-03", colorProveedor: "Rojo", hex: "#df0024", costo: { neto: 28.9 }, importable: true, sugerido: { id: 21, letra: "R" }, motivo: null },
    { sku: "GL5010-09", colorProveedor: "Azul royal", hex: "#1f4fb4", costo: { neto: 28.9 }, importable: true, sugerido: null, motivo: "no_existe", nuevo: { nombre: "Azul royal", letra: "AR", hex: null } },
    { sku: "GL5010-01", colorProveedor: "Blanco", hex: "#ffffff", costo: null, importable: false, sugerido: { id: 13, letra: "B" }, motivo: "sin_precio" }
  ],
  tecnicas: [{ id: 589, nombre: "Grabado láser", costo: 14.38 }, { id: 592, nombre: "Láser rotativo", costo: 0 }],
  yaEnOdoo: null
};
const MODELO = { provider: "doble-vela", modelo: "GL5010", conConector: true, frescuraHoras: 2, refrescar: false, avisoOdoo: null,
  tecnicas: PROP.tecnicas.map(({ id, nombre, costo }) => ({ id, nombre, costo })),
  ficha: { encontrado: true, nombre: "CALIFORNIA", descripcion: "Gorra lisa de 5 gajos.", especificaciones: {}, variantes: [], fotos: [] },
  colores: PROP.colores.map((c) => ({ sku: c.sku, variante: "x - " + c.colorProveedor.toUpperCase(), color: c.colorProveedor, nombre: "GORRA CALIFORNIA",
    categoria: "GORRAS", costo: { centavos: 3352, ivaIncluido: true, conIva: 33.52, sinIva: 28.9, tal: 33.52 }, stock: { status: "IN_STOCK", quantity: 100, segundos: 60, vieja: false }, odoo: null })) };
let avances = 0, creada = null;
const VISTA = (estado, avance, paso) => ({ folio: "IMP-20261209-AB12", proveedor: "doble-vela", modelo: "GL5010", estado, avance, paso, pasoNombre: paso, error: null,
  kp: estado === "lista" ? "KG005" : null, tmplId: estado === "lista" ? 800 : null, odooUrl: estado === "lista" ? "https://odoo/odoo/product.template/800" : null,
  variantes: estado === "lista" ? [{ sku: "GL5010-02", kp: "KG005N", color: "Negro", id: 901 }, { sku: "GL5010-03", kp: "KG005R", color: "Rojo", id: 902 }, { sku: "GL5010-09", kp: "KG005A", color: "Azul", id: 903 }] : null,
  excluidos: [{ sku: "GL5010-01", color: "Blanco", motivo: "sin_precio" }], fotosFallidas: [], avisos: [],
  urlProveedor: estado === "lista" ? "https://tienda.promocionalesweb.com/items/index/GL5010/cromografic" : null });
const PRODS = [901, 902, 903].map((id, i) => ({ k: `${id}-tec589`, id, n: `Gorra California (${["Negro", "Rojo", "Azul"][i]}) · Grabado láser`, p: 72.14, c: 28.9, iva: true,
  code: ["KG005N", "KG005R", "KG005A"][i], t: [[0, 72.14], [20, 70.02], [50, 66.55], [100, 63.35]], cat: "Gorras" }));

await page.route("**/api/**", async (route) => {
  const u = new URL(route.request().url()), p = u.pathname.replace("/api/", "");
  const J = (b, s = 200) => route.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
  if (p === "me") return J({ email: "prueba@ejemplo.mx", nombre: "Prueba", prefijo: "P", ultimoFolio: 0, odooUrl: "https://odoo", sealKey: SEAL });
  if (p === "config") return J({ anticipo_pct: 60, entrega_texto: "8 a 10 días hábiles", vigencia_dias: 15, pricelist_id: 1 });
  if (p === "catalogo") return J({ productos: u.searchParams.get("tmpl") === "800" ? PRODS : [], revisar: [], tablas: { categorias: [], colores: [] } });
  if (p === "clientes") return J({ clientes: [{ id: 5, nombre: "Colegio Prueba", tel: "", email: "" }] });
  if (p === "estado" || p === "sync") return J({});
  if (p.startsWith("consulta/modelo")) return J(MODELO);
  if (p === "consulta/importar/revisar") { await new Promise((r) => setTimeout(r, 300)); return J(PROP); }
  if (p === "consulta/importar") { creada = JSON.parse(route.request().postData()); return J(VISTA("en_curso", 0, "validar"), 202); }
  if (p.startsWith("consulta/importar/IMP-")) { avances++; return J(avances < 3 ? VISTA("en_curso", 15 * avances, "Creando el producto") : VISTA("lista", 100, "fin")); }
  return J({});
});
await ctx.addInitScript(() => {
  try {
    if (!localStorage.getItem("kk_tours")) localStorage.setItem("kk_tours", JSON.stringify([]));
    if (!localStorage.getItem("kk_draft")) localStorage.setItem("kk_draft", JSON.stringify({ uuid: "u1", folio: null, fecha: new Date().toISOString(), creadoPor: "prueba@ejemplo.mx",
      cliente: { odooId: 5, nombre: "Colegio Prueba", tel: "", email: "" }, canal: "WA", items: [], desc: 0, iva: false, anticipoPct: 60, entrega: "8 a 10 días hábiles", vigencia: 15, notas: "", estado: "borrador", step: 2 }));
  } catch {}
});

await page.goto(APP + "/#/consulta/doble-vela/GL5010"); await w(1500);
ok(await page.locator("#im-abrir").isVisible(), "modelo sin Odoo: botón «Revisar e importar»");
ok(await page.locator(".driver-popover").isVisible().catch(() => false), "recorrido 0.4.31-importar aparece");
await shot("1-modelo");
await page.evaluate(() => localStorage.setItem("kk_tours", JSON.stringify(["0.4.31-importar", "0.4.29-consulta-modelo", "0.4.29-consulta", "0.4.29-consulta-ajustes"])));
await page.reload(); await w(1200);
await page.click("#im-abrir"); await w(1500);
ok(await page.locator(".driver-popover").isVisible().catch(() => false), "recorrido de la revisión aparece");
await shot("2b-tour-revision");
await page.evaluate(() => localStorage.setItem("kk_tours", JSON.stringify(["0.4.31-importar", "0.4.31-importar-revision", "0.4.31-importando", "0.4.31-linea-pendiente", "0.4.32-cotizar", "0.4.33-color-nuevo", "0.4.34-ver-proveedor", "0.4.29-consulta-modelo", "0.4.29-consulta", "0.4.29-consulta-ajustes", "0.4.28-descuentos", "0.4.26-tecnica", "0.4.25-comparativa", "0.4.24-mismo-producto", "0.4.21-guia-sku", "0.4.20-buscador-sku", "0.4.14-ficha-rangos", "0.4.6-margen"])));
await page.reload(); await w(1500);
ok(page.url().endsWith("/importar"), "abre la revisión");
const txt = await page.locator("main").innerText();
ok(/No se puede importar: sin precio/.test(txt), "Blanco sin precio se ve y no se puede elegir");
ok(/elige uno o déjalo fuera/.test(txt), "Azul royal sin color en Odoo pide decisión");
ok(await page.locator("#im-enviar").isDisabled(), "sin técnica elegida no se puede importar");
await shot("2-revision");
await page.check('[data-tec="589"]'); await w();
ok(await page.locator('[data-tec="592"]').isDisabled(), "técnica sin costo deshabilitada");
// Color que no existe en Odoo: «Crear … en Odoo» con código de 2 letras ya propuesto.
await page.selectOption('[data-col="GL5010-09"]', "nuevo"); await w();
ok(await page.locator('[data-nlet="GL5010-09"]').inputValue() === "AR" && await page.locator('[data-nhex="GL5010-09"]').inputValue() === "#1f4fb4", "crear color: código AR y hex del proveedor");
await page.fill('[data-nlet="GL5010-09"]', "n"); await page.locator('[data-nlet="GL5010-09"]').blur(); await w();
ok(await page.locator("#im-enviar").isDisabled() && /ya es de Negro/.test(await page.locator("main").innerText()), "código ocupado ⇒ bloquea y dice de quién es");
await shot("3b-color-nuevo");
await page.selectOption('[data-col="GL5010-09"]', "96"); await w();
ok(await page.locator('[data-alias="GL5010-09"]').isChecked(), "ofrece recordar «Azul royal» como alias");
ok((await page.locator("#im-enviar").innerText()).includes("Importar 3 colores"), "botón: Importar 3 colores");
await page.selectOption('[data-col="GL5010-03"]', "14"); await w();
ok(await page.locator("#im-enviar").isDisabled() && /mismo color de Odoo/.test(await page.locator("main").innerText()), "dos colores al mismo color de Odoo ⇒ bloquea");
await page.selectOption('[data-col="GL5010-03"]', "21"); await w();
await shot("3-revision-lista");
await page.click("#im-enviar"); await w(1500);
ok(creada && creada.decisiones.colores.length === 3 && creada.decisiones.alias.colores[0].texto === "Azul royal" && creada.decisiones.tecnicaIds[0] === 589, "manda las decisiones correctas");
ok(await page.locator("#im-card h3").innerText().then((t) => /importando/i.test(t)), "tarjeta «Importando a Odoo» con avance");
await shot("4-importando");
ok(/precio pendiente/.test(await page.locator("#im-agregar").innerText()), "importando: «Agregar … a cotización (precio pendiente)»");
await page.click("#im-agregar"); await w(500);
ok(page.url().endsWith("#/nueva"), "lleva a la cotización en curso");
const draft1 = await page.evaluate(() => JSON.parse(localStorage.getItem("kk_draft")));
ok(draft1.items.length === 1 && draft1.items[0].pend && draft1.items[0].pend.folio === "IMP-20261209-AB12", "línea pendiente en el borrador");
await page.goto(APP + "/#/nueva"); await w(800);
ok(await page.locator(".line.pend").isVisible() || (await page.evaluate(() => JSON.parse(localStorage.getItem("kk_draft")).items[0].pend)) === undefined, "se ve la línea pendiente (o ya se completó)");
await shot("5-linea");
await w(9000);
const draft2 = await page.evaluate(() => JSON.parse(localStorage.getItem("kk_draft")));
const it = draft2.items[0];
ok(!it.pend && it.productId === 901 && it.sku === "KG005N" && it.p === 72.14 && it.t && it.t.length === 4, "la línea se completó sola con SKU, precio y tramos de Odoo");
await page.reload(); await w(1000);
await shot("6-completa");
ok(!(await page.locator(".line.pend").count()), "ya no hay línea pendiente");
await page.goto(APP + "/#/consulta/doble-vela/GL5010"); await w(1500);
ok(/Cotizar/.test(await page.locator("#im-agregar").innerText()), "importada: botón principal «Cotizar …»");
ok((await page.locator("#im-proveedor").getAttribute("href")) === "https://tienda.promocionalesweb.com/items/index/GL5010/cromografic", "importada: «Ver en el proveedor» con el link de la pieza");
await page.goto(APP + "/#/nueva"); await w(800);
// Bloqueo: otra línea pendiente impide pasar al paso 4
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("kk_draft")); d.items.push({ productId: null, n: "Gorra · Rojo", q: 1, p: 0, c: 0, pend: { folio: "IMP-X", sku: "GL5010-03", tecnicaId: 589 } }); d.step = 3; localStorage.setItem("kk_draft", JSON.stringify(d)); });
await page.reload(); await w(1000);
ok(await page.locator("#nextbtn").isDisabled(), "con línea pendiente no se pasa al paso 4 (guardar/compartir)");
ok(/tenga precio/.test(await page.locator("#why").innerText()), "dice por qué");
await shot("7-bloqueado");
ok(!errs.length, "sin errores de JS" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
console.log(fails ? `\n${fails} fallas` : "\nTodo bien");
process.exit(fails ? 1 : 0);
