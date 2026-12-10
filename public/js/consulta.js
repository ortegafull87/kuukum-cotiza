// Consultar proveedor (Fase 3 del Stock Synchronizer): pantalla interna, aparte del buscador de cotizar.
// Aquí se ven COSTOS del proveedor (no precios de venta). Todo pasa por el servidor de Cotiza (/api/consulta/*):
// la llave de la Platform y el token del sincronizador nunca llegan al teléfono. Sin internet no funciona (no hay
// copia local del catálogo de proveedores).
// Flujo de un modelo: se pinta al instante lo guardado (Platform); si el stock tiene más de 2 h o no hay ficha,
// se pide al sincronizador en segundo plano ("Actualizando…") sin bloquear. Si falla, queda el dato anterior con su fecha.
import { api } from "./store.js?v=0.4.33";
import { maybeTour } from "./novedades.js?v=0.4.33";
import { renderImportar, importarCardHtml, ACT_IMPORTAR, ocupadoImportar, importacionDe, TERMINADA } from "./importar.js?v=0.4.33";
// El cruce con Odoo de esta pantalla se guarda un rato; si el modelo se acaba de importar, no se dice "todavía no está".
const yaImportado = (p, m) => { const o = importacionDe(p, m); return !!(o && o.vista && TERMINADA.includes(o.vista.estado)); };

let H = null;   // { $app, esc, money, toast, I, go }
const C = { q: "", res: null, buscando: false, error: "", modelos: new Map(), refrescando: new Set(), errores: new Map(), color: new Map(), tecnica: null };
const llave = (p, m) => p + "|" + m;

const ESTADO = { IN_STOCK: "Disponible", INCOMING: "En tránsito", OUT_OF_STOCK: "Agotado", DISCONTINUED: "Descontinuado", UNKNOWN: "Sin dato" };
const CLASE = { IN_STOCK: "ok", INCOMING: "warn", OUT_OF_STOCK: "err", DISCONTINUED: "err", UNKNOWN: "neutral" };
const PROV = { "promo-opcion": "Promo Opción", "doble-vela": "Doble Vela", innovation: "Innovation", stocksur: "Stocksur", "for-promotional": "For Promotional", "usb-technology": "USB Technology" };
const provNombre = (p) => PROV[p] || p;
const clave = (s) => String(s ?? "").replace(/\s+/g, "").toUpperCase();
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
const num = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("es-MX"));

export function hace(seg) {
  if (seg === null || seg === undefined) return "nunca revisado";
  if (seg < 90) return "hace un momento";
  if (seg < 3600) return `hace ${Math.round(seg / 60)} min`;
  if (seg < 48 * 3600) return `hace ${Math.round(seg / 3600)} h`;
  return `hace ${Math.round(seg / 86400)} días`;
}
const fechaCorta = (iso) => { if (!iso) return ""; const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };

// Variante de la ficha (color, hex, foto) que corresponde a un color de la Platform.
export function varianteFicha(ficha, c) {
  if (!ficha || !ficha.variantes) return null;
  const vs = ficha.variantes;
  const cod = (/-(\w+)$/.exec(c.sku) || [])[1];
  return vs.find((v) => clave(v.sku) === clave(c.sku))
    || (cod && vs.find((v) => v.codigoColor && v.codigoColor === cod))
    || (c.color && vs.find((v) => norm(v.color) === norm(c.color))) || null;
}
function fotoDe(ficha, c) {
  if (!ficha || !ficha.fotos || !ficha.fotos.length) return null;
  const v = varianteFicha(ficha, c);
  const propia = v && ficha.fotos.find((f) => f.variante && (clave(f.variante) === clave(v.sku) || clave(f.variante) === clave(c.sku)));
  return (propia || ficha.fotos[0]).url;
}

// Nombre del color: el de la ficha del proveedor si lo trae (Promo Opción publica "ANF 065 A" como variante).
export function nombreColor(ficha, c) {
  const v = varianteFicha(ficha, c);
  return (v && v.color) || c.color || c.sku;
}

// Costo real = pieza sin IVA + técnica (costo en Odoo, sin IVA). Igual que lib/consulta.js costoReal.
export function costoReal(costo, costoTecnica) {
  if (!costo || costo.sinIva === null || !(Number(costoTecnica) > 0)) return null;
  const sin = Math.round((costo.sinIva + Number(costoTecnica)) * 100) / 100;
  return { sinIva: sin, conIva: Math.round(sin * 116) / 100 };
}

