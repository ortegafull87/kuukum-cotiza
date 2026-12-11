// Importar a Odoo desde la consulta de proveedor (Fase 4 del Stock Synchronizer).
// 1) Revisión: cada color del proveedor con el color de Odoo propuesto (con letra de SKU), categoría y técnicas.
//    Lo que no se puede importar (sin precio, color sin letra…) se ve y se decide aquí. Nada se escribe todavía.
// 2) Importación con folio: el teléfono pregunta el avance cada 3 s y cada pregunta corre un paso en el sincronizador.
//    Si ella cierra la app, la sonda del sincronizador la termina sola; al volver se retoma el seguimiento.
// 3) "Agregar a cotización": la línea entra como "importando, precio pendiente" y se completa sola con el precio de
//    la lista de Odoo cuando termina (lo hace app.js con completarPendientes).
import { api, ls } from "./store.js?v=0.4.35";
import { maybeTour } from "./novedades.js?v=0.4.35";

let H = null;                                      // helpers de pantalla { $app, esc, money, toast, I, go }
let APP = { completar: async () => {}, alCambiar: () => {}, agregar: () => {} };   // ganchos de app.js
const R = { revision: new Map(), error: new Map(), form: new Map(), enviando: false };
const llave = (p, m) => p + "|" + m;
const clave = (s) => String(s ?? "").replace(/\s+/g, "").toUpperCase();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const MOTIVO = { sin_precio: "sin precio en la lista del proveedor", iva_desconocido: "su costo no dice si trae IVA", no_existe: "ese color no existe en Odoo",
  sin_letra: "ese color de Odoo no tiene letra de SKU", repetido: "otro color ya quedó con ese color de Odoo", ya_en_producto: "ese color ya existe en este producto", excluido: "lo dejaste fuera" };
export const TERMINADA = ["lista", "lista_sin_fotos"];
const HEX = /^#[0-9a-f]{6}$/i;
const NUEVO = "nuevo";   // valor del selector de color: crear el color en Odoo
const normal = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

// ---------- Importaciones guardadas en el teléfono ----------
const activas = () => ls.get("importaciones", {});
function guardar(folio, o) {
  const a = activas();
  a[folio] = { ...(a[folio] || {}), ...o, at: Date.now() };
  for (const [f, x] of Object.entries(a)) if (x.at < Date.now() - 14 * 864e5) delete a[f];   // 2 semanas
  ls.set("importaciones", a);
}
export const importacion = (folio) => activas()[folio] || null;
export function importacionDe(provider, modelo) {
  return Object.entries(activas()).map(([folio, o]) => ({ folio, ...o }))
    .filter((o) => o.provider === provider && clave(o.modelo) === clave(modelo))
    .sort((a, b) => b.at - a.at)[0] || null;
}

const siguiendo = new Set();
export async function seguir(folio) {
  if (siguiendo.has(folio)) return;
  siguiendo.add(folio);
  try {
    let fallas = 0;
    for (;;) {
      const o = importacion(folio);
      if (!o || (o.vista && o.vista.estado !== "en_curso")) break;
      if (!navigator.onLine) { await esperar(5000); continue; }
      try {
        const v = await api(`consulta/importar/${encodeURIComponent(folio)}`, { method: "POST" });
        guardar(folio, { vista: v, avisoRed: "" }); fallas = 0;
        APP.alCambiar(folio);
        if (v.estado !== "en_curso") { await APP.completar(folio, v); break; }
      } catch (e) {
        if (++fallas >= 3) { guardar(folio, { avisoRed: e.message || "Sin conexión con el sincronizador" }); APP.alCambiar(folio); await esperar(20000); }
      }
      await esperar(3000);
    }
  } finally { siguiendo.delete(folio); }
}
// app.js la llama al arrancar: retoma el seguimiento y completa líneas de importaciones que terminaron con la app cerrada.
export function iniciarImportaciones(ganchos) {
  APP = { ...APP, ...ganchos };
  for (const [f, o] of Object.entries(activas())) {
    if (!o.vista || o.vista.estado === "en_curso") seguir(f);
    else APP.completar(f, o.vista);
  }
}

