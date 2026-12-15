import { calc, money, r2, parseMoney, margenLinea, precioDesdeMargen, MARGEN_MAX, precioTramo, tramoTexto, opcionesComparativa, plazoEntrega } from "./calc.js?v=0.5.2";
import { formatSeal, cleanSeal, folioVisible, splitFolio } from "./canonical.js?v=0.5.2";
import { enrich, filter, facetValues, FACETAS } from "./catalog.js?v=0.5.2";
import { ls, api, AuthError, quotes, nextFolio, needsSync, revOf, syncAll, saveSealKey, sign, clearKeys, outbox, flushOutbox, logError, refreshEstados } from "./store.js?v=0.5.2";
import { preloadLogo, sharePdf, pdfBase64 } from "./pdf.js?v=0.5.2";
import { openScanner, closeScanner } from "./scanner.js?v=0.5.2";
import { collectDiagnostics, diagText } from "./diagnostics.js?v=0.5.2";
import { NOVEDADES, maybeTour, startTour } from "./novedades.js?v=0.5.2";
import { desarmarSku } from "./sku.js?v=0.5.2";
import { renderConsulta, ACT_CONSULTA, consultaOcupada, repintarModelo } from "./consulta.js?v=0.5.2";
import { renderDiseno, ACT_DISENO } from "./diseno.js?v=0.5.2";
import { iniciarImportaciones, importacion, TERMINADA } from "./importar.js?v=0.5.2";

const CLIENT_ID = "273765990336-id4d6tq1b77lqq35si9rk66eb94k16h3.apps.googleusercontent.com";
// Versión: la cambia scripts/bump-version.mjs junto con public/version.json y CACHE de sw.js.
const APP_VERSION = "0.5.2";
// Canal por el que llegó el cliente. Los de texto (sin ícono) son buscadores, asistentes de IA y la tienda en línea.
const CANALES = [["WA", "WhatsApp"], ["IG", "Instagram"], ["FB", "Facebook"], ["TT", "TikTok"],
  ["GO", "Google"], ["GP", "ChatGPT"], ["GE", "Gemini"], ["CL", "Claude"], ["TI", "Tienda"], ["OT", "Otro"]];
const canalName = (c) => (CANALES.find(([k]) => k === c) || [, "—"])[1];
// Glifos oficiales de Simple Icons (CC0), los mismos de los íconos del PDF (scripts/build-redes-icons.mjs).
const CANAL_ICON = {
  WA: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>',
  IG: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/></svg>',
  FB: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/></svg>',
  TT: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>',
  // Simple Icons (CC0): Google, Google Gemini y Claude. ChatGPT no está en Simple Icons: va con texto.
  GO: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"/></svg>',
  GE: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"/></svg>',
  CL: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>',
  // Tienda en línea: bolsa de compras genérica.
  TI: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7V6a5 5 0 0 1 10 0v1h3.2l-1.3 15H5.1L3.8 7H7Zm2 0h6V6a3 3 0 0 0-6 0v1Zm-1 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm8 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"/></svg>'
};
const STEPS = ["Cliente", "Productos", "Condiciones", "Verificar"];
const PANTALLAS = ["Inicio de sesión", "Paso 1 Cliente", "Paso 2 Productos", "Paso 3 Condiciones", "Paso 4 Verificar",
  "Lista de cotizaciones", "Detalle de cotización", "PDF", "Envío por WhatsApp", "Sincronización con Odoo", "Ajustes", "Otro"];
const folioDe = (q) => folioVisible(q.folio, q.rev);

const I = {
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
  tienda: '<svg viewBox="0 0 24 24"><path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.4"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M7 3h10v18l-5-4-5 4z"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-3-7z"/><path d="M11 13l9-9"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2 1.2M17.8 15.3l2 1.2M4.2 16.5l2-1.2M17.8 8.7l2-1.2"/><circle cx="12" cy="12" r="7"/></svg>',
  sync: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>',
  qr: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>'
};

// ---------- Estado ----------
const S = {
  user: ls.get("user", null),
  cfg: ls.get("config", null),
  catalog: enrich((ls.get("catalog", null) || { productos: [] }).productos),
  revisar: (ls.get("catalog", null) || { revisar: [] }).revisar || [],
  tablas: (ls.get("catalog", null) || {}).tablas || null,   // letras SKU de Odoo (guía de SKU)
  clientes: (ls.get("clientes", null) || { clientes: [] }).clientes,
  draft: ls.get("draft", null),
  authExpired: false,
  listFilter: "todas", listQuery: "", clientQuery: "", newClient: false, prevRoute: "", verOcultas: false,
  updateTo: null, sending: false
};
const $app = document.getElementById("app");
const $sheet = document.getElementById("sheet-root");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const saveDraft = () => ls.set("draft", S.draft);

function toast(msg, ms = 2400) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
// Botón con estado de carga: evita el doble toque, muestra spinner + texto y lo restaura al terminar.
async function withLoading(btn, fn, label = "Cargando…") {
  if (btn && btn.dataset.loading) return;
  let html = "";
  if (btn) {
    html = btn.innerHTML;
    btn.dataset.loading = "1"; btn.disabled = true; btn.classList.add("loading"); btn.setAttribute("aria-busy", "true");
    const sp = `<span class="spinner" aria-hidden="true"></span>`;
    btn.innerHTML = btn.classList.contains("act") ? `<span class="c">${sp}</span>${esc(label)}` : `${sp}<span>${esc(label)}</span>`;
  }
  try { return await fn(); }
  catch (e) { logError({ tipo: "accion", mensaje: e.message || String(e) }); toast(e.message || "Algo falló", 3500); }
  finally {
    if (btn) { btn.innerHTML = html; delete btn.dataset.loading; btn.disabled = false; btn.classList.remove("loading"); btn.removeAttribute("aria-busy"); }
  }
}

const route = () => (location.hash || "#/").slice(1);
const go = (h) => { if (location.hash === "#" + h) render(); else location.hash = h; };

// ---------- Barra de estado (iOS, app instalada) ----------
// Algunas apps instaladas con status-bar-style "default" se dibujan bajo la barra y reportan safe-area-inset-top = 0.
// Si pasa (instalada, vertical, a pantalla completa, inset 0), se usa la altura de la barra según la pantalla del iPhone.
const BARRA_IOS = { 568: 20, 667: 20, 736: 20, 812: 47, 844: 47, 852: 59, 874: 62, 896: 48, 926: 47, 932: 59, 956: 62 };
function fixSafeArea() {
  const root = document.documentElement;
  root.style.removeProperty("--safe-top");
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!instalada || !/iPhone|iPod/.test(navigator.userAgent) || innerHeight < innerWidth) return;
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const inset = probe.offsetHeight; probe.remove();
  if (inset > 0 || innerHeight < screen.height - 1) return;   // iOS lo reporta bien, o la app empieza debajo de la barra
  root.style.setProperty("--safe-top", (BARRA_IOS[Math.max(screen.height, screen.width)] || 50) + "px");
}

// ---------- Arranque ----------
async function boot() {
  // "Reparar y recargar" vuelve con ?r=…: se limpia la URL.
  if (location.search) history.replaceState(null, "", location.pathname + location.hash);
  fixSafeArea();
  window.addEventListener("resize", fixSafeArea);
  preloadLogo().catch(() => {});
  window.addEventListener("error", (e) => logError({ tipo: "js", mensaje: e.message, origen: `${(e.filename || "").replace(location.origin, "")}:${e.lineno}:${e.colno}` }));
  window.addEventListener("unhandledrejection", (e) => logError({ tipo: "promesa", mensaje: (e.reason && (e.reason.message || String(e.reason))) || "rechazo sin motivo" }));
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  // Actualizaciones: al abrir, al volver a primer plano (iOS no recarga la app instalada) y cada 30 min.
  checkUpdate();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { checkUpdate(); checkEstados(); } });
  setInterval(checkUpdate, 30 * 60000);
  window.addEventListener("hashchange", render);
  window.addEventListener("online", () => { refresh(); renderPill(); });
  window.addEventListener("offline", renderPill);
  setInterval(() => { if (quotes.all().some(needsSync)) runSync(); }, 60000);
  const hadUser = !!S.user;
  if (!hadUser && navigator.onLine && !route().startsWith("/login")) await refresh();
  render();
  if (hadUser) refresh();
  // Fase 4: importaciones a Odoo en curso (siguen aunque la app se haya cerrado) y líneas "precio pendiente".
  if (S.user) iniciarImportaciones({ completar: completarPendientes, alCambiar: alCambiarImportacion, agregar: agregarPendiente });
}

// ---------- Líneas "importando, precio pendiente" (Fase 4 del sincronizador) ----------
// Una línea pendiente lleva { pend: { folio, sku (del proveedor), tecnicaId } } y no tiene precio. Mientras exista, el
// borrador no pasa al paso 4 (no se puede guardar, compartir el PDF, mandar texto ni subir a Odoo). Al terminar la
// importación se pide a Odoo SOLO ese producto y la línea toma su SKU, costo y el precio del corte según las piezas.
const claveP = (s) => String(s ?? "").replace(/\s+/g, "").toUpperCase();
const pendientes = (folio) => (S.draft && S.draft.items ? S.draft.items.filter((i) => i.pend && (!folio || i.pend.folio === folio)) : []);
function agregarPendiente(info, vista) {
  if (!S.draft) S.draft = newDraft();
  if (S.draft.step > 2) { S.draft.step = 2; S.draft.sello = null; }
  S.draft.items.push({ productId: null, n: info.nombre, q: 1, p: 0, c: 0, pend: { folio: info.folio, sku: info.sku, tecnicaId: info.tecnicaId || null } });
  saveDraft();
  toast(S.draft.cliente.nombre ? "Agregado a la cotización en curso (precio pendiente)" : "Agregado a una cotización nueva: elige el cliente", 3000);
  if (vista && TERMINADA.includes(vista.estado)) completarPendientes(info.folio, vista);
}
function alCambiarImportacion(folio) {
  const imp = importacion(folio);
  if (imp) repintarModelo(imp.provider, imp.modelo);
  for (const el of document.querySelectorAll(`.line[data-pend="${folio}"] .pmsg`)) el.innerHTML = pendMsg(S.draft.items[Number(el.closest(".line").dataset.k)]);
}
async function completarPendientes(folio, v) {
  const items = pendientes(folio);
  if (!items.length || !v) return;
  if (v.estado === "error") {
    items.forEach((i) => { i.pend.error = v.error || "La importación falló"; });
    saveDraft(); if (route() === "/nueva") renderWizard(); return;
  }
  if (!TERMINADA.includes(v.estado) || !v.tmplId) return;
  let cat;
  try { cat = await api("catalogo?tmpl=" + v.tmplId); }
  catch (e) { items.forEach((i) => { i.pend.aviso = "Ya está en Odoo; no se pudo leer su precio todavía. Se reintenta al actualizar el catálogo."; }); saveDraft(); return; }
  const rows = enrich(cat.productos || []);
  S.catalog = [...S.catalog.filter((x) => !rows.some((r) => r.k === x.k)), ...rows];
  const guardado = ls.get("catalog", null);
  if (guardado && Array.isArray(guardado.productos)) { guardado.productos = [...guardado.productos.filter((x) => !(cat.productos || []).some((r) => r.k === x.k)), ...(cat.productos || [])]; ls.set("catalog", guardado); }
  let listos = 0;
  for (const it of pendientes(folio)) {
    const vv = (v.variantes || []).find((x) => claveP(x.sku) === claveP(it.pend.sku));
    if (!vv) { it.pend.error = "Ese color no quedó en Odoo"; continue; }
    const row = rows.find((r) => r.k === `${vv.id}-tec${it.pend.tecnicaId}`) || rows.find((r) => r.id === vv.id);
    if (!row) { it.pend.error = "Quedó en Odoo pero sin precio en la lista (revisa la plantilla de márgenes)"; continue; }
    Object.assign(it, { productId: row.id, sku: row.code || null, n: row.n, c: row.c, p: row.p, ...(row.t ? { t: row.t, min: row.min || null } : {}) });
    delete it.pend; aplicaTramo(it); listos++;
  }
  saveDraft();
  if (route() === "/nueva") renderWizard();
  if (listos) toast(listos === 1 ? "La línea importada ya tiene precio" : `${listos} líneas importadas ya tienen precio`, 3000);
}
function pendMsg(it) {
  if (!it || !it.pend) return "";
  if (it.pend.error) return `<div class="notice small">No se pudo completar: ${esc(it.pend.error)}</div>
    <div class="lacts"><button class="link-del" data-act="delLine">Quitar</button><button class="pill soft" data-act="pendLibre">Convertir en renglón libre</button></div>`;
  const v = (importacion(it.pend.folio) || {}).vista;
  return `<span class="spinner" aria-hidden="true"></span> Importando a Odoo${v ? ` · ${esc(v.pasoNombre)} (${v.avance}%)` : ""} · <b>precio pendiente</b>${it.pend.aviso ? `<div class="small">${esc(it.pend.aviso)}</div>` : ""}`;
}
function pendCard(it, k) {
  return `
    <div class="line pend" data-k="${k}" data-pend="${esc(it.pend.folio)}" id="${k === S.draft.items.findIndex((x) => x.pend) ? "linea-pend" : ""}">
      <div class="ldesc"><span>Descripción</span><b>${esc(it.n)}</b></div>
      <div class="lrow"><span>Cantidad</span>
        <div class="stepper">
          <button data-act="qty" data-d="-1" aria-label="Menos">${I.minus}</button>
          <input data-f="q" inputmode="numeric" enterkeyhint="next" value="${it.q}" aria-label="Cantidad">
          <button data-act="qty" data-d="1" aria-label="Más">${I.plus}</button>
        </div></div>
      <div class="pmsg small">${pendMsg(it)}</div>
      ${it.pend.error ? "" : `<div class="lacts"><button class="link-del" data-act="delLine">Quitar</button><span></span><span></span></div>`}
    </div>`;
}

// ---------- Estado en Odoo ----------
// Consulta (máx. una vez cada 5 min) y repinta si algo cambió y se está viendo la lista o un detalle.
function checkEstados(force = false) {
  return refreshEstados({ force }).then((n) => {
    if (n && (route().startsWith("/cotizaciones") || route().startsWith("/cotizacion/"))) render();
    return n;
  }).catch((e) => { if (force) throw e; return 0; });
}
// Odoo manda: según el estado allá, qué muestra y qué permite la app. draft/sent: como siempre.
const PERMITE_TODO = { reenviar: true, texto: true, editar: true, correo: true, abrir: true, ocultar: false };
function estadoInfo(q) {
  switch (q.estadoOdoo) {
    case "sale": return { chip: `<span class="st sale">Pedido confirmado</span>`, apagada: false, permite: { ...PERMITE_TODO, editar: false, correo: false } };
    case "cancel": return { chip: `<span class="st cancel">Cancelada en Odoo</span>`, apagada: true,
      permite: { reenviar: false, texto: false, editar: false, correo: false, abrir: true, ocultar: true } };
    case "eliminada": return { chip: `<span class="st gone">Eliminada en Odoo</span>`, apagada: true,
      permite: { reenviar: false, texto: false, editar: false, correo: false, abrir: false, ocultar: true } };
    default: return { chip: "", apagada: false, permite: PERMITE_TODO };
  }
}
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" }).replace(".", "");
function avisoEstado(q) {
  if (q.estadoOdoo === "cancel") return `Esta cotización se canceló en Odoo${q.estadoFecha ? " el " + fechaCorta(q.estadoFecha) : ""}. Para cotizar de nuevo usa Duplicar.`;
  if (q.estadoOdoo === "eliminada") return "Esta cotización se eliminó en Odoo. Para cotizar de nuevo usa Duplicar.";
  return "";
}

