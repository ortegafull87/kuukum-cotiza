// Búsqueda de productos para Kumi: la misma búsqueda de Cotiza, pero sin costos ni proveedores.
import { enrich, filter } from "../public/js/catalog.js";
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

// Índice de búsqueda: sin proveedores antes de enrich (así el bot no encuentra nada por código o nombre de proveedor).
// enrich es lo caro (etiquetas por producto): se hace una vez por catálogo, no en cada mensaje.
export function indiceParaBot(productos) {
  return enrich(productos.map(({ prov, ...p }) => p));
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
  const encontrados = filter(indice, {}, q || "");
  // Relevancia: primero los que empiezan con lo buscado ("Bolígrafo …"), luego los de la categoría y al final los que
  // solo lo mencionan ("Agendario con bolígrafo"). sort es estable: dentro de cada grupo queda el orden del catálogo.
  const qn = norm_(q).trim(), palabras = qn.split(/\s+/).filter(Boolean);
  const nivel = (p) => (qn && norm_(p.n).startsWith(qn) ? 0 : palabras.length && palabras.every((w) => norm_(p.cat || "").includes(w)) ? 1 : 2);
  const ordenados = encontrados.map((p, i) => [nivel(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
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
