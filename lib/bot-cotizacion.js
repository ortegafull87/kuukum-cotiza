// Cotización que arma Kumi. El servidor recalcula todo desde el catálogo: Kumi solo manda claves y cantidades.
import { calc, precioTramo, plazoEntrega } from "../public/js/calc.js";
import { KUMI_EMAIL } from "./tokens.js";
import { CANALES } from "./cotizacion.js";

export const MAX_PARTIDAS = 10;
const rechazo = (motivo, error) => ({ motivo, error });
const moneda = (v) => "$" + Number(v).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// catalogo: { productos } de lib/catalogo.js. pedido: { conversacion, cliente: { nombre, tel, email?, empresa? }, partidas: [{ k, cantidad }], notas?, canal? }
// -> { q } (sin folio ni sello) | { error, motivo: "cliente" | "partidas" | "clave" | "minimo" | "total_maximo" }
export function armarCotizacionBot(catalogo, config, pedido, ahora = new Date()) {
  const cli = (pedido && pedido.cliente) || {};
  const nombre = String(cli.nombre || "").trim().slice(0, 120);
  if (!nombre) return rechazo("cliente", "Falta el nombre del cliente.");
  const partidas = Array.isArray(pedido.partidas) ? pedido.partidas : [];
  if (!partidas.length || partidas.length > MAX_PARTIDAS) return rechazo("partidas", `La cotización debe tener de 1 a ${MAX_PARTIDAS} partidas.`);
  const porClave = new Map((catalogo.productos || []).map((p) => [String(p.k), p]));
  const items = [];
  for (const pa of partidas) {
    const p = porClave.get(String(pa && pa.k));
    if (!p) return rechazo("clave", `El producto ${pa && pa.k} ya no está en el catálogo.`);
    const cant = Math.floor(Number(pa.cantidad) || 0);
    const min = Number(p.min) || 1;
    if (cant < min) return rechazo("minimo", `${p.n}: el mínimo es de ${min} piezas.`);
    // Precio sin IVA del tramo (o el de lista). Lo que mande Kumi como precio se ignora.
    const precio = p.t && p.t.length ? precioTramo(p.t, cant) : Number(p.p);
    items.push({ productId: p.id, ...(p.ptav ? { ptav: p.ptav } : {}), sku: p.code || null, n: p.n, q: cant, p: precio, c: Number(p.c) || 0,
      ...(p.t && p.t.length ? { t: p.t, min: p.min || null } : {}) });
  }
  const email = String(cli.email || "").trim();
  const q = {
    uuid: crypto.randomUUID(), folio: null, rev: 1, fecha: ahora.toISOString(), creadoPor: KUMI_EMAIL,
    cliente: { odooId: null, nombre, tel: String(cli.tel || "").trim(), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "" },
    canal: CANALES[pedido.canal] ? pedido.canal : "WA",
    items, desc: 0, comparativa: false,
    iva: items.some((i) => porClave.get(String(partidas[items.indexOf(i)].k)).iva),
    anticipoPct: Number(config.anticipo_pct ?? 60),
    // Plazo por producto (días de Odoo) igual que la app; con más de 100 piezas, el texto general de Ajustes.
    entrega: plazoEntrega(config, items, (i) => (catalogo.productos.find((p) => p.id === i.productId) || {}).dias, ahora).texto,
    vigencia: Number(config.vigencia_dias ?? 15),
    notas: String(pedido.notas || "").trim().slice(0, 500),
    estado: "guardada", enviada: false
  };
  const tope = Number(config.kumi_total_maximo);
  const total = calc(q).total;
  if (tope > 0 && total > tope) return rechazo("total_maximo", `El total (${moneda(total)}) pasa del máximo que Kumi puede cotizar (${moneda(tope)}).`);
  return { q };
}

// Cotización de Kumi guardada por /api/bot/cotizaciones. Solo folios AP-B####; cualquier otro → null.
export const FOLIO_KUMI_RE = /^AP-B\d{4,}$/;
export async function cotizacionDeKumi(env, folio) {
  const f = String(folio || "").toUpperCase();
  if (!FOLIO_KUMI_RE.test(f)) return null;
  return await env.KK.get("bot:cot:" + f, "json");
}

// Estado de una cotización de Kumi para el bot (limpieza de archivos del diseño). so: { state, validity_date } de Odoo o null;
// q: la cotización guardada (fecha y vigencia, por si Odoo no trae validity_date). hoy: "YYYY-MM-DD" en hora de México.
// procede: true = venta confirmada; false = cancelada, eliminada o vencida sin aprobar; null = sigue abierta.
export function estadoCotizacionBot(so, q, hoy) {
  if (!so) return { estado: "eliminada", vence: null, vencida: false, procede: false };
  let vence = so.validity_date || null;
  if (!vence && q && q.fecha) {
    const d = new Date(q.fecha); d.setUTCDate(d.getUTCDate() + (Number(q.vigencia) || 15));
    vence = d.toISOString().slice(0, 10);
  }
  const abierta = so.state === "draft" || so.state === "sent";
  const vencida = abierta && !!vence && vence < hoy;
  const procede = so.state === "sale" || so.state === "done" ? true : so.state === "cancel" || vencida ? false : null;
  return { estado: so.state, vence, vencida, procede };
}