// ---------- Actualizaciones ----------
async function checkUpdate() {
  if (!navigator.onLine) return null;
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) reg.update().catch(() => {});
    const v = (await (await fetch("/version.json", { cache: "no-store" })).json()).version;
    S.updateTo = v && v !== APP_VERSION ? v : null;
    renderBanner();
    return v;
  } catch { return null; }
}
function renderBanner() {
  const el = document.getElementById("update-banner");
  if (!el) return;
  const show = !!S.updateTo && !S.sending;        // no interrumpir un envío del Paso 4
  el.hidden = !show;
  document.body.classList.toggle("has-update", show);
  if (show) el.innerHTML = `<span>Hay una versión nueva de Cotiza App</span><button class="pill" data-act="applyUpdate">Actualizar</button>`;
}
// Si hay un service worker en espera, se activa y luego se recarga; si no, solo se recarga.
// Antes de recargar se intenta subir lo pendiente (máx. 5 s, sin bloquear). Se recarga una sola vez: al llegar
// controllerchange o a los 3 s, lo que pase primero.
let recargando = false;
async function applyUpdate() {
  if (quotes.all().some(needsSync) && navigator.onLine) {
    await Promise.race([runSync().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  }
  const recargar = () => { if (recargando) return; recargando = true; location.reload(); };
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (reg && reg.waiting) {
    navigator.serviceWorker.addEventListener("controllerchange", recargar, { once: true });
    reg.waiting.postMessage("SKIP_WAITING");
    setTimeout(recargar, 3000);
  } else recargar();
  await new Promise(() => {});   // el botón sigue en "Actualizando…" hasta que la página se recargue
}

// manual: lo pidió el usuario (Actualizar catálogo y clientes) y debe enterarse si falla.
async function refresh(manual = false) {
  if (!navigator.onLine) return;
  try {
    const me = await api("me");
    await saveSealKey(me.email, me.sealKey);
    delete me.sealKey;
    S.user = me; ls.set("user", me); S.authExpired = false;
    const [cfg, cat, cli] = await Promise.all([api("config"), api("catalogo"), api("clientes")]);
    S.cfg = cfg; ls.set("config", cfg);
    ls.set("catalog", cat); S.catalog = enrich(cat.productos); S.revisar = cat.revisar || []; S.tablas = cat.tablas || null;
    refrescaTramosBorrador();
    ls.set("clientes", cli); S.clientes = cli.clientes;
    if (!route() || route() === "/" ) go("/nueva");
    await runSync();
  } catch (e) {
    if (e instanceof AuthError) {
      if (!S.user) { go("/login"); return; }
      S.authExpired = true; render();
    }
    if (manual) throw e;
  }
}
async function runSync() {
  const r = await syncAll(() => { renderPill(); if (route().startsWith("/cotizaciones") || route().startsWith("/cotizacion/")) render(); },
    { pdfBase64: (q) => pdfBase64(q, S.cfg || {}) });
  if (r && r.auth) { S.authExpired = true; render(); }
  if (r && !r.skipped && !r.auth) {
    if (!r.err) checkEstados();
    const ids = await flushOutbox();
    if (ids.length) toast(ids.length === 1 ? `Reporte ${ids[0]} enviado. Gracias.` : `Reportes ${ids.join(", ")} enviados. Gracias.`, 3500);
  }
  renderPill();
  return r;
}

// ---------- Render principal ----------
function render() {
  renderRoute();
  // Primera pantalla pintada: cancela la red de seguridad de index.html ("No se pudo cargar Cotiza App").
  if (!window.__kkBooted) {
    window.__kkBooted = true;
    clearTimeout(window.__kkRescue);
    const r = document.getElementById("kk-rescue"); if (r) r.remove();
  }
  maybeTour(tourOcupado);
}
// Nunca interrumpir un envío del Paso 4 ni una consulta que se está actualizando con un recorrido.
const tourOcupado = () => !!S.sending || consultaOcupada();
function renderRoute() {
  const r = route();
  closeSheet(); cerrarGuia(); closeScanner(); stopActionsObs();
  // Ajustes regresa a donde se abrió: al asistente (el borrador sigue donde estaba) o a la lista.
  // (Registro, Verificar y Reportar se abren desde Ajustes: no cambian a dónde regresa.)
  if (r.startsWith("/ajustes") && S.prevRoute) {
    if (S.prevRoute.startsWith("/nueva")) S.volverDeAjustes = "/nueva";
    else if (S.prevRoute.startsWith("/cotizacion")) S.volverDeAjustes = "/cotizaciones";
  }
  if (r.startsWith("/login") || (!S.user && !r.startsWith("/verificar"))) return renderLogin();
  if (!S.cfg) S.cfg = {};
  if (r.startsWith("/reportar")) return renderReport();
  S.prevRoute = r; RP.hecho = null;
  if (r.startsWith("/nueva")) return renderWizard();
  if (r.startsWith("/cotizacion/")) return renderDetail(decodeURIComponent(r.split("/")[2]));
  if (r.startsWith("/ajustes")) return renderSettings();
  if (r.startsWith("/consulta")) return renderConsulta({ $app, esc, money, toast, I, go }, r);
  if (r === "/diseno") return renderDiseno({ $app, esc, toast, I, go });
  if (r.startsWith("/registro")) return renderServerLog();
  if (r.startsWith("/verificar")) return renderVerify(r.split("/").slice(2).map(decodeURIComponent));
  return renderList();
}

function pillHtml() {
  const pend = quotes.all().filter(needsSync);
  const err = pend.filter((q) => q.sync === "error").length;
  if (!navigator.onLine) return `<button class="sync-pill" data-act="sync"><span class="dot"></span>Sin internet${pend.length ? " · " + pend.length : ""}</button>`;
  if (err) return `<button class="sync-pill err" data-act="sync"><span class="dot"></span>${err} con error</button>`;
  if (pend.length) return `<button class="sync-pill pend" data-act="sync"><span class="dot"></span>${pend.length} por subir</button>`;
  return `<button class="sync-pill" data-act="sync">${I.check.replace("<svg", '<svg width="16" height="16"')} Al día</button>`;
}
function renderPill() { const el = document.getElementById("pill"); if (el) el.innerHTML = pillHtml(); }

const authBanner = () => S.authExpired ? `<div class="notice">Tu sesión venció. Las cotizaciones se guardan, pero no suben a Odoo hasta que entres de nuevo. <button class="pill soft" style="margin-top:8px;height:40px" data-act="nav" data-to="/login">Entrar con Google</button></div>` : "";

// ---------- Login ----------
function renderLogin() {
  const err = new URLSearchParams(route().split("?")[1] || "").get("e");
  const msg = !err ? "" : err === "csrf" || err === "token"
    ? "No se pudo validar el inicio de sesión. Inténtalo otra vez."
    : `La cuenta ${esc(err)} no tiene acceso a Kuukum Cotiza.`;
  $app.innerHTML = `
    <div class="login"><div class="box">
      <img src="/img/logo.png" alt="Kuukum">
      <div><h1 style="margin:0 0 6px;font-size:24px">Cotiza App</h1><p>Entra con tu cuenta de Google autorizada.</p></div>
      ${msg ? `<div class="notice">${msg}</div>` : ""}
      ${navigator.onLine ? `<div id="gbtn" style="min-height:44px"></div>` : `<div class="notice info">Necesitas internet para entrar. Después la app funciona sin conexión.</div>`}
      ${S.user ? `<button class="pill" data-act="nav" data-to="/cotizaciones">Seguir sin conexión</button>` : ""}
    </div></div>`;
  if (!navigator.onLine) return;
  const init = () => {
    window.google.accounts.id.initialize({
      client_id: CLIENT_ID, ux_mode: "redirect", login_uri: location.origin + "/api/auth/google", auto_select: false
    });
    window.google.accounts.id.renderButton(document.getElementById("gbtn"),
      { theme: matchMedia("(prefers-color-scheme: dark)").matches ? "filled_black" : "outline", size: "large", shape: "pill", text: "signin_with", locale: "es", width: 280 });
  };
  if (window.google && window.google.accounts) return init();
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = init;
  document.head.appendChild(s);
}

// ---------- Asistente ----------
function newDraft(base = {}) {
  const c = S.cfg || {};
  return {
    uuid: crypto.randomUUID(), folio: null, fecha: new Date().toISOString(), creadoPor: S.user.email,
    cliente: { odooId: null, nombre: "", tel: "", email: "" }, canal: "WA",
    items: [], desc: 0, iva: false,
    anticipoPct: Number(c.anticipo_pct ?? 60), entrega: c.entrega_texto || "8 a 10 días hábiles",
    vigencia: Number(c.vigencia_dias ?? 15), notas: "", estado: "borrador", step: 1, ...base
  };
}
// Motivo concreto por el que no se puede avanzar ("" si todo está bien). Se muestra arriba de los botones.
const corto = (s) => { const t = String(s || "").trim(); return t.length > 28 ? t.slice(0, 27) + "…" : t; };
function stepIssue(n, d = S.draft) {
  if (n === 1) return (d.cliente.nombre || "").trim() ? "" : "Elige o crea un cliente";
  if (n === 2) {
    if (!d.items.length) return "Agrega al menos un producto";
    for (const [k, i] of d.items.entries()) {
      const nom = corto(i.n);
      if (!nom) return `Escribe la descripción de la partida ${k + 1}`;
      if (!(Number(i.q) > 0)) return `La cantidad de «${nom}» debe ser mayor a 0`;
      if (!(Number(i.p) > 0) && !i.arte && !i.pend) return `Falta el precio de «${nom}»`;
    }
  }
  if (n === 3 && !(Number(d.anticipoPct) >= 0 && Number(d.anticipoPct) <= 100)) return "El anticipo debe estar entre 0 y 100%";
  if (n >= 2 && d.items.some((i) => i.pend)) {
    if (n === 2) return "";
    const p = d.items.find((i) => i.pend);
    return p.pend.error ? `Quita o convierte en renglón libre «${corto(p.n)}»` : `Espera a que «${corto(p.n)}» tenga precio (se está importando)`;
  }
  return "";
}
const stepValid = (n, d = S.draft) => !stepIssue(n, d);

function renderWizard() {
  if (!S.draft) { S.draft = newDraft(); saveDraft(); }
  const d = S.draft, n = d.step || 1;
  $app.innerHTML = `
    <div class="screen">
      <header class="wiz-head">
        <div class="row"><h1>${d.editOf ? "Editar cotización" : "Nueva cotización"}</h1>${d.folio ? `<span class="num muted small">${esc(folioDe(d))}</span>` : ""}
          <button class="icon-btn" data-act="nav" data-to="/ajustes" aria-label="Ajustes">${I.gear}</button></div>
        <div class="progress">${STEPS.map((_, i) => `<span class="${i < n ? "on" : ""}"></span>`).join("")}</div>
        <div class="step-name">Paso ${n} de 4 · ${STEPS[n - 1]}</div>
      </header>
      <main class="content" id="step">${[0, stepCliente, stepProductos, stepCondiciones, stepVerificar][n]()}</main>
      <div class="actions" id="wizact"><div class="why" id="why" role="status" aria-live="polite" ${n < 4 && stepIssue(n) ? "" : "hidden"}>${n < 4 ? esc(stepIssue(n)) : ""}</div>${wizActions(n)}</div>
    </div>`;
  observeActions();
  if (n === 2) document.querySelectorAll(".line .name").forEach(fitName);
  if (n === 4) prepareSeal();
  maybeTour(tourOcupado);
}
// La barra de abajo crece con la letra grande: su altura real se escribe en --actions-h para que #step deje ese espacio.
let actionsObs = null;
function observeActions() {
  stopActionsObs();
  const el = document.getElementById("wizact");
  if (!el || !window.ResizeObserver) return;
  actionsObs = new ResizeObserver(() => document.documentElement.style.setProperty("--actions-h", el.offsetHeight + "px"));
  actionsObs.observe(el);
}
function stopActionsObs() { if (actionsObs) { actionsObs.disconnect(); actionsObs = null; } }
function wizActions(n) {
  const back = n > 1 ? `<button class="act ghost" data-act="step" data-to="${n - 1}"><span class="c">${I.back}</span>Atrás</button>` : "";
  const discard = `<button class="act ghost" data-act="discard"><span class="c">${I.x}</span>Descartar</button>`;
  if (n < 4) {
    return back + discard +
      `<button class="act ghost" data-act="saveDraft"><span class="c">${I.save}</span>Borrador</button>` +
      `<button class="act" data-act="step" data-to="${n + 1}" ${stepValid(n) ? "" : "disabled"} id="nextbtn"><span class="c">${I.next}</span>Siguiente</button>`;
  }
  return back +
    `<button class="act ghost" data-act="finish" data-send="0" id="savebtn" disabled><span class="c">${I.save}</span>Guardar</button>` +
    `<button class="act wide" data-act="finish" data-send="1" id="sendbtn" disabled><span class="c">${I.send} Enviar PDF</span>Guarda y comparte</button>`;
}
function refreshNext() {
  const b = document.getElementById("nextbtn");
  if (!b) return;
  const why = stepIssue(S.draft.step);
  b.disabled = !!why;
  const w = document.getElementById("why");
  if (w) { w.textContent = why; w.hidden = !why; }
}

// Paso 1: cliente
function stepCliente() {
  const d = S.draft, c = d.cliente;
  const picked = c.nombre && !S.newClient;
  return `
    ${picked ? `
      <div class="picked"><div class="grow"><b>${esc(c.nombre)}</b><span class="muted num small">${esc(c.tel || c.email || (c.odooId ? "Cliente de Odoo" : "Cliente nuevo"))}</span></div>
        <span class="check">${I.check}</span></div>
      <button class="pill ghost" data-act="clearClient">Cambiar cliente</button>` : S.newClient ? `
      <div class="card"><h3>Cliente nuevo</h3>
        <label class="field">Nombre o empresa<input id="nc-nombre" value="${esc(c.nombre)}" autocomplete="off" placeholder="Ej. Grupo Scouts 12"></label>
        <label class="field">WhatsApp / teléfono<input id="nc-tel" value="${esc(c.tel)}" inputmode="tel" autocomplete="off" placeholder="442 000 0000"></label>
        <label class="field">Correo (opcional)<input id="nc-email" value="${esc(c.email)}" inputmode="email" autocomplete="off"></label>
        <div class="grid2"><button class="pill ghost" data-act="cancelNew">Buscar en Odoo</button><button class="pill" data-act="useNew">Usar cliente</button></div>
      </div>` : `
      <label class="search">${I.search}<input id="cq" placeholder="Nombre o teléfono…" value="${esc(S.clientQuery)}" autocomplete="off" autocapitalize="words"></label>
      <div class="list" id="clist">${clientResults()}</div>
      <div class="divider">o</div>
      <button class="pill soft" data-act="newClient">+ Cliente nuevo</button>`}
    <div class="facet"><span class="label">Canal</span>
      <div class="canales">${CANALES.map(([k, v]) => `<button class="canal ${CANAL_ICON[k] ? "" : "txt"} ${d.canal === k ? "on" : ""}" data-act="canal" data-v="${k}" aria-label="${v}" aria-pressed="${d.canal === k}">${CANAL_ICON[k] || v}</button>`).join("")}</div>
    </div>`;
}
function clientResults() {
  const q = S.clientQuery.trim();
  const pool = clientPool();
  if (!q) return pool.length ? `<div class="muted small" style="padding:8px 2px">${S.clientes.length} cliente${S.clientes.length === 1 ? "" : "s"} de Odoo. Escribe para buscar.</div>` : `<div class="empty">Sin clientes descargados todavía.</div>`;
  const N = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const qd = q.replace(/\D/g, ""), qn = N(q);
  const hits = pool.filter((c) => N(c.nombre).includes(qn) || (qd.length >= 3 && String(c.tel).replace(/\D/g, "").includes(qd))).slice(0, 30);
  if (!hits.length) return `<div class="empty">Sin coincidencias. Crea un cliente nuevo.</div>`;
  return hits.map((c, i) => `<button class="li" data-act="pickClient" data-i="${pool.indexOf(c)}"><div class="grow"><div class="t">${esc(c.nombre)}</div><div class="s num">${esc(c.tel || c.email || "")}</div></div></button>`).join("");
}
function clientPool() {
  const local = quotes.all().filter((x) => !x.cliente.odooId).map((x) => ({ id: null, nombre: x.cliente.nombre, tel: x.cliente.tel, email: x.cliente.email }));
  return [...S.clientes, ...local.filter((l, i, a) => a.findIndex((y) => y.nombre === l.nombre && y.tel === l.tel) === i)];
}

// Paso 2: productos
function stepProductos() {
  const d = S.draft;
  return `
    ${d.items.map((it, k) => lineCard(it, k)).join("")}
    <button class="dashed" data-act="openSheet">${I.plus}<span>${d.items.length ? "Agregar otro producto" : "Configura un nuevo producto"}</span></button>
    <button class="pill ghost" data-act="addFree">+ Producto libre (fuera de catálogo)</button>
    ${d.items.length ? `<div class="card" id="mini">${miniTotals()}</div>` : ""}`;
}
function lineCard(it, k) {
  if (it.pend) return pendCard(it, k);
  const aviso = lineAviso(it);
  return `
    <div class="line ${Number(it.p) > 0 || it.arte ? "" : "warn"}" data-k="${k}">
      <label class="ldesc"><span>Descripción</span>
        <span class="ldesc-f"><textarea class="name" data-f="n" rows="1" enterkeyhint="next" placeholder="¿Qué producto es? Ej. Termo 500 ml grabado">${esc(it.n)}</textarea>${I.pencil}</span></label>
      <div class="lrow"><span>Cantidad</span>
        <div class="stepper">
          <button data-act="qty" data-d="-1" aria-label="Menos">${I.minus}</button>
          <input data-f="q" inputmode="numeric" enterkeyhint="next" value="${it.q}" aria-label="Cantidad">
          <button data-act="qty" data-d="1" aria-label="Más">${I.plus}</button>
        </div></div>
      <label class="lrow"><span>Tu costo</span><span class="lv">$<input class="num" data-f="c" inputmode="decimal" enterkeyhint="next" value="${it.c}"></span></label>
      <label class="lrow"><span>Ganancia</span><span class="lv"><input class="num ${margenCls(it)}" data-f="m" inputmode="decimal" enterkeyhint="next" placeholder="—" value="${margenTxt(it)}">%</span></label>
      <div class="lmsg" role="status" ${aviso ? "" : "hidden"}>${aviso}</div>
      <label class="lrow"><span>Precio unit.</span><span class="lv">$<input class="num" data-f="p" inputmode="decimal" enterkeyhint="next" value="${it.p}"></span></label>
      ${it.t ? `<div class="tramo small muted">${tramoHtml(it)}</div>` : ""}
      <div class="foot lf">${lineFoot(it)}</div>
      <div class="lacts"><button class="link-del" data-act="delLine">Quitar</button>
        ${it.productId && !it.arte ? `<button class="info-btn" data-act="info" aria-label="Ficha: foto y precios por cantidad">${I.info}</button>` : "<span></span>"}<span></span></div>
    </div>`;
}
const lineFoot = (it) => `<span>Ganas ${money(it.q * (it.p - it.c))}</span><span>Total <b class="num">${money(it.q * it.p)}</b></span>`;
// Ganancia de la línea: lo que ella escribió si el % está fijo; si no, el margen del precio con 1 decimal.
function margenTxt(it) {
  if (it.fijo === "m" && it.m != null) return String(it.m);
  const m = margenLinea(it.p, it.c);
  return m === null ? "" : m.toFixed(1);
}
// Precio por tramo: "Tramo 50–999 pzs", o si ella fijó el precio, el aviso con el botón para regresar al tramo.
function tramoHtml(it) {
  if (it.fijo) return `Precio manual · <button class="link-del" data-act="resetTramo">volver al tramo (${esc(tramoTexto(it.t, it.q))})</button>`;
  return `Tramo ${esc(tramoTexto(it.t, it.q))} · precio de Odoo con logo`;
}
// Al bajar el catálogo, las líneas del borrador toman los precios por cantidad vigentes de Odoo
// (si ella fijó un precio a mano, se respeta el precio; solo se actualiza la tabla).
function refrescaTramosBorrador() {
  if (!S.draft || !S.draft.items) return;
  let cambio = false;
  for (const it of S.draft.items) {
    if (!it.productId) continue;
    const c = S.catalog.find((x) => x.id === it.productId && (x.ptav || null) === (it.ptav || null));
    if (!c || JSON.stringify(c.t || null) === JSON.stringify(it.t || null)) continue;
    if (c.t) { it.t = c.t; it.min = c.min || null; } else { delete it.t; delete it.min; }
    aplicaTramo(it); cambio = true;
  }
  if (cambio) { saveDraft(); if (S.draft.step === 2 && route() === "/nueva") renderWizard(); }
}
// Si la línea tiene tramos y ella no fijó precio ni %, el precio sale del tramo según las piezas.
function aplicaTramo(it) {
  if (it.t && !it.fijo) { const p = precioTramo(it.t, it.q); if (p !== null) it.p = p; }
}
function lineAviso(it) {
  if (it.min && Number(it.q) < it.min) return `Este producto está programado para un mínimo de ${it.min} piezas`;
  if (it.fijo !== "m" || it.m == null) return "";
  if (it.m > MARGEN_MAX) return `El margen máximo es ${MARGEN_MAX}%`;
  if (it.m < 0) return "El margen no puede ser negativo";
  if (!(Number(it.c) > 0)) return "Pon tu costo para calcular el precio";
  return "";
}
function margenCls(it) {
  if (lineAviso(it)) return "m-bad";
  const m = it.fijo === "m" && it.m != null ? it.m : margenLinea(it.p, it.c);
  return m === null ? "" : "m-" + marginClass(m);
}
function fitName(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }
function miniTotals() {
  const t = calc(S.draft);
  return `<div class="kv"><span>Subtotal</span><span class="num">${money(t.sub)}</span></div>
    <div class="kv"><span>Tu ganancia</span><span class="num">${money(t.ganancia)} ${marginBadge(t.margen)}</span></div>`;
}
const marginClass = (m) => (m >= 45 ? "ok" : m >= 30 ? "warn" : "bad");
const marginBadge = (m) => `<span class="badge b-${marginClass(m)}">${Math.round(m)}%</span>`;

// Paso 3: condiciones
// Plazo calculado con los días que trae cada producto en el catálogo (Odoo).
function plazoDraft(d = S.draft) {
  return plazoEntrega(S.cfg || {}, d.items, (i) => (S.catalog.find((x) => x.id === i.productId) || {}).dias);
}
// Mientras nadie lo escriba a mano, el tiempo de entrega sigue a las partidas.
function syncEntrega(d = S.draft) {
  const pl = plazoDraft(d);
  if (!d.entregaManual && d.entrega !== pl.texto) { d.entrega = pl.texto; saveDraft(); }
  return pl;
}
function stepCondiciones() {
  const d = S.draft;
  const pl = syncEntrega(d);
  const hintEntrega = d.entregaManual ? (pl.texto !== d.entrega ? `Escrito a mano. Según los productos: ${esc(pl.texto)}.` : "")
    : pl.auto ? `Según los productos${pl.extra ? `, con ${pl.extra} días extra de temporada alta` : ""}.`
    : pl.motivo ? `Confírmalo: ${esc(pl.motivo)}.` : "";
  const hintSin = !d.entregaManual && pl.auto && pl.sinPlazo?.length ? ` No cuentan (sin plazo en Odoo): ${esc(pl.sinPlazo.slice(0, 3).map(corto).join(", "))}${pl.sinPlazo.length > 3 ? "…" : ""}.` : "";
  return `
    <div class="card"><h3>Descuento por volumen</h3>
      <div class="chips wrap">${[0, 3, 5, 8, 10, 12, 15, 20].map((v) => `<button class="chip ${Number(d.desc) === v ? "on" : ""}" data-act="desc" data-v="${v}">${v ? v + "%" : "Sin descuento"}</button>`).join("")}</div>
    </div>
    <div class="card">
      <label class="toggle"><span>Cotización comparativa<br><span class="small muted">Cada renglón es una opción: no se suman, salen con IVA y no es válida para facturación.</span></span><input type="checkbox" id="comparativa" ${d.comparativa ? "checked" : ""}></label>
    </div>
    <div class="card">
      <label class="toggle">Agregar IVA 16%<input type="checkbox" id="iva" ${d.iva ? "checked" : ""}></label>
      <div class="grid2">
        <label class="field">Anticipo %<input class="num" id="anticipoPct" inputmode="numeric" value="${esc(d.anticipoPct)}"></label>
        <label class="field">Vigencia (días)<input class="num" id="vigencia" inputmode="numeric" value="${esc(d.vigencia)}"></label>
      </div>
      <label class="field">Tiempo de entrega<input id="entrega" value="${esc(d.entrega)}"></label>
      ${hintEntrega || hintSin ? `<div class="muted small">${hintEntrega}${hintSin}</div>` : ""}
      <label class="field">Notas para el cliente<textarea id="notas" rows="3" placeholder="Ej. Incluye diseño. Tallas por confirmar.">${esc(d.notas)}</textarea></label>
    </div>
    <div class="card" id="mini3">${totalsBlock(d)}</div>`;
}
function totalsBlock(q) {
  if (q.comparativa) return opcionesBlock(q);
  const t = calc(q);
  return `
    <div class="kv"><span>Subtotal</span><span class="num">${money(t.sub)}</span></div>
    ${Number(q.desc) ? `<div class="kv"><span>Descuento ${q.desc}%</span><span class="num">−${money(t.desc)}</span></div>` : ""}
    ${q.iva ? `<div class="kv"><span>IVA 16%</span><span class="num">${money(t.iva)}</span></div>` : ""}
    <div class="kv big"><span>Total</span><span class="num">${money(t.total)}</span></div>
    ${q.iva ? "" : `<div class="muted small">Precios sin IVA</div>`}`;
}

// Comparativa: una fila por opción con su total con IVA, sin total general.
function opcionesBlock(q) {
  const { opciones, cargos } = opcionesComparativa(q);
  const fila = (o) => `<div class="kv"><span>${esc(o.q)} × ${esc(corto(o.n))}<br><span class="small muted num">${esc(o.sku || "")}${o.sku ? " · " : ""}${money(o.importe)} sin IVA</span></span><span class="num"><b>${money(o.conIva)}</b><br><span class="small muted">con IVA</span></span></div>`;
  return `<div class="notice info">Comparativa: cada renglón es una opción, no se suman. No es válida para facturación.</div>
    ${opciones.map(fila).join("")}
    ${cargos.length ? `<div class="muted small">Cargo único con cualquier opción:</div>${cargos.map(fila).join("")}` : ""}
    ${Number(q.desc) ? `<div class="muted small">Precios con ${q.desc}% de descuento.</div>` : ""}`;
}
const pagoCard = (q, t, saldo = "Saldo contra entrega") => q.comparativa ? "" : `<div class="card"><h3>Pago requerido</h3>
      <div class="kv"><span>Anticipo ${q.anticipoPct}%</span><span class="num" style="color:var(--ok);font-weight:700">${money(t.anticipo)}</span></div>
      <div class="kv"><span>${saldo}</span><span class="num">${money(t.saldo)}</span></div>
    </div>`;

// Paso 4: verificar
function stepVerificar() {
  const d = S.draft, t = calc(d);
  syncEntrega(d);
  return `
    <div class="card"><h3>Cliente</h3>
      <div><b style="font-size:17px">${esc(d.cliente.nombre)}</b><div class="muted small">${esc([d.cliente.tel, d.cliente.email].filter(Boolean).join(" · "))} · ${canalName(d.canal)}</div></div>
    </div>
    ${d.comparativa ? `<div class="card"><h3>Opciones</h3>${opcionesBlock(d)}</div>` : `
    <div class="card"><h3>Productos</h3>
      ${d.items.map((i) => `<div class="kv"><span>${i.q} × ${esc(i.n)}${skuDe(i) ? `<br><span class="small muted num">${esc(skuDe(i))}</span>` : ""}</span><span class="num">${money(i.q * i.p)}</span></div>`).join("")}
    </div>
    <div class="card"><h3>Totales</h3>${totalsBlock(d)}</div>`}
    ${pagoCard(d, t)}
    <div class="card"><h3>Condiciones</h3>
      <div class="kv"><span>Entrega</span><span>${esc(d.entrega)}</span></div>
      <div class="kv"><span>Vigencia</span><span>${esc(d.vigencia)} días</span></div>
      ${d.notas ? `<div class="muted small">${esc(d.notas)}</div>` : ""}
    </div>
    ${correoPaso4(d)}
    ${d.comparativa ? "" : `<div class="profit"><div><small>Tu ganancia (no sale en el PDF)</small><b>${money(t.ganancia)}</b><small>Costo ${money(t.costo)}</small></div>${marginBadge(t.margen)}</div>`}
    <div class="muted small num" id="sealline">Generando sello…</div>`;
}
// Correo solo para clientes cautivos (≥1 pedido confirmado y con correo). El servidor lo vuelve a validar.
function clienteOdoo(c) { return c && c.odooId ? S.clientes.find((x) => x.id === c.odooId) : null; }
function correoCliente(c) { const o = clienteOdoo(c); return (o && o.email) || (c && c.email) || ""; }
function esCautivo(c) {
  const o = clienteOdoo(c);
  return !!(o ? o.cautivo : c && c.odooId && c.cautivo && c.email);
}
const SIN_CORREO = `<div class="muted small">Correo disponible para clientes con al menos una compra.</div>`;
function correoPaso4(d) {
  if (!esCautivo(d.cliente)) return SIN_CORREO;
  return `<div class="card"><label class="toggle"><span>Enviar también por correo a <b>${esc(correoCliente(d.cliente))}</b></span>
    <input type="checkbox" id="porCorreo" ${d.porCorreo ? "checked" : ""}></label></div>`;
}
async function prepareSeal() {
  const d = S.draft;
  try {
    if (!d.folio) d.folio = nextFolio(S.user);
    d.fecha = new Date().toISOString();
    d.creadoPor = S.user.email;
    d.items.forEach((i) => { if (!i.sku) { const s = skuDe(i); if (s) i.sku = s; } });   // el SKU sale en el PDF
    d.sello = await sign(d);
    saveDraft();
    const el = document.getElementById("sealline");
    if (el) el.innerHTML = `${I.shield.replace("<svg", '<svg width="16" height="16" style="vertical-align:-3px"')} Sello ${esc(folioDe(d))} · ${formatSeal(d.sello)}`;
    ["savebtn", "sendbtn"].forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = false; });
  } catch (e) {
    const el = document.getElementById("sealline");
    if (el) el.innerHTML = `<div class="notice">${esc(e.message)}</div>`;
  }
}

