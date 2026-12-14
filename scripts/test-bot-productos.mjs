// Búsqueda de productos para Kumi (lib/bot-productos.js), sin servidor. Uso: npm run test:bot-productos
import { buscarParaBot, buscarEnIndice, indiceDeCatalogo, precioConIva, estadoExistencia, PROHIBIDAS } from "../lib/bot-productos.js";
import { catalogoBot, BOT_FRESCO_MS, _olvidarMemoriaBot } from "../lib/catalogo.js";
import { precioTramo, r2 } from "../public/js/calc.js";

let fails = 0;
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const ahora = new Date("2026-11-26T18:00:00Z");
const hace = (h) => new Date(ahora - h * 3600e3).toISOString().slice(0, 19).replace("T", " ");

// Catálogo como lo arma lib/catalogo.js (con costo y proveedores, que el bot nunca debe ver).
const gorraT = [[10, 150], [30, 140], [100, 130]];
const productos = [
  { k: "11", id: 11, n: "Gorra Bordada Negra", p: 150, c: 70, iva: true, code: "KU-GOR-A2148-NEG", t: gorraT, min: 10, cat: "Promocionales", dias: 6,
    prov: [{ n: "Geek Promocionales", code: "A090744" }, { n: "Cromografic", code: "1115A" }], col: { n: "Negro", hex: "#000000", l: "NEG" },
    ex: { x_prov_estado: "disponible", x_disp_proveedor: 40, x_llegada_fecha: "2026-12-15", x_existencia_actualizada: hace(2) } },
  { k: "10", id: 10, n: "Playera Unisex Algodón Blanca M", p: 180, c: 90, iva: false, code: "PLA-001", cat: "Ropa", dias: 6 }
];
for (let i = 0; i < 30; i++) productos.push({ k: "t" + i, id: 100 + i, n: `Termo Acero ${i}`, p: 200, c: 100, iva: true, code: `KU-TER-${i}`, cat: "Termos y tazas" });

const gorra = buscarParaBot(productos, "gorra", 30, ahora, 24, 10);
ok(gorra.length === 1 && gorra[0].k === "11", "«gorra» encuentra la gorra");
ok(gorra[0].precio_para_cantidad === precioConIva(precioTramo(gorraT, 30), true), `precio para 30 = precioConIva(tramo) → ${gorra[0].precio_para_cantidad}`);
ok(gorra[0].precio_para_cantidad === r2(140 * 1.16), "precio con IVA redondeado a centavos (igual que el PDF)");
ok(JSON.stringify(gorra[0].tramos) === JSON.stringify(gorraT.map(([d, p]) => [d, r2(p * 1.16)])), "tramos con IVA");
ok(gorra[0].existencia.estado === "disponible", "existencia: 40 piezas alcanzan para 30");
ok(buscarParaBot(productos, "gorra", 50, ahora, 24, 10)[0].existencia.estado === "parcial", "existencia: 40 no alcanzan para 50");
ok(gorra[0].sku === "KU-GOR-A2148-NEG" && gorra[0].color === "Negro" && gorra[0].min === 10 && gorra[0].categoria === "Promocionales", "sku, color, mínimo y categoría");
ok(gorra[0].dias === 6, "trae los días de entrega del producto");
const playera = buscarParaBot(productos, "PLA-001", 5, ahora, 24, 10);
ok(playera.length === 1 && playera[0].precio_para_cantidad === 180 && playera[0].iva === false, "SKU exacto; sin IVA en Odoo → precio sin IVA");
ok(playera[0].existencia.estado === "por_confirmar", "sin lectura → por_confirmar");
ok(buscarParaBot(productos, "zzz", 5, ahora, 24, 10).length === 0, "«zzz» → []");
ok(buscarParaBot(productos, "termo", 5, ahora, 24, 50).length === 10, "límite 50 se recorta a 10");
ok(buscarParaBot(productos, "A090744", 5, ahora, 24, 10).length === 0, "el código de proveedor no encuentra nada");
ok(buscarParaBot(productos, "Cromografic", 5, ahora, 24, 10).length === 0, "el nombre de proveedor no encuentra nada");

// Mapeo de x_prov_estado (sincronizador diario + manuales) a los 5 estados del contrato de Kumi.
{
  const e = (v, cant = 10) => estadoExistencia(v, cant, ahora, 24);
  ok(e({ x_prov_estado: "disponible" }).estado === "disponible", "manual marcado disponible (sin conteo) → disponible");
  ok(e({ x_prov_estado: "sobre_pedido", x_existencia_actualizada: hace(1) }).estado === "por_confirmar", "sobre_pedido sin llegada → por_confirmar");
  const spL = e({ x_prov_estado: "sobre_pedido", x_llegada_fecha: "2026-12-20", x_existencia_actualizada: hace(1) });
  ok(spL.estado === "llegada" && spL.llegada_fecha === "2026-12-20", "sobre_pedido con llegada → llegada + fecha");
  ok(e({ x_prov_estado: "desconocido", x_existencia_actualizada: hace(1) }).estado === "por_confirmar", "desconocido sin llegada → por_confirmar (nunca disponible)");
  ok(e({ x_prov_estado: "agotado", x_existencia_actualizada: hace(1) }).estado === "agotado", "agotado sin llegada → agotado");
  ok(e({ x_prov_estado: "agotado", x_llegada_fecha: "2026-12-22", x_existencia_actualizada: hace(1) }).estado === "llegada", "agotado con llegada → llegada");
  ok(e({ x_prov_estado: "disponible", x_disp_proveedor: 100, x_existencia_actualizada: hace(30) }).estado === "por_confirmar", "lectura automática vencida (>24h) → por_confirmar");
  ok(e({ x_disp_proveedor: 20, x_existencia_actualizada: hace(1) }, 10).estado === "disponible", "fallback sin x_prov_estado con lectura vigente → disponible");
}

