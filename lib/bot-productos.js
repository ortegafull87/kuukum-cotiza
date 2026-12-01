// Búsqueda de productos para Kumi: la misma búsqueda de Cotiza, pero sin costos ni proveedores.
import { filter, clave } from "../public/js/catalog.js";
import { precioTramo, r2, IVA } from "../public/js/calc.js";
import { estadoExistencia } from "./existencias.js";

// Llaves que nunca pueden salir hacia el bot (hay una prueba que recorre la respuesta buscándolas).
export const PROHIBIDAS = ["c", "prov", "costo", "standard_price", "purchase_price", "x_costo_desglose"];
export const LIMITE_BOT = 10;

// Precio unitario que paga el cliente. Con IVA si el producto lo lleva en Odoo, redondeado a centavos igual que el PDF
// (calc.js): así el precio que dice Kumi y el del PDF no difieren. La Tarea 7 usa esta misma función.
export const precioConIva = (p, iva) => (iva ? r2(Number(p) * (1 + IVA)) : r2(p));

// productos: lo que arma lib/catalogo.js. -> [{ k, sku, nombre, categoria, color, iva, min, dias, tramos, precio_para_cantidad?, existencia, colores? }]
// colores: solo si el modelo tiene más de una variante de color: [{ k, color, existencia }] (k es la clave para el resumen).
export function buscarParaBot(productos, q, cantidad, ahora = new Date(), horas = 24, limite = LIMITE_BOT) {
  return buscarEnIndice(indiceParaBot(productos), q, cantidad, ahora, horas, limite);
}

// Índice de búsqueda: sin proveedores (así el bot no encuentra nada por código o nombre de proveedor).
// Se arma una vez por catálogo, no en cada mensaje.
export function indiceParaBot(productos) {
  // Sin enrich: sus etiquetas (color, talla, técnica…) son lo caro y el bot no filtra por chips. Importa por el límite de CPU.
  return productos.map(({ prov, ...p }) => {
    const n = norm_(p.n), c = norm_(p.cat || ""), nn = " " + n.replace(/[^a-z0-9]+/g, " ");
    return { ...p, k: p.k || String(p.id), _q: n + " " + c, _n: nn, _w: nn + " " + c.replace(/[^a-z0-9]+/g, " "), _c: c, _k: [p.code, p.ant].filter(Boolean).map(clave) };
  });
}

// Cómo escribe la gente: plurales («playeras»), género («negras» → «negro») y sinónimos. Solo para el bot; la pantalla de
// Cotiza sigue con su filtro de siempre.
const RELLENO_ = new Set("de del la las el los un una unos unas y o con sin para por en mi mis su sus que quiero quisiera necesito busco cotizar tienen hay me color colores logo pieza piezas pza pzas personalizado personalizada personalizados personalizadas".split(" "));
const SINONIMOS_ = { pluma: ["boligrafo"], camiseta: ["playera"], cachucha: ["gorra"], cuaderno: ["libreta"], hombre: ["caballero"], mujer: ["dama"], nino: ["infantil"], nina: ["infantil"] };
function formas_(w) {
  const f = new Set([w]);
  if (w.length >= 5 && /s$/.test(w)) { f.add(w.slice(0, -1)); if (/[lrndjx]es$/.test(w)) f.add(w.slice(0, -2)); if (/ces$/.test(w)) f.add(w.slice(0, -3) + "z"); }
  for (const x of [...f]) { for (const y of SINONIMOS_[x] || []) f.add(y); if (x.length >= 4 && /[ao]$/.test(x)) f.add(x.slice(0, -1) + (x.endsWith("a") ? "o" : "a")); }
  return [...f];
}
const tiene_ = (texto, formas) => formas.some((f) => texto.includes(" " + f));   // al inicio de una palabra

