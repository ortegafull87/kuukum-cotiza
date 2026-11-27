// Búsqueda de productos para Kumi (lib/bot-productos.js), sin servidor. Uso: npm run test:bot-productos
import { buscarParaBot, precioConIva, PROHIBIDAS } from "../lib/bot-productos.js";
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
    ex: { x_disp_proveedor: 40, x_llegada_fecha: "2026-12-15", x_llegada_cantidad: 300, x_existencia_actualizada: hace(2), x_existencia_fuente: "Prueba" } },
  { k: "10", id: 10, n: "Playera Unisex Algodón Blanca M", p: 180, c: 90, iva: false, code: "PLA-001", cat: "Ropa", dias: 6 }
];
// Muchos termos para probar el límite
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

if (fails) { console.log(`\n${fails} prueba(s) fallaron`); process.exit(1); }
console.log("\nTodas pasaron");