// Orden por relevancia y un resultado por modelo.
const conOrden = [];
for (const [i, col] of ["Azul", "Celeste", "Lila", "Negro", "Rosa", "Verde", "Gris", "Rojo", "Blanco", "Café", "Amarillo"].entries())
  conOrden.push({ k: "a" + i, id: 200 + i, tpl: 50, n: `Agendario Madison con bolígrafo (${col})`, p: 165, iva: true, code: `KA002${i}`, cat: "Agendas y agendarios", col: { n: col } });
conOrden.push({ k: "b1", id: 300, tpl: 60, n: "Bolígrafo Metálico Slim (Azul)", p: 20, iva: true, code: "KB001A", cat: "Bolígrafos", t: [[1, 20], [100, 15], [500, 12]], col: { n: "Azul" } });
conOrden.push({ k: "b2", id: 301, tpl: 60, n: "Bolígrafo Metálico Slim (Negro)", p: 20, iva: true, code: "KB001N", cat: "Bolígrafos", t: [[1, 20], [100, 15], [500, 12]], col: { n: "Negro" } });
conOrden.push({ k: "b3-tec7", id: 302, tpl: 61, n: "Bolígrafo Eco · Grabado láser", p: 30, iva: true, code: "KB002", cat: "Bolígrafos" });
conOrden.push({ k: "b3-tec8", id: 302, tpl: 61, n: "Bolígrafo Eco · Tampografía", p: 25, iva: true, code: "KB002", cat: "Bolígrafos" });
const bol = buscarParaBot(conOrden, "boligrafo", 200, ahora, 24, 10);
ok(bol[0] && bol[0].nombre.startsWith("Bolígrafo Metálico"), "«boligrafo»: primero los bolígrafos, no los agendarios con bolígrafo → " + (bol[0] && bol[0].nombre));
ok(bol.filter((p) => /Agendario/.test(p.nombre)).length === 1, "un solo resultado por modelo (los 11 colores del agendario cuentan como 1)");
ok(bol.length === 4, `bolígrafo Metálico, Eco láser, Eco tampografía y el agendario → ${bol.length}`);
const slim = bol.find((p) => /Metálico/.test(p.nombre));
ok(slim && Array.isArray(slim.colores) && slim.colores.map((c) => c.color).join() === "Azul,Negro" && slim.colores.every((c) => c.k && c.existencia),
  "el modelo trae sus colores con su clave k y su existencia");
ok(slim && slim.precio_para_cantidad === precioConIva(15, true), "precio por cantidad del tramo de 100 → " + (slim && slim.precio_para_cantidad));
ok(bol.filter((p) => /Eco/.test(p.nombre)).length === 2, "cada técnica del mismo producto sigue siendo un resultado aparte (cambia el precio)");
ok(gorra[0].colores === undefined, "con un solo color no se agrega «colores»");

