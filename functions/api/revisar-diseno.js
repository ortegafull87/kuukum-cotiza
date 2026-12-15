// POST /api/revisar-diseno — proxy autenticado (sesión Google de Cotiza) hacia n8n «API – Revisar diseño».
// Reenvía el archivo como multipart/form-data (sin inflar +33 % en base64 en el Worker) con Bearer DISENO_API_TOKEN.
// Cachea en KV (env.KK) el veredicto JSON (nunca el archivo) por diseno_cache_horas (default 12 h) usando SHA-256 de bytes + técnica + producto.
import { json, fail } from "../../lib/core.js";

const MAX_MB = 15;
const MAX_BYTES = MAX_MB * 1024 * 1024;
const TIMEOUT_MS = 60000;
const DEFAULT_CACHE_HORAS = 12;

const enc = new TextEncoder();
const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

async function hashCacheKey(bytes, contexto) {
  const ctxBytes = enc.encode("|" + contexto);
  const combinado = new Uint8Array(bytes.byteLength + ctxBytes.byteLength);
  combinado.set(bytes, 0);
  combinado.set(ctxBytes, bytes.byteLength);
  const digest = await crypto.subtle.digest("SHA-256", combinado);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return "diseno:v1:" + hex;
}

function esFallaTransitoria(res) {
  if (!res || res.veredicto !== "revisar_persona") return false;
  const motivos = Array.isArray(res.motivos) ? res.motivos.join(" ") : "";
  return /No se pudo revisar automáticamente|La revisión visual no dio un resultado válido|No se pudo leer el archivo|No se pudo descargar el archivo/i.test(motivos);
}

function resolverCacheHoras(env, data) {
  const cfgVal = data && data.config ? data.config.diseno_cache_horas : undefined;
  if (cfgVal !== undefined && cfgVal !== "" && !Number.isNaN(Number(cfgVal))) {
    return Math.min(168, Math.max(0, Number(cfgVal)));
  }
  const envVal = env && env.DISENO_CACHE_HORAS;
  if (envVal !== undefined && envVal !== "" && !Number.isNaN(Number(envVal))) {
    return Math.min(168, Math.max(0, Number(envVal)));
  }
  return DEFAULT_CACHE_HORAS;
}

export async function revisarDiseno(request, env, data, fetchImpl = fetch) {
  const url = String(env.DISENO_API_URL || "").trim();
  const token = String(env.DISENO_API_TOKEN || "").trim();
  if (!url || !token) return fail("La revisión de diseño no está configurada en el servidor.", 503);

  const ct = String(request.headers.get("content-type") || "").toLowerCase();
  let cuerpoEnvio;
  let headersEnvio = { authorization: "Bearer " + token };
  let nombreLog = "archivo";
  let bytesArchivo = null;
  let contextoCache = "";

  if (ct.includes("multipart/form-data")) {
    let fd;
    try { fd = await request.formData(); }
    catch { return fail("No se pudo leer el archivo enviado.", 400); }
    const archivo = fd.get("archivo");
    if (!archivo || typeof archivo === "string" || typeof archivo.arrayBuffer !== "function") {
      return fail("Selecciona un archivo de diseño para revisar.", 400);
    }
    if (!archivo.size) return fail("El archivo está vacío.", 400);
    if (archivo.size > MAX_BYTES) return fail(`El archivo pesa más de ${MAX_MB} MB.`, 400);

    const nombre = String(archivo.name || fd.get("nombre") || "archivo").slice(0, 160);
    nombreLog = nombre.slice(0, 40);
    const tecnica = String(fd.get("tecnica") || "").trim().slice(0, 80);
    const producto = String(fd.get("producto") || "").trim().slice(0, 120);
    const categoria = String(fd.get("categoria") || "").trim().slice(0, 120);

    bytesArchivo = new Uint8Array(await archivo.arrayBuffer());
    contextoCache = `${norm(tecnica)}|${norm(producto)}|${norm(categoria)}`;

    const out = new FormData();
    out.append("archivo", new File([bytesArchivo], nombre, { type: archivo.type || "application/octet-stream" }), nombre);
    out.append("nombre", nombre);
    out.append("tamano", String(bytesArchivo.byteLength));
    if (tecnica) out.append("tecnica", tecnica);
    if (producto) out.append("producto", producto);
    if (categoria) out.append("categoria", categoria);
    cuerpoEnvio = out;
  } else if (ct.includes("application/json")) {
    let body;
    try { body = await request.json(); }
    catch { return fail("El cuerpo JSON no es válido.", 400); }
    const a = body && body.archivo;
    if (!a || typeof a.base64 !== "string" || !a.base64.trim()) {
      return fail("Falta el archivo de diseño.", 400);
    }
    const estBytes = Math.floor(a.base64.length * 3 / 4);
    if (estBytes > MAX_BYTES + 1024 * 1024) return fail(`El archivo pesa más de ${MAX_MB} MB.`, 400);
    nombreLog = String(a.nombre || "archivo").slice(0, 40);
    bytesArchivo = enc.encode(a.base64.trim());
    contextoCache = JSON.stringify(Array.isArray(body.partidas) ? body.partidas : []);
    headersEnvio["content-type"] = "application/json";
    cuerpoEnvio = JSON.stringify(body);
  } else {
    return fail("Envía el archivo como formulario multipart/form-data o JSON.", 400);
  }

  const cacheHoras = resolverCacheHoras(env, data);
  const cacheKey = (env && env.KK && cacheHoras > 0 && bytesArchivo)
    ? await hashCacheKey(bytesArchivo, contextoCache)
    : null;

  if (cacheKey) {
    try {
      const hit = await env.KK.get(cacheKey, "json");
      if (hit && typeof hit === "object" && hit.veredicto) {
        if (data && data.log) data.log.folio = "diseno (cache): " + nombreLog;
        return json({ ...hit, desde_cache: true }, 200);
      }
    } catch { /* si falla lectura de KV, seguimos a n8n */ }
  }

  if (data && data.log) data.log.folio = "diseno: " + nombreLog;

  let res;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: headersEnvio,
      body: cuerpoEnvio,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (e) {
    const msg = e && e.name === "TimeoutError"
      ? "La revisión tardó demasiado. Intenta de nuevo en unos momentos."
      : "No se pudo conectar con el servicio de revisión de diseño.";
    return fail(msg, 424);
  }

  let parsed = null;
  try { parsed = await res.json(); } catch {}
  if (!res.ok) {
    const detalle = (parsed && (parsed.error || parsed.message)) || `Error ${res.status} del servicio de revisión.`;
    return fail(detalle, 424);
  }
  if (!parsed || typeof parsed !== "object" || !parsed.veredicto) {
    return fail("El servicio de revisión devolvió una respuesta inesperada.", 424);
  }

  if (cacheKey && !esFallaTransitoria(parsed)) {
    const ttl = Math.max(60, Math.round(cacheHoras * 3600));
    try { await env.KK.put(cacheKey, JSON.stringify(parsed), { expirationTtl: ttl }); }
    catch { /* no bloquear respuesta si KV falla al escribir */ }
  }

  return json(parsed, 200);
}

export async function onRequestPost({ request, env, data }) {
  return revisarDiseno(request, env, data);
}
