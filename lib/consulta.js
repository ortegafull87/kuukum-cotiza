// Consulta de proveedores (Fase 3 del Stock Synchronizer): lógica pura + clientes de la Platform y del sincronizador.
// Todo corre en el servidor de Cotiza: la llave de la Platform y el token de Access nunca llegan al teléfono.
// Aquí se ven COSTOS del proveedor, no precios de venta (el precio final siempre lo pone Odoo).

export const CON_CONECTOR = ["promo-opcion", "doble-vela", "usb-technology", "for-promotional"];   // proveedores que el sincronizador sabe refrescar
export const IVA = 0.16;
const r2 = (n) => Math.round(n * 100) / 100;

// Igual que la Platform: la clave de SKU es sin espacios y en mayúsculas ("ANF 065 A" = "ANF065A").
export const claveSku = (s) => String(s ?? "").replace(/\s+/gu, "").toUpperCase();

// Costo del proveedor (centavos, IVA como venga) -> pesos sin y con IVA. taxIncluded null: no se supone nada.
export function costoDe(price) {
  if (!price || !Number.isInteger(price.amountMinor)) return null;
  const pesos = price.amountMinor / 100;
  const t = price.taxIncluded;
  return {
    centavos: price.amountMinor, ivaIncluido: t === true ? true : t === false ? false : null,
    conIva: t === true ? r2(pesos) : t === false ? r2(pesos * (1 + IVA)) : null,
    sinIva: t === true ? r2(pesos / (1 + IVA)) : t === false ? r2(pesos) : null,
    tal: r2(pesos),                              // el número como lo publicó el proveedor
    tipo: price.priceType ?? null, vigencia: price.effectiveDate ?? null
  };
}

// Costo real = pieza sin IVA + técnica (costo en Odoo, sin IVA). Sin dato de alguno de los dos -> null.
export function costoReal(costo, costoTecnica) {
  if (!costo || costo.sinIva === null || !(Number(costoTecnica) > 0)) return null;
  const sin = r2(costo.sinIva + Number(costoTecnica));
  return { sinIva: sin, conIva: r2(sin * (1 + IVA)) };
}

// Antigüedad del stock y si hay que pedir uno fresco (más de `horas` o nunca revisado).
export function edadStock(s, ahora = Date.now(), horas = 2) {
  const t = s && s.lastCheckedAt ? Date.parse(s.lastCheckedAt) : NaN;
  if (isNaN(t)) return { segundos: null, vieja: true };
  const segundos = Math.max(0, Math.round((ahora - t) / 1000));
  return { segundos, vieja: segundos > horas * 3600 };
}

// Snapshot de stock de la Platform -> lo que ve el teléfono. Sin observación ⇒ UNKNOWN con null (nunca 0).
export function vistaStock(s, horas = 2, ahora = Date.now()) {
  if (!s) return { status: "UNKNOWN", quantity: null, incoming: null, llegada: null, revisado: null, segundos: null, vieja: true };
  const e = edadStock(s, ahora, horas);
  return { status: s.status || "UNKNOWN", quantity: s.quantity ?? null, incoming: s.incomingQuantity ?? null,
    llegada: s.nextAvailabilityDate || null, revisado: s.lastCheckedAt || null, segundos: e.segundos, vieja: e.vieja };
}

// Solo fotos de los dominios permitidos en la CSP (public/_headers img-src). Las demás no se verían.
export const HOSTS_FOTOS = ["doblevela.com", "multimedias3-cloudsync-synology.s3.us-west-2.amazonaws.com", "usbtechnology.mx", "assets.4promotional.net"];
export function fichaSegura(fi) {
  if (!fi || !fi.encontrado) return fi;
  const ok = (u) => { try { const x = new URL(u); return x.protocol === "https:" && HOSTS_FOTOS.includes(x.hostname); } catch { return false; } };
  return { ...fi, fotos: (fi.fotos || []).filter((f) => f && ok(f.url)) };
}