// ---------- Tarjeta en la pantalla del modelo ----------
export function importarCardHtml(provider, modelo, d, sel, helpers) {
  if (helpers) H = helpers;
  const { esc } = H;
  const imp = importacionDe(provider, modelo);
  const v = imp && imp.vista;
  const coloresModelo = (d && d.colores) || [];
  const yaAlguno = coloresModelo.some((c) => c.odoo);
  const faltan = coloresModelo.filter((c) => !c.odoo);
  if (!imp || (!v && !imp.folio)) {
    if (!d.conConector) return "";
    if (yaAlguno) {
      if (!faltan.length) return "";
      const kp = (coloresModelo.find((c) => c.odoo && c.odoo.kp)?.odoo.kp || "").slice(0, 5);
      return `<div class="card" id="im-card"><h3>Agregar colores a Odoo</h3>
        <div class="muted small">Este modelo ya está en Odoo${kp ? ` (<span class="num">${esc(kp)}</span>)` : ""}, pero faltan ${faltan.length} ${faltan.length === 1 ? "color" : "colores"} del proveedor. Se agregan sin cambiar nombre, descripciones ni precios.</div>
        <button class="pill block" data-act="imAbrir" data-p="${esc(provider)}" data-m="${esc(modelo)}" id="im-abrir" ${navigator.onLine ? "" : "disabled"}>Agregar colores faltantes</button></div>`;
    }
    if (sel.odoo) return "";
    return `<div class="card" id="im-card"><h3>Importar a Odoo</h3>
      <div class="muted small">Crea el modelo con todos sus colores, costo, existencias, fotos y precio por defecto. Entra «En revisión»: no sale a la tienda hasta que tú lo decidas.</div>
      <button class="pill block" data-act="imAbrir" data-p="${esc(provider)}" data-m="${esc(modelo)}" id="im-abrir" ${navigator.onLine ? "" : "disabled"}>Revisar e importar</button></div>`;
  }
  const esAgregar = (v && v.modo === "agregar_colores") || imp.modo === "agregar_colores";
  const incluido = (imp.skus || []).some((s) => clave(s) === clave(sel.sku));
  // Terminada: "Cotizar <color>" es el botón principal. Importando: se agrega con precio pendiente. En los dos casos
  // lleva a la cotización en curso, para que se vea dónde quedó la línea.
  const nomColor = esc(imp.colores && imp.colores[sel.sku] || "este color");
  const lista = v && TERMINADA.includes(v.estado);
  const agregar = incluido ? `<button class="pill ${lista ? "" : "soft "}block" data-act="imAgregar" data-f="${esc(imp.folio)}" data-sku="${esc(sel.sku)}" id="im-agregar">${lista ? `Cotizar ${nomColor}` : `Agregar ${nomColor} a cotización (precio pendiente)`}</button>`
    : `<div class="muted small">Este color no va en ${esAgregar ? "esta solicitud" : "la importación"}.</div>`;
  if (!v || v.estado === "en_curso") {
    const av = v ? v.avance : 0;
    return `<div class="card" id="im-card"><h3>${esAgregar ? "Agregando colores en Odoo" : "Importando a Odoo"}</h3>
      <div class="kv small"><span>${esc(v ? v.pasoNombre : "Empezando")}</span><span class="num">${av}%</span></div>
      <div class="im-barra"><i style="width:${Math.max(4, av)}%"></i></div>
      <div class="muted small">Folio <span class="num">${esc(imp.folio)}</span> · puedes salir: sigue sola.${v && v.error ? ` Reintentando: ${esc(v.error)}` : ""}${imp.avisoRed ? ` ${esc(imp.avisoRed)}` : ""}</div>
      ${agregar}</div>`;
  }
  if (v.estado === "error") {
    return `<div class="card" id="im-card"><h3>${esAgregar ? "No se pudieron agregar colores" : "No se pudo importar"}</h3><div class="notice small">${esc(v.error || "Error")}</div>
      <div class="muted small">Folio <span class="num">${esc(imp.folio)}</span>. No quedó nada a medias en Odoo que estorbe.</div>
      <button class="pill soft block" data-act="imAbrir" data-p="${esc(provider)}" data-m="${esc(modelo)}">Revisar de nuevo</button></div>`;
  }
  const fuera = (v.excluidos || []).map((x) => `${esc(x.color)} (${esc(MOTIVO[x.motivo] || x.motivo)})`).join(", ");
  const aunFaltan = faltan.filter((c) => !(imp.skus || []).some((s) => clave(s) === clave(c.sku))).length;
  return `<div class="card" id="im-card"><h3>${esAgregar ? "Colores agregados en Odoo" : "Importado a Odoo"}</h3>
    <div class="kv"><span>SKU</span><span class="num"><b>${esc(v.kp || "")}</b> ${v.odooUrl ? `<a class="linkbtn" href="${esc(v.odooUrl)}" target="_blank" rel="noopener">Abrir en Odoo</a>` : ""}</span></div>
    ${/^https:\/\//.test(v.urlProveedor || "") ? `<div class="kv small"><span class="muted">Proveedor</span><a class="linkbtn" id="im-proveedor" href="${esc(v.urlProveedor)}" target="_blank" rel="noopener">Ver en el proveedor</a></div>` : ""}
    ${(v.variantes || []).length ? `<div class="muted small">${v.variantes.map((x) => `<span class="num">${esc(x.kp)}</span> ${esc(x.color)}`).join(" · ")}</div>` : ""}
    ${(v.coloresCreados || []).length ? `<div class="small">Colores nuevos en Odoo: ${v.coloresCreados.map(esc).join(", ")}.</div>` : ""}
    ${fuera ? `<div class="small">No se ${esAgregar ? "agregaron" : "importaron"}: ${fuera}.</div>` : ""}
    ${v.estado === "lista_sin_fotos" ? `<div class="notice small">Las fotos se suben solas cuando la Mac vuelva a estar en línea.</div>` : ""}
    ${(v.fotosFallidas || []).length ? `<div class="muted small">${v.fotosFallidas.length} foto(s) del proveedor no se pudieron bajar (quedan en Avisos del sincronizador).</div>` : ""}
    <div class="muted small">${esAgregar ? "Se agregaron al producto sin tocar su nombre ni precios. En unos minutos suben sus fotos a la tienda." : "Entró «En revisión»: retoca nombre y descripción en Odoo y prende «Pendiente de subir» cuando quieras que salga a la tienda."}</div>
    ${agregar}
    ${aunFaltan && d.conConector ? `<button class="pill soft block" data-act="imAbrir" data-p="${esc(provider)}" data-m="${esc(modelo)}" ${navigator.onLine ? "" : "disabled"}>Agregar más colores faltantes (${aunFaltan})</button>` : ""}</div>`;
}