// ---------- Configurador de producto (hoja inferior) ----------
const SH = { sel: {}, text: "", pick: null, q: 1 };
function openSheet() {
  Object.assign(SH, { sel: {}, text: "", pick: null, q: 1 });
  drawSheet();
}
function closeSheet() { $sheet.innerHTML = ""; }
// Con una hoja abierta, la pantalla de atrás no se mueve.
new MutationObserver(() => document.documentElement.classList.toggle("hoja-abierta", $sheet.childElementCount > 0 || !!document.querySelector("#guia-root > *")))
  .observe($sheet, { childList: true });
document.addEventListener("click", (e) => {
  const a = e.target.closest("#info-tienda[aria-disabled]");
  if (a) { e.preventDefault(); toast("Este producto aún no está publicado en la tienda"); }
});
function drawSheet(keepFocus) {
  // Con los filtros ocultos (hay texto y la preferencia está encendida) los chips no filtran: no se ven y no se pueden quitar.
  // La selección se conserva y vuelve a aplicar al borrar el texto.
  const ocultos = !!SH.text.trim() && ls.get("ocultarFiltros", true);
  const pool = filter(S.catalog, ocultos ? {} : SH.sel, SH.text);
  const vals = facetValues(pool);
  const results = pool.slice(0, 60);
  if (!SH.pick && pool.length === 1) SH.pick = pool[0].k;   // si solo queda uno, ya está elegido
  const scroll = $sheet.querySelector(".body")?.scrollTop || 0;
  $sheet.innerHTML = `
    <div class="backdrop" data-act="closeSheet"></div>
    <div class="sheet" role="dialog" aria-label="Configura un producto">
      <div class="sheet-top">
        <div class="grab"></div>
        <div class="sheet-head"><span></span><h2>¡Okie Dokie!</h2><button class="icon-btn" data-act="closeSheet" aria-label="Cerrar">${I.x}</button></div>
      </div>
      <div class="body">
        <label class="search">${I.search}<input id="sq" placeholder="Buscar en el catálogo…" value="${esc(SH.text)}" autocomplete="off"></label>
        ${ocultos ? "" : FACETAS.map(([k, label]) => {
          const opts = vals[k];
          if (!opts.length && !SH.sel[k]) return "";
          const list = SH.sel[k] && !opts.includes(SH.sel[k]) ? [SH.sel[k], ...opts] : opts;
          return `<div class="facet"><span class="label">${label}</span><div class="chips">${list.map((v) =>
            `<button class="chip ${SH.sel[k] === v ? "on" : ""}" data-act="facet" data-k="${k}" data-v="${esc(v)}">${esc(v)}</button>`).join("")}</div></div>`;
        }).join("")}
        <div class="label">${pool.length} producto${pool.length === 1 ? "" : "s"}${SH.pick ? "" : " · toca uno para elegirlo"}</div>
        <div style="display:grid;gap:8px">${results.map((p) => {
          const m = p.p > 0 ? Math.round(((p.p - p.c) / p.p) * 100) : 0;
          return `<button class="res ${SH.pick === p.k ? "on" : ""}" data-act="pickProd" data-id="${esc(p.k)}"><span class="grow">${esc(p.n)}${skuTag(p.code, p, "res-sku")}</span><span style="text-align:right"><span class="p">${money(p.p)}</span><br><span class="m">${m}%</span></span></button>`;
        }).join("") || `<div class="empty">Nada con esos filtros. Quita un chip o usa "Producto libre".</div>`}</div>
      </div>
      <div class="foot">
        <div class="stepper">
          <button data-act="sheetQty" data-d="-1" aria-label="Menos">${I.minus}</button>
          <input id="sheetq" inputmode="numeric" value="${SH.q}" aria-label="Cantidad">
          <button data-act="sheetQty" data-d="1" aria-label="Más">${I.plus}</button>
        </div>
        <button class="pill" data-act="addPicked" ${SH.pick ? "" : "disabled"} style="${SH.pick ? "" : "opacity:.45"}">¡Listo!</button>
      </div>
    </div>`;
  const body = $sheet.querySelector(".body"); if (body) body.scrollTop = scroll;
  if (keepFocus) { const i = document.getElementById("sq"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// ---------- Lista ----------
function statusChip(q) {
  if (q.estadoOdoo === "cancel" || q.estadoOdoo === "eliminada") return estadoInfo(q).chip;
  if (q.sync === "conflicto") return `<span class="st err">Ya es pedido</span>`;
  if (q.sync === "error") return `<span class="st err">Error al subir</span>`;
  if (!q.odoo) return `<span class="st pend">Por subir</span>`;
  if (revOf(q) > (q.odoo.rev || 1)) return `<span class="st pend">${esc(q.odoo.name)} · R${revOf(q)} por subir</span>`;
  if (q.enviada && !q.odoo.enviada) return `<span class="st pend">${esc(q.odoo.name)} · por marcar</span>`;
  if (q.estadoOdoo === "sale") return estadoInfo(q).chip;
  return `<span class="st ok">${esc(q.odoo.name)} ✓</span>`;
}
function renderList() {
  const all = quotes.all();
  const N = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const qq = N(S.listQuery);
  const ocultas = all.filter((q) => q.oculta).length;
  if (!ocultas) S.verOcultas = false;
  const list = all.filter((q) => {
    if (!!q.oculta !== S.verOcultas) return false;   // ocultar solo la quita de la lista en este teléfono
    if (S.listFilter === "pend" && !needsSync(q)) return false;
    if (S.listFilter === "env" && !q.enviada) return false;
    if (S.listFilter === "err" && q.sync !== "error") return false;
    return !qq || N(q.cliente.nombre + " " + folioDe(q) + " " + (q.odoo ? q.odoo.name : "")).includes(qq);
  });
  const d = S.draft;
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><img src="/img/logo.png" alt=""><h1>${S.verOcultas ? "Ocultas" : "Cotizaciones"}</h1><span id="pill">${pillHtml()}</span>
        <button class="icon-btn" data-act="nav" data-to="/ajustes" aria-label="Ajustes">${I.gear}</button></header>
      <main class="content">
        <div id="ptr" class="ptr" role="status" aria-live="polite" hidden></div>
        ${authBanner()}
        ${d && (d.cliente.nombre || d.items.length) && !S.verOcultas ? `<button class="qcard" data-act="nav" data-to="/nueva" style="background:var(--accent-soft);border-radius:var(--r);padding:14px">
          <div class="r1"><span class="folio">${d.editOf ? "Editando " + esc(folioDe(d)) : "Borrador en curso"}</span><span class="st draft">Paso ${d.step} de 4</span></div>
          <div class="muted">${esc(d.cliente.nombre || "Sin cliente")} · ${d.items.length} producto(s)</div></button>` : ""}
        <label class="search">${I.search}<input id="lq" placeholder="Buscar cliente o folio" value="${esc(S.listQuery)}" autocomplete="off"></label>
        <div class="chips">${[["todas", "Todas"], ["pend", "Por subir"], ["env", "Enviadas"], ["err", "Con error"]].map(([k, v]) =>
          `<button class="chip ${S.listFilter === k ? "on" : ""}" data-act="lf" data-v="${k}">${v}</button>`).join("")}</div>
        <div id="qlist">${list.length ? list.map((q) => {
          const t = calc(q), pzs = q.items.reduce((a, i) => a + Number(i.q), 0);
          return `<button class="qcard ${estadoInfo(q).apagada ? "apagada" : ""}" data-act="nav" data-to="/cotizacion/${q.uuid}">
            <div class="r1"><span class="folio">${esc(q.folio)}${revOf(q) > 1 ? ` · R${revOf(q)}` : ""}</span>${statusChip(q)}</div>
            <div class="muted">${esc(q.cliente.nombre)} · ${canalName(q.canal)}</div>
            <div class="r3">${q.comparativa
              ? `<span class="muted small">Comparativa · ${opcionesComparativa(q).opciones.length} opciones · ${new Date(q.fecha).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}${q.enviada ? " · Enviada" : ""}</span><span class="total small">Sin total</span>`
              : `<span class="muted small">${pzs} pza${pzs === 1 ? "" : "s"} · ${new Date(q.fecha).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}${q.enviada ? " · Enviada" : ""}</span><span class="total">${money(t.total)}</span>`}</div>
          </button>`;
        }).join("") : `<div class="empty">${all.length ? "Nada con ese filtro." : "Aún no hay cotizaciones. Toca <b>Nueva</b> para empezar."}</div>`}</div>
        ${S.verOcultas ? `<button class="linkbtn" data-act="verOcultas" data-v="0">Volver a todas</button>`
          : ocultas ? `<button class="linkbtn" data-act="verOcultas" data-v="1">Ver ocultas (${ocultas})</button>` : ""}
      </main>
      <div class="fab"><button class="act" data-act="nav" data-to="/nueva"><span class="c">${I.plus}</span>Nueva</button></div>
    </div>`;
  checkEstados();
}

// ---------- Detalle ----------
function renderDetail(uuid) {
  const q = quotes.get(uuid);
  if (!q) return go("/cotizaciones");
  const t = calc(q);
  const { permite } = estadoInfo(q);
  const aviso = avisoEstado(q);
  const odooLink = q.odoo && S.user.odooUrl && permite.abrir ? `${S.user.odooUrl}/odoo/sales/${q.odoo.id}` : "";
  // Tocar el estado consulta Odoo en ese momento (sin esperar los 5 min).
  const chip = q.odoo && q.sync !== "error" ? `<button class="st-btn" data-act="estado" aria-label="Consultar el estado en Odoo">${statusChip(q)}</button>` : statusChip(q);
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><button class="icon-btn" data-act="nav" data-to="/cotizaciones" aria-label="Volver a cotizaciones">${I.back}</button>
        <h1 class="num">${esc(folioDe(q))}</h1><span id="pill">${pillHtml()}</span></header>
      <main class="content">
        <div class="card">
          <div class="kv"><b style="font-size:18px">${esc(q.cliente.nombre)}</b>${chip}</div>
          ${aviso ? `<div class="notice">${aviso}</div>` : ""}
          <div class="muted small">${canalName(q.canal)} · ${new Date(q.fecha).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}${q.enviada ? " · Enviada" : " · Guardada"}</div>
          ${revOf(q) > 1 ? `<div class="muted small">Revisión ${revOf(q)}${(q.historial || []).map((h) => ` · R${h.rev} ${money(h.total)}`).join("")}</div>` : ""}
          ${q.sync === "error" ? `<div class="notice">No subió a Odoo: ${esc(q.syncError)}</div>` : ""}
          ${q.sync === "conflicto" && !aviso ? `<div class="notice">${esc(q.syncError)}</div>
            <div class="grid2"><button class="pill soft" data-act="dup" data-uuid="${q.uuid}">Duplicar como nueva</button>
              ${q.revPrev ? `<button class="pill ghost" data-act="undoRev" data-uuid="${q.uuid}">Descartar R${revOf(q)}</button>` : ""}</div>` : ""}
        </div>
        ${q.comparativa ? `<div class="card"><h3>Opciones</h3>${opcionesBlock(q)}</div>` : `
        <div class="card"><h3>Productos</h3>
          ${q.items.map((i) => `<div class="kv"><span>${i.q} × ${esc(i.n)}</span><span class="num">${money(i.q * i.p)}</span></div>`).join("")}
        </div>
        <div class="card"><h3>Totales</h3>${totalsBlock(q)}</div>`}
        ${pagoCard(q, t, "Saldo")}
        ${q.comparativa ? "" : `<div class="profit"><div><small>Tu ganancia</small><b>${money(t.ganancia)}</b></div>${marginBadge(t.margen)}</div>`}
        <div class="muted small num">${I.shield.replace("<svg", '<svg width="16" height="16" style="vertical-align:-3px"')} Sello ${esc(folioDe(q))} · ${formatSeal(q.sello)}</div>
        ${permite.reenviar ? `<button class="pill block" data-act="resend" data-uuid="${q.uuid}">${q.enviada ? "Reenviar PDF" : "Enviar PDF"}</button>` : ""}
        ${permite.correo ? correoDetalle(q) : ""}
        ${q.comparativa && q.sync !== "conflicto" && permite.editar ? `<button class="pill soft block" data-act="conv" data-uuid="${q.uuid}">Convertir en formal (el cliente ya eligió)</button>` : ""}
        ${q.sync !== "conflicto" && permite.editar
          ? `<div class="grid2"><button class="pill soft" data-act="edit" data-uuid="${q.uuid}">Editar</button><button class="pill soft" data-act="dup" data-uuid="${q.uuid}">Duplicar</button></div>`
          : `<button class="pill soft block" data-act="dup" data-uuid="${q.uuid}">Duplicar</button>`}
        ${aviso && q.sync === "conflicto" && q.revPrev ? `<button class="pill ghost block" data-act="undoRev" data-uuid="${q.uuid}">Descartar R${revOf(q)}</button>` : ""}
        ${permite.texto ? `<button class="pill soft block" data-act="text" data-uuid="${q.uuid}">Mandar como texto</button>` : ""}
        ${permite.ocultar || q.oculta ? `<button class="pill ghost block" data-act="ocultar" data-uuid="${q.uuid}" data-v="${q.oculta ? 0 : 1}">${q.oculta ? "Mostrar en la lista" : "Ocultar de la lista"}</button>` : ""}
        ${q.sync === "error" ? `<button class="pill ghost block" data-act="sync" data-label="Subiendo…">Reintentar subida</button>` : ""}
        ${odooLink ? `<a class="pill ghost block" style="display:grid;place-items:center;text-decoration:none" href="${odooLink}" target="_blank" rel="noopener">Abrir ${esc(q.odoo.name)} en Odoo</a>` : ""}
        <button class="pill block" data-act="nav" data-to="/cotizaciones">Volver a cotizaciones</button>
      </main>
    </div>`;
}

function correoDetalle(q) {
  if (!esCautivo(q.cliente)) return SIN_CORREO;
  const cuando = (f) => new Date(f).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
  const ya = q.correo && q.correo.rev === revOf(q);
  return `
    ${q.correoPend ? `<div class="notice info">Correo en cola para ${esc(correoCliente(q.cliente))}. Se manda en cuanto la cotización esté en Odoo.</div>` : ""}
    ${q.correoError ? `<div class="notice">Correo: ${esc(q.correoError)}</div>` : ""}
    ${q.correo ? `<div class="muted small">Enviado por correo el ${cuando(q.correo.fecha)} a ${esc(q.correo.email)}${q.correo.rev !== revOf(q) ? ` (R${q.correo.rev})` : ""}</div>` : ""}
    <button class="pill soft block" data-act="mail" data-uuid="${q.uuid}" ${q.correoPend ? "disabled" : ""}>${ya ? "Reenviar por correo" : "Enviar por correo"}</button>`;
}

// ---------- Ajustes ----------
const CFG_FIELDS = [
  ["Empresa", [["empresa", "Nombre comercial"], ["titular", "Titular"], ["rfc", "RFC"]]],
  ["Contacto en el PDF", [["email", "Correo", "email"], ["telefono", "Teléfono", "tel"], ["whatsapp", "WhatsApp", "tel"], ["sitio_web", "Sitio web"],
    ["instagram", "Instagram (usuario)"], ["facebook", "Facebook (usuario)"], ["tiktok", "TikTok (usuario)"], ["direccion", "Dirección"]]],
  ["Pago", [["banco", "Banco"], ["clabe", "CLABE"], ["beneficiario", "Beneficiario"], ["anticipo_pct", "Anticipo por defecto %", "numeric"]]],
  ["Condiciones por defecto", [["entrega_texto", "Tiempo de entrega"],
    ["temporada_alta_meses", "Meses de temporada alta", "", "Números de mes separados por coma (11,12 = noviembre y diciembre). Vacío = sin temporada alta."],
    ["temporada_alta_dias_extra", "Días extra en temporada alta", "numeric", "El tiempo de entrega sale de cada producto en Odoo (Ventas → Plazo de entrega al cliente: máximo de días hábiles hasta 100 piezas). Se toma el mayor de la cotización y en temporada alta se suman estos días. «Tiempo de entrega» de arriba se usa sin partidas, con más de 100 piezas o con un producto sin plazo."],
    ["vigencia_dias", "Vigencia (días)", "numeric"], ["terminos", "Términos y condiciones", "area"]]],
  ["Kumi (WhatsApp)", [["kumi_total_maximo", "Total máximo que Kumi cotiza sola (con IVA)", "numeric", "Arriba de este total, Kumi no cotiza y pasa la conversación a Eunice."],
    ["existencia_horas_frescura", "Horas que vale una lectura de existencia", "numeric", "Después de este tiempo, la existencia automática del proveedor se da como «por confirmar»."],
    ["diseno_cache_horas", "Caché de validación de diseño (horas)", "numeric", "Si se vuelve a revisar el mismo archivo con la misma técnica y producto dentro de este tiempo, responde desde caché sin gastar tokens (0 = sin caché)."]]],
  ["Correo", [["correo_cotizacion", "Mensaje del correo de cotización", "area", "Puedes usar {cliente}, {folio}, {total}, {vigencia} y {whatsapp}. Solo se manda a clientes con al menos una compra."],
    ["correo_remitente", "Remitente de los correos (dirección de Odoo)", "email", "Debe ser del dominio de Odoo (p. ej. notifications@kuukum.odoo.com) para no caer en spam."]]],
  ["Acceso", [["usuarios_permitidos", "Correos con acceso (uno por línea)", "area"]]]
];
let novedadesVis = 3;
function novedadesHtml() {
  const items = NOVEDADES.slice(0, novedadesVis)
    .map((n) => `<div class="toggle"><span>${esc(n.titulo)}</span><button class="pill soft" data-act="verTour" data-id="${esc(n.id)}">Ver</button></div>`)
    .join("");
  const mas = novedadesVis < NOVEDADES.length
    ? `<button class="linkbtn" type="button" data-act="verMasNovedades" style="justify-self:center">Ver más</button>`
    : "";
  return items + mas;
}
function renderSettings() {
  novedadesVis = 3;
  const c = S.cfg || {};
  const users = c.usuarios_permitidos || "loidaegr@gmail.com\nortegafull87@gmail.com\nkuukum.mx@gmail.com";
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><button class="icon-btn" data-act="nav" data-to="${S.volverDeAjustes === "/nueva" ? "/nueva" : "/cotizaciones"}" aria-label="${S.volverDeAjustes === "/nueva" ? "Volver a la cotización" : "Volver a cotizaciones"}">${I.back}</button><h1>Ajustes</h1></header>
      <main class="content settings">
        ${!navigator.onLine ? `<div class="notice info">Sin internet: puedes ver los ajustes, pero los cambios se guardan cuando haya conexión.</div>` : ""}
        <form id="cfgform" class="content" style="padding:0;gap:14px">
          ${CFG_FIELDS.map(([title, fields]) => `<div class="card"><h3>${title}</h3>${fields.map(([k, label, type, hint]) => {
            const v = k === "usuarios_permitidos" ? users : c[k] ?? "";
            return (type === "area"
              ? `<label class="field">${label}<textarea name="${k}" id="cfg-${k}" rows="4">${esc(v)}</textarea></label>`
              : `<label class="field">${label}<input name="${k}" id="cfg-${k}" value="${esc(v)}" ${type ? `inputmode="${type}"` : ""} autocomplete="off"></label>`) +
              (hint ? `<div class="muted small">${hint}</div>` : "");
          }).join("")}</div>`).join("")}
          <button class="pill block" type="submit" id="cfgsave">Guardar ajustes</button>
        </form>
        <div class="card"><h3>En este teléfono</h3>
          <label class="toggle"><span>Ocultar filtros al escribir en el buscador</span><input type="checkbox" id="ocultarFiltros" ${ls.get("ocultarFiltros", true) ? "checked" : ""}></label>
          <div class="muted small">Solo cambia este teléfono.</div>
        </div>
        <div class="card"><h3>Proveedores</h3>
          <div class="muted small">Busca un producto del proveedor por SKU, nombre o categoría: costo, existencias al momento, foto y costo real con la técnica.</div>
          <button class="pill soft block" data-act="nav" data-to="/consulta" id="btn-consulta">Consultar proveedor</button>
        </div>
        <div class="card"><h3>Diseño</h3>
          <div class="muted small">Revisa si el logo o archivo del cliente es apto para la técnica (resolución, colores, fondo y texto sugerido).</div>
          <button class="pill soft block" data-act="nav" data-to="/diseno" id="btn-diseno">Validar diseño</button>
        </div>
        <div class="card"><h3>Datos</h3>
          <div class="muted small">${S.catalog.length} productos y ${S.clientes.length} clientes guardados en el teléfono.</div>
          <button class="pill soft block" data-act="reload">Actualizar catálogo y clientes</button>
          ${S.revisar.length ? `<details><summary class="small" style="min-height:40px;display:flex;align-items:center">${S.revisar.length} productos de Odoo ocultos por precio a revisar</summary>
            <div class="small muted" style="display:grid;gap:6px;padding-top:6px">${S.revisar.map((p) => `<div>${esc(p.n)} — <span class="num">${money(p.p)}</span></div>`).join("")}</div></details>` : ""}
          <div class="muted small">La app refleja si en Odoo una cotización se confirmó, se canceló o se eliminó. Los cambios de productos o precios hechos allá no regresan a la app: Odoo manda. Para cambiar una cotización desde aquí usa <b>Editar</b>, que crea una revisión (R2, R3…).</div>
        </div>
        <div class="card"><h3>Guía de SKU</h3>
          <div class="muted small">Qué significa cada letra del SKU: categoría, modelo y color.</div>
          <button class="pill soft block" data-act="guiaSku" id="btn-guia-sku">Ver la guía</button>
        </div>
        <div class="card"><h3>Ayuda</h3>
          <div class="muted small">¿Algo no funcionó como esperabas? Cuéntanos y lo revisamos.</div>
          <button class="pill soft block" data-act="nav" data-to="/reportar">Reportar un problema</button>
          <div class="muted small">Los reportes llegan al equipo de Kuu Kum.</div>
        </div>
        <div class="card"><h3>Registro del servidor</h3>
          <div class="muted small">Últimos errores de la API y de Odoo, con su código de referencia.</div>
          <button class="pill soft block" data-act="nav" data-to="/registro">Ver registro del servidor</button>
        </div>
        <div class="card"><h3>Versión</h3>
          <div class="kv"><span>Cotiza App</span><span class="num">${APP_VERSION}</span></div>
          <div class="muted small">Cotizaciones guardadas en este teléfono: ${quotes.all().length} · por subir: ${quotes.all().filter(needsSync).length}</div>
          ${S.updateTo ? `<div class="muted small">Disponible: ${esc(S.updateTo)}</div>` : ""}
          <button class="pill soft block" data-act="checkUpdate">Buscar actualización</button>
        </div>
        <div class="card"><h3>Verificar</h3>
          <div class="muted small">Comprueba que una cotización es auténtica.</div>
          <button class="pill soft block" data-act="nav" data-to="/verificar">Verificar el sello de una cotización</button>
        </div>
        <div class="card"><h3>Novedades</h3>
          <div class="muted small">Vuelve a ver cómo funciona lo nuevo.</div>
          <div id="nov-lista" class="content" style="padding:0;gap:8px">${novedadesHtml()}</div>
        </div>
        <div class="card"><h3>Sesión</h3>
          <div class="muted small">Sesión: ${esc(S.user.email)}</div>
          <button class="pill danger block" data-act="logout">Cerrar sesión</button>
        </div>
      </main>
    </div>`;
  document.getElementById("cfgform").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    await withLoading(document.getElementById("cfgsave"), async () => {
      S.cfg = await api("config", { method: "PUT", body }); ls.set("config", S.cfg); toast("Ajustes guardados");
    }, "Guardando…");
  });
}

// ---------- Registro del servidor ----------
function renderServerLog() {
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><button class="icon-btn" data-act="nav" data-to="/ajustes" aria-label="Volver">${I.back}</button><h1>Registro del servidor</h1></header>
      <main class="content">
        <div class="muted small">Errores con status 500 o más y fallos de Odoo de los últimos 30 días. El código <span class="num">req</span> es el mismo que aparece en "(ref …)" y en los reportes.</div>
        <button class="pill soft block" data-act="loadServerLog" id="slbtn">Actualizar</button>
        <div id="slist"></div>
      </main>
    </div>`;
  ACT.loadServerLog(document.getElementById("slbtn"));
}

// ---------- Verificar ----------
function renderVerify([folio = "", sello = ""] = []) {
  const prefill = !!(folio || sello);
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><button class="icon-btn" data-act="nav" data-to="${S.user ? "/ajustes" : "/login"}" aria-label="Volver">${I.back}</button><h1>Verificar sello</h1></header>
      <main class="content">
        <p class="muted" style="margin:0">Escanea el código QR que aparece al pie de la cotización.</p>
        <button class="pill block big" data-act="scan">${I.qr}<span>Escanear QR</span></button>
        <div id="vres"></div>
        <details class="card" id="vmanual" ${prefill ? "open" : ""}><summary>Ingresar manualmente</summary>
          <label class="field">Folio<input id="vf" class="num" value="${esc(folio)}" autocapitalize="characters" placeholder="AP-L0012"></label>
          <label class="field">Sello<input id="vs" class="num" value="${esc(formatSeal(sello))}" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
          <button class="pill block" data-act="verify" id="vbtn">Verificar</button>
        </details>
      </main>
    </div>`;
  if (folio && sello && S.user) withLoading(document.getElementById("vbtn"), doVerify, "Verificando…");
  else if (folio && sello) document.getElementById("vres").innerHTML = `<div class="notice info">Entra con una cuenta autorizada para ver el resultado.</div>`;
}
async function doVerify() {
  const { folio } = splitFolio(document.getElementById("vf").value);
  const sello = cleanSeal(document.getElementById("vs").value);
  const out = document.getElementById("vres");
  if (!folio || !sello) { out.innerHTML = `<div class="notice">Escribe el folio y el sello.</div>`; return; }
  const old = (rev, vigente, totalAnt, total) => {
    out.innerHTML = `<div class="verify warn"><b style="font-size:18px">⚠️ Revisión anterior (R${rev}). La vigente es R${vigente}</b>
      <div class="kv"><span>Total R${rev}</span><span class="num">${money(totalAnt)}</span></div>
      <div class="kv big"><span>Total vigente R${vigente}</span><span class="num">${money(total)}</span></div>
      <div class="small">El sello es auténtico, pero la cotización se actualizó después. Vale la revisión vigente.</div></div>`;
  };
  // Sello auténtico, pero en Odoo la cotización se canceló o se eliminó: no está vigente.
  const noVigente = (e) => (e === "cancel" ? "⚠️ Cotización cancelada (no vigente)" : e === "eliminada" ? "⚠️ Cotización eliminada en Odoo (no vigente)" : "");
  const show = (ok, title, snap, warn) => {
    out.innerHTML = `<div class="verify ${warn ? "warn" : ok ? "ok" : "bad"}"><b style="font-size:18px">${title}</b>${snap ? `
      <div>${esc(snap.cliente)} · ${new Date(snap.fecha).toLocaleDateString("es-MX")}</div>
      ${snap.comparativa ? `<div class="small"><b>Cotización comparativa:</b> cada renglón es una opción, no se suman. No es válida para facturación.</div>` : ""}
      ${snap.items.map((i) => `<div class="kv small"><span>${i.sku ? esc(i.sku) + " · " : ""}${i.q} × ${esc(i.n)}</span><span class="num">${money(i.q * i.p)}</span></div>`).join("")}
      ${snap.comparativa ? "" : `<div class="kv big"><span>Total</span><span class="num">${money(snap.total)}</span></div>`}
      <div class="small">Compara estos datos contra el PDF que te mostraron. Si algo no coincide, el PDF fue alterado.</div>` : ""}</div>`;
  };
  const local = quotes.all().find((q) => q.folio === folio);
  if (local && local.sello === sello) {
    const t = calc(local);
    const nv = noVigente(local.estadoOdoo);
    return show(true, (nv ? "✅ Sello auténtico · " + nv : "✅ Auténtica") + (revOf(local) > 1 ? ` · R${revOf(local)}` : ""), { cliente: local.cliente.nombre, fecha: local.fecha, items: local.items, total: t.total, comparativa: !!local.comparativa }, !!nv);
  }
  const h = local && (local.historial || []).find((x) => x.sello === sello);
  if (h) return old(h.rev, revOf(local), h.total, calc(local).total);
  if (!navigator.onLine) { out.innerHTML = `<div class="notice info">Sin internet. Solo puedo verificar cotizaciones hechas en este teléfono.</div>`; return; }
  try {
    const r = await api(`verificar?folio=${encodeURIComponent(folio)}&sello=${encodeURIComponent(sello)}`);
    if (r.estado === "autentica") {
      const nv = noVigente(r.estadoOdoo);
      show(true, (nv ? "✅ Sello auténtico · " + nv : "✅ Auténtica") + (r.rev > 1 ? ` · R${r.rev}` : "") + (r.odoo ? " · " + esc(r.odoo) : ""), r, !!nv);
    }
    else if (r.estado === "anterior") old(r.rev, r.vigente, r.totalAnterior, r.total);
    else if (r.estado === "invalido") show(false, "❌ El sello no corresponde a este folio. La cotización no es auténtica.");
    else show(false, "⏳ No encuentro ese folio. Puede ser falsa, o aún no se sincroniza desde el teléfono que la hizo.");
  } catch (e) { out.innerHTML = `<div class="notice">${esc(e.message)}</div>`; }
}

// ---------- Texto para WhatsApp ----------
function quoteText(q) {
  const t = calc(q);
  if (q.comparativa) {
    const { opciones, cargos } = opcionesComparativa(q);
    const fila = (o) => `• ${o.sku ? o.sku + " · " : ""}${o.q} × ${o.n} — ${money(o.unit)} c/u = ${money(o.importe)} + IVA = *${money(o.conIva)}*`;
    return `*Cotización comparativa Kuukum ${folioDe(q)}*\nPara: ${q.cliente.nombre}\n\n` +
      `Cada opción es independiente (no se suman):\n` + opciones.map(fila).join("\n") +
      (cargos.length ? `\n\nCargo único con cualquier opción:\n` + cargos.map(fila).join("\n") : "") +
      (Number(q.desc) ? `\n\nPrecios con ${q.desc}% de descuento.` : "") +
      `\n\nNo es un pedido ni es válida para facturación. Elige una opción y te mando tu cotización formal.\n` +
      `Entrega: ${q.entrega} · Vigencia: ${q.vigencia} días` + (q.notas ? `\n${q.notas}` : "") +
      `\n\nSello: ${formatSeal(q.sello)}`;
  }
  return `*Cotización Kuukum ${folioDe(q)}*\nPara: ${q.cliente.nombre}\n\n` +
    q.items.map((i) => `• ${i.q} × ${i.n} — ${money(i.p)} c/u = ${money(i.q * i.p)}`).join("\n") + "\n\n" +
    (Number(q.desc) ? `Descuento ${q.desc}%: −${money(t.desc)}\n` : "") + (q.iva ? `IVA 16%: ${money(t.iva)}\n` : "") +
    `*Total: ${money(t.total)}*${q.iva ? "" : " (sin IVA)"}\nAnticipo ${q.anticipoPct}%: ${money(t.anticipo)}\n` +
    `Entrega: ${q.entrega} · Vigencia: ${q.vigencia} días` + (q.notas ? `\n${q.notas}` : "") +
    `\n\nSello: ${formatSeal(q.sello)}`;
}

// ---------- Guía de SKU: capa encima de todo (no cierra la hoja ni cambia de pantalla) ----------
// Las letras vienen de Odoo con el catálogo (S.tablas); un catálogo guardado antes de 0.4.21 no las trae.
const tablasSku = () => S.tablas;
// SKU que se puede tocar para abrir la guía; los códigos que no siguen el formato se muestran sin enlace.
// (Para saber el formato no hacen falta las tablas: se pinta en cada tecla del buscador.)
function skuTag(code, prod, cls) {
  if (!code) return "";
  if (desarmarSku(code).formato === "otro") return `<span class="${cls}">${esc(code)}</span>`;
  return `<span class="${cls} sku-link" role="button" tabindex="0" data-act="guiaSku" data-sku="${esc(code)}" data-k="${esc((prod && prod.k) || "")}" aria-label="Qué significa el SKU ${esc(code)}">${esc(code)}</span>`;
}
function openGuia(code, prod) {
  const tablas = tablasSku();
  const d = code ? desarmarSku(code, tablas, prod || {}) : { formato: "ninguno", partes: [] };
  // Letras a resaltar en las tablas: las del SKU nuevo, o (formato anterior) las del producto en Odoo.
  const p = prod || {};
  const sel = d.formato === "nuevo" ? Object.fromEntries(d.partes.map((x) => [x.que, x.txt]))
    : d.formato === "anterior" ? { categoria: p.catL, color: p.col && p.col.l } : {};
  const circ = (hex) => `<span class="circ" style="background:${/^#[0-9a-f]{3,8}$/i.test(hex || "") ? hex : "transparent"}"></span>`;
  const tabla = (titulo, filas, que) => `<div class="label">${titulo}</div>
    <table class="guia-tabla">${filas.map((f) => `<tr class="${sel[que] === f.l ? "on" : ""}"><td class="num">${esc(f.l)}</td><td>${que === "color" ? circ(f.hex) : ""}${esc(f.n)}</td></tr>`).join("")}</table>`;
  let root = document.getElementById("guia-root");
  if (!root) { root = document.createElement("div"); root.id = "guia-root"; document.body.appendChild(root); }
  root.innerHTML = `
    <div class="guia" role="dialog" aria-label="Guía de SKU">
      <div class="backdrop" data-act="cerrarGuia"></div>
      <div class="guia-panel">
        <div class="sheet-head"><span></span><h2>Guía de SKU</h2><button class="icon-btn" data-act="cerrarGuia" aria-label="Cerrar">${I.x}</button></div>
        <div class="guia-body">
          ${d.partes.length ? `<div class="guia-cod">${d.partes.map((x) => `<div class="guia-caja ${x.que}"><b>${esc(x.txt)}</b>
            <span>${x.que === "color" && x.hex ? circ(x.hex) : ""}${esc(x.nombre || "")}</span></div>`).join("")}</div>
            ${d.formato === "anterior" ? `<p class="small muted">Formato anterior: KU + categoría + modelo del proveedor + color. Pronto cambia al corto, p. ej. KP004N.</p>` : ""}
            ${d.partes.length === 3 ? `<p class="small muted">Sin color: el SKU termina en el modelo.</p>` : ""}` : ""}
          ${code && d.formato === "otro" ? `<p class="small muted">Este código no sigue el formato de Kuu Kum.</p>` : ""}
          <p class="small muted">Formato: <b>K</b> (Kuu Kum) + <b>categoría</b> + <b>modelo</b> de 3 números + <b>color</b>. Ejemplo: KP004N = Bolígrafos, modelo 4, Negro.</p>
          ${tablas && (tablas.categorias || []).length ? tabla("Categoría (2ª letra)", tablas.categorias, "categoria") + tabla("Color (última letra)", tablas.colores || [], "color")
            : `<div class="notice info">Actualiza el catálogo en Ajustes para ver las tablas de letras.</div>`}
        </div>
      </div>
    </div>`;
  document.documentElement.classList.add("hoja-abierta");   // la pantalla de atrás no se mueve
}
function cerrarGuia() {
  const r = document.getElementById("guia-root");
  if (!r || !r.childElementCount) return;
  r.innerHTML = "";
  document.documentElement.classList.toggle("hoja-abierta", $sheet.childElementCount > 0);   // si hay hoja debajo, sigue bloqueada
}

// ---------- Ficha rápida de la línea (i): foto principal de Odoo y precio por cantidad ----------
function openInfo(k) {
  const it = S.draft.items[k]; if (!it) return;
  const cat = S.catalog.find((x) => x.id === it.productId && (x.ptav || null) === (it.ptav || null)) || {};
  const t = cat.t || it.t || null;   // la del catálogo (Odoo) manda; la de la línea es respaldo
  // Con IVA igual que la tienda (geek-sync conIvaTramo): si queda a centavos del peso, peso cerrado ($35.99 → $36).
  const iva = (v) => { const c = v * 1.16, r = Math.round(c); return money(Math.abs(c - r) < 0.02 ? r : r2(c)); };
  let actual = 0; if (t) t.forEach(([d], i) => { if (Number(it.q) >= d) actual = i; });
  const filas = t ? t.map(([d, p], i) => {
    const hasta = i < t.length - 1 ? `–${(t[i + 1][0] - 1).toLocaleString("es-MX")}` : "+";
    return `<tr class="${i === actual ? "on" : ""}"><td>${d.toLocaleString("es-MX")}${hasta} pzs</td><td class="num">${money(p)}</td><td class="num">${iva(p)}</td></tr>`;
  }).join("") : "";
  $sheet.innerHTML = `
    <div class="backdrop" data-act="closeSheet"></div>
    <div class="sheet" role="dialog" aria-label="Ficha del producto">
      <div class="sheet-top"><div class="grab"></div>
        <div class="sheet-head"><span></span><h2>Ficha</h2><button class="icon-btn" data-act="closeSheet" aria-label="Cerrar">${I.x}</button></div></div>
      <div class="body info-body">
        <div class="info-car">
          <div class="info-track">${[1, 2].map((n) => `
            <div class="info-foto cargando" data-n="${n}"><img alt="${esc(it.n)}${n === 2 ? " · colores y técnicas" : ""}"></div>`).join("")}</div>
          <button class="info-nav prev" data-act="fotoNav" data-d="-1" aria-label="Foto anterior">${I.back}</button>
          <button class="info-nav next" data-act="fotoNav" data-d="1" aria-label="Foto siguiente">${I.next}</button>
          <div class="info-dots"></div>
        </div>
        <div class="info-acts">
          <button class="info-act" data-act="shareFoto" aria-label="Compartir esta foto">${I.share}</button>
          <a class="info-act" id="info-tienda" target="_blank" rel="noopener" aria-label="Ver el producto en la tienda" aria-disabled="true">${I.tienda}</a>
        </div>
        <p><b>${esc(cat.n || it.n)}</b>${skuTag(cat.code || it.code, cat, "info-sku")}</p>
        ${(cat.prov || []).length ? `
          <div class="label">Proveedores</div>
          <div class="info-prov">${cat.prov.map((x) => `<div class="info-prov-f"><span class="grow">${esc(x.n)}</span><span class="num">${esc(x.code)}</span>
            <button class="pill soft" data-act="copiarCodigo" data-code="${esc(x.code)}" aria-label="Copiar el código ${esc(x.code)}">Copiar</button></div>`).join("")}</div>` : ""}
        ${t ? `
          <div class="label">Precio por cantidad (con logo)</div>
          <table class="info-tabla"><thead><tr><th>Piezas</th><th>Sin IVA</th><th>Con IVA</th></tr></thead><tbody>${filas}</tbody></table>
          <p class="small muted">Resaltado: el precio para ${Number(it.q).toLocaleString("es-MX")} pzs. Mínimo programado: ${t[0][0].toLocaleString("es-MX")} pzs.</p>`
        : `<p class="small muted">Este producto no tiene precio por cantidad en Odoo.<br>Precio: ${money(cat.p ?? it.p)} sin IVA · ${iva(cat.p ?? it.p)} con IVA.</p>`}
      </div>
    </div>`;
  S.info = { k, it, cat, t, fotos: {}, i: 0 };
  setFoto(0);
  // Cada foto se descarga una sola vez (con un reintento) y se muestra desde esa misma copia,
  // así compartir es inmediato (iOS pierde el gesto si tarda). Si no existe (sin Foto 2), se quita su cuadro.
  const info = S.info;
  const baja = (n, intento = 0) => fetch(`/api/imagen?id=${Number(it.productId)}&n=${n}`, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.blob() : r.status === 404 ? null : Promise.reject(new Error(r.status))))
    .catch(() => (intento < 1 ? new Promise((ok) => setTimeout(ok, 800)).then(() => baja(n, intento + 1)) : null));
  [1, 2].forEach((n) => {
    info.fotos[n] = baja(n).then((blob) => {
      if (S.info !== info) return blob;
      const box = document.querySelector(`.info-foto[data-n="${n}"]`); if (!box) return blob;
      if (!blob) {
        box.remove();
        if (!document.querySelectorAll(".info-foto").length)
          document.querySelector(".info-track").innerHTML = `<div class="info-foto"><span class="muted small">Sin foto en Odoo o sin internet</span></div>`;
        setFoto(S.info.i);
      } else {
        const img = box.querySelector("img");
        img.onload = () => box.classList.remove("cargando");
        img.src = URL.createObjectURL(blob);
      }
      return blob;
    });
  });
  // Liga a la tienda (solo si el producto está publicado ahí).
  const enCat = cat.code ? cat : S.catalog.find((x) => x.id === it.productId && x.code) || {};
  const sku = enCat.code || it.code, ant = enCat.ant;
  if (sku) fetch(`/api/tienda?sku=${encodeURIComponent(sku)}${ant ? "&ant=" + encodeURIComponent(ant) : ""}`, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null)).then((d) => {
      const a = document.getElementById("info-tienda");
      if (a && d && d.url && S.info === info) { a.href = d.url; a.removeAttribute("aria-disabled"); }
    }).catch(() => {});
}
// Carrusel de la ficha: una foto completa a la vez, con flechas, puntos y deslizar.
function setFoto(i) {
  const track = document.querySelector(".info-track"); if (!track || !S.info) return;
  const total = track.querySelectorAll(".info-foto").length;
  S.info.i = Math.max(0, Math.min(total - 1, i));
  track.style.transform = `translateX(${-100 * S.info.i}%)`;
  document.querySelectorAll(".info-nav").forEach((b) => { b.hidden = total < 2; });
  const dots = document.querySelector(".info-dots");
  if (dots) dots.innerHTML = total < 2 ? "" : Array.from({ length: total }, (_, k) =>
    `<button class="dot ${k === S.info.i ? "on" : ""}" data-act="fotoIr" data-i="${k}" aria-label="Foto ${k + 1}"></button>`).join("");
}
document.addEventListener("touchstart", (e) => { const c = e.target.closest(".info-car"); if (c && e.touches.length === 1) S.swipeX = e.touches[0].clientX; }, { passive: true });
document.addEventListener("touchend", (e) => {
  if (S.swipeX == null || !S.info) return;
  const dx = e.changedTouches[0].clientX - S.swipeX; S.swipeX = null;
  if (Math.abs(dx) > 40) setFoto(S.info.i + (dx < 0 ? 1 : -1));
}, { passive: true });
async function compartirFoto() {
  const info = S.info; if (!info) return;
  const n = Number((document.querySelectorAll(".info-foto")[info.i] || {}).dataset?.n) || 1;
  const blob = await (info.fotos[n] || Promise.resolve(null));
  if (!blob) return toast("No se pudo cargar la foto. Revisa tu internet.");
  const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
  const nombre = (info.cat.n || info.it.n).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  const file = new File([blob], `${nombre}-${n}.${ext}`, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== "AbortError") toast("No se pudo compartir"); }
    return;
  }
  // Sin compartir archivos (navegador de escritorio): se abre la foto para guardarla o arrastrarla.
  window.open(URL.createObjectURL(blob), "_blank");
}

// ---------- Cargo de arte y preparación ----------
// Servicio de Odoo (KU-SRV-ARTE; con el SKU compacto se reconoce por su SKU anterior). Al pasar de Productos a Condiciones se pregunta una vez por cotización si se cobra;
// si no, se agrega en $0 para que quede registrado que se decidió no cobrarlo.
const ARTE_CODE = "KU-SRV-ARTE";
const esArte = (x) => !!x && (x.code === ARTE_CODE || x.ant === ARTE_CODE);
const arteProd = () => S.catalog.find(esArte);
// SKU del renglón; los renglones guardados antes de 0.4.25 no lo traen y se toma del catálogo.
const skuDe = (it) => it.sku || (it.productId ? (S.catalog.find((x) => x.id === it.productId && x.code) || {}).code || "" : "");
function openArte() {
  const a = arteProd();
  $sheet.innerHTML = `
    <div class="backdrop" data-act="closeSheet"></div>
    <div class="sheet" role="dialog" aria-label="Cargo por arte y preparación">
      <div class="sheet-top"><div class="grab"></div>
        <div class="sheet-head"><span></span><h2>Arte y preparación</h2><button class="icon-btn" data-act="closeSheet" aria-label="Cerrar">${I.x}</button></div></div>
      <div class="body">
        <p>¿Quieres agregar un cargo por <b>Arte y preparación</b>?</p>
        <p class="small muted">Ajuste del logo, prueba digital y preparación. Si el cliente trae su logo listo, elige «No se requiere».</p>
        <label class="lrow"><span>Cargo (sin IVA)</span><span class="lv">$<input class="num" id="arteval" inputmode="decimal" value="${a.p}"></span></label>
      </div>
      <div class="foot">
        <button class="pill ghost" data-act="arteNo">No se requiere</button>
        <button class="pill" data-act="arteSi">Agregar cargo</button>
      </div>
    </div>`;
  document.getElementById("arteval")?.select();
}
function agregaArte(precio) {
  const a = arteProd(); if (!a) return closeSheet();
  S.draft.items.push({ productId: a.id, sku: a.code || null, n: a.n, q: 1, p: Math.max(0, precio || 0), c: a.c || 0, arte: true, fijo: "p" });
  saveDraft(); closeSheet();
  ACT.step({ dataset: { to: "3" } });
  toast(precio > 0 ? `Cargo de arte: ${money(precio)}` : "Arte y preparación sin cargo");
}

// ---------- Cotización comparativa (0.4.25) ----------
// Mismo producto con varias cantidades para que el cliente compare. En el PDF cada renglón es una opción con su total
// con IVA, sin total general ni datos de pago, y la leyenda de que no es válida para facturación.
const hojaHtml = (titulo, cuerpo, botones) => `
    <div class="backdrop" data-act="closeSheet"></div>
    <div class="sheet" role="dialog" aria-label="${esc(titulo)}">
      <div class="sheet-top"><div class="grab"></div>
        <div class="sheet-head"><span></span><h2>${esc(titulo)}</h2><button class="icon-btn" data-act="closeSheet" aria-label="Cerrar">${I.x}</button></div></div>
      <div class="body">${cuerpo}</div>
      <div class="foot">${botones}</div>
    </div>`;
// Al repetir un producto: activar la comparativa, dejarla como cotización normal o quitar el renglón que se acaba de agregar.
function openComparativa() {
  const it = S.draft.items[S.draft.items.length - 1];
  $sheet.innerHTML = hojaHtml("¿Cotización comparativa?", `
      <p>Agregaste otra vez <b>${esc(corto(it.n))}</b>, ahora con ${esc(it.q)} pzs.</p>
      <p>¿Es para que el cliente compare precios por cantidad? En la <b>cotización comparativa</b> cada renglón es una opción:
        salen el SKU y el total con IVA de cada una, no se suman y lleva la leyenda de que no es válida para facturación.</p>
      <button class="pill block" data-act="compSi">Sí, hacerla comparativa</button>`,
    `<button class="pill ghost" data-act="compError">Fue un error, quitarlo</button>
      <button class="pill soft" data-act="compNo">No, se suman</button>`);
}
// Convertir en formal: el cliente eligió. Se arma la revisión siguiente con las opciones marcadas (y los cargos de arte).
function openConvertir(uuid) {
  const q = quotes.get(uuid); if (!q) return;
  const { opciones } = opcionesComparativa(q);
  S.conv = { uuid, sel: new Set() };
  $sheet.innerHTML = hojaHtml("Convertir en formal", `
      <p>¿Qué opción eligió el cliente? Se hace la revisión ${revOf(q) + 1} del mismo folio, ya como cotización normal,
        con total, anticipo y datos de pago.</p>
      ${opciones.map((o) => `<label class="toggle"><span>${esc(o.q)} × ${esc(corto(o.n))}<br><span class="small muted num">${esc(o.sku || "")} · ${money(o.conIva)} con IVA</span></span>
        <input type="checkbox" data-conv="${o.k}"></label>`).join("")}
      ${q.items.some((i) => i.arte) ? `<p class="small muted">El cargo de arte se queda.</p>` : ""}`,
    `<button class="pill ghost" data-act="closeSheet">Cancelar</button>
      <button class="pill" data-act="convertir">Convertir</button>`);
}

// ---------- Acciones ----------
const ACT = {
  nav: (el) => go(el.dataset.to),
  verTour: (el) => {
    const n = NOVEDADES.find((x) => x.id === el.dataset.id); if (!n) return;
    go(n.ruta.slice(1));
    setTimeout(() => startTour(n.id, { forzar: true }), 450);   // después del render de esa pantalla
  },
  verMasNovedades: () => {
    novedadesVis = Math.min(NOVEDADES.length, novedadesVis + 3);
    const box = document.getElementById("nov-lista");
    if (box) box.innerHTML = novedadesHtml();
  },
  sync: (el) => {
    if (!navigator.onLine) return toast("Sin internet. Se sube solo cuando regrese la conexión.");
    return withLoading(el, async () => {
      const r = await runSync();
      if (r && r.skipped) toast("Ya se está sincronizando…");
      else if (r && !r.auth) toast(r.err ? `${r.ok} subidas, ${r.err} con error` : "Todo está en Odoo");
    }, el.dataset.label || "Subiendo…");
  },
  step: (el) => {
    const to = Number(el.dataset.to), d = S.draft;
    if (to > d.step && [...Array(to - d.step).keys()].some((i) => !stepValid(d.step + i))) return;
    if (d.step === 2 && to === 3 && !d.items.some((i) => i.arte) && arteProd()) return openArte();
    if (to < 4) d.sello = null;
    d.step = to; saveDraft(); S.newClient = false; document.getElementById("toast").hidden = true; renderWizard(); window.scrollTo(0, 0);
  },
  discard: () => {
    if (!confirm("¿Descartar esta cotización?")) return;
    S.draft = null; ls.del("draft"); S.clientQuery = ""; go("/cotizaciones");
  },
  saveDraft: () => { saveDraft(); toast("Borrador guardado"); go("/cotizaciones"); },
  canal: (el) => { S.draft.canal = el.dataset.v; saveDraft(); document.querySelectorAll('[data-act="canal"]').forEach((b) => { const on = b.dataset.v === S.draft.canal; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); },
  pickClient: (el) => {
    const c = clientPool()[Number(el.dataset.i)];
    S.draft.cliente = { odooId: c.id || null, nombre: c.nombre, tel: c.tel || "", email: c.email || "", cautivo: !!c.cautivo };
    S.draft.porCorreo = false;
    saveDraft(); S.clientQuery = ""; renderWizard();
  },
  clearClient: () => { S.draft.cliente = { odooId: null, nombre: "", tel: "", email: "" }; saveDraft(); renderWizard(); },
  newClient: () => { S.newClient = true; S.draft.cliente = { odooId: null, nombre: S.clientQuery.replace(/[\d\s+()-]{6,}/, "").trim(), tel: (S.clientQuery.match(/[\d\s+()-]{6,}/) || [""])[0].trim(), email: "" }; renderWizard(); document.getElementById("nc-nombre")?.focus(); },
  cancelNew: () => { S.newClient = false; S.draft.cliente = { odooId: null, nombre: "", tel: "", email: "" }; saveDraft(); renderWizard(); },
  useNew: () => {
    const nombre = document.getElementById("nc-nombre").value.trim();
    if (!nombre) return toast("Escribe el nombre del cliente");
    S.draft.cliente = { odooId: null, nombre, tel: document.getElementById("nc-tel").value.trim(), email: document.getElementById("nc-email").value.trim() };
    S.newClient = false; saveDraft(); renderWizard();
  },
  openSheet: () => { if (!S.catalog.length) return toast("Catálogo vacío. Conéctate para descargarlo, o usa Producto libre.", 3500); openSheet(); },
  closeSheet: () => closeSheet(),
  facet: (el) => { const { k, v } = el.dataset; SH.sel[k] = SH.sel[k] === v ? undefined : v; SH.pick = null; drawSheet(); },
  pickProd: (el) => {
    SH.pick = el.dataset.id;
    const p = S.catalog.find((x) => x.k === SH.pick);
    if (p && p.min) SH.q = Math.max(SH.q, p.min);   // producto con mínimo: arranca en el mínimo
    drawSheet();
  },
  sheetQty: (el) => {
    SH.q = Math.max(1, (Number(document.getElementById("sheetq").value) || 1) + Number(el.dataset.d));
    document.getElementById("sheetq").value = SH.q;
  },
  addPicked: () => {
    const p = S.catalog.find((x) => x.k === SH.pick); if (!p) return;
    SH.q = Math.max(1, Number(document.getElementById("sheetq").value) || 1);
    // Siempre renglón nuevo (0.4.24): el mismo producto puede ir varias veces con distintas piezas
    // (p. ej. 20, 50 y 100) para que el cliente compare; cada renglón toma el precio de su tramo.
    const repetido = S.draft.items.some((i) => i.productId === p.id && (i.ptav || null) === (p.ptav || null));
    const it = { productId: p.id, ptav: p.ptav || null, sku: p.code || null, n: p.n, q: SH.q, p: p.p, c: p.c,
      ...(p.t ? { t: p.t, min: p.min || null } : {}), ...(esArte(p) ? { arte: true } : {}) };
    S.draft.items.push(it);
    aplicaTramo(it);
    saveDraft(); closeSheet(); renderWizard();
    // Repetir producto suele ser una comparativa: se pregunta una vez por borrador (salvo arte, que no compara).
    if (repetido && !esArte(p) && !S.draft.comparativa && !S.draft.compNo) return openComparativa();
    toast(repetido ? `Agregado en otro renglón: ${SH.q} × ${p.n.split(".")[0]}` : `Agregado: ${SH.q} × ${p.n.split(".")[0]}`, repetido ? 3000 : undefined);
  },
  addFree: () => {
    S.draft.items.push({ productId: null, n: "", q: 1, p: 0, c: 0 });
    saveDraft(); renderWizard();
    // Lo primero es decir qué producto es; Enter (siguiente) pasa a Tu costo.
    const nombres = document.querySelectorAll(".line .name"); const last = nombres[nombres.length - 1];
    if (last) { last.scrollIntoView({ block: "center" }); last.focus(); }
  },
  qty: (el) => {
    const k = Number(el.closest(".line").dataset.k), it = S.draft.items[k];
    it.q = Math.max(1, Number(it.q) + Number(el.dataset.d));
    aplicaTramo(it);
    el.closest(".line").querySelector('[data-f="q"]').value = it.q;
    updateLine(k); saveDraft();
  },
  info: (el) => openInfo(Number(el.closest(".line").dataset.k)),
  guiaSku: (el) => openGuia(el.dataset.sku || "", S.catalog.find((x) => x.k === el.dataset.k) || {}),
  cerrarGuia: () => cerrarGuia(),
  copiarCodigo: (el) => {
    const code = el.dataset.code || "";
    const falla = () => toast("No se pudo copiar: " + code, 3000);
    if (!navigator.clipboard || !navigator.clipboard.writeText) return falla();
    navigator.clipboard.writeText(code).then(() => toast("Código copiado: " + code), falla);
  },
  shareFoto: () => compartirFoto(),
  fotoNav: (el) => S.info && setFoto(S.info.i + Number(el.dataset.d)),
  fotoIr: (el) => setFoto(Number(el.dataset.i)),
  resetTramo: (el) => {
    const k = Number(el.closest(".line").dataset.k), it = S.draft.items[k];
    delete it.fijo; delete it.m; aplicaTramo(it); saveDraft(); renderWizard();
  },
  compSi: () => { S.draft.comparativa = true; saveDraft(); closeSheet(); renderWizard(); toast("Cotización comparativa activada. Puedes cambiarlo en el paso 3.", 3500); },
  compNo: () => { S.draft.compNo = true; saveDraft(); closeSheet(); toast("Va como cotización normal: los renglones se suman.", 3000); },
  compError: () => { S.draft.items.pop(); saveDraft(); closeSheet(); renderWizard(); toast("Renglón quitado"); },
  convertir: () => {
    const q = S.conv && quotes.get(S.conv.uuid); if (!q) return closeSheet();
    const elegidas = [...document.querySelectorAll("[data-conv]")].filter((c) => c.checked).map((c) => Number(c.dataset.conv));
    if (!elegidas.length) return toast("Marca la opción que eligió el cliente");
    if (S.draft && (S.draft.cliente.nombre || S.draft.items.length) && !confirm("Ya tienes un borrador en curso. ¿Reemplazarlo?")) return;
    closeSheet();
    S.draft = newDraft({ uuid: q.uuid, folio: q.folio, rev: revOf(q) + 1, editOf: q.uuid, creadoPor: q.creadoPor,
      cliente: { ...q.cliente }, canal: q.canal, items: q.items.filter((i, k) => i.arte || elegidas.includes(k)).map((i) => ({ ...i })),
      desc: q.desc, iva: q.iva, anticipoPct: q.anticipoPct, entrega: q.entrega, vigencia: q.vigencia, notas: q.notas,
      comparativa: false, compNo: true, step: 3 });
    S.newClient = false; saveDraft(); go("/nueva");
    toast("Revisa IVA y anticipo, y guarda la cotización formal", 3500);
  },
  conv: (el) => openConvertir(el.dataset.uuid),
  arteSi: () => agregaArte(parseMoney(document.getElementById("arteval").value)),
  arteNo: () => agregaArte(0),
  pendLibre: (el) => {
    const it = S.draft.items[Number(el.closest(".line").dataset.k)];
    delete it.pend; Object.assign(it, { productId: null, p: 0, c: 0 }); saveDraft(); renderWizard();
    toast("Ahora es un renglón libre: pon tu costo y el precio a mano", 3000);
  },
  delLine: (el) => { S.draft.items.splice(Number(el.closest(".line").dataset.k), 1); saveDraft(); renderWizard(); },
  desc: (el) => { S.draft.desc = Number(el.dataset.v); saveDraft(); document.querySelectorAll('[data-act="desc"]').forEach((b) => b.classList.toggle("on", Number(b.dataset.v) === S.draft.desc)); updateMini3(); },
  finish: (el) => {
    const d = S.draft;
    if (!d) return;                                     // doble toque: ya se guardó
    if (d.items.some((i) => i.pend)) return toast("Hay productos importándose: espera a que tengan precio para guardar o enviar.", 3500);
    if (!d.sello) return toast("Espera a que se genere el sello");
    if (el.dataset.loading) return;
    const send = el.dataset.send === "1";
    const q = { ...d, estado: "guardada", enviada: false, sync: "pendiente", syncError: "", step: undefined, editOf: undefined, porCorreo: undefined };
    const orig = d.editOf && quotes.get(d.editOf);
    if (orig) {
      // Revisión N+1: mismo uuid y folio; se guarda el historial y la versión previa (para deshacer si Odoo la rechaza).
      q.historial = [...(orig.historial || []), { rev: revOf(orig), sello: orig.sello, total: calc(orig).total, fecha: orig.fecha }];
      q.odoo = orig.odoo ? { ...orig.odoo, enviada: false } : null;
      q.correo = orig.correo || null;
      q.revPrev = { ...orig, revPrev: undefined };
    }
    if (d.porCorreo && esCautivo(d.cliente)) q.correoPend = { force: false };
    quotes.put(q); S.draft = null; ls.del("draft"); S.clientQuery = "";
    // iOS: la hoja de compartir se abre aquí, dentro del toque; el spinner va después.
    const sharing = send ? sharePdf(q, S.cfg) : null;
    S.sending = true; renderBanner();
    document.querySelectorAll('[data-act="finish"]').forEach((b) => { if (b !== el) b.disabled = true; });
    return withLoading(el, async () => {
      try {
        if (sharing) {
          const res = await sharing;
          if (res !== "cancelled") { q.enviada = true; q.estado = "enviada"; quotes.put(q); }
          else toast("Guardada sin enviar. Puedes enviarla desde la lista.");
        } else toast(q.correoPend ? "Guardada. Se manda por correo al subir a Odoo." : orig ? `Revisión ${revOf(q)} guardada` : "Cotización guardada");
      } catch (e) { logError({ tipo: "compartir", mensaje: e.message }); toast("No se pudo compartir el PDF. La cotización sí quedó guardada.", 3500); }
      finally { S.sending = false; renderBanner(); }
      go("/cotizacion/" + q.uuid);
      runSync();
    }, send ? "Enviando…" : "Guardando…");
  },
  resend: async (el) => {
    const q = quotes.get(el.dataset.uuid);
    let res;
    try { res = await sharePdf(q, S.cfg); }
    catch (e) { logError({ tipo: "pdf", mensaje: e.message }); return toast("No se pudo generar el PDF: " + e.message, 3500); }
    if (res !== "cancelled" && !q.enviada) { q.enviada = true; q.estado = "enviada"; quotes.put(q); render(); runSync(); }
  },
  text: async (el) => {
    const txt = quoteText(quotes.get(el.dataset.uuid));
    if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(txt); toast("Texto copiado. Pégalo en WhatsApp."); } catch { toast("No se pudo copiar"); }
  },
  dup: (el) => {
    const q = quotes.get(el.dataset.uuid);
    if (S.draft && (S.draft.cliente.nombre || S.draft.items.length) && !confirm("Ya tienes un borrador en curso. ¿Reemplazarlo?")) return;
    S.draft = newDraft({ cliente: { ...q.cliente }, canal: q.canal, items: q.items.map((i) => ({ ...i })), desc: q.desc, iva: q.iva,
      anticipoPct: q.anticipoPct, entrega: q.entrega, vigencia: q.vigencia, notas: q.notas, comparativa: !!q.comparativa, step: 2 });
    saveDraft(); go("/nueva");
  },
  edit: (el) => {
    const q = quotes.get(el.dataset.uuid);
    if (!q || q.sync === "conflicto") return;
    if (S.draft && (S.draft.cliente.nombre || S.draft.items.length) && !confirm("Ya tienes un borrador en curso. ¿Reemplazarlo?")) return;
    S.draft = newDraft({ uuid: q.uuid, folio: q.folio, rev: revOf(q) + 1, editOf: q.uuid, creadoPor: q.creadoPor,
      cliente: { ...q.cliente }, canal: q.canal, items: q.items.map((i) => ({ ...i })), desc: q.desc, iva: q.iva,
      anticipoPct: q.anticipoPct, entrega: q.entrega, entregaManual: true, vigencia: q.vigencia, notas: q.notas, comparativa: !!q.comparativa, step: 2 });
    S.newClient = false; saveDraft(); go("/nueva");
  },
  undoRev: (el) => {
    const q = quotes.get(el.dataset.uuid);
    if (!q || !q.revPrev) return;
    if (!confirm(`¿Descartar la revisión ${revOf(q)} y volver a ${folioDe(q.revPrev)}?`)) return;
    quotes.put(q.revPrev); render();
  },
  mail: async (el) => {
    const q = quotes.get(el.dataset.uuid);
    if (!q || !esCautivo(q.cliente)) return toast("Correo disponible para clientes con al menos una compra.", 3500);
    const email = correoCliente(q.cliente);
    const ya = q.correo && q.correo.rev === revOf(q);
    const msg = ya
      ? `Ya se envió por correo el ${new Date(q.correo.fecha).toLocaleDateString("es-MX")} a ${q.correo.email}. ¿Enviarla otra vez?`
      : `¿Enviar ${folioDe(q)} por correo a ${email}?`;
    if (!confirm(msg)) return;
    q.correoPend = { force: !!ya }; q.correoError = ""; quotes.put(q);
    if (!navigator.onLine) { render(); return toast("Sin internet. El correo se manda al volver la conexión.", 3500); }
    await withLoading(el, async () => {
      await runSync();
      const cur = quotes.get(q.uuid);
      toast(cur.correoError ? cur.correoError : cur.correoPend ? "El correo quedó en cola." : "Correo enviado a " + email, 3500);
    }, "Enviando…");
    if (route() === "/cotizacion/" + q.uuid) render();
  },
  reportDone: () => { RP.hecho = null; go("/ajustes"); },
  addFoto: () => document.getElementById("rp-fotos")?.click(),
  rmFoto: (el) => { RP.fotos.splice(Number(el.dataset.i), 1); drawThumbs(); },
  sendReport: (el) => withLoading(el, sendReport, "Enviando…"),
  scan: () => openScanner({
    onCode: ({ folio, sello }) => {
      const m = document.getElementById("vmanual"); if (m) m.open = true;
      document.getElementById("vf").value = folio;
      document.getElementById("vs").value = formatSeal(sello);
      if (!S.user) { document.getElementById("vres").innerHTML = `<div class="notice info">Entra con una cuenta autorizada para ver el resultado.</div>`; return; }
      withLoading(document.getElementById("vbtn"), doVerify, "Verificando…");
    },
    onManual: () => { const m = document.getElementById("vmanual"); if (m) m.open = true; }
  }),
  loadServerLog: (el) => {
    const out = document.getElementById("slist");
    if (!navigator.onLine) { out.innerHTML = `<div class="notice info">Sin internet. El registro vive en el servidor.</div>`; return; }
    return withLoading(el, async () => {
      const { errores } = await api("errores");
      if (!document.getElementById("slist")) return;
      out.innerHTML = errores.length ? errores.map((e) => `
        <div class="logrow">
          <div class="kv small"><span>${new Date(e.ts).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "medium" })}</span><span class="st ${e.status >= 500 ? "err" : "pend"}">${e.status}</span></div>
          <div class="num small">${esc(e.method)} ${esc(e.ruta)}${e.folio ? " · " + esc(e.folio) : ""}${e.ticket ? " · " + esc(e.ticket) : ""}</div>
          <div>${esc(e.mensaje)}</div>
          <div class="muted small num">${esc(e.usuario || "sin sesión")} · req ${esc(e.requestId)}</div>
        </div>`).join("") : `<div class="empty">Sin errores registrados. 🎉</div>`;
    }, "Cargando…");
  },
  applyUpdate: (el) => withLoading(el, applyUpdate, "Actualizando…"),
  checkUpdate: (el) => withLoading(el, async () => {
    if (!navigator.onLine) return toast("Sin internet");
    const v = await checkUpdate();
    if (!v) toast("No se pudo revisar. Intenta otra vez.");
    else if (v === APP_VERSION) toast(`Ya tienes la última versión (${APP_VERSION})`);
    else renderSettings();
  }, "Buscando…"),
  estado: (el) => {
    if (!navigator.onLine) return toast("Sin internet. Se muestra el último estado conocido.");
    return withLoading(el, async () => {
      await checkEstados(true);
      if (route().startsWith("/cotizacion/")) render();
      toast("Estado consultado en Odoo");
    }, "Consultando…");
  },
  ocultar: (el) => {
    const q = quotes.get(el.dataset.uuid); if (!q) return;
    q.oculta = el.dataset.v === "1"; quotes.put(q);
    if (q.oculta) { toast("Se ocultó en este teléfono. Puedes verla en «Ver ocultas»."); go("/cotizaciones"); }
    else { toast("Vuelve a aparecer en la lista"); render(); }
  },
  verOcultas: (el) => { S.verOcultas = el.dataset.v === "1"; renderList(); window.scrollTo(0, 0); },
  lf: (el) => { S.listFilter = el.dataset.v; renderList(); },
  reload: (el) => {
    if (!navigator.onLine) return toast("Sin internet");
    return withLoading(el, async () => { await refresh(true); toast("Catálogo y clientes al día"); if (route().startsWith("/ajustes")) renderSettings(); }, "Actualizando…");
  },
  verify: (el) => withLoading(el, doVerify, "Verificando…"),
  logout: async (el) => {
    const pend = quotes.all().filter(needsSync).length;
    if (!confirm(pend ? `Hay ${pend} cotización(es) sin subir a Odoo. Se quedan guardadas en este teléfono y se suben cuando vuelvas a entrar.\n\n¿Cerrar sesión?` : "¿Cerrar sesión en este teléfono?")) return;
    await withLoading(el, async () => { try { await api("auth/logout", { method: "POST" }); } catch {} }, "Cerrando…");
    await clearKeys(); ls.del("user"); S.user = null; go("/login");
  }
};

// ---------- Reportar un problema ----------
const RP = { pantalla: "", titulo: "", descripcion: "", fotos: [], hecho: null };
const MAX_FOTOS = 5;
const diagCtx = () => ({ version: APP_VERSION, user: S.user, ruta: S.prevRoute || route(), draft: S.draft });
function renderReport() {
  if (RP.hecho) {
    $app.innerHTML = `
      <div class="screen">
        <header class="topbar"><h1>Reportar un problema</h1></header>
        <main class="content">
          <div class="verify ok"><b style="font-size:18px">${RP.hecho.id ? `Reporte ${esc(RP.hecho.id)} enviado. Gracias.` : "Guardado. Se enviará cuando haya internet."}</b>
            <div class="small">${RP.hecho.id ? "Lo revisamos y te contestamos por correo." : "No tienes que hacer nada más: sale solo al volver la conexión."}</div></div>
          <button class="pill block" data-act="reportDone">Volver a Ajustes</button>
        </main>
      </div>`;
    return;
  }
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><button class="icon-btn" data-act="nav" data-to="/ajustes" aria-label="Volver">${I.back}</button><h1>Reportar un problema</h1></header>
      <main class="content">
        <label class="field">Pantalla<select id="rp-pantalla">
          <option value="">Elige dónde pasó…</option>${PANTALLAS.map((p) => `<option ${RP.pantalla === p ? "selected" : ""}>${p}</option>`).join("")}
        </select></label>
        <label class="field">Nombre del error<input id="rp-titulo" maxlength="120" value="${esc(RP.titulo)}" autocomplete="off" placeholder="Ej. No aparece el botón Enviar"></label>
        <label class="field">Descripción<textarea id="rp-desc" rows="7" placeholder="¿Qué hacías, qué esperabas y qué pasó?">${esc(RP.descripcion)}</textarea></label>
        <div class="card"><h3>Fotos (opcional, hasta ${MAX_FOTOS})</h3>
          <div class="thumbs" id="rp-thumbs"></div>
          <input type="file" accept="image/*" multiple id="rp-fotos" hidden>
          <button class="pill soft block" data-act="addFoto" id="rp-add">Agregar fotos</button>
        </div>
        <details class="card"><summary class="small">Diagnóstico que se envía con el reporte</summary>
          <pre class="diag" id="rp-diag">Recolectando…</pre></details>
        <button class="pill block" data-act="sendReport" id="rp-send">Enviar reporte</button>
      </main>
    </div>`;
  drawThumbs();
  collectDiagnostics(diagCtx()).then((d) => { const el = document.getElementById("rp-diag"); if (el) el.textContent = diagText(d); });
}
function drawThumbs() {
  const box = document.getElementById("rp-thumbs"); if (!box) return;
  box.innerHTML = RP.fotos.map((f, i) => `<div class="thumb"><img src="${f.url}" alt="Foto ${i + 1}">
    <button data-act="rmFoto" data-i="${i}" aria-label="Quitar foto ${i + 1}">${I.x}</button></div>`).join("");
  const add = document.getElementById("rp-add");
  if (add) add.hidden = RP.fotos.length >= MAX_FOTOS;
}
// Reduce la foto en el teléfono: máx. 1600 px por lado, JPEG 0.8.
async function compressImage(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src; await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  } finally { URL.revokeObjectURL(src); }
}
async function addFotos(files) {
  const libres = MAX_FOTOS - RP.fotos.length;
  if (files.length > libres) toast(`Solo caben ${MAX_FOTOS} fotos; se agregan las primeras ${libres}.`);
  for (const f of [...files].slice(0, libres)) {
    try { RP.fotos.push({ name: f.name.replace(/\.\w+$/, "") + ".jpg", url: await compressImage(f) }); }
    catch { toast("No se pudo leer una de las fotos"); }
    drawThumbs();
  }
}
async function sendReport() {
  const titulo = RP.titulo.trim(), descripcion = RP.descripcion.trim();
  if (!RP.pantalla || !titulo || !descripcion) return toast("Completa la pantalla, el nombre del error y la descripción.", 3000);
  // El diagnóstico se recolecta al enviar, con los valores de ese momento.
  const body = {
    clientId: crypto.randomUUID(), pantalla: RP.pantalla, titulo: titulo.slice(0, 120), descripcion, diag: await collectDiagnostics(diagCtx()),
    fotos: RP.fotos.map((f) => ({ name: f.name, mimetype: "image/jpeg", data: f.url.split(",")[1] }))
  };
  const done = (id) => { Object.assign(RP, { pantalla: "", titulo: "", descripcion: "", fotos: [], hecho: { id } }); renderReport(); };
  if (navigator.onLine) {
    try { const r = await api("reportes", { method: "POST", body }); return done(r.id); }
    catch (e) {
      // Errores de datos (400) se muestran; sin red, sin sesión o error de Odoo: a la cola.
      if (!(e instanceof AuthError) && e.status && e.status < 500) throw e;
    }
  }
  try { await outbox.put(body); }
  catch { throw new Error("No se pudo guardar el reporte en el teléfono."); }
  done(null);
}

