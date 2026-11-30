// POST /api/bot/cotizaciones — Kumi crea la cotización oficial (borrador en Odoo, folio AP-B####, sellada).
// Cuerpo: { conversacion, cliente: { nombre, tel, email?, empresa? }, partidas: [{ k, cantidad }], notas?, canal? }
import { json, fail, sealFor } from "../../../../lib/core.js";
import { odoo } from "../../../../lib/odoo.js";
import { catalogoBot } from "../../../../lib/catalogo.js";
import { armarCotizacionBot } from "../../../../lib/bot-cotizacion.js";
import { precioConIva } from "../../../../lib/bot-productos.js";
import { orderVals, sealRecord, mergeHistorial } from "../../../../lib/cotizacion.js";
import { KUMI_EMAIL } from "../../../../lib/tokens.js";
import { calc, r2 } from "../../../../public/js/calc.js";
import { nuevoFolio } from "../../../../public/js/canonical.js";

export const LIMITE_POR_MINUTO = 30;

const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");

// Tope de llamadas por conversación y minuto, para que un error de Kumi no inunde Odoo. true = se pasó.
export async function excedeLimite(env, conversacion) {
  const key = `bot:rl:${conversacion}:${Math.floor(Date.now() / 60000)}`;
  const n = (Number(await env.KK.get(key)) || 0) + 1;
  await env.KK.put(key, String(n), { expirationTtl: 120 });
  return n > LIMITE_POR_MINUTO;
}

export async function onRequestPost({ request, env, data, waitUntil }) {
  const body = await request.json().catch(() => null);
  const conversacion = body && String(body.conversacion || "").trim();
  if (!conversacion || !/^\d{1,12}$/.test(conversacion)) return fail("Falta conversacion (id de Chatwoot).", 400);
  data.log.conversacion = conversacion;
  if (await excedeLimite(env, conversacion)) return json({ error: "Demasiadas llamadas en un minuto para esta conversación." }, 429);

  // Idempotencia: misma conversación, mismas partidas y mismo cliente → la misma cotización.
  const partidas = (Array.isArray(body.partidas) ? body.partidas : []).map((p) => ({ k: String(p && p.k), cantidad: Math.floor(Number(p && p.cantidad) || 0) }));
  const cli = body.cliente || {};
  const idemKey = `bot:idem:${conversacion}:${await sha256(JSON.stringify({ partidas, cliente: { nombre: String(cli.nombre || "").trim(), tel: String(cli.tel || "").trim() } }))}`;
  const previo = await env.KK.get(idemKey, "json");
  if (previo) return json(previo);

  const { config } = data;
  try {
    const catalogo = await catalogoBot(env, config, data.log, waitUntil);
    const r = armarCotizacionBot(catalogo, config, { ...body, conversacion, partidas });
    if (r.error) return json({ error: r.error, motivo: r.motivo }, 422);
    const q = r.q;

    // Folio: el siguiente consecutivo de Kumi; KV no es atómico, así que se salta cualquier folio ya sellado.
    const letra = (config.prefijos && config.prefijos[KUMI_EMAIL]) || "B";
    let n = (Number(await env.KK.get("folio:" + KUMI_EMAIL)) || 0) + 1;
    for (let intento = 0; intento < 5 && (await env.KK.get("seal:" + nuevoFolio(letra, n))); intento++) n++;
    if (await env.KK.get("seal:" + nuevoFolio(letra, n))) return fail("No se pudo reservar un folio. Intenta de nuevo.", 503);
    q.folio = nuevoFolio(letra, n);
    const t = calc(q);
    q.sello = await sealFor(env, KUMI_EMAIL, q, t);
    data.log.folio = q.folio;

    const call = odoo(env, data.log);
    const vals = await orderVals(env, call, config, q);
    const [id] = await call("sale.order", "create", { vals_list: [vals] });
    const [{ name }] = await call("sale.order", "read", { ids: [id], fields: ["name"] });
    await env.KK.put("folio:" + KUMI_EMAIL, String(n));
    await env.KK.put("sync:" + q.uuid, JSON.stringify({ id, name, partnerId: vals.partner_id, enviada: false, rev: 1 }));
    await env.KK.put("seal:" + q.folio, JSON.stringify(sealRecord(q, t, KUMI_EMAIL, name, mergeHistorial(null, null, 1))));
    await env.KK.put("bot:cot:" + q.folio, JSON.stringify({ q, odooId: id, odooName: name, conversacion }));
    await call("sale.order", "message_post", {
      ids: [id], body: `Creada por Kumi · conversación Chatwoot #${conversacion}`, message_type: "comment", subtype_xmlid: "mail.mt_note"
    });

    const res = {
      folio: q.folio, odoo: name, total: t.total, anticipo: t.anticipo, vigencia: q.vigencia, entrega: q.entrega, iva: q.iva,
      partidas: q.items.map((i) => { const precio = precioConIva(i.p, q.iva); return { nombre: i.n, cantidad: i.q, precio, importe: r2(precio * i.q) }; }),
      pdf_url: `/api/bot/cotizaciones/${q.folio}/pdf`
    };
    await env.KK.put(idemKey, JSON.stringify(res), { expirationTtl: 7 * 86400 });
    return json(res);
  } catch (e) {
    return fail(e.message, 502);
  }
}