// "[KV002] Personalización · Grabado láser chico" -> "Grabado láser chico"
export const nombreTecnica = (n) => String(n || "").replace(/^\s*\[[^\]]*\]\s*/, "").replace(/^\s*Personalizaci[oó]n\s*[·:\-]\s*/i, "");

// Mensaje corto para el teléfono cuando Odoo falla (nunca el HTML de su página de error).
export function avisoDeOdoo(msg) {
  const m = String(msg || "");
  if (/rate limit|too many requests|\b429\b/i.test(m)) return "Odoo está ocupado ahorita; los datos de Odoo (técnicas y «ya en Odoo») vuelven en un minuto.";
  const limpio = m.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return "No se pudo revisar Odoo: " + (limpio.length > 140 ? limpio.slice(0, 140) + "…" : limpio);
}

// "07 - AMARILLO" -> "AMARILLO"
export const colorDeVariante = (v) => (v ? String(v).replace(/^\s*[\w.]+\s*-\s*/, "").trim() || String(v) : null);

// Resultados de búsqueda -> un renglón por modelo (proveedor + parentSku), colores juntos. `exactos`: claves que
// coincidieron por SKU o modelo exacto, van primero.
export function agruparModelos(productos, exactos = new Set(), max = 40) {
  const m = new Map();
  for (const p of productos) {
    const modelo = p.parentSku || p.sku;
    const k = p.provider + "|" + claveSku(modelo);
    if (!m.has(k)) m.set(k, { provider: p.provider, modelo, nombre: p.name, categoria: p.category || null, skus: [], costoMin: null, exacto: false });
    const g = m.get(k);
    if (!g.skus.includes(p.sku)) g.skus.push(p.sku);
    const c = costoDe(p.price);
    const v = c ? (c.conIva ?? c.tal) : null;
    if (v !== null && (g.costoMin === null || v < g.costoMin)) g.costoMin = v;
    if (exactos.has(claveSku(p.sku)) || exactos.has(claveSku(modelo))) g.exacto = true;
  }
  return [...m.values()]
    .map((g) => ({ ...g, colores: g.skus.length }))
    .sort((a, b) => (b.exacto - a.exacto) || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, max);
}

// Filas de product.supplierinfo + variantes de Odoo -> { claveSku: { kp, id, tmplId } } para los SKUs del modelo.
export function cruceOdoo(skus, filas, variantes) {
  const quiero = new Set(skus.map(claveSku));
  const porId = new Map(variantes.map((v) => [v.id, v]));
  const porTmpl = new Map();
  for (const v of variantes) { const t = Array.isArray(v.product_tmpl_id) ? v.product_tmpl_id[0] : v.product_tmpl_id; if (!porTmpl.has(t)) porTmpl.set(t, []); porTmpl.get(t).push(v); }
  const out = {};
  for (const f of filas) {
    const k = claveSku(f.product_code);
    if (!quiero.has(k) || out[k]) continue;
    const vid = Array.isArray(f.product_id) ? f.product_id[0] : f.product_id;
    const tid = Array.isArray(f.product_tmpl_id) ? f.product_tmpl_id[0] : f.product_tmpl_id;
    const v = vid ? porId.get(vid) : (porTmpl.get(tid) || [])[0];
    if (!v) continue;
    out[k] = { kp: v.default_code || null, id: v.id, tmplId: tid, nombre: v.display_name || null };
  }
  return out;
}

// ---------- Clientes ----------
async function conTiempo(ms, fn) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fn(ctrl.signal); }
  catch (e) { if (e.name === "AbortError") throw new Error(`sin respuesta en ${Math.round(ms / 1000)} s`); throw e; }
  finally { clearTimeout(t); }
}