// -> [{ p, falta: [palabras que no coinciden] }]. Todas las palabras; si ninguno las tiene todas, los que más se parecen, pero
// siempre del producto que pidió (la primera palabra): si no existe, vacío.
function encontrar_(indice, q) {
  const k = clave(q), exactos = k.length >= 3 ? indice.filter((p) => (p._k || []).includes(k)) : [];
  if (exactos.length) return exactos.map((p) => ({ p, falta: [] }));
  const todas = norm_(q).split(/[^a-z0-9]+/).filter(Boolean);
  const utiles = todas.filter((w) => !RELLENO_.has(w) && !/^\d{1,5}$/.test(w));
  const palabras = (utiles.length ? utiles : todas).map((w) => ({ w, f: formas_(w) }));
  if (!palabras.length) return filter(indice, {}, q || "").map((p) => ({ p, falta: [] }));
  const completos = indice.filter((p) => palabras.every((x) => tiene_(p._w, x.f)) || (k.length >= 3 && (p._k || []).some((c) => c.includes(k))));
  if (completos.length) return completos.map((p) => ({ p, falta: [] }));
  const parecidos = indice.filter((p) => tiene_(p._n, palabras[0].f)).map((p) => ({ p, falta: palabras.filter((x) => !tiene_(p._w, x.f)).map((x) => x.w) }));
  const min = Math.min(...parecidos.map((x) => x.falta.length));
  return parecidos.filter((x) => x.falta.length === min);
}

// El índice del catálogo que llega, guardado en memoria mientras sea el mismo catálogo (mismo «at»).
let memoIndice = null;
export function indiceDeCatalogo(cat) {
  const llave = `${cat.at || ""}|${(cat.productos || []).length}`;
  if (!memoIndice || memoIndice.llave !== llave) memoIndice = { llave, indice: indiceParaBot(cat.productos || []) };
  return memoIndice.indice;
}

export function buscarEnIndice(indice, q, cantidad, ahora = new Date(), horas = 24, limite = LIMITE_BOT) {
  const tope = Math.max(1, Math.min(LIMITE_BOT, Number(limite) || LIMITE_BOT));
  const cant = Number(cantidad) > 0 ? Number(cantidad) : null;
  const halladas = encontrar_(indice, q), faltan = new Map(halladas.map((x) => [x.p, x.falta]));
  // Relevancia: primero los que empiezan con lo buscado ("Bolígrafo …"), luego los que lo traen en el nombre, luego los de la
  // categoría. sort es estable: dentro de cada grupo queda el orden del catálogo.
  const qn = norm_(q).split(/[^a-z0-9]+/).filter(Boolean), cab = qn.filter((w) => !RELLENO_.has(w) && !/^\d{1,5}$/.test(w))[0] || qn[0] || "", fc = cab ? formas_(cab) : [];
  const nivel = (p) => (fc.some((f) => p._n.startsWith(" " + f)) ? 0 : fc.some((f) => p._c.includes(f)) ? 1 : 2);
  const ordenados = halladas.map((x, n) => [nivel(x.p), n, x.p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  // Un resultado por modelo: las variantes de color del mismo template se juntan (Kumi pregunta el color después).
  // Cada técnica sigue aparte porque cambia el precio.
  const grupos = new Map();
  for (const p of ordenados) {
    const llave = (p.tpl ? "t" + p.tpl : "n" + norm_(p.n).replace(/\s*\([^)]*\)\s*/g, " ").trim()) + "|" + (String(p.n).split(" · ")[1] || "");
    if (!grupos.has(llave)) { if (grupos.size >= tope) continue; grupos.set(llave, []); }
    grupos.get(llave).push(p);
  }
  return [...grupos.values()].map((vs) => {
    const o = aBot_(vs[0], cant, ahora, horas);
    if ((faltan.get(vs[0]) || []).length) o.no_coincide = faltan.get(vs[0]);   // Kumi debe decirle al cliente qué no es igual a lo que pidió
    if (vs.length > 1) o.colores = vs.map((v) => ({ k: v.k, color: (v.col && v.col.n) || v.n, existencia: estadoExistencia(v.ex || {}, cant, ahora, horas) }));
    return o;
  });
}

const norm_ = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function aBot_(p, cant, ahora, horas) {
  const tramos = (p.t && p.t.length ? p.t : [[p.min || 1, p.p]]).map(([d, pr]) => [d, precioConIva(pr, p.iva)]);
  const o = {
    k: p.k, sku: p.code || null, nombre: p.n, categoria: p.cat || null, color: (p.col && p.col.n) || null,
    iva: !!p.iva, min: p.min || 1, dias: p.dias || null, tramos
  };
  if (cant) o.precio_para_cantidad = precioConIva(p.t && p.t.length ? precioTramo(p.t, cant) : p.p, p.iva);
  o.existencia = estadoExistencia(p.ex || {}, cant, ahora, horas);
  return o;
}