// ---------- Revisión antes de importar ----------
export function renderImportar(helpers, provider, modelo, tecnicaInicial) {
  H = helpers;
  const k = llave(provider, modelo);
  if (!R.revision.has(k) && !R.error.has(k)) cargarRevision(provider, modelo, tecnicaInicial);
  pintar(provider, modelo);
}

async function cargarRevision(provider, modelo, tecnicaInicial) {
  const k = llave(provider, modelo);
  R.error.delete(k);
  try {
    const p = await api("consulta/importar/revisar", { method: "POST", body: { provider, modelo } });
    R.revision.set(k, p);
    R.form.set(k, formInicial(p, tecnicaInicial));
  } catch (e) { R.error.set(k, e.message || "No se pudo revisar"); }
  if (location.hash.includes("/importar")) pintar(provider, modelo);
}

export function formInicial(p, tecnicaInicial) {
  const tec = p.tecnicas.find((t) => t.id === tecnicaInicial && t.costo > 0);
  const colores = {}, alias = {}, nuevos = {};
  for (const c of p.colores) {
    colores[c.sku] = c.importable && c.sugerido && c.sugerido.letra && !c.motivo ? c.sugerido.id : 0;
    // Color que no existe en Odoo: propuesta para crearlo (solo se usa si ella elige «Crear … en Odoo»).
    if (c.nuevo) nuevos[c.sku] = { nombre: c.nuevo.nombre, letra: c.nuevo.letra, hex: HEX.test(c.nuevo.hex || c.hex || "") ? (c.nuevo.hex || c.hex).toLowerCase() : "#999999" };
  }
  return { nombre: p.nombreSugerido, categoriaId: p.categoriaSugerida ? p.categoriaSugerida.id : 0, tecnicas: tec ? [tec.id] : [], colores, alias, aliasCat: true, nuevos };
}