function updateLine(k) {
  const it = S.draft.items[k];
  const line = document.querySelector(`.line[data-k="${k}"]`);
  if (line && !it.pend) {
    line.querySelector(".lf").innerHTML = lineFoot(it);
    line.classList.toggle("warn", !(Number(it.p) > 0) && !it.arte);
    // Nunca reescribir el campo en el que ella está escribiendo; solo el otro (precio o %).
    const act = document.activeElement, pe = line.querySelector('[data-f="p"]'), me = line.querySelector('[data-f="m"]');
    if (pe !== act) pe.value = String(it.p);
    if (me !== act) me.value = margenTxt(it);
    me.classList.remove("m-ok", "m-warn", "m-bad");
    const cls = margenCls(it); if (cls) me.classList.add(cls);
    const tr = line.querySelector(".tramo"); if (tr && it.t) tr.innerHTML = tramoHtml(it);
    const msg = line.querySelector(".lmsg"), aviso = lineAviso(it);
    msg.textContent = aviso; msg.hidden = !aviso;
  }
  const mini = document.getElementById("mini"); if (mini) mini.innerHTML = miniTotals();
  refreshNext();
}
function updateMini3() { const m = document.getElementById("mini3"); if (m) m.innerHTML = totalsBlock(S.draft); }

// ---------- Deslizar el configurador hacia abajo para cerrarlo ----------
const SD = { y0: null, dy: 0 };
document.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1 || !e.target.closest(".sheet-top") || e.target.closest("button")) return;
  SD.y0 = e.touches[0].clientY; SD.dy = 0;
  const sh = $sheet.querySelector(".sheet"); if (sh) sh.style.transition = "none";
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (SD.y0 === null) return;
  SD.dy = Math.max(0, e.touches[0].clientY - SD.y0);
  const sh = $sheet.querySelector(".sheet"); if (sh) sh.style.transform = `translateY(${SD.dy}px)`;
}, { passive: true });
function endSheetDrag() {
  if (SD.y0 === null) return;
  SD.y0 = null;
  const sh = $sheet.querySelector(".sheet"); if (!sh) return;
  if (SD.dy > 80) return closeSheet();
  sh.style.transition = "transform .2s ease"; sh.style.transform = "";   // no llegó: regresa
}
document.addEventListener("touchend", endSheetDrag);
document.addEventListener("touchcancel", endSheetDrag);

