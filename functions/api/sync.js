import { json, fail, sealFor, allowedEmails } from "../../lib/core.js";
import { odoo, getOrCreate, markSent, leerOrden, MSG_ESTADO } from "../../lib/odoo.js";
import { calc, money } from "../../public/js/calc.js";
import { folioVisible, cleanSeal, folioNumero } from "../../public/js/canonical.js";
import { CANALES, esc, last10, resolvePartner, orderVals, sealRecord, mergeHistorial } from "../../lib/cotizacion.js";

const YA_PEDIDO = "Esta cotización ya es pedido (o está cancelada) en Odoo. Duplícala para hacer una nueva.";

// Recibe una cotización del teléfono y la crea en Odoo (idempotente por uuid).
// Si llega una revisión nueva (rev mayor a la guardada), actualiza la misma sale.order.
export async function onRequestPost({ request, env, data }) {
  const { config } = data;
  let q;
  try { q = (await request.json()).quote; } catch { return fail("Cuerpo inválido"); }
  if (!q || !q.uuid || !q.folio || !q.items || !q.items.length) return fail("Cotización incompleta");

  const t = calc(q);
  const rev = Number(q.rev) || 1;
  const autor = String(q.creadoPor || data.user.email).toLowerCase();
  if (!allowedEmails(env, config).has(autor)) return fail("El autor de la cotización no tiene acceso", 403);
  if ((await sealFor(env, autor, q, t)) !== q.sello) return fail("El sello no coincide con el contenido. No se sincronizó.", 422);

  data.log.folio = folioVisible(q.folio, rev);
  const call = odoo(env, data.log);
  const syncKey = "sync:" + q.uuid;
  const sealKey = "seal:" + String(q.folio).toUpperCase();
  try {
    let rec = await env.KK.get(syncKey, "json");

    if (!rec) {
      const vals = await orderVals(env, call, config, q);
      data.log.cliente = vals.partner_id;
      const [id] = await call("sale.order", "create", { vals_list: [vals] });
      const [{ name }] = await call("sale.order", "read", { ids: [id], fields: ["name"] });
      rec = { id, name, partnerId: vals.partner_id, enviada: false, rev };
      await env.KK.put(syncKey, JSON.stringify(rec));
      await env.KK.put(sealKey, JSON.stringify(sealRecord(q, t, autor, name, mergeHistorial(null, q.historial, rev))));
      const n = folioNumero(q.folio);   // KK- o AP-: un solo consecutivo por usuario
      const prevN = Number(await env.KK.get("folio:" + autor)) || 0;
      if (n > prevN) await env.KK.put("folio:" + autor, String(n));
    } else if (rev > (rec.rev || 1)) {
      // Revisión: solo si en Odoo sigue siendo cotización (borrador o enviada).
      const so = await leerOrden(call, rec.id, ["state", "amount_total"]);
      if (!so) return json({ error: MSG_ESTADO.eliminada, codigo: "eliminada" }, 409);
      if (so.state === "sale" || so.state === "cancel") return json(so.state === "cancel" ? { error: MSG_ESTADO.cancel, codigo: "cancel" } : { error: YA_PEDIDO, codigo: "sale" }, 409);
      if (so.state === "sent") await call("sale.order", "action_draft", { ids: [rec.id] });

      const prevSeal = await env.KK.get(sealKey, "json");
      // Cliente nuevo sin odooId: si es el mismo de la revisión anterior, reusar el contacto ya creado.
      const prev = prevSeal && prevSeal.snapshot;
      const mismo = prev && prev.cliente === q.cliente.nombre && last10(prev.tel) === last10(q.cliente.tel);
      const vals = await orderVals(env, call, config, q, mismo ? rec.partnerId : null);
      data.log.cliente = vals.partner_id;
      await call("sale.order", "write", {
        ids: [rec.id],
        vals: { ...vals, order_line: [[5, 0, 0], ...vals.order_line] }
      });
      const antes = prevSeal && prevSeal.snapshot ? prevSeal.snapshot.total : Number(so.amount_total) || 0;
      await call("sale.order", "message_post", {
        ids: [rec.id],
        body: `Actualizada desde Cotiza App · Rev ${rev} · Total antes ${money(antes)} → ahora ${money(t.total)}`,
        message_type: "comment",
        subtype_xmlid: "mail.mt_note"
      });
      rec = { ...rec, partnerId: vals.partner_id, enviada: false, rev };
      await env.KK.put(syncKey, JSON.stringify(rec));
      await env.KK.put(sealKey, JSON.stringify(sealRecord(q, t, autor, rec.name, mergeHistorial(prevSeal, q.historial, rev))));
    }

    // Marcar como "Cotización enviada" cuando se mandó el PDF (de la revisión vigente).
    // Odoo manda: solo se marca si sigue en borrador. Si ya está enviada, confirmada, cancelada o eliminada no se toca
    // (el fallback de markSent escribiría state=sent y "des-cancelaría" la orden).
    if (q.enviada && !rec.enviada && rev >= (rec.rev || 1)) {
      const so = await leerOrden(call, rec.id, ["state"]);
      if (so && so.state === "draft") await markSent(call, rec.id);
      rec.enviada = true;
      rec.estadoOdoo = so ? (so.state === "draft" ? "sent" : so.state) : "eliminada";
      await env.KK.put(syncKey, JSON.stringify(rec));
    }

    return json({ id: rec.id, name: rec.name, enviada: rec.enviada, rev: rec.rev || 1, ...(rec.estadoOdoo ? { estadoOdoo: rec.estadoOdoo } : {}) });
  } catch (e) {
    return fail(e.message, 502);
  }
}