export function platform(env, f = fetch) {
  const base = (env.PLATFORM_URL || "https://api.techkum.link").replace(/\/$/, "");
  if (!env.PLATFORM_KEY_COTIZA) throw new Error("Falta la llave de la Platform (PLATFORM_KEY_COTIZA) en Cloudflare.");
  async function req(method, path, body) {
    return conTiempo(10000, async (signal) => {
      const r = await f(base + path, { method, signal,
        headers: { authorization: "Bearer " + env.PLATFORM_KEY_COTIZA, "content-type": "application/json", "user-agent": "kuukum-cotiza/consulta" },
        body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(`Platform ${r.status}: ${(j && j.error && (j.error.message || j.error.code)) || "error"}`);
      return j;
    });
  }
  return {
    async productos(filtros) {
      const q = new URLSearchParams(Object.entries({ limit: 100, state: "ACTIVE", ...filtros }).filter(([, v]) => v !== undefined && v !== null && v !== ""));
      return ((await req("GET", "/stock/v1/products?" + q)) || {}).data || [];
    },
    async stock(provider, skus) {
      if (!skus.length) return [];
      return ((await req("POST", `/stock/v1/providers/${encodeURIComponent(provider)}/stock/search`, { skus: skus.slice(0, 100) })) || {}).data || [];
    }
  };
}

// Sincronizador (sync.techkum.link, detrás de Cloudflare Access): token de servicio propio de Cotiza.
export async function consultarSincronizador(env, { provider, modelo, skus }, f = fetch) {
  if (!env.SYNC_ACCESS_CLIENT_ID || !env.SYNC_ACCESS_CLIENT_SECRET) throw new Error("Falta el token de Access del sincronizador en Cloudflare.");
  const base = (env.SYNC_URL || "https://sync.techkum.link").replace(/\/$/, "");
  return conTiempo(60000, async (signal) => {
    const r = await f(base + "/v1/consulta", { method: "POST", signal, redirect: "manual",
      headers: { "content-type": "application/json", "CF-Access-Client-Id": env.SYNC_ACCESS_CLIENT_ID, "CF-Access-Client-Secret": env.SYNC_ACCESS_CLIENT_SECRET },
      body: JSON.stringify({ provider, modelo, skus }) });
    const j = await r.json().catch(() => null);
    if (r.status === 409) return { ocupado: true };
    if (!r.ok || !j) throw new Error(`Sincronizador ${r.status}${j && j.error ? ": " + j.error : r.status >= 300 && r.status < 400 ? ": Access no aceptó el token" : ""}`);
    return j;
  });
}

// Importar (Fase 4): llamada genérica al sincronizador con el mismo token de Access de Cotiza.
// Regresa { status, j }; los errores de red/Access se lanzan (la función los convierte en 424).
export async function sincronizador(env, ruta, { method = "POST", body, ms = 60000 } = {}, f = fetch) {
  if (!env.SYNC_ACCESS_CLIENT_ID || !env.SYNC_ACCESS_CLIENT_SECRET) throw new Error("Falta el token de Access del sincronizador en Cloudflare.");
  const base = (env.SYNC_URL || "https://sync.techkum.link").replace(/\/$/, "");
  return conTiempo(ms, async (signal) => {
    const r = await f(base + ruta, { method, signal, redirect: "manual",
      headers: { "content-type": "application/json", "CF-Access-Client-Id": env.SYNC_ACCESS_CLIENT_ID, "CF-Access-Client-Secret": env.SYNC_ACCESS_CLIENT_SECRET },
      body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null);
    if (r.status >= 300 && r.status < 400) throw new Error("Sincronizador: Access no aceptó el token");
    if (!j) throw new Error(`Sincronizador ${r.status}`);
    return { status: r.status, j };
  });
}

// Salud de la consulta para /api/health: se guarda solo cuando cambia (pocas escrituras al KV).
export async function anotarSalud(env, componente, ok, detalle = "") {
  try {
    const prev = (await env.KK.get("health:consulta", "json")) || {};
    const status = ok ? "ok" : "down";
    if (prev[componente] && prev[componente].status === status) return;
    prev[componente] = { status, detalle: ok ? "" : String(detalle).slice(0, 200), desde: new Date().toISOString() };
    await env.KK.put("health:consulta", JSON.stringify(prev));
  } catch { /* la salud nunca rompe la consulta */ }
}