// Decisiones para el sincronizador (+ problemas que impiden importar). Función pura: se prueba sola.
export function decisiones(p, f) {
  const agregar = p.modo === "agregar_colores" && Boolean(p.existente);
  const problemas = [];
  const elegidos = p.colores.filter((c) => c.importable && f.colores[c.sku]);
  if (!elegidos.length) problemas.push("Elige al menos un color.");
  const yaIds = new Set(agregar ? (p.existente.colorIdsYa || []) : []);
  const skusOdooYa = new Set(agregar ? (p.existente.skusOdooYa || []).map((s) => String(s).toUpperCase()) : []);
  const usados = new Map();
  const nuevos = f.nuevos || {};
  for (const c of elegidos) {
    const id = f.colores[c.sku];
    if (id === NUEVO) {
      const n = nuevos[c.sku] || {}, letra = String(n.letra || "").trim().toUpperCase(), nombre = String(n.nombre || "").trim();
      if (nombre.length < 2) problemas.push(`Escribe el nombre del color nuevo para ${c.colorProveedor}.`);
      else if (p.coloresOdoo.some((o) => normal(o.nombre) === normal(nombre))) problemas.push(`«${nombre}» ya existe en Odoo: elígelo de la lista.`);
      if (!/^[A-Z0-9]{1,2}$/.test(letra)) problemas.push(`El código de ${nombre || c.colorProveedor} debe ser de 1 o 2 letras o números.`);
      else {
        const ocupado = p.coloresOdoo.find((o) => o.letra === letra);
        if (ocupado) problemas.push(`El código ${letra} ya es de ${ocupado.nombre}.`);
        else if (agregar && p.existente.kp && skusOdooYa.has(`${p.existente.kp}${letra}`.toUpperCase())) problemas.push(`El SKU ${p.existente.kp}${letra} ya existe en este producto.`);
        else if (usados.has("n:" + letra)) problemas.push(`${c.colorProveedor} y ${usados.get("n:" + letra)} quedaron con el mismo código ${letra}.`);
        usados.set("n:" + letra, c.colorProveedor);
      }
      continue;
    }
    if (yaIds.has(id)) {
      const o = p.coloresOdoo.find((x) => x.id === id);
      problemas.push(`${o ? o.nombre : c.colorProveedor} ya existe en este producto.`);
    }
    if (usados.has(id)) problemas.push(`${c.colorProveedor} y ${usados.get(id)} quedaron con el mismo color de Odoo.`);
    usados.set(id, c.colorProveedor);
  }
  if (!agregar) {
    if (!f.categoriaId) problemas.push("Elige la categoría.");
    if (!f.tecnicas.length) problemas.push("Elige al menos una técnica.");
    if (!String(f.nombre || "").trim()) problemas.push("Escribe el nombre.");
  }
  const aliasColores = elegidos.filter((c) => f.colores[c.sku] !== NUEVO && f.alias[c.sku] !== false && (!c.sugerido || c.sugerido.id !== f.colores[c.sku]))
    .map((c) => ({ colorId: f.colores[c.sku], texto: c.colorProveedor }));
  const cambioCat = !agregar && p.categoriaProveedor && (!p.categoriaSugerida || p.categoriaSugerida.id !== f.categoriaId);
  const colores = elegidos.map((c) => (f.colores[c.sku] === NUEVO
    ? { sku: c.sku, nuevo: { nombre: String(nuevos[c.sku].nombre).trim(), letra: String(nuevos[c.sku].letra).trim().toUpperCase(), hex: nuevos[c.sku].hex } }
    : { sku: c.sku, colorId: f.colores[c.sku] }));
  return {
    problemas,
    decisiones: agregar
      ? { modo: "agregar_colores", nombre: p.existente.nombre || p.nombreSugerido, colores, alias: { colores: aliasColores, categoria: null } }
      : { nombre: String(f.nombre || "").trim(), categoriaId: f.categoriaId, tecnicaIds: f.tecnicas, colores,
        alias: { colores: aliasColores, categoria: cambioCat && f.aliasCat && f.categoriaId ? { id: f.categoriaId, texto: p.categoriaProveedor } : null } },
  };
}

