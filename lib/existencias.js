// Existencia de proveedor en Odoo (product.product) y lo que se le dice al cliente.
// Una sola regla para Cotiza, Kumi y la tienda. Nunca se expone el número de piezas del proveedor.
export const CAMPOS_EXISTENCIA = ["x_disp_proveedor", "x_llegada_fecha", "x_llegada_cantidad", "x_existencia_actualizada", "x_existencia_fuente"];

// Odoo manda datetime como "AAAA-MM-DD HH:MM:SS" en UTC.
const fechaOdoo = (s) => (s ? new Date(String(s).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? "" : "Z")) : null);

// v: la variante con los 5 campos; cantidad: piezas que pide el cliente (si no hay, basta con tener alguna).
// -> { estado: disponible|parcial|llegada|por_confirmar|agotado, llegada_fecha?, actualizada? }
export function estadoExistencia(v, cantidad, ahora = new Date(), horas = 24) {
  const leida = fechaOdoo(v && v.x_existencia_actualizada);
  if (!leida || isNaN(leida) || ahora - leida > horas * 3600e3) return { estado: "por_confirmar" };
  const disp = Math.max(0, Number(v.x_disp_proveedor) || 0);
  const pide = Math.max(1, Number(cantidad) || 1);
  const llegada = v.x_llegada_fecha ? String(v.x_llegada_fecha).slice(0, 10) : null;
  const r = { actualizada: leida.toISOString() };
  if (disp >= pide) return { estado: "disponible", ...r };
  if (disp > 0) return { estado: "parcial", ...(llegada ? { llegada_fecha: llegada } : {}), ...r };
  if (llegada) return { estado: "llegada", llegada_fecha: llegada, ...r };
  return { estado: "agotado", ...r };
}
