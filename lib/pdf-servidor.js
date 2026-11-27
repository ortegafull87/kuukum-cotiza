// PDF de la cotización del lado del servidor (Cloudflare Workers): el mismo buildPdfDoc que usa el teléfono,
// con las mismas librerías de public/vendor y el logo y los íconos de lib/pdf-assets.js.
// Las librerías son UMD: el empaquetador de Pages (esbuild) las toma como CommonJS.
import * as jspdfUmd from "../public/vendor/jspdf.umd.min.js";
import * as autotableUmd from "../public/vendor/jspdf.plugin.autotable.min.js";
import * as qrcodeUmd from "../public/vendor/qrcode.js";
import { buildPdfDoc } from "../public/js/pdf-doc.js";
import { calc, money, opcionesComparativa } from "../public/js/calc.js";
import { formatSeal, folioVisible, cleanSeal } from "../public/js/canonical.js";
import { ASSETS } from "./pdf-assets.js";

const modulo = (m) => (m && m.default) || m;
const { jsPDF } = modulo(jspdfUmd);
const qrcode = modulo(qrcodeUmd);
// El plugin de autotable busca `require("jspdf")`, que no existe en Workers: se le aplica a mano a nuestro jsPDF.
const autotable = modulo(autotableUmd);
if (typeof jsPDF.API.autoTable !== "function") autotable.applyPlugin(jsPDF);

// Regresa los bytes del PDF. opts.compress = false solo para las pruebas (deja el texto legible).
export async function renderPdf(q, cfg, { compress = true } = {}) {
  const errores = [];
  const doc = buildPdfDoc({ jsPDF, qrcode, calc, money, opcionesComparativa, formatSeal, folioVisible, cleanSeal,
    onError: (m) => errores.push(m) }, q, cfg, ASSETS, { compress });
  if (errores.length) throw new Error("PDF: " + errores.join("; "));
  return new Uint8Array(doc.output("arraybuffer"));
}