function pintar(provider, modelo) {
  const { $app, esc, money, I } = H;
  const k = llave(provider, modelo), p = R.revision.get(k), f = R.form.get(k), err = R.error.get(k);
  const agregar = Boolean(p && p.modo === "agregar_colores" && p.existente);
  const top = `<header class="topbar"><button class="icon-btn" data-act="nav" data-to="/consulta/${encodeURIComponent(provider)}/${encodeURIComponent(modelo)}" aria-label="Volver al modelo">${I.back}</button><h1>${agregar ? "Agregar colores" : "Importar"} <span class="num">${esc(modelo)}</span></h1></header>`;
  if (!p) {
    $app.innerHTML = `<div class="screen">${top}<main class="content">${err ? `<div class="notice">${esc(err)}</div><button class="pill soft block" data-act="imReintentar" data-p="${esc(provider)}" data-m="${esc(modelo)}">Intentar de nuevo</button>`
      : `<div class="muted cs-cargando"><span class="spinner" aria-hidden="true"></span> Revisando proveedor y Odoo… (unos 10 segundos)</div>`}</main></div>`;
    return;
  }
  const y = window.scrollY;
  if (!agregar && p.yaEnOdoo) {
    $app.innerHTML = `<div class="screen">${top}<main class="content"><div class="notice">Este modelo ya está en Odoo${p.yaEnOdoo.variante ? " como " + esc(p.yaEnOdoo.variante) : ""}. No se importa dos veces.</div></main></div>`;
    return;
  }
  if (agregar && !p.colores.length) {
    $app.innerHTML = `<div class="screen">${top}<main class="content"><div class="notice info">Todos los colores de este modelo ya están en Odoo${p.existente.kp ? ` (<span class="num">${esc(p.existente.kp)}</span>)` : ""}.</div></main></div>`;
    return;
  }
  if (agregar && !p.existente.lineaColorId) {
    $app.innerHTML = `<div class="screen">${top}<main class="content"><div class="notice">Este producto en Odoo no tiene atributo Color; agrega las variantes desde Odoo.</div></main></div>`;
    return;
  }
  const { problemas } = decisiones(p, f);
  const yaIds = new Set(agregar ? (p.existente.colorIdsYa || []) : []);
  const coloresLibres = agregar ? p.coloresOdoo.filter((o) => !yaIds.has(o.id)) : p.coloresOdoo;
  const opcionesColor = (sel, c) => `<option value="0">Dejar fuera</option>`
    + (f.nuevos && f.nuevos[c.sku] ? `<option value="${NUEVO}" ${sel === NUEVO ? "selected" : ""}>＋ Crear «${esc(f.nuevos[c.sku].nombre)}» en Odoo</option>` : "")
    + coloresLibres.map((o) => `<option value="${o.id}" ${o.id === sel ? "selected" : ""}>${esc(o.nombre)} (${esc(o.letra)})</option>`).join("");
  // Datos del color nuevo: nombre, código de SKU (1 o 2) y color. Se crea en Odoo al importar, con el nombre del proveedor como alias.
  const nuevoHtml = (c) => { const n = f.nuevos[c.sku];
    return `<div class="im-nuevo" data-nuevo="${esc(c.sku)}">
      <label class="field small">Nombre en Odoo<input data-nnom="${esc(c.sku)}" value="${esc(n.nombre)}" maxlength="40"></label>
      <label class="field small">Código SKU<input data-nlet="${esc(c.sku)}" value="${esc(n.letra)}" maxlength="2" autocapitalize="characters" class="num"></label>
      <label class="field small">Color<input type="color" data-nhex="${esc(c.sku)}" value="${esc(n.hex)}"></label>
      <div class="muted small">Se crea en Odoo al ${agregar ? "agregar" : "importar"}; la próxima vez «${esc(c.colorProveedor)}» se reconoce solo.</div></div>`; };
  const n = p.colores.filter((c) => c.importable && f.colores[c.sku]).length;
  $app.innerHTML = `
    <div class="screen">${top}
      <main class="content">
        ${agregar
          ? `<div class="notice info small">Se agregan a <b>${esc(p.existente.nombre || modelo)}</b>${p.existente.kp ? ` (<span class="num">${esc(p.existente.kp)}</span>)` : ""} sin cambiar nombre, descripciones ni precios.</div>`
          : `<div class="notice info small">Revisa antes de importar. Se crea en Odoo «En revisión»: no sale a la tienda.</div>
        <div class="card"><h3>Producto</h3>
          <label class="field">Nombre<input id="im-nombre" value="${esc(f.nombre)}" maxlength="120"></label>
          <div class="muted small">Proveedor: ${esc(p.nombreProveedor)}</div>
          <label class="field" id="im-categoria">Categoría${p.categoriaProveedor ? ` <span class="muted small">(proveedor: ${esc(p.categoriaProveedor)})</span>` : ""}
            <select id="im-cat"><option value="0">Elige…</option>${p.categorias.map((c) => `<option value="${c.id}" ${c.id === f.categoriaId ? "selected" : ""}>${esc(c.nombre)} (${esc(c.letra)})</option>`).join("")}</select></label>
          ${p.categoriaProveedor && f.categoriaId && (!p.categoriaSugerida || p.categoriaSugerida.id !== f.categoriaId) ? `<label class="toggle small"><span>Recordar «${esc(p.categoriaProveedor)}» para esta categoría</span><input type="checkbox" id="im-aliascat" ${f.aliasCat ? "checked" : ""}></label>` : ""}
          <div class="muted small">¿No está la categoría? Créala en Odoo con su letra de SKU y vuelve a revisar.</div>
        </div>
        <div class="card" id="im-tecnicas"><h3>Técnicas</h3><div class="muted small">La primera que marques es la que la tienda muestra elegida.</div>
          ${p.tecnicas.map((t) => `<label class="toggle"><span>${esc(t.nombre)}${t.costo > 0 ? ` <span class="muted small num">${money(t.costo)}</span>` : ` <span class="muted small">(falta su costo en Odoo)</span>`}</span>
            <input type="checkbox" data-tec="${t.id}" ${f.tecnicas.includes(t.id) ? "checked" : ""} ${t.costo > 0 ? "" : "disabled"}></label>`).join("")}
        </div>`}
        <div class="card" id="im-colores"><h3>${agregar ? "Colores faltantes" : "Colores"}</h3>
          ${p.colores.map((c) => `<div class="im-color ${c.importable ? "" : "off"}">
            <span class="cs-swatch" style="${/^#?[0-9a-f]{3,8}$/i.test(c.hex || "") ? "background:" + (c.hex.startsWith("#") ? c.hex : "#" + c.hex) : ""}"></span>
            <span class="im-cnom">${esc(c.colorProveedor)}<span class="muted small num"> ${esc(c.sku)}${c.costo ? " · " + money(c.costo.neto) + " sin IVA" : ""}</span>
              ${c.importable ? "" : `<span class="small warn">No se puede ${agregar ? "agregar" : "importar"}: ${esc(MOTIVO[c.motivo] || c.motivo)}</span>`}
              ${c.importable && c.motivo && !f.colores[c.sku] ? `<span class="small muted">${esc(MOTIVO[c.motivo] || c.motivo)}: elige uno o déjalo fuera</span>` : ""}</span>
            ${c.importable ? `<select data-col="${esc(c.sku)}" aria-label="Color en Odoo de ${esc(c.colorProveedor)}">${opcionesColor(f.colores[c.sku], c)}</select>` : ""}
            ${c.importable && f.colores[c.sku] === NUEVO ? nuevoHtml(c) : ""}
            ${c.importable && f.colores[c.sku] && f.colores[c.sku] !== NUEVO && (!c.sugerido || c.sugerido.id !== f.colores[c.sku]) ? `<label class="toggle small im-alias"><span>Recordar «${esc(c.colorProveedor)}» como este color</span><input type="checkbox" data-alias="${esc(c.sku)}" ${f.alias[c.sku] !== false ? "checked" : ""}></label>` : ""}
          </div>`).join("")}
        </div>
        ${problemas.length ? `<div class="notice small">${problemas.map(esc).join("<br>")}</div>` : ""}
        <button class="pill block" data-act="imEnviar" data-p="${esc(provider)}" data-m="${esc(modelo)}" id="im-enviar" ${problemas.length || R.enviando ? "disabled" : ""}>${R.enviando ? (agregar ? "Agregando…" : "Importando…") : `${agregar ? "Agregar" : "Importar"} ${n} ${n === 1 ? "color" : "colores"}`}</button>
      </main>
    </div>`;
  const re = () => pintar(provider, modelo);
  document.getElementById("im-nombre")?.addEventListener("input", (e) => { f.nombre = e.target.value; const b = document.getElementById("im-enviar"); if (b) b.disabled = !!decisiones(p, f).problemas.length; });
  document.getElementById("im-cat")?.addEventListener("change", (e) => { f.categoriaId = Number(e.target.value) || 0; re(); });
  document.getElementById("im-aliascat")?.addEventListener("change", (e) => { f.aliasCat = e.target.checked; });
  document.querySelectorAll("[data-tec]").forEach((x) => x.addEventListener("change", (e) => {
    const id = Number(e.target.dataset.tec);
    f.tecnicas = e.target.checked ? [...f.tecnicas.filter((t) => t !== id), id] : f.tecnicas.filter((t) => t !== id); re();
  }));
  document.querySelectorAll("[data-col]").forEach((x) => x.addEventListener("change", (e) => { f.colores[e.target.dataset.col] = e.target.value === NUEVO ? NUEVO : Number(e.target.value) || 0; re(); }));
  // Color nuevo: al escribir solo se revalida el botón; al salir del campo se vuelve a pintar (mensajes).
  const nuevoCampo = (attr, campo, limpiar) => document.querySelectorAll(`[${attr}]`).forEach((x) => {
    const k = x.getAttribute(attr);
    x.addEventListener("input", (e) => { f.nuevos[k][campo] = limpiar(e.target.value); if (campo === "letra") e.target.value = f.nuevos[k].letra;
      const b = document.getElementById("im-enviar"); if (b) b.disabled = !!decisiones(p, f).problemas.length; });
    x.addEventListener("change", re);
  });
  nuevoCampo("data-nnom", "nombre", (v) => v);
  nuevoCampo("data-nlet", "letra", (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 2));
  nuevoCampo("data-nhex", "hex", (v) => v.toLowerCase());
  document.querySelectorAll("[data-alias]").forEach((x) => x.addEventListener("change", (e) => { f.alias[e.target.dataset.alias] = e.target.checked; }));
  window.scrollTo(0, y);
  maybeTour();
}

