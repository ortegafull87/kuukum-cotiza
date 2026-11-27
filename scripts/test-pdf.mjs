// Pruebas del PDF del servidor: node scripts/test-pdf.mjs
// lib/pdf-servidor.js se empaqueta con esbuild igual que lo hace Cloudflare Pages (las librerías de public/vendor
// son UMD/CommonJS), y se prueba el resultado.
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildPdfDoc, textoQr } from "../public/js/pdf-doc.js";
import { calc, money, opcionesComparativa } from "../public/js/calc.js";
import { formatSeal, folioVisible, cleanSeal } from "../public/js/canonical.js";
import { DEFAULT_CONFIG } from "../lib/core.js";

let fallas = 0;
const ok = (cond, msg) => { if (cond) console.log("✓ " + msg); else { fallas++; console.log("✗ " + msg); } };

// La misma cotización de ejemplo que scripts/e2e.mjs → quote(), con un sello fijo (aquí no hay servidor que selle).
const q = {
  uuid: "00000000-0000-4000-8000-000000000001", folio: "KK-V1234", fecha: "2026-11-27T18:00:00.000Z", creadoPor: "prueba@kuukum.mx",
  cliente: { odooId: 1, nombre: "Grupo Scouts 12", tel: "442 111 2222", email: "ana@scouts12.mx" }, canal: "WA",
  items: [{ productId: 10, n: "Playera Unisex", q: 10, p: 180, c: 90 }, { productId: 11, n: "Gorra Trucker", q: 5, p: 95, c: 40 }],
  desc: 0, iva: true, anticipoPct: 60, entrega: "8 días hábiles", vigencia: 15, notas: "", estado: "guardada", enviada: false,
  sello: "ABCD2345EFGH6789JKMN"
};
const cfg = DEFAULT_CONFIG;
const t = calc(q);

const dir = mkdtempSync(join(tmpdir(), "pdf-servidor-"));
try {
  const out = join(dir, "pdf-servidor.mjs");
  await build({ entryPoints: [new URL("../lib/pdf-servidor.js", import.meta.url).pathname], bundle: true, format: "esm",
    platform: "neutral", mainFields: ["module", "main"], outfile: out, logLevel: "error" });
  const { renderPdf } = await import(pathToFileURL(out).href);

  const bytes = await renderPdf(q, cfg, { compress: false });
  ok(bytes instanceof Uint8Array, "renderPdf regresa bytes");
  const texto = new TextDecoder("latin1").decode(bytes);
  ok(texto.startsWith("%PDF-"), "empieza con %PDF-");
  for (const s of [q.folio, q.cliente.nombre, ...q.items.map((i) => i.n), money(t.total), money(t.anticipo)])
    ok(texto.includes(`(${s})`) || texto.includes(s), `el PDF contiene «${s}»`);
  ok(texto.includes("/Subtype /Image"), "trae el logo y los íconos");

  const comprimido = await renderPdf(q, cfg);
  ok(comprimido.length < bytes.length, `comprimido por defecto (${comprimido.length} < ${bytes.length} bytes)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// El QR lleva el texto que entiende Cotiza: se espía qrcode con el mismo buildPdfDoc que usa el servidor.
{
  const { jsPDF } = await import("jspdf").catch(() => ({}));
  let qrTexto = null;
  const espia = (tipo, nivel) => ({ addData: (s) => { qrTexto = s; }, make() {}, getModuleCount: () => 21, isDark: () => false });
  if (jsPDF) {
    buildPdfDoc({ jsPDF, qrcode: espia, calc, money, opcionesComparativa, formatSeal, folioVisible, cleanSeal }, q, cfg, {}, { compress: false });
  } else {
    // Sin el paquete jspdf de npm: un jsPDF de mentira basta para ver qué texto recibe el QR.
    const nada = () => falso;
    const falso = new Proxy(function () {}, { get: (o, k) => k === "internal" ? { pageSize: { getWidth: () => 612, getHeight: () => 792 } }
      : k === "lastAutoTable" ? { finalY: 300 } : k === "splitTextToSize" ? (s) => [String(s)] : k === "getTextWidth" ? () => 10
      : k === "getFontSize" ? () => 10 : nada, apply: () => falso });
    buildPdfDoc({ jsPDF: function () { return falso; }, qrcode: espia, calc, money, opcionesComparativa, formatSeal, folioVisible, cleanSeal },
      q, cfg, {}, { compress: false });
  }
  ok(qrTexto === `KUUKUM|V1|${folioVisible(q.folio, q.rev)}|${cleanSeal(q.sello)}`, "el QR codifica KUUKUM|V1|<folio>|<sello>");
  ok(qrTexto === textoQr(q, folioVisible, cleanSeal), "el QR usa el mismo texto que la app (textoQr)");
}

console.log(fallas ? `\n${fallas} fallaron` : "\nTodas pasaron");
process.exit(fallas ? 1 : 0);