export function renderConsulta(helpers, ruta) {
  H = helpers;
  const partes = ruta.split("?")[0].split("/").slice(2).map(decodeURIComponent);   // "/consulta/<p>/<m>[/importar]"
  if (partes.length >= 3 && partes[2] === "importar") return renderImportar(helpers, partes[0], partes[1], C.tecnica);
  if (partes.length >= 2 && partes[0] && partes[1]) return renderModelo(partes[0], partes[1], new URLSearchParams(ruta.split("?")[1] || "").get("sku"));
  return renderBusqueda();
}

// ---------- Búsqueda ----------
function renderBusqueda() {
  const { $app, esc, I } = H;
  $app.innerHTML = `
    <div class="screen">
      <header class="topbar"><button class="icon-btn" data-act="nav" data-to="/ajustes" aria-label="Volver a Ajustes">${I.back}</button><h1>Consultar proveedor</h1></header>
      <main class="content">
        <div class="notice info small">Aquí ves el <b>costo del proveedor</b> y sus existencias, no el precio de venta.</div>
        <form id="cs-form" class="cs-buscar" autocomplete="off">
          <input id="cs-q" type="search" enterkeyhint="search" placeholder="SKU, nombre o categoría" value="${esc(C.q)}" aria-label="Buscar en proveedores">
          <button class="pill" type="submit" id="cs-go">${I.search.replace("<svg", '<svg width="20" height="20"')}<span class="sr">Buscar</span></button>
        </form>
        <div id="cs-res">${resultadosHtml()}</div>
      </main>
    </div>`;
  document.getElementById("cs-form").addEventListener("submit", (e) => { e.preventDefault(); buscar(document.getElementById("cs-q").value); });
  if (!C.q) setTimeout(() => document.getElementById("cs-q")?.focus(), 50);
}

function resultadosHtml() {
  const { esc, money } = H;
  if (!navigator.onLine) return `<div class="notice">Requiere conexión: la consulta de proveedores no funciona sin internet.</div>`;
  if (C.buscando) return `<div class="muted cs-cargando"><span class="spinner" aria-hidden="true"></span> Buscando…</div>`;
  if (C.error) return `<div class="notice">${esc(C.error)}</div>`;
  if (!C.res) return `<div class="muted small">Pega el SKU que te llegó (por ejemplo <span class="num">GL5010-07</span> o <span class="num">ANF 065 A</span>), el nombre o la categoría.</div>`;
  if (!C.res.length) return `<div class="muted">No hay productos de proveedor con «${esc(C.q)}».</div>`;
  return `<div class="cs-lista">${C.res.map((m) => `
    <button class="card cs-item" data-act="csAbrir" data-p="${esc(m.provider)}" data-m="${esc(m.modelo)}" data-sku="${esc(m.exacto && m.skus.find((s) => clave(s) === clave(C.q)) || "")}">
      <span class="cs-nombre">${esc(m.nombre)}</span>
      <span class="muted small">${esc(provNombre(m.provider))} · <span class="num">${esc(m.modelo)}</span> · ${m.colores} ${m.colores === 1 ? "color" : "colores"}${m.categoria ? " · " + esc(m.categoria) : ""}</span>
      ${m.costoMin !== null ? `<span class="small">Costo desde <b class="num">${money(m.costoMin)}</b></span>` : ""}
    </button>`).join("")}</div>`;
}

async function buscar(q) {
  q = String(q || "").trim();
  if (q.length < 2) return H.toast("Escribe al menos 2 letras");
  if (!navigator.onLine) { C.q = q; return pintarRes(); }
  document.getElementById("cs-q")?.blur();
  C.q = q; C.buscando = true; C.error = ""; pintarRes();
  try { C.res = (await api("consulta/buscar?q=" + encodeURIComponent(q))).modelos; }
  catch (e) { C.res = null; C.error = e.message || "No se pudo buscar"; }
  finally { C.buscando = false; pintarRes(); }
}
const pintarRes = () => { const el = document.getElementById("cs-res"); if (el) el.innerHTML = resultadosHtml(); };

// ---------- Modelo ----------
function renderModelo(provider, modelo, sku) {
  const k = llave(provider, modelo);
  if (sku) C.color.set(k, sku);
  pintarModelo(provider, modelo);
  if (!navigator.onLine) return;
  // Siempre se relee lo guardado (rápido); el refresco del proveedor va aparte.
  api(`consulta/modelo?provider=${encodeURIComponent(provider)}&modelo=${encodeURIComponent(modelo)}`)
    .then((d) => { C.modelos.set(k, { ...(C.modelos.get(k) || {}), ...d, ficha: d.ficha || (C.modelos.get(k) || {}).ficha || null }); C.errores.delete(k); pintarModelo(provider, modelo); if (d.refrescar) refrescar(provider, modelo); })
    .catch((e) => { C.errores.set(k, e.message || "No se pudo cargar"); pintarModelo(provider, modelo); });
}

