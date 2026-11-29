// Cotización armada por Kumi (lib/bot-cotizacion.js), sin servidor. Uso: npm run test:bot-cotizacion
import { armarCotizacionBot, estadoCotizacionBot } from "../lib/bot-cotizacion.js";
import { precioConIva } from "../lib/bot-productos.js";
import { calc, precioTramo, plazoEntrega, r2 } from "../public/js/calc.js";
import { DEFAULT_CONFIG } from "../lib/core.js";

let fails = 0;
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const ahora = new Date("2026-10-15T18:00:00Z");   // fuera de temporada alta
const cfg = { ...DEFAULT_CONFIG, kumi_total_maximo: 5000 };
const gorraT = [[10, 150], [30, 140], [100, 130]];
const catalogo = { productos: [
  { k: "11", id: 11, n: "Gorra Bordada Negra", p: 150, c: 70, iva: true, code: "KU-GOR-A2148-NEG", t: gorraT, min: 10, cat: "Promocionales", dias: 6 },
  { k: "12-tec5", id: 12, ptav: 77, n: "Bolígrafo Metálico · Grabado láser", p: 20, c: 9, iva: true, code: "KU-BOL-1", dias: 8 },
  { k: "13", id: 13, n: "Servicio caro", p: 5000.01, c: 1, iva: false, code: "SRV" }
] };
const pide = (partidas, extra = {}) => armarCotizacionBot(catalogo, cfg,
  { conversacion: 77, cliente: { nombre: "PRUEBA KUMI", tel: "442 000 0000" }, partidas, ...extra }, ahora);

const r = pide([{ k: "11", cantidad: 30, p: 1, precio: 1 }]);
ok(r.q && !r.error, "gorra × 30 se arma");
const q = r.q, it = q.items[0];
ok(it.p === precioTramo(gorraT, 30), `precio del tramo sin IVA (${it.p}), ignorando p/precio que mande Kumi`);
ok(q.iva === true && q.desc === 0 && q.canal === "WA" && q.creadoPor === "kumi@kuukum.mx" && q.comparativa === false && q.rev === 1, "iva, desc 0, canal WA, autor Kumi, sin comparativa, rev 1");
ok(q.anticipoPct === cfg.anticipo_pct && q.vigencia === cfg.vigencia_dias, "anticipo y vigencia de la configuración");
ok(q.entrega === plazoEntrega(cfg, q.items, (i) => catalogo.productos.find((p) => p.id === i.productId).dias, ahora).texto && q.entrega === "6 días hábiles",
  `entrega por producto (plazoEntrega) → «${q.entrega}»`);
ok(calc(q).total === r2(precioConIva(precioTramo(gorraT, 30), true) * 30), `total con IVA = precio que dijo Kumi × 30 (${calc(q).total})`);
ok(q.cliente.nombre === "PRUEBA KUMI" && q.cliente.tel === "442 000 0000" && q.cliente.odooId === null, "cliente con nombre y teléfono");
ok(typeof q.uuid === "string" && q.uuid.length >= 32 && !q.folio && !q.sello, "uuid nuevo; folio y sello los pone el servidor");
const bol = pide([{ k: "12-tec5", cantidad: 50 }]).q.items[0];
ok(bol.ptav === 77 && bol.sku === "KU-BOL-1" && bol.n.includes("Grabado láser"), "la técnica (ptav) se copia del catálogo");
const correo = pide([{ k: "11", cantidad: 10 }], { cliente: { nombre: "A", tel: "1", email: "a@b.mx" }, canal: "GP" }).q;
ok(correo.cliente.email === "a@b.mx" && correo.canal === "GP", "correo y canal opcionales (decisión del 27 nov)");
ok(pide([{ k: "11", cantidad: 10 }], { canal: "XX" }).q.canal === "WA", "canal desconocido → WA");

ok(pide([{ k: "nada", cantidad: 5 }]).motivo === "clave", "clave inexistente → motivo clave");
ok(pide([{ k: "11", cantidad: 5 }]).motivo === "minimo", "menos del mínimo → motivo minimo");
ok(pide(Array.from({ length: 11 }, () => ({ k: "11", cantidad: 10 }))).motivo === "partidas", "11 partidas → motivo partidas");
ok(pide([]).motivo === "partidas", "sin partidas → motivo partidas");
ok(pide([{ k: "13", cantidad: 1 }]).motivo === "total_maximo", "total 5,000.01 con máximo 5,000 → motivo total_maximo");
ok(pide([{ k: "11", cantidad: 10 }], { cliente: { nombre: " ", tel: "1" } }).motivo === "cliente", "sin nombre → motivo cliente");
ok(typeof pide([{ k: "nada", cantidad: 5 }]).error === "string", "el rechazo trae un error legible");

// Estado para la limpieza de archivos de Kumi (GET /api/bot/cotizaciones/<folio>)
const est = (so, q) => estadoCotizacionBot(so, q, "2026-12-20");
ok(est({ state: "sale", validity_date: "2026-12-01" }).procede === true, "venta confirmada → procede (aunque ya pasó la vigencia)");
ok(est({ state: "cancel" }).procede === false, "cancelada (/descartar) → no procede");
ok(est(null).procede === false && est(null).estado === "eliminada", "eliminada en Odoo → no procede");
ok(est({ state: "sent", validity_date: "2026-12-14" }).vencida === true && est({ state: "sent", validity_date: "2026-12-14" }).procede === false, "enviada y vencida sin aprobar → no procede");
ok(est({ state: "draft", validity_date: "2026-12-20" }).procede === null, "vence hoy: sigue abierta");
ok(est({ state: "sent", validity_date: false }, { fecha: "2026-12-01T18:00:00Z", vigencia: 15 }).vence === "2026-12-16" && est({ state: "sent", validity_date: false }, { fecha: "2026-12-01T18:00:00Z", vigencia: 15 }).vencida,
  "sin validity_date en Odoo: vence = fecha + vigencia de la cotización");

if (fails) { console.log(`\n${fails} prueba(s) fallaron`); process.exit(1); }
console.log("\nTodas pasaron");