// ---------- Jalar la lista para refrescar ----------
// Sube lo pendiente y consulta el estado en Odoo sin esperar los 5 min.
const PTR = { y0: null, dy: 0, activo: false };
const ptrEl = () => document.getElementById("ptr");
document.addEventListener("touchstart", (e) => {
  if (!route().startsWith("/cotizaciones") || window.scrollY > 0 || e.touches.length !== 1 || PTR.activo) return;
  PTR.y0 = e.touches[0].clientY; PTR.dy = 0;
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (PTR.y0 === null) return;
  PTR.dy = e.touches[0].clientY - PTR.y0;
  const el = ptrEl(); if (!el) return;
  el.hidden = PTR.dy < 20;
  el.textContent = PTR.dy > 70 ? "Suelta para actualizar" : "Jala para actualizar";
}, { passive: true });
document.addEventListener("touchend", () => {
  if (PTR.y0 === null) return;
  const listo = PTR.dy > 70; PTR.y0 = null;
  if (listo) pullRefresh(); else { const el = ptrEl(); if (el) el.hidden = true; }
});
async function pullRefresh() {
  if (PTR.activo) return;
  PTR.activo = true;
  const el = ptrEl(); if (el) { el.hidden = false; el.innerHTML = `<span class="spinner" aria-hidden="true"></span> Actualizando…`; }
  try {
    if (!navigator.onLine) toast("Sin internet. Se muestra el último estado conocido.");
    else { await runSync(); await checkEstados(true); }
  } catch (e) { toast(e.message || "No se pudo actualizar", 3500); }
  finally { PTR.activo = false; if (route().startsWith("/cotizaciones")) renderList(); }
}

