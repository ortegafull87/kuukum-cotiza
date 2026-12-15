// Pruebas del proxy POST /api/revisar-diseno (sin red).
import { revisarDiseno } from "../functions/api/revisar-diseno.js";

let fails = 0;
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const envOk = { DISENO_API_URL: "https://n8n.techkum.link/webhook/revisar-diseno", DISENO_API_TOKEN: "tok-secreto-123" };

// 1. Falta configuración → 503
{
  const req = new Request("https://app.test/api/revisar-diseno", { method: "POST" });
  const res = await revisarDiseno(req, {}, {});
  ok(res.status === 503, "sin DISENO_API_URL/TOKEN responde 503");
}

// 2. Multipart sin archivo → 400
{
  const fd = new FormData();
  fd.append("tecnica", "Grabado láser");
  const req = new Request("https://app.test/api/revisar-diseno", { method: "POST", body: fd });
  const res = await revisarDiseno(req, envOk, {});
  ok(res.status === 400, "multipart sin archivo responde 400");
}

// 3. Archivo > 15 MB → 400
{
  const fd = new FormData();
  fd.append("archivo", new File([new Uint8Array(15 * 1024 * 1024 + 10)], "grande.png", { type: "image/png" }));
  const req = new Request("https://app.test/api/revisar-diseno", { method: "POST", body: fd });
  const res = await revisarDiseno(req, envOk, {});
  ok(res.status === 400 && /15 MB/.test((await res.json()).error), "archivo > 15 MB responde 400");
}

// 4. Multipart válido → reenvía con Bearer token y devuelve veredicto 200
{
  const fd = new FormData();
  fd.append("archivo", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "logo.png", { type: "image/png" }));
  fd.append("tecnica", "Grabado láser");
  fd.append("producto", "Termo");
  const req = new Request("https://app.test/api/revisar-diseno", { method: "POST", body: fd });
  let capturado = null;
  const fakeFetch = async (url, init) => {
    capturado = { url, auth: init.headers.authorization, isForm: init.body instanceof FormData, tecnica: init.body.get("tecnica"), producto: init.body.get("producto"), nombre: init.body.get("nombre") };
    return new Response(JSON.stringify({ veredicto: "apto", trabajo_arte: [], motivos: ["Logo limpio"], tecnico: { dpi_efectivo: 600 }, para_cliente: "Listo" }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const data = { log: {} };
  const res = await revisarDiseno(req, envOk, data, fakeFetch);
  const body = await res.json();
  ok(res.status === 200 && body.veredicto === "apto", "multipart válido devuelve 200 con veredicto");
  ok(capturado.url === envOk.DISENO_API_URL && capturado.auth === "Bearer tok-secreto-123" && capturado.isForm && capturado.tecnica === "Grabado láser" && capturado.producto === "Termo" && capturado.nombre === "logo.png",
    "reenvía FormData con Bearer token, técnica, producto y nombre");
  ok(data.log.folio === "diseno: logo.png", "anota folio en el log del servidor");
}

// 5. Falla upstream (n8n responde 500 o error de red) → 424
{
  const fd = new FormData();
  fd.append("archivo", new File([new Uint8Array([1, 2, 3])], "logo.png", { type: "image/png" }));
  const req = new Request("https://app.test/api/revisar-diseno", { method: "POST", body: fd });
  const res500 = await revisarDiseno(req, envOk, {}, async () => new Response(JSON.stringify({ error: "falló n8n" }), { status: 500 }));
  ok(res500.status === 424 && /falló n8n/.test((await res500.json()).error), "error HTTP de n8n responde 424");

  const fd2 = new FormData();
  fd2.append("archivo", new File([new Uint8Array([1, 2, 3])], "logo.png", { type: "image/png" }));
  const req2 = new Request("https://app.test/api/revisar-diseno", { method: "POST", body: fd2 });
  const resNet = await revisarDiseno(req2, envOk, {}, async () => { throw new Error("ECONNREFUSED"); });
  ok(resNet.status === 424, "error de red hacia n8n responde 424");
}

// 6. JSON con base64 válido → 200
{
  const req = new Request("https://app.test/api/revisar-diseno", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ archivo: { nombre: "logo.svg", base64: "PHN2Zz48L3N2Zz4=" }, partidas: [{ tecnica: "vinil" }] })
  });
  const res = await revisarDiseno(req, envOk, {}, async () => new Response(JSON.stringify({ veredicto: "apto", trabajo_arte: [], motivos: [], para_cliente: "OK" }), { status: 200 }));
  ok(res.status === 200 && (await res.json()).veredicto === "apto", "JSON con base64 también funciona");
}

