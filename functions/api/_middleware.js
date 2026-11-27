import { readSession, getConfig, allowedEmails, json, fail } from "../../lib/core.js";
import { startLog, finishLog } from "../../lib/log.js";
import { tokenValido, KUMI_EMAIL } from "../../lib/tokens.js";

// Todo /api/* lleva requestId y log estructurado; exige sesión válida de un correo permitido, salvo el login.
export async function onRequest(context) {
  const log = startLog(context.request);
  context.data.log = log;
  let res;
  try { res = await handle(context); }
  catch (e) { log.error = e.message || "Error inesperado"; res = fail(log.error, 500); }
  return finishLog(context, log, res);
}

async function handle(context) {
  const { request, env, next } = context;
  const path = new URL(request.url).pathname;
  if (path.startsWith("/api/auth/")) return next();
  if (!env.KK) return fail("Falta el KV 'KK' en la configuración de Cloudflare.", 500);
  // Máquinas: Kumi (/api/bot/*) y el alimentador de existencias (/api/existencias), cada uno con su token.
  // Sus tokens no abren ninguna otra ruta, y la cookie de la app no abre las suyas.
  const esBot = path.startsWith("/api/bot/"), esFeeder = path === "/api/existencias";
  if (esBot || esFeeder) {
    if (!(await tokenValido(request, esBot ? env.BOT_TOKEN : env.FEEDER_TOKEN))) return fail("Token inválido.", 401);
    context.data.log.usuario = esBot ? KUMI_EMAIL : "alimentador";
    if (esBot) context.data.bot = { email: KUMI_EMAIL }; else context.data.feeder = true;
    context.data.config = await getConfig(env);
    return await next();
  }
  const s = await readSession(env, request);
  if (!s) return fail("Sesión vencida. Vuelve a entrar con Google.", 401);
  context.data.log.usuario = s.email;
  const cfg = await getConfig(env);
  // auth: true distingue "sin acceso" de un 403 de regla de negocio (p. ej. correo a cliente no cautivo).
  if (!allowedEmails(env, cfg).has(s.email)) return json({ error: "Este correo ya no tiene acceso.", auth: true }, 403);
  context.data.user = s;
  context.data.config = cfg;
  return await next();
}