async function enviar(provider, modelo) {
  const k = llave(provider, modelo), p = R.revision.get(k), f = R.form.get(k);
  const { problemas, decisiones: d } = decisiones(p, f);
  if (problemas.length || R.enviando) return;
  R.enviando = true; pintar(provider, modelo);
  try {
    const v = await api("consulta/importar", { method: "POST", body: { provider, modelo, decisiones: d } });
    const colores = Object.fromEntries(d.colores.map((c) => [c.sku, c.nuevo ? c.nuevo.nombre : (p.coloresOdoo.find((o) => o.id === c.colorId) || {}).nombre || c.sku]));
    guardar(v.folio, { vista: v, modo: d.modo || "importar", provider, modelo, nombre: d.nombre, tecnicaId: (d.tecnicaIds && d.tecnicaIds[0]) || null, skus: d.colores.map((c) => c.sku), colores });
    R.revision.delete(k); R.form.delete(k);
    H.toast(v.yaEnCurso ? "Esa importación ya estaba en curso" : (d.modo === "agregar_colores" ? `Agregando colores a ${d.nombre}… (folio ${v.folio})` : `Importando ${d.nombre}… (folio ${v.folio})`), 3000);
    seguir(v.folio);
    H.go(`/consulta/${encodeURIComponent(provider)}/${encodeURIComponent(modelo)}`);
  } catch (e) {
    H.toast(e.message || "No se pudo importar", 4000);
  } finally { R.enviando = false; if (location.hash.includes("/importar")) pintar(provider, modelo); }
}

export const ACT_IMPORTAR = {
  imAbrir: (el) => { R.revision.delete(llave(el.dataset.p, el.dataset.m)); R.error.delete(llave(el.dataset.p, el.dataset.m));
    H.go(`/consulta/${encodeURIComponent(el.dataset.p)}/${encodeURIComponent(el.dataset.m)}/importar`); },
  imReintentar: (el) => { R.error.delete(llave(el.dataset.p, el.dataset.m)); cargarRevision(el.dataset.p, el.dataset.m, null); pintar(el.dataset.p, el.dataset.m); },
  imEnviar: (el) => enviar(el.dataset.p, el.dataset.m),
  imAgregar: (el) => {
    const imp = importacion(el.dataset.f); if (!imp) return;
    APP.agregar({ folio: el.dataset.f, sku: el.dataset.sku, tecnicaId: imp.tecnicaId, nombre: `${imp.nombre} · ${(imp.colores || {})[el.dataset.sku] || el.dataset.sku}` }, imp.vista);
    location.hash = "/nueva";   // a la cotización donde quedó la línea
  },
};
export const ocupadoImportar = () => R.enviando;
export const _R = R;   // pruebas
