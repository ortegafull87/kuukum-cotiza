// PDF de la cotización (jsPDF + autotable + qrcode-generator, todo local para funcionar offline).
import { calc, money, opcionesComparativa } from "./calc.js?v=0.4.27";
import { formatSeal, folioVisible, cleanSeal } from "./canonical.js?v=0.4.27";
import { logError } from "./store.js?v=0.4.27";
import { buildPdfDoc, textoQr } from "./pdf-doc.js?v=0.4.27";

let logoData = null;
const ICONOS = ["whatsapp", "telefono", "email", "web", "instagram", "facebook", "tiktok"];
const iconData = {};
const toDataUrl = async (url) => {
  const blob = await (await fetch(url)).blob();
  return new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
};
// Imágenes con ?v= (lo cambia bump-version.mjs): si cambian los íconos, el teléfono no reusa los viejos de su caché.
const IMG_V = "?v=0.4.27";
export async function preloadLogo() {
  if (!logoData) logoData = await toDataUrl("/img/logo.png" + IMG_V);
  await Promise.all(ICONOS.filter((k) => !iconData[k]).map(async (k) => { iconData[k] = await toDataUrl(`/img/redes/${k}.png${IMG_V}`); }));
  return logoData;
}
// Síncrono a propósito: iOS solo permite compartir si se llama dentro del toque del usuario.
export function buildPdf(q, cfg) {
  return buildPdfDoc({ jsPDF: window.jspdf.jsPDF, qrcode: window.qrcode, calc, money, opcionesComparativa, formatSeal, folioVisible, cleanSeal,
    onError: (mensaje) => logError({ tipo: "pdf", mensaje }) }, q, cfg, { logo: logoData, iconos: iconData });
}

export const qrText = (q) => textoQr(q, folioVisible, cleanSeal);

export function pdfName(q) {
  return `${q.comparativa ? "Comparativa" : "Cotizacion"}_${folioVisible(q.folio, q.rev)}_${(q.cliente.nombre || "cliente").replace(/[^\wáéíóúñÁÉÍÓÚÑ]+/g, "_")}.pdf`;
}

// PDF en base64 para mandarlo por correo desde Odoo.
export function pdfBase64(q, cfg) {
  return buildPdf(q, cfg).output("datauristring").split(",")[1];
}

// Abre la hoja de compartir (WhatsApp) o descarga si el navegador no puede compartir archivos.
export async function sharePdf(q, cfg) {
  const doc = buildPdf(q, cfg);
  const file = new File([doc.output("blob")], pdfName(q), { type: "application/pdf" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Cotización " + folioVisible(q.folio, q.rev) }); return "shared"; }
    catch (e) { if (e.name === "AbortError") return "cancelled"; logError({ tipo: "compartir", mensaje: `${e.name}: ${e.message}` }); }
  }
  doc.save(pdfName(q));
  return "downloaded";
}