async function refrescar(provider, modelo, intento = 0) {
  const k = llave(provider, modelo), d = C.modelos.get(k);
  if (!d || C.refrescando.has(k) || !navigator.onLine) return;
  C.refrescando.add(k); d.avisoRefresco = ""; pintarEstado(provider, modelo);
  try {
    const r = await api("consulta/refrescar", { method: "POST", body: { provider, modelo, skus: d.colores.map((c) => c.sku) } });
    if (r.ocupado && intento < 1) { C.refrescando.delete(k); setTimeout(() => refrescar(provider, modelo, 1), 4000); return; }
    if (r.ficha && r.ficha.encontrado) d.ficha = r.ficha;
    for (const c of d.colores) {
      if (r.stock && r.stock[c.sku]) c.stock = r.stock[c.sku];
      c.motivo = r.motivos ? r.motivos[c.sku] || null : null;
    }
    d.refrescar = false;
    d.avisoRefresco = r.aviso || (r.estado === "parcial" ? "Algunos colores no se pudieron leer del proveedor; se muestra el último dato." : "");
  } catch (e) {
    d.avisoRefresco = (e.message || "No se pudo actualizar") + ". Se muestra el último dato guardado.";
  } finally {
    C.refrescando.delete(k);
    if (location.hash.startsWith(`#/consulta/${encodeURIComponent(provider)}/`)) pintarModelo(provider, modelo);
  }
}

function pintarEstado(provider, modelo) {
  const el = document.getElementById("cs-estado"); if (!el) return;
  el.outerHTML = estadoHtml(provider, modelo);
}
function estadoHtml(provider, modelo) {
  const { esc } = H;
  const k = llave(provider, modelo), d = C.modelos.get(k);
  if (!d) return `<div id="cs-estado" class="cs-estado muted small"></div>`;
  if (C.refrescando.has(k)) return `<div id="cs-estado" class="cs-estado small"><span class="spinner" aria-hidden="true"></span> Actualizando existencias con el proveedor…</div>`;
  const viejo = Math.max(...d.colores.map((c) => (c.stock.segundos === null ? Infinity : c.stock.segundos)));
  const txt = !d.conConector ? "Este proveedor todavía no se actualiza en línea: dato guardado."
    : viejo === Infinity ? "Existencias sin revisar." : `Existencias revisadas ${hace(viejo)}.`;
  return `<div id="cs-estado" class="cs-estado small ${d.avisoRefresco ? "warn" : "muted"}">${esc(d.avisoRefresco || txt)}
    ${d.conConector && navigator.onLine ? `<button class="linkbtn" data-act="csRefrescar" data-p="${esc(provider)}" data-m="${esc(modelo)}">Actualizar</button>` : ""}</div>`;
}

