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

if (fails) { console.log(`\n${fails} prueba(s) fallaron`); process.exit(1); }
console.log("\nTodas pasaron");