// 7. Caché en KV: mismo archivo + técnica + producto (aunque cambie nombre) responde desde caché sin llamar a n8n
{
  const store = new Map();
  let lastTtl = null;
  const KK = {
    get: async (k, t) => { const v = store.get(k); return v ? (t === "json" ? JSON.parse(v) : v) : null; },
    put: async (k, v, opts) => { store.set(k, v); lastTtl = opts && opts.expirationTtl; }
  };
  const envKv = { ...envOk, KK };
  let llamadas = 0;
  const fakeFetch = async () => {
    llamadas++;
    return new Response(JSON.stringify({ veredicto: "apto", trabajo_arte: [], motivos: ["Logo ok"], tecnico: { dpi_efectivo: 600 }, para_cliente: "Listo" }), { status: 200 });
  };
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const makeReq = (nombre, tecnica, producto) => {
    const fd = new FormData();
    fd.append("archivo", new File([bytes], nombre, { type: "image/png" }));
    if (tecnica) fd.append("tecnica", tecnica);
    if (producto) fd.append("producto", producto);
    return new Request("https://app.test/api/revisar-diseno", { method: "POST", body: fd });
  };

  // Primera vez: miss → llama a n8n y guarda con TTL 12 h (43200 s)
  const r1 = await revisarDiseno(makeReq("logo.png", "Grabado láser", "Termo"), envKv, { config: { diseno_cache_horas: 12 }, log: {} }, fakeFetch);
  const b1 = await r1.json();
  ok(r1.status === 200 && !b1.desde_cache && llamadas === 1 && lastTtl === 43200, "caché miss llama a n8n y guarda con TTL 12 h (43200 s)");

  // Segunda vez: mismo archivo con otro nombre, misma técnica y producto → hit sin llamar a n8n
  const data2 = { config: { diseno_cache_horas: 12 }, log: {} };
  const r2 = await revisarDiseno(makeReq("IMG_9999.png", "Grabado láser", "Termo"), envKv, data2, fakeFetch);
  const b2 = await r2.json();
  ok(r2.status === 200 && b2.desde_cache === true && llamadas === 1 && /cache/.test(data2.log.folio), "mismo archivo + técnica + producto responde desde caché sin gastar tokens");

  // Tercera vez: misma imagen pero diferente producto → miss (llama a n8n)
  const r3 = await revisarDiseno(makeReq("logo.png", "Grabado láser", "Playera"), envKv, { config: { diseno_cache_horas: 12 }, log: {} }, fakeFetch);
  const b3 = await r3.json();
  ok(r3.status === 200 && !b3.desde_cache && llamadas === 2, "mismo archivo con otro producto no usa el caché del anterior");

  // Caché desactivada (diseno_cache_horas: 0) → siempre llama a n8n
  const r4 = await revisarDiseno(makeReq("logo.png", "Grabado láser", "Termo"), envKv, { config: { diseno_cache_horas: 0 }, log: {} }, fakeFetch);
  const b4 = await r4.json();
  ok(r4.status === 200 && !b4.desde_cache && llamadas === 3, "con diseno_cache_horas = 0 se salta el caché");

  // Falla transitoria de Claude → NO se guarda en caché
  const storeAntes = store.size;
  const r5 = await revisarDiseno(makeReq("logo.png", "Bordado", "Gorra"), envKv, { config: { diseno_cache_horas: 12 }, log: {} }, async () =>
    new Response(JSON.stringify({ veredicto: "revisar_persona", trabajo_arte: [], motivos: ["No se pudo revisar automáticamente: 529 overloaded"], para_cliente: "Lo revisa una persona." }), { status: 200 }));
  ok(r5.status === 200 && store.size === storeAntes, "falla transitoria de Claude no se guarda en caché");
}

if (fails) { console.log(`\n${fails} prueba(s) fallaron`); process.exit(1); }
console.log("\nTodas pasaron");
