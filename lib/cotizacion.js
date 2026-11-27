// Creación de la cotización en Odoo, compartida por la app (functions/api/sync.js) y por Kumi (/api/bot/cotizaciones).
import { getOrCreate } from "./odoo.js";
import { folioVisible, cleanSeal } from "../public/js/canonical.js";

export const CANALES = { WA: "WhatsApp", IG: "Instagram", FB: "Facebook", TT: "TikTok", GO: "Google", GP: "ChatGPT",
  GE: "Gemini", CL: "Claude", TI: "Tienda en línea", OT: "Otro" };
export const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const last10 = (s) => String(s || "").replace(/\D/g, "").slice(-10);

// Cliente: usar el de Odoo, o buscar por teléfono, o crear.
export async function resolvePartner(call, cliente) {
  if (cliente.odooId) return cliente.odooId;
  const tel = last10(cliente.tel);
  if (tel) {
    const all = await call("res.partner", "search_read", { domain: [["phone", "!=", false]], fields: ["id", "phone"], limit: 10000 });
    const hit = all.find((p) => last10(p.phone) === tel);
    if (hit) return hit.id;
  }
  const [id] = await call("res.partner", "create", {
    vals_list: [{ name: cliente.nombre, phone: cliente.tel || false, email: cliente.email || false, customer_rank: 1 }]
  });
  return id;
}

// Valores de la sale.order comunes a crear y a actualizar una revisión.
export async function orderVals(env, call, config, q, knownPartner = null) {
  const partnerId = q.cliente.odooId || knownPartner || await resolvePartner(call, q.cliente);
  const canal = CANALES[q.canal] || null;
  const sourceId = canal
    ? await getOrCreate(env, call, "utm.source", [["name", "=ilike", canal]], { name: canal }, "odoo:src:" + canal)
    : false;

  const needsLibre = q.items.some((i) => !i.productId);
  const libreId = needsLibre
    ? await getOrCreate(env, call, "product.product", [["default_code", "=", "KK-LIBRE"]],
        { name: "Producto personalizado", default_code: "KK-LIBRE", type: "service", sale_ok: true, list_price: 0 }, "odoo:libre")
    : null;

  const taxes = q.iva ? [Number(config.iva_tax_id)] : [];
  const order_line = q.items.map((i) => [0, 0, {
    product_id: i.productId || libreId,
    name: i.n,
    product_uom_qty: Number(i.q),
    price_unit: Number(i.p),
    discount: Number(q.desc) || 0,
    tax_ids: [[6, 0, taxes]],
    purchase_price: Number(i.c) || 0,
    // Técnica de personalización elegida en el catálogo (p. ej. Láser): queda registrada en la línea de Odoo.
    ...(i.ptav ? { product_no_variant_attribute_value_ids: [[6, 0, [Number(i.ptav)]]] } : {})
  }]);

  const folio = folioVisible(q.folio, q.rev);
  const vence = new Date(q.fecha); vence.setDate(vence.getDate() + (Number(q.vigencia) || 15));
  const note = [
    q.comparativa ? "<p><strong>COTIZACIÓN COMPARATIVA</strong>: cada renglón es una opción para que el cliente compare; " +
      "no se suman y no es válida para facturación. Cuando elija, se convierte en formal desde Cotiza App.</p>" : "",
    "<p><strong>TÉRMINOS Y CONDICIONES</strong></p>",
    `<p>Anticipo del ${q.anticipoPct}% para confirmar el pedido. Tiempo de entrega: ${esc(q.entrega)}.</p>`,
    `<p>${esc(config.terminos)}</p>`,
    `<p>${esc(config.banco)} · CLABE ${esc(config.clabe)} · Beneficiario: ${esc(config.beneficiario)}</p>`,
    q.notas ? `<p>${esc(q.notas)}</p>` : "",
    `<p><em>Folio app ${esc(folio)} · Sello ${esc(q.sello)}</em></p>`
  ].join("");

  // Comparativa (0.4.25): etiqueta "Comparativa" en Odoo. Al convertirla en formal (revisión sin la marca) se quita.
  // Solo se agrega o quita esa etiqueta (4/3): las que Eunice ponga a mano en Odoo se respetan.
  const rev = Number(q.rev) || 1;
  const tagId = q.comparativa || rev > 1
    ? await getOrCreate(env, call, "crm.tag", [["name", "=ilike", "Comparativa"]], { name: "Comparativa" }, "odoo:tag:comparativa")
    : null;

  return {
    partner_id: partnerId,
    ...(tagId ? { tag_ids: [[q.comparativa ? 4 : 3, tagId]] } : {}),
    client_order_ref: folio,
    source_id: sourceId,
    validity_date: vence.toISOString().slice(0, 10),
    note,
    order_line
  };
}

// Registro para la pantalla Verificar.
export function sealRecord(q, t, autor, odooName, historial) {
  return {
    sello: q.sello, email: autor, odoo: odooName, rev: Number(q.rev) || 1, historial,
    snapshot: {
      fecha: q.fecha, cliente: q.cliente.nombre, tel: q.cliente.tel || "",
      items: q.items.map((i) => ({ n: i.n, q: i.q, p: i.p, ...(i.sku ? { sku: i.sku } : {}) })),
      ...(q.comparativa ? { comparativa: true } : {}),
      desc: q.desc, iva: !!q.iva, anticipoPct: q.anticipoPct,
      total: t.total, anticipo: t.anticipo
    }
  };
}

// Revisiones anteriores. Manda lo que ya registró el servidor; del teléfono solo se toman
// las que el servidor nunca vio (p. ej. R2 hecha y editada a R3 sin internet).
export function mergeHistorial(prevSeal, deApp, rev) {
  const m = new Map();
  for (const h of Array.isArray(deApp) ? deApp : []) {
    const r = Number(h && h.rev);
    if (r && h.sello) m.set(r, { rev: r, sello: cleanSeal(h.sello), total: Number(h.total) || 0, fecha: String(h.fecha || "") });
  }
  if (prevSeal) {
    for (const h of prevSeal.historial || []) m.set(h.rev, h);
    const r = prevSeal.rev || 1;
    m.set(r, { rev: r, sello: prevSeal.sello, total: prevSeal.snapshot.total, fecha: prevSeal.snapshot.fecha });
  }
  return [...m.values()].filter((h) => h.rev < rev).sort((a, b) => a.rev - b.rev);
}
