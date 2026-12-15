// Validar diseño (0.5.1): pantalla interna desde Ajustes → sube un archivo de diseño a POST /api/revisar-diseno
// (proxy autenticado hacia n8n «API – Revisar diseño») y muestra semáforo, trabajos de arte, datos técnicos y texto para el cliente.
import { AuthError, logError } from "./store.js?v=0.5.2";

const MAX_MB = 15;
const MAX_BYTES = MAX_MB * 1024 * 1024;

const TECNICAS = [
  ["", "General (sin técnica específica)"],
  ["Grabado láser", "Grabado láser"],
  ["Bordado", "Bordado"],
  ["DTF / Sublimación", "DTF / Sublimación"],
  ["Vinil", "Vinil"],
  ["Tampografía / Serigrafía", "Tampografía / Serigrafía"]
];

const PRODUCTOS = [
  ["", "General / otro (8 × 8 cm)"],
  ["Bolígrafo", "Bolígrafo / pluma (4 × 0.8 cm)"],
  ["Termo", "Termo / taza / cilindro (6 × 6 cm)"],
  ["Gorra", "Gorra (8 × 5 cm)"],
  ["Playera", "Playera / sudadera (25 × 30 cm)"]
];

const VEREDICTO = {
  apto: { titulo: "Apto", clase: "ok", desc: "Listo para personalizar con esta técnica." },
  apto_con_ajustes: { titulo: "Apto con ajustes", clase: "warn", desc: "Sirve bien con un ajuste menor sin costo." },
  requiere_arte: { titulo: "Requiere arte", clase: "arte", desc: "Necesita trabajo de arte antes de producir." },
  revisar_persona: { titulo: "Revisar manual", clase: "manual", desc: "Conviene que una persona revise el archivo." },
  no_es_diseno: { titulo: "No es un diseño", clase: "err", desc: "No se distingue un logo o arte para imprimir." }
};

const TRABAJO_ETIQUETA = {
  vectorizar: "Vectorizar",
  quitar_fondo: "Quitar fondo",
  reducir_colores: "Simplificar colores",
  redibujar: "Redibujar",
  engrosar_lineas: "Engrosar líneas finas"
};

const CARGO_ETIQUETA = {
  ponchado: "Ponchado (preparar el logo para bordadora, se cobra aparte)"
};

const TIPO_ARCHIVO = {
  raster: "Imagen de pixeles",
  pdf: "Documento PDF",
  svg: "Vector SVG",
  profesional: "Archivo de diseño profesional",
  no_diseno: "Audio o video",
  desconocido: "Formato no reconocido"
};

let H = null;   // { $app, esc, toast, I, go }
const D = { archivo: null, previewUrl: "", tecnica: "", producto: "", enviando: false, error: "", resultado: null };

function limpiarPreview() {
  if (D.previewUrl) { URL.revokeObjectURL(D.previewUrl); D.previewUrl = ""; }
}

function tamanoTexto(bytes) {
  if (!(bytes > 0)) return "0 B";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(2) + " MB";
}

function esImagenPrevisualizable(file) {
  const t = String(file.type || "").toLowerCase();
  const n = String(file.name || "").toLowerCase();
  return /^image\/(png|jpeg|jpg|webp|gif|svg\+xml)$/.test(t) || /\.(png|jpe?g|webp|gif|svg)$/i.test(n);
}

