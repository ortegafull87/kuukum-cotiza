// GET|HEAD /api/health — sección 11-bis: responde al instante, SIN llamadas externas.
// Público: solo {status}. Con sesión (?detalle=1): el detalle (configuración + último resultado de la consulta).
// down = falta configuración básica (cotizar no funcionaría); degraded = la consulta de proveedores falló la última vez.
import { json, readSession } from "../../lib/core.js";

const VERSION = "0.4.33";

export async function estadoCotiza(env) {
  const checks = {
    config: { status: env.KK && env.ODOO_API_KEY && env.SESSION_SECRET ? "ok" : "down" },
    consulta_config: { status: env.PLATFORM_KEY_COTIZA && env.SYNC_ACCESS_CLIENT_ID && env.SYNC_ACCESS_CLIENT_SECRET ? "ok" : "degraded" }
  };
  if (env.KK) {
    const h = (await env.KK.get("health:consulta", "json").catch(() => null)) || {};
    for (const k of ["platform", "sincronizador"]) if (h[k]) checks[k] = { ...h[k], status: h[k].status === "ok" ? "ok" : "degraded" };
  }
  const st = Object.values(checks).map((c) => c.status);
  const status = st.includes("down") ? "down" : st.includes("degraded") ? "degraded" : "ok";
  return { status, component: "kuukum-cotiza", version: VERSION, checkedAt: new Date().toISOString(), checks };
}

export async function onRequest({ request, env }) {
  if (!["GET", "HEAD"].includes(request.method)) return json({ error: "Método no permitido" }, 405);
  const h = await estadoCotiza(env);
  const http = h.status === "down" ? 503 : 200;
  const detalle = new URL(request.url).searchParams.has("detalle") && env.SESSION_SECRET && (await readSession(env, request).catch(() => null));
  const res = json(detalle ? h : { status: h.status }, http);
  return request.method === "HEAD" ? new Response(null, { status: http, headers: res.headers }) : res;
}