function pintarModelo(provider, modelo) {
  const { $app, esc, money, I } = H;
  const k = llave(provider, modelo), d = C.modelos.get(k), err = C.errores.get(k);
  const y = window.scrollY;
  const top = `<header class="topbar"><button class="icon-btn" data-act="nav" data-to="/consulta" aria-label="Volver a la búsqueda">${I.back}</button><h1 class="num">${esc(modelo)}</h1></header>`;
  if (!d) {
    $app.innerHTML = `<div class="screen">${top}<main class="content">${!navigator.onLine ? `<div class="notice">Requiere conexión.</div>`
      : err ? `<div class="notice">${esc(err)}</div>` : `<div class="muted cs-cargando"><span class="spinner" aria-hidden="true"></span> Cargando…</div>`}</main></div>`;
    return;
  }
  const sel = d.colores.find((c) => clave(c.sku) === clave(C.color.get(k))) || d.colores[0];
  const ficha = d.ficha && d.ficha.encontrado ? d.ficha : null;
  const foto = fotoDe(ficha, sel);
  const desc = (ficha && ficha.descripcion) || sel.descripcion;
  const st = sel.stock;
  const tec = d.tecnicas.find((t) => t.id === C.tecnica) || null;
  const real = tec ? costoReal(sel.costo, tec.costo) : null;
  const costo = sel.costo;
  const specs = ficha && ficha.especificaciones ? Object.entries({ material: "Material", medidas: "Medidas", areaImpresion: "Área de impresión", tecnica: "Técnica sugerida", capacidad: "Capacidad", piezasPorCaja: "Piezas por caja" })
    .filter(([key]) => ficha.especificaciones[key]).map(([key, l]) => `<div class="kv small"><span class="muted">${l}</span><span>${esc(ficha.especificaciones[key])}</span></div>`).join("") : "";

  $app.innerHTML = `
    <div class="screen">${top}
      <main class="content">
        ${estadoHtml(provider, modelo)}
        <div class="card cs-ficha">
          ${!foto && !d.conConector ? "" : `<div class="cs-foto">${foto ? `<img src="${esc(foto)}" alt="${esc(sel.nombre)}" referrerpolicy="no-referrer" loading="lazy">`
            : `<span class="muted small">${C.refrescando.has(k) ? "Cargando foto del proveedor…" : "Sin foto del proveedor"}</span>`}</div>`}
          <div class="cs-nombre">${esc((ficha && ficha.nombre) || sel.nombre)}</div>
          <div class="kv small"><span class="muted">SKU proveedor</span><span class="num">${esc(sel.sku)}</span></div>
          <div class="kv small"><span class="muted">Proveedor</span><span>${esc(provNombre(provider))}</span></div>
          ${nombreColor(ficha, sel) !== sel.sku ? `<div class="kv small"><span class="muted">Color</span><span>${esc(nombreColor(ficha, sel))}</span></div>` : ""}
          ${sel.categoria ? `<div class="kv small"><span class="muted">Categoría</span><span>${esc(sel.categoria)}</span></div>` : ""}
          <div id="cs-odoo" class="cs-odoo small">${sel.odoo
            ? `Ya en Odoo como <b class="num">${esc(sel.odoo.kp || sel.odoo.nombre || "sin SKU")}</b> <a class="linkbtn" href="${esc(sel.odoo.url)}" target="_blank" rel="noopener">Abrir</a>`
            : yaImportado(provider, modelo) ? `<span class="muted">Ya importado a Odoo (abajo).</span>`
            : d.avisoOdoo ? `<span class="muted">${esc(d.avisoOdoo)}</span>` : `<span class="muted">Todavía no está en Odoo.</span>`}</div>
          ${desc ? `<details class="cs-desc"><summary class="small">Descripción</summary><div class="small">${esc(desc)}</div>${specs}</details>` : specs ? `<details class="cs-desc"><summary class="small">Especificaciones</summary>${specs}</details>` : ""}
        </div>

        ${importarCardHtml(provider, modelo, d, sel, H)}

        <div class="card" id="cs-costo"><h3>Costo del proveedor</h3>
          ${!costo ? `<div class="muted small">Sin costo publicado.</div>`
            : costo.ivaIncluido === null ? `<div class="kv big"><span>Costo</span><span class="num">${money(costo.tal)}</span></div><div class="notice small">El proveedor no indica si este costo trae IVA.</div>`
            : `<div class="kv big"><span>Con IVA</span><span class="num">${money(costo.conIva)}</span></div><div class="kv small"><span class="muted">Sin IVA</span><span class="num">${money(costo.sinIva)}</span></div>`}
          ${costo && (costo.tipo || costo.vigencia) ? `<div class="muted small">${costo.tipo && costo.tipo !== "NORMAL" ? esc(costo.tipo) + " · " : ""}${costo.vigencia ? "Lista del " + fechaCorta(costo.vigencia) : ""}</div>` : ""}
        </div>

        <div class="card" id="cs-stock"><h3>Existencias</h3>
          <div class="kv"><span class="cs-badge ${CLASE[st.status] || "neutral"}">${ESTADO[st.status] || "Sin dato"}</span><span class="num big">${st.quantity === null ? "—" : num(st.quantity) + " pzas"}</span></div>
          ${st.incoming ? `<div class="kv small"><span class="muted">Por llegar</span><span class="num">${num(st.incoming)} pzas${st.llegada ? " · " + fechaCorta(st.llegada) : ""}</span></div>` : st.llegada ? `<div class="kv small"><span class="muted">Llegada aprox.</span><span class="num">${fechaCorta(st.llegada)}</span></div>` : ""}
          <div class="muted small">${st.segundos === null ? "Nunca revisado" : "Revisado " + hace(st.segundos)}${sel.motivo ? ` · no se pudo leer ahora (${esc(String(sel.motivo).replace(/_/g, " "))})` : ""}</div>
        </div>

        <div class="card" id="cs-real"><h3>Costo real</h3>
          <div class="muted small">Pieza sin IVA + técnica (costo de Odoo).</div>
          ${d.tecnicas.length ? `<label class="field">Técnica<select id="cs-tecnica"><option value="">Elige la técnica…</option>${d.tecnicas.map((t) => `<option value="${t.id}" ${t.id === C.tecnica ? "selected" : ""}>${esc(t.nombre)}${t.costo > 0 ? "" : " (sin costo)"}</option>`).join("")}</select></label>`
            : `<div class="muted small">${d.avisoOdoo ? "No se pudieron leer las técnicas de Odoo." : "No hay técnicas «Personalización · …» en Odoo."}</div>`}
          ${!tec ? "" : !(tec.costo > 0) ? `<div class="notice small">Esta técnica no tiene costo en Odoo; captúralo en el servicio para calcular el costo real.</div>`
            : !real ? `<div class="notice small">Falta el costo sin IVA de la pieza.</div>`
            : `<div class="kv small"><span class="muted">Pieza sin IVA</span><span class="num">${money(costo.sinIva)}</span></div>
               <div class="kv small"><span class="muted">${esc(tec.nombre)}</span><span class="num">${money(tec.costo)}</span></div>
               <div class="kv"><span>Costo real sin IVA</span><span class="num">${money(real.sinIva)}</span></div>
               <div class="kv big"><span>Con IVA</span><span class="num">${money(real.conIva)}</span></div>`}
        </div>

        ${d.colores.length > 1 ? `<div class="card" id="cs-colores"><h3>${d.colores.length} colores</h3>
          <div class="cs-colores">${d.colores.map((c) => {
            const v = varianteFicha(ficha, c);
            return `<button class="cs-color ${c === sel ? "on" : ""}" data-act="csColor" data-p="${esc(provider)}" data-m="${esc(modelo)}" data-sku="${esc(c.sku)}">
              <span class="cs-swatch" style="${v && /^#?[0-9a-f]{3,8}$/i.test(v.hex || "") ? "background:" + (v.hex.startsWith("#") ? v.hex : "#" + v.hex) : ""}"></span>
              <span class="cs-cnom">${esc(nombreColor(ficha, c))}<span class="muted small num">${esc(c.sku)}</span></span>
              <span class="cs-cst ${CLASE[c.stock.status] || "neutral"} small">${c.stock.quantity ? num(c.stock.quantity) : ESTADO[c.stock.status] || "Sin dato"}</span>
            </button>`;
          }).join("")}</div></div>` : ""}
      </main>
    </div>`;
  // Sin onerror en línea (la CSP lo bloquea): si la foto del proveedor no carga, queda "Sin foto del proveedor".
  document.querySelector(".cs-foto img")?.addEventListener("error", (e) => { e.target.parentNode.classList.add("vacia"); e.target.remove(); });
  document.getElementById("cs-tecnica")?.addEventListener("change", (e) => { C.tecnica = Number(e.target.value) || null; pintarModelo(provider, modelo); });
  window.scrollTo(0, y);
  maybeTour(() => C.refrescando.size > 0);
}

// Para app.js: no arrancar un recorrido mientras se actualiza (la pantalla se vuelve a dibujar al terminar).
export const consultaOcupada = () => C.refrescando.size > 0 || C.buscando || ocupadoImportar();
// Para importar.js: repinta la tarjeta de importación si ese modelo está en pantalla.
export function repintarModelo(provider, modelo) {
  if (location.hash === `#/consulta/${encodeURIComponent(provider)}/${encodeURIComponent(modelo)}` || location.hash.startsWith(`#/consulta/${encodeURIComponent(provider)}/${encodeURIComponent(modelo)}?`)) pintarModelo(provider, modelo);
}

export const ACT_CONSULTA = {
  csAbrir: (el) => H.go(`/consulta/${encodeURIComponent(el.dataset.p)}/${encodeURIComponent(el.dataset.m)}${el.dataset.sku ? "?sku=" + encodeURIComponent(el.dataset.sku) : ""}`),
  csColor: (el) => { C.color.set(llave(el.dataset.p, el.dataset.m), el.dataset.sku); pintarModelo(el.dataset.p, el.dataset.m); },
  csRefrescar: (el) => refrescar(el.dataset.p, el.dataset.m),
  ...ACT_IMPORTAR
};
