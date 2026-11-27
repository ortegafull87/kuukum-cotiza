// Pruebas del estado de existencia para el cliente (lib/existencias.js), sin servidor. Uso: npm run test:existencias
import { estadoExistencia, CAMPOS_EXISTENCIA } from "../lib/existencias.js";

let fails = 0;
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const ahora = new Date("2026-11-26T18:00:00Z"), horas = 24;
const odoo = (d) => d.toISOString().slice(0, 19).replace("T", " ");   // Odoo guarda datetime en UTC sin zona
const hace = (h) => odoo(new Date(ahora.getTime() - h * 3600e3));
const v = (o) => ({ x_disp_proveedor: 0, x_llegada_fecha: false, x_llegada_cantidad: 0, x_existencia_actualizada: false, x_existencia_fuente: false, ...o });

ok(CAMPOS_EXISTENCIA.length === 5 && CAMPOS_EXISTENCIA.includes("x_existencia_actualizada"), "CAMPOS_EXISTENCIA trae los 5 campos");
const r = [];
const caso = (nombre, vv, cant, esperado, extra = () => true) => {
  const e = estadoExistencia(vv, cant, ahora, horas); r.push(e);
  ok(e.estado === esperado && extra(e), `${nombre} → ${JSON.stringify(e)}`);
};
caso("sin lectura", v({}), 30, "por_confirmar");
caso("lectura de hace 25 h", v({ x_disp_proveedor: 100, x_existencia_actualizada: hace(25) }), 30, "por_confirmar");
caso("fresca y alcanza", v({ x_disp_proveedor: 100, x_existencia_actualizada: hace(2) }), 30, "disponible", (e) => !!e.actualizada);
caso("fresca, alcanza una parte", v({ x_disp_proveedor: 10, x_existencia_actualizada: hace(2) }), 30, "parcial");
caso("parcial con llegada", v({ x_disp_proveedor: 10, x_llegada_fecha: "2026-12-05", x_existencia_actualizada: hace(2) }), 30, "parcial",
  (e) => e.llegada_fecha === "2026-12-05");
caso("sin piezas con llegada", v({ x_disp_proveedor: 0, x_llegada_fecha: "2026-12-05", x_llegada_cantidad: 200, x_existencia_actualizada: hace(2) }), 30,
  "llegada", (e) => e.llegada_fecha === "2026-12-05");
caso("sin piezas ni llegada", v({ x_disp_proveedor: 0, x_existencia_actualizada: hace(2) }), 30, "agotado");
caso("sin cantidad pedida y con piezas", v({ x_disp_proveedor: 5, x_existencia_actualizada: hace(2) }), undefined, "disponible");
ok(r.every((e) => !("disponible" in e) && Object.values(e).every((x) => typeof x !== "number")), "ninguna respuesta trae la llave disponible ni un número de piezas");

if (fails) { console.log(`\n${fails} prueba(s) fallaron`); process.exit(1); }
console.log("\nTodas pasaron");