{ // Como escribe la gente: plurales, género, sinónimos y frases largas.
  const c = [
    { k: "p1", id: 1, n: "Playera Gildan. Negro. 100% Algodón. 1/DTF/AN. M - H", p: 1, cat: "Ropa", code: "R-1" },
    { k: "p2", id: 2, n: "Playera Gildan. Blanca. 100% Algodón. Cuello V. CH-M", p: 1, cat: "Ropa", code: "KU-R-2" },
    { k: "t1", id: 3, n: "Termo Tower (Azul)", p: 1, cat: "Termos y tazas", code: "T-1" },
    { k: "t2", id: 4, n: "Taza térmica Candel (Blanco)", p: 1, cat: "Termos y tazas", code: "T-2" },
    { k: "b1", id: 5, n: "Bolígrafo Slim (Azul)", p: 1, cat: "Bolígrafos", code: "B-1" },
    { k: "l1", id: 6, n: "Libreta ecológica", p: 1, cat: "Agendas y agendarios", code: "L-1" },
    { k: "g1", id: 7, n: "Gorra Urban (Gris)", p: 1, cat: "Gorras", code: "G-1" } ];
  const b = (q) => buscarParaBot(c, q, 5, ahora, 24, 10), ks = (q) => b(q).map((x) => x.k).join();
  ok(ks("playeras") === ks("playera") && b("playeras").length === 2, "«playeras» = «playera» → " + ks("playeras"));
  ok(ks("playeras negras") === "p1" && ks("playera negra") === "p1", "«playeras negras» encuentra la «Negro» → " + ks("playeras negras"));
  ok(b("tazas")[0].k === "t2", "«tazas»: primero las tazas, no los termos → " + ks("tazas"));
  ok(b("termos")[0].k === "t1" && ks("termo") === "t1,t2", "«termos»: primero los termos → " + ks("termos"));
  ok(ks("libretas") === "l1" && ks("LIBRETAS ecológicas") === "l1" && ks("boligrafos") === "b1", "libretas, bolígrafos");
  ok(ks("plumas") === "b1" && ks("camisetas") === ks("playera") && ks("cachuchas") === "g1", "sinónimos: pluma, camiseta, cachucha");
  ok(ks("gorra gris") === "g1", "«gris» no se toma como plural");
  const larga = b("playera algodón blanca cuello redondo");
  ok(larga[0] && larga[0].k === "p2" && larga[0].no_coincide.join() === "redondo", "frase larga: la más parecida, y dice qué no coincide");
  ok(b("playeras negras").every((x) => x.no_coincide === undefined), "coincidencia completa: sin «no_coincide»");
  ok(!b("piñata de unicornio azul").length && !b("custom bar").length && !b("llavero azul").length && !b("azul").every((x) => x.no_coincide), "si el producto no existe, sigue vacío aunque coincida el color");
  ok(ks("quiero 10 termos personalizados con mi logo").startsWith("t1"), "quita relleno");
  ok(ks("KU-R-2") === "p2", "el SKU exacto sigue igual");
}

// Recorrido profundo: ninguna llave prohibida ni nombre de proveedor
const todo = [...gorra, ...buscarParaBot(productos, "termo", 5, ahora, 24, 10), ...playera];
const malas = [];
const recorre = (x, ruta) => {
  if (Array.isArray(x)) x.forEach((v, i) => recorre(v, `${ruta}[${i}]`));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (PROHIBIDAS.includes(k)) malas.push(`${ruta}.${k}`); recorre(v, `${ruta}.${k}`); }
  else if (typeof x === "string" && /geek promocionales|cromografic/i.test(x)) malas.push(`${ruta}=${x}`);
};
recorre(todo, "r");
ok(malas.length === 0, "sin llaves prohibidas ni nombres de proveedor" + (malas.length ? ": " + malas.join(", ") : ""));
ok(["c", "prov", "costo", "standard_price", "purchase_price", "x_costo_desglose"].every((k) => PROHIBIDAS.includes(k)), "PROHIBIDAS trae las 6 llaves de la spec");

// Índice en memoria: misma respuesta que buscarParaBot, y se rehace solo si cambia el catálogo.
{
  const cat = { at: "2026-11-30T09:00:00Z", productos };
  const i1 = indiceDeCatalogo(cat);
  ok(JSON.stringify(buscarEnIndice(i1, "gorra", 30, ahora, 24, 10)) === JSON.stringify(gorra), "con índice: mismo resultado que buscarParaBot");
  ok(indiceDeCatalogo({ ...cat }) === i1 && indiceDeCatalogo({ ...cat, at: "2026-11-30T09:10:00Z" }) !== i1, "el índice se reusa con el mismo catálogo y se rehace con uno nuevo");
  ok(buscarEnIndice(i1, "A090744", 5, ahora, 24, 10).length === 0, "con índice tampoco encuentra por código de proveedor");
}

// catalogoBot: el guardado no vence; si es viejo se contesta con él y se recarga en segundo plano (una vez).
{
  const kv = new Map(), puts = [];
  const env = { KK: { get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v, o) => { puts.push([k, o]); kv.set(k, v); } } };
  const t0 = Date.parse("2026-11-30T10:00:00Z");
  kv.set("bot:catalogo", JSON.stringify({ at: new Date(t0 - BOT_FRESCO_MS - 60e3).toISOString(), productos }));
  const tareas = [];
  _olvidarMemoriaBot();
  const viejo = await catalogoBot(env, {}, null, (p) => tareas.push(p), t0);
  ok(viejo.productos.length === productos.length, "catálogo viejo: contesta con él sin esperar a Odoo");
  ok(tareas.length === 1 && kv.get("bot:catalogo:recargando") === "1", "y deja una sola recarga en segundo plano, con candado");
  await Promise.allSettled(tareas);
  _olvidarMemoriaBot();
  await catalogoBot(env, {}, null, (p) => tareas.push(p), t0 + 1000);
  ok(tareas.length === 1, "con el candado puesto no se recarga otra vez");
  const n = puts.length;
  await catalogoBot(env, {}, null, (p) => tareas.push(p), t0 + 2000);
  ok(puts.length === n, "dentro de 2 minutos sale de memoria, sin leer ni escribir KV");
  ok(!puts.some(([k, o]) => k === "bot:catalogo" && o && o.expirationTtl), "el catálogo se guarda sin vencimiento");
}

if (fails) { console.log(`\n${fails} prueba(s) fallaron`); process.exit(1); }
console.log("\nTodas pasaron");