export function renderDiseno(helpers) {
  H = helpers;
  const { $app, esc, I } = H;
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" data-act="nav" data-to="/ajustes" aria-label="Volver a Ajustes">${I.back}</button>
        <h1>Validar diseño</h1>
      </header>
      <main class="content">
        ${!navigator.onLine ? `<div class="notice info">Sin internet: necesitas conexión para revisar un diseño.</div>` : ""}
        <div class="card">
          <h3>Archivo del cliente</h3>
          <div class="muted small">Sube una imagen (PNG, JPG, WEBP, HEIC), PDF o SVG (máx. ${MAX_MB} MB). El archivo no se guarda.</div>
          <label class="ds-drop${D.archivo ? " con" : ""}" for="ds-file">
            <input id="ds-file" type="file" accept="image/*,.heic,.heif,.pdf,.svg,application/pdf,image/svg+xml" class="sr" ${D.enviando ? "disabled" : ""}>
            ${D.previewUrl ? `<img class="ds-prev" src="${esc(D.previewUrl)}" alt="Vista previa">` : ""}
            <span class="ds-drop-txt">${D.archivo ? `<b>${esc(D.archivo.name)}</b><span class="muted small">${tamanoTexto(D.archivo.size)} · Toca para cambiar</span>` : `<b>Elegir archivo</b><span class="muted small">Imagen, HEIC, PDF o SVG</span>`}</span>
          </label>
          <label class="field">Técnica
            <select id="ds-tecnica" ${D.enviando ? "disabled" : ""}>
              ${TECNICAS.map(([v, l]) => `<option value="${esc(v)}"${D.tecnica === v ? " selected" : ""}>${esc(l)}</option>`).join("")}
            </select>
          </label>
          <label class="field">Tipo de producto
            <select id="ds-producto" ${D.enviando ? "disabled" : ""}>
              ${PRODUCTOS.map(([v, l]) => `<option value="${esc(v)}"${D.producto === v ? " selected" : ""}>${esc(l)}</option>`).join("")}
            </select>
          </label>
          <button class="pill block" id="ds-go" type="button" data-act="dsRevisar" ${!D.archivo || D.enviando || !navigator.onLine ? "disabled" : ""}>
            ${D.enviando ? "Revisando diseño…" : "Revisar diseño"}
          </button>
          ${D.enviando ? `<div class="muted small" style="text-align:center">Analizando archivo y resolución… suele tardar unos segundos.</div>` : ""}
          ${D.error ? `<div class="notice err small">${esc(D.error)}</div>` : ""}
        </div>
        <div id="ds-res">${D.resultado ? resultadoHtml(D.resultado) : ""}</div>
      </main>
    </div>`;

  const input = document.getElementById("ds-file");
  input?.addEventListener("change", () => {
    const f = input.files && input.files[0];
    if (!f) return;
    limpiarPreview();
    D.error = "";
    D.resultado = null;
    if (f.size > MAX_BYTES) {
      D.archivo = null;
      D.error = `El archivo pesa ${tamanoTexto(f.size)} (el máximo es ${MAX_MB} MB).`;
    } else {
      D.archivo = f;
      if (esImagenPrevisualizable(f)) D.previewUrl = URL.createObjectURL(f);
    }
    renderDiseno(H);
  });
  document.getElementById("ds-tecnica")?.addEventListener("change", (e) => { D.tecnica = e.target.value; });
  document.getElementById("ds-producto")?.addEventListener("change", (e) => { D.producto = e.target.value; });
}

function resultadoHtml(r) {
  const { esc } = H;
  const v = VEREDICTO[r.veredicto] || VEREDICTO.revisar_persona;
  const tec = r.tecnico || {};
  const medidas = tec.ancho_px && tec.alto_px ? `${tec.ancho_px} × ${tec.alto_px} px` : "—";
  const dpi = tec.dpi_efectivo != null ? `${tec.dpi_efectivo} dpi` : (tec.tipo_archivo === "svg" ? "Vector" : "—");
  const colores = tec.colores_aprox != null ? String(tec.colores_aprox) : "—";
  const fondo = tec.tiene_fondo === true ? "Sí (con fondo)" : tec.tiene_fondo === false ? "Sin fondo / transparente" : "—";
  const degradados = tec.degradados === true ? "Sí" : tec.degradados === false ? "No" : "—";
  const trabajos = Array.isArray(r.trabajo_arte) ? r.trabajo_arte : [];
  const cargos = Array.isArray(r.cargos) ? r.cargos : [];
  const motivos = Array.isArray(r.motivos) ? r.motivos : [];

  return `
    <div class="card ds-res-card">
      <div class="ds-sem ${v.clase}">
        <span class="ds-sem-dot" aria-hidden="true"></span>
        <div>
          <div class="ds-sem-tit">${esc(v.titulo)}</div>
          <div class="small">${esc(v.desc)}</div>
        </div>
        ${r.confianza ? `<span class="ds-conf">Confianza ${esc(r.confianza)}</span>` : ""}
      </div>

      ${r.desde_cache ? `<div class="muted small">Resultado obtenido de caché (sin gasto adicional de tokens).</div>` : ""}

      ${r.alerta ? `<div class="notice err small"><b>Archivo sospechoso (${esc(r.alerta.nivel || "riesgo")}):</b> ${esc(r.alerta.motivo || "")}</div>` : ""}

      ${trabajos.length ? `
        <div class="ds-sec">
          <h4>Trabajo de arte requerido</h4>
          <div class="ds-chips">${trabajos.map((t) => `<span class="ds-chip">${esc(TRABAJO_ETIQUETA[t] || t)}</span>`).join("")}</div>
        </div>` : ""}

      ${cargos.length ? `
        <div class="notice info small"><b>Cargo fijo de técnica:</b> ${cargos.map((c) => esc(CARGO_ETIQUETA[c] || c)).join(" · ")}</div>` : ""}

      ${motivos.length ? `
        <div class="ds-sec">
          <h4>Detalle de la revisión</h4>
          <ul class="ds-lista">${motivos.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
        </div>` : ""}

      <div class="ds-sec">
        <h4>Datos técnicos</h4>
        <div class="kv"><span>Tipo de archivo</span><span>${esc(TIPO_ARCHIVO[tec.tipo_archivo] || tec.tipo_archivo || "—")}</span></div>
        <div class="kv"><span>Medidas</span><span class="num">${esc(medidas)}</span></div>
        <div class="kv"><span>Resolución efectiva</span><span class="num">${esc(dpi)}</span></div>
        <div class="kv"><span>Colores aprox.</span><span class="num">${esc(colores)}</span></div>
        <div class="kv"><span>Fondo</span><span>${esc(fondo)}</span></div>
        <div class="kv"><span>Degradados</span><span>${esc(degradados)}</span></div>
      </div>

      ${r.para_cliente ? `
        <div class="ds-sec">
          <h4>Texto sugerido para el cliente</h4>
          <div class="ds-msg" id="ds-msg">${esc(r.para_cliente)}</div>
          <button class="pill soft block" type="button" data-act="dsCopiar">Copiar mensaje</button>
        </div>` : ""}

      <button class="linkbtn" type="button" data-act="dsLimpiar" style="justify-self:center">Revisar otro diseño</button>
    </div>`;
}

async function revisar() {
  if (!D.archivo || D.enviando) return;
  D.enviando = true;
  D.error = "";
  D.resultado = null;
  renderDiseno(H);

  const fd = new FormData();
  fd.append("archivo", D.archivo, D.archivo.name);
  if (D.tecnica) fd.append("tecnica", D.tecnica);
  if (D.producto) fd.append("producto", D.producto);

  try {
    const r = await fetch("/api/revisar-diseno", { method: "POST", credentials: "same-origin", body: fd });
    let data = null;
    try { data = await r.json(); } catch {}
    const requestId = (data && data.requestId) || r.headers.get("x-request-id") || "";
    if (!r.ok) {
      const msg = (data && data.error) || "Error " + r.status;
      logError({ tipo: "api", ruta: "revisar-diseno", status: r.status, mensaje: msg, ...(requestId ? { requestId } : {}) });
      if (r.status === 401 || (r.status === 403 && data && data.auth)) throw new AuthError(msg);
      throw new Error(r.status >= 500 && requestId ? `${msg} (ref ${requestId.slice(0, 6)})` : msg);
    }
    D.resultado = data;
  } catch (e) {
    if (e instanceof AuthError) {
      D.enviando = false;
      H.toast(e.message || "Sesión vencida");
      H.go("/cotizaciones");
      return;
    }
    D.error = e.message || "No se pudo revisar el diseño.";
  } finally {
    D.enviando = false;
    renderDiseno(H);
    if (D.resultado) document.getElementById("ds-res")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function copiarMensaje() {
  const txt = D.resultado && D.resultado.para_cliente;
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    H.toast("Mensaje copiado");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    H.toast("Mensaje copiado");
  }
}

function limpiar() {
  limpiarPreview();
  D.archivo = null;
  D.error = "";
  D.resultado = null;
  renderDiseno(H);
}

export const ACT_DISENO = {
  dsRevisar: () => revisar(),
  dsCopiar: () => copiarMensaje(),
  dsLimpiar: () => limpiar()
};
