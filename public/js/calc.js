// Cálculos de la cotización. Compartido por la app y por la API (functions).
export const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

// Pedidos de más de estas piezas no llevan plazo automático: se acuerda con el vendedor.
export const PIEZAS_MAX_PLAZO = 100;
// Tiempo de entrega de una cotización. Cada producto trae en Odoo su máximo de días hábiles hasta 100 piezas
// (sale_delay, `dias` en el catálogo); la cotización toma el mayor y, si el mes está en temporada_alta_meses
// ("11,12" = noviembre y diciembre; vacío = nunca), le suma temporada_alta_dias_extra.
// Las partidas sin plazo (servicios, envío, renglones libres) no cuentan; se regresan en sinPlazo para avisar.
// Sin partidas con plazo o con más de 100 piezas en un renglón, regresa el texto general (cfg.entrega_texto)
// con auto=false para que el vendedor lo confirme.
// diasDe(item) -> días del producto (0 o undefined si no tiene).
export function plazoEntrega(cfg = {}, items = [], diasDe = () => 0, fecha = new Date()) {
  const general = { texto: cfg.entrega_texto || "8 a 10 días hábiles", auto: false };
  const its = items.filter((i) => Number(i.q) > 0);
  if (!its.length) return general;
  if (its.some((i) => Number(i.q) > PIEZAS_MAX_PLAZO)) return { ...general, motivo: `más de ${PIEZAS_MAX_PLAZO} piezas` };
  const con = [], sinPlazo = [];
  for (const i of its) { const d = Number(diasDe(i)) || 0; if (d > 0) con.push(d); else sinPlazo.push(i.n || "renglón libre"); }
  if (!con.length) return { ...general, motivo: "ningún producto tiene plazo en Odoo", sinPlazo };
  const meses = String(cfg.temporada_alta_meses || "").split(/[^0-9]+/).filter(Boolean).map(Number);
  const extra = meses.includes(new Date(fecha).getMonth() + 1) ? Math.max(0, Number(cfg.temporada_alta_dias_extra) || 0) : 0;
  const n = Math.max(...con) + extra;
  return { texto: `${n} días hábiles`, auto: true, extra, sinPlazo };
}

export const MARGEN_MAX = 95;
// Margen de una línea en %, o null si no hay precio. Puede ser negativo (vender bajo costo).
export function margenLinea(p, c) { p = Number(p) || 0; c = Number(c) || 0; return p > 0 ? ((p - c) / p) * 100 : null; }
// Precio unitario para un margen dado, redondeado a centavos. null si no se puede (sin costo o margen fuera de rango).
export function precioDesdeMargen(c, m) {
  c = Number(c) || 0; m = Number(m);
  if (!(c > 0) || !Number.isFinite(m) || m < 0 || m > MARGEN_MAX) return null;
  return r2(c / (1 - m / 100));
}

export function calc(q) {
  const items = q.items || [];
  const sub = r2(items.reduce((a, i) => a + i.q * i.p, 0));
  const costo = r2(items.reduce((a, i) => a + i.q * (i.c || 0), 0));
  const desc = r2(sub * ((Number(q.desc) || 0) / 100));
  const base = r2(sub - desc);
  const iva = q.iva ? r2(base * 0.16) : 0;
  const total = r2(base + iva);
  const ganancia = r2(base - costo);
  const margen = base > 0 ? (ganancia / base) * 100 : 0;
  const anticipo = r2(total * ((Number(q.anticipoPct) || 0) / 100));
  const saldo = r2(total - anticipo);
  return { sub, costo, desc, base, iva, total, ganancia, margen, anticipo, saldo };
}

// Cotización comparativa: cada renglón es una opción que NO se suma con las demás. Se muestra con y sin IVA aunque
// la cotización vaya sin IVA, para que el cliente lo contemple. Los cargos de arte se cobran una vez con cualquier
// opción. Las opciones van agrupadas por producto (en el orden en que se agregaron) y de menos a más piezas.
export const IVA = 0.16;
export function opcionesComparativa(q) {
  const f = 1 - (Number(q.desc) || 0) / 100;
  // Con descuento, el precio unitario que se muestra ya lo trae, para que cantidad × unitario = importe.
  const fila = (i) => { const unit = r2(i.p * f), importe = r2(i.q * unit); return { ...i, unit, importe, conIva: r2(importe * (1 + IVA)) }; };
  const items = (q.items || []).map((i, k) => ({ ...i, k }));   // k: posición original del renglón
  const llave = (i) => i.productId ? `${i.productId}|${i.ptav || ""}` : "libre:" + i.n;
  const orden = [...new Set(items.filter((i) => !i.arte).map(llave))];
  const opciones = items.filter((i) => !i.arte).map(fila)
    .sort((a, b) => orden.indexOf(llave(a)) - orden.indexOf(llave(b)) || Number(a.q) - Number(b.q));
  return { opciones, cargos: items.filter((i) => i.arte).map(fila) };
}

// Precio capturado a mano (es-MX): "1,500" -> 1500 · "1500.50" -> 1500.5 · "150,50" -> 150.5 · "$1,500.50" -> 1500.5.
// Una sola coma seguida de 1–2 dígitos al final es decimal; si no, la coma separa miles.
export function parseMoney(v) {
  let s = String(v ?? "").replace(/[\s$]/g, "");
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) s = s.replace(/,/g, "");
  else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = parseFloat(s);
  return Number.isFinite(n) ? r2(n) : 0;
}

export const money = (v) =>
  "$" + r2(v).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Tramos por volumen: [[piezas mínimas, precio], ...] de menor a mayor. Precio del tramo que aplica a q piezas
// (abajo del primer tramo se usa el primero: el mínimo es solo aviso).
export function precioTramo(t, q) {
  if (!t || !t.length) return null;
  let p = t[0][1];
  for (const [d, pr] of t) if (Number(q) >= d) p = pr;
  return p;
}
// Texto del tramo que aplica: "50–999 pzs" o "1,000+ pzs".
export function tramoTexto(t, q) {
  if (!t || !t.length) return "";
  let i = 0;
  t.forEach(([d], k) => { if (Number(q) >= d) i = k; });
  const f = (n) => Number(n).toLocaleString("es-MX");
  return i < t.length - 1 ? `${f(t[i][0])}–${f(t[i + 1][0] - 1)} pzs` : `${f(t[i][0])}+ pzs`;
}
