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

// productos: lo que arma lib/catalogo.js. -> [{ k, sku, nombre, categoria, color, iva, min, dias, tramos, precio_para_cantidad?, existencia }]
export function buscarParaBot(productos, q, cantidad, ahora = new Date(), horas = 24, limite = LIMITE_BOT) {
  const tope = Math.max(1, Math.min(LIMITE_BOT, Number(limite) || LIMITE_BOT));
  const cant = Number(cantidad) > 0 ? Number(cantidad) : null;
  // Sin proveedores antes de enrich: así el bot no encuentra nada por código o nombre de proveedor.
  const sinProv = productos.map(({ prov, ...p }) => p);
  const encontrados = filter(enrich(sinProv), {}, q || "").slice(0, tope);
  return encontrados.map((p) => {
    const tramos = (p.t && p.t.length ? p.t : [[p.min || 1, p.p]]).map(([d, pr]) => [d, precioConIva(pr, p.iva)]);
    const o = {
      k: p.k, sku: p.code || null, nombre: p.n, categoria: p.cat || null, color: (p.col && p.col.n) || null,
      iva: !!p.iva, min: p.min || 1, dias: p.dias || null, tramos
    };
    if (cant) o.precio_para_cantidad = precioConIva(p.t && p.t.length ? precioTramo(p.t, cant) : p.p, p.iva);
    o.existencia = estadoExistencia(p.ex || {}, cant, ahora, horas);
    return o;
  });
}