Object.assign(ACT, ACT_CONSULTA, ACT_DISENO);

// Delegación de eventos
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "cq") { S.clientQuery = t.value; document.getElementById("clist").innerHTML = clientResults(); return; }
  if (t.id === "sq") { SH.text = t.value; SH.pick = null; drawSheet(true); return; }
  if (t.id === "lq") { S.listQuery = t.value; const pos = t.selectionStart; renderList(); const n = document.getElementById("lq"); n.focus(); n.setSelectionRange(pos, pos); return; }
  if (t.id === "sheetq") { SH.q = Math.max(1, Number(t.value) || 1); return; }
  if (t.id === "rp-titulo") { RP.titulo = t.value; return; }
  if (t.id === "rp-desc") { RP.descripcion = t.value; return; }
  if (!S.draft) return;
  const line = t.closest(".line");
  if (line && t.dataset.f) {
    const k = Number(line.dataset.k), it = S.draft.items[k], f = t.dataset.f;
    if (f === "n") { it.n = t.value.replace(/\s*\n\s*/g, " "); fitName(t); }
    else if (f === "p") { it.p = parseMoney(t.value); it.fijo = "p"; delete it.m; }
    else if (f === "m") {
      // Campo vacío: el precio manda otra vez. Si no, el % fija el precio (cuando se puede calcular).
      if (!t.value.trim()) { it.fijo = "p"; delete it.m; }
      else {
        it.m = parseMoney(t.value.replace(/%/g, "")); it.fijo = "m";
        const p = precioDesdeMargen(it.c, it.m); if (p !== null) it.p = p;
      }
    } else if (f === "c") {
      it.c = parseMoney(t.value);
      if (it.fijo === "m") { const p = precioDesdeMargen(it.c, it.m); if (p !== null) it.p = p; }
    } else { it[f] = parseMoney(t.value); if (f === "q") aplicaTramo(it); }
    saveDraft(); updateLine(k); return;
  }
  if (["anticipoPct", "vigencia", "entrega", "notas"].includes(t.id)) {
    S.draft[t.id] = ["anticipoPct", "vigencia"].includes(t.id) ? Number(t.value) || 0 : t.value;
    if (t.id === "entrega") S.draft.entregaManual = t.value.trim() !== "";
    saveDraft(); updateMini3(); refreshNext();
  }
});
// La descripción es un textarea para que envuelva, pero no lleva saltos de línea: Enter pasa al siguiente campo.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.target.matches(".line .name")) return;
  e.preventDefault();
  const q = e.target.closest(".line").querySelector('[data-f="c"]'); if (q) q.focus();
});
document.addEventListener("change", (e) => {
  // Preferencia local (no va al servidor): ocultar los filtros del selector mientras hay texto en el buscador.
  if (e.target.id === "ocultarFiltros") { ls.set("ocultarFiltros", e.target.checked); toast(e.target.checked ? "Los filtros se ocultarán al escribir" : "Los filtros quedarán siempre visibles"); return; }
  // Al salir de un precio/costo/cantidad, mostrar el valor ya interpretado (p. ej. "1,500" -> 1500).
  const f = e.target.dataset && e.target.dataset.f;
  if (S.draft && ["p", "c", "q", "m"].includes(f) && e.target.closest(".line")) {
    const k = Number(e.target.closest(".line").dataset.k), it = S.draft.items[k];
    if (it) e.target.value = f === "m" ? margenTxt(it) : String(it[f]);
  }
  if (e.target.id === "iva" && S.draft) { S.draft.iva = e.target.checked; saveDraft(); updateMini3(); }
  if (e.target.id === "comparativa" && S.draft) { S.draft.comparativa = e.target.checked; if (!e.target.checked) S.draft.compNo = true; saveDraft(); updateMini3(); }
  if (e.target.id === "porCorreo" && S.draft) { S.draft.porCorreo = e.target.checked; saveDraft(); }
  if (e.target.id === "rp-pantalla") RP.pantalla = e.target.value;
  if (e.target.id === "rp-fotos") { const files = [...e.target.files]; e.target.value = ""; addFotos(files); }
});

boot();
