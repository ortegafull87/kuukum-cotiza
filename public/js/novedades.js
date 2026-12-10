// Recorridos guiados de novedades (Driver.js, en public/vendor/driver.js). La primera vez que ella llega a la pantalla
// donde ocurrió un cambio, 1–3 burbujas lo explican; si ya lo vio o lo saltó, no vuelve a salir.
// Los vistos viven en localStorage (kk_tours) y nunca se borran al reparar ni al actualizar.
import { ls, logError } from "./store.js?v=0.4.34";

// Una entrada por cambio visible. El id nunca se reutiliza ni se cambia (es lo que se guarda como "visto").
// Se conservan las de las últimas ~3 versiones; las más viejas se borran del archivo.
export const NOVEDADES = [
  {
    id: "0.4.31-importar",
    titulo: "Importar a Odoo",
    ruta: "#/consulta/",
    pasos: [
      { el: "#im-abrir", titulo: "Importar a Odoo",
        texto: "Nuevo: si el modelo todavía no está en Odoo, impórtalo desde aquí con todos sus colores, costo, existencias, fotos y precio por defecto. Primero revisas; no se escribe nada hasta que tocas «Importar»." }
    ]
  },
  {
    id: "0.4.31-importar-revision",
    titulo: "Revisar antes de importar",
    ruta: "#/consulta/",
    pasos: [
      { el: "#im-colores", titulo: "Cada color y su color de Odoo",
        texto: "La app propone el color de Odoo (con su letra para el SKU). Si un color no existe o no tiene letra, elige uno parecido o déjalo fuera. Puedes marcar «Recordar» para que la próxima vez salga solo." },
      { el: "#im-tecnicas", titulo: "Técnicas",
        texto: "Marca las técnicas con las que se vende; la primera es la que la tienda muestra. Una técnica sin costo en Odoo no se puede elegir (no saldría bien el precio)." },
      { el: "#im-enviar", titulo: "Importar",
        texto: "Se crea en Odoo «En revisión»: no sale a la tienda hasta que retoques la descripción y prendas «Pendiente de subir». Tarda menos de un minuto y puedes salir mientras tanto." }
    ]
  },
  {
    id: "0.4.31-importando",
    titulo: "Agregar a cotización mientras se importa",
    ruta: "#/consulta/",
    pasos: [
      { el: "#im-agregar", titulo: "Agregar a cotización",
        texto: "No tienes que esperar: te lleva a tu cotización en curso con el producto como «precio pendiente», y se completa solo con el precio de Odoo cuando termina la importación." }
    ]
  },
  {
    id: "0.4.34-ver-proveedor",
    titulo: "La pieza en el sitio del proveedor",
    ruta: "#/consulta/",
    pasos: [
      { el: "#im-proveedor", titulo: "Ver en el proveedor",
        texto: "Abre la página de esta pieza en el sitio del proveedor, para revisarla o pedirla. El mismo link queda en Odoo, en la pestaña Compra del producto." }
    ]
  },
  {
    id: "0.4.33-color-nuevo",
    titulo: "Crear un color que no existe en Odoo",
    ruta: "#/consulta/",
    pasos: [
      { el: ".im-nuevo", titulo: "Color nuevo",
        texto: "Este color del proveedor no existe en Odoo. Revisa el nombre, el código del SKU (1 o 2 letras; ya viene uno libre) y el color: se crea en Odoo al importar y la próxima vez se reconoce solo." }
    ]
  },
  {
    id: "0.4.32-cotizar",
    titulo: "Cotizar lo que acabas de importar",
    ruta: "#/consulta/",
    pasos: [
      { el: "#im-agregar", titulo: "Cotizar",
        texto: "Ya terminó la importación: este botón agrega el color a tu cotización en curso (o a una nueva) con su precio y te lleva a ella." }
    ]
  },
  {
    id: "0.4.31-linea-pendiente",
    titulo: "Precio pendiente",
    ruta: "#/nueva",
    pasos: [
      { el: "#linea-pend", titulo: "Importando, precio pendiente",
        texto: "Esta línea toma su precio sola en cuanto Odoo termina. Mientras tanto puedes cambiar las piezas y seguir con la cotización, pero no se puede guardar ni compartir el PDF: así nunca sale una cotización sin precio." }
    ]
  },
  {
    id: "0.4.29-consulta-ajustes",
    titulo: "Consultar proveedor",
    ruta: "#/ajustes",
    pasos: [
      { el: "#btn-consulta", titulo: "Consultar proveedor",
        texto: "Nuevo: busca un producto del proveedor (Promo Opción, Doble Vela…) por SKU, nombre o categoría y ve su costo, cuántas piezas tienen hoy, la foto y tu costo real con la técnica. Es solo para ti: aquí se ven costos, no precios de venta." }
    ]
  },
  {
    id: "0.4.29-consulta",
    titulo: "Buscar en proveedores",
    ruta: "#/consulta",
    pasos: [
      { el: "#cs-q", titulo: "Pega el SKU que te llegó",
        texto: "Por ejemplo GL5010-07 o ANF 065 A. También puedes escribir el nombre («bolígrafo metálico») o la categoría. Sale un renglón por modelo con todos sus colores juntos." }
    ]
  },
  {
    id: "0.4.29-consulta-modelo",
    titulo: "Existencias y costo real",
    ruta: "#/consulta/",
    pasos: [
      { el: "#cs-estado", titulo: "Existencias al momento",
        texto: "Primero ves lo último guardado. Si tiene más de 2 horas, la app le pregunta al proveedor sola (en Doble Vela tarda unos 10 segundos) y mientras tanto puedes seguir viendo. Si el proveedor no responde, se queda el dato anterior con su fecha." },
      { el: "#cs-stock", titulo: "Cuántas hay",
        texto: "Disponible, En tránsito (con piezas por llegar y fecha) o Agotado. «Sin dato» quiere decir que no se pudo saber: no es lo mismo que agotado." },
      { el: "#cs-real", titulo: "Tu costo real",
        texto: "Elige la técnica y ves la pieza sin IVA más el costo de la técnica en Odoo, sin y con IVA. Si una técnica dice «sin costo», hay que capturar su costo en Odoo." }
    ]
  },
  {
    id: "0.4.28-descuentos",
    titulo: "Más opciones de descuento",
    ruta: "#/nueva",
    pasos: [
      { el: 'button[data-act="desc"][data-v="3"]', titulo: "Descuentos de 3 %, 8 % y 12 %",
        texto: "Ahora también puedes dar 3 %, 8 % o 12 % de descuento, además de 5 %, 10 %, 15 % y 20 %. Revisa «Tu ganancia» antes de mandarla: el descuento sale de tu margen." }
    ]
  },
  {
    id: "0.4.26-tecnica",
    titulo: "Precio con la técnica incluida",
    ruta: "#/nueva",
    pasos: [
      { el: "button.dashed[data-act=openSheet]", titulo: "Elige la técnica en el buscador",
        texto: "Algunos productos ahora salen una vez por técnica, por ejemplo «Bolígrafo Láser · Grabado láser». El precio por cantidad ya trae la pieza y la técnica sumadas, igual que en la tienda; ya no hace falta agregar la técnica aparte." }
    ]
  },
  {
    id: "0.4.25-comparativa",
    titulo: "Cotización comparativa",
    ruta: "#/nueva",
    pasos: [
      { el: "#comparativa", titulo: "Cotización comparativa",
        texto: "Para que el cliente compare la misma pieza con 20, 50 o 100 piezas. Cada renglón sale como opción con su SKU y su total con IVA, no se suman y el PDF dice que no es válida para facturación. Se activa aquí, o sola cuando agregas un producto que ya estaba." },
      { el: "#mini3", titulo: "Opciones",
        texto: "Aquí ves cada opción con y sin IVA. Cuando el cliente elija, abre la cotización y toca «Convertir en formal»: se hace la siguiente revisión ya con total, anticipo y datos de pago." }
    ]
  },
  {
    id: "0.4.24-mismo-producto",
    titulo: "Mismo producto, varias cantidades",
    ruta: "#/nueva",
    pasos: [
      { el: "button.dashed[data-act=openSheet]", titulo: "Mismo producto, varias cantidades",
        texto: "Si agregas un producto que ya está en la cotización, ahora entra en otro renglón en vez de sumarse. Así puedes cotizar la misma pluma con 20, 50 y 100 piezas y el cliente compara; cada renglón toma el precio de su cantidad." }
    ]
  },
  {
    id: "0.4.21-guia-sku",
    titulo: "Guía de SKU",
    ruta: "#/ajustes",
    pasos: [
      { el: "#btn-guia-sku", titulo: "Guía de SKU",
        texto: "¿Qué significa cada letra del SKU? Aquí está la guía con las categorías y los colores. También la abres tocando el SKU de cualquier producto en el buscador o en la Ficha (i), donde además ves el código de cada proveedor para copiarlo." }
    ]
  },
  {
    id: "0.4.20-buscador-sku",
    titulo: "Buscar por SKU",
    ruta: "#/nueva",
    // Los recorridos no salen con la hoja abierta: se apunta al botón que abre el buscador.
    pasos: [
      { el: "button.dashed[data-act=openSheet]", titulo: "Buscar por SKU",
        texto: "Ahora puedes pegar en el buscador el SKU que te llega por WhatsApp, el código del proveedor, el nombre o la categoría. Mientras escribes, los filtros se esconden para que veas más resultados; puedes cambiarlo en Ajustes." }
    ]
  },
  {
    id: "0.4.14-ficha-rangos",
    titulo: "Ficha y precio por cantidad",
    ruta: "#/nueva",
    pasos: [
      { el: ".line .info-btn", titulo: "Ficha del producto",
        texto: "Toca el botón morado (i) para ver las fotos del producto y su tabla de precio por cantidad, con y sin IVA. Abajo de la foto puedes compartirla por WhatsApp o abrir el producto en la tienda." },
      { el: ".line .tramo", titulo: "Precio por cantidad",
        texto: "En los productos con logo incluido, el precio cambia solo según las piezas. Si escribes un precio a mano, se respeta; para regresar al de Odoo toca «volver al tramo»." },
      { el: '.line [data-f="q"]', titulo: "Cantidad mínima",
        texto: "Al agregarlo arranca en el mínimo programado. Puedes poner menos: solo te aparecerá un aviso." }
    ]
  },
  {
    id: "0.4.6-margen",
    titulo: "Ganancia por producto",          // se lista en Ajustes
    ruta: "#/nueva",                           // prefijo de location.hash donde aplica
    pasos: [
      { el: '.line [data-f="c"]', titulo: "Tu costo",
        texto: "Empieza aquí: escribe lo que te cuesta a ti." },
      { el: '.line [data-f="m"]', titulo: "Ganancia %",
        texto: "Escribe cuánto quieres ganar y el precio se calcula solo. Es el % sobre la venta, el mismo de “Tu ganancia” abajo. Verde 45% o más, amarillo 30–44%, rojo menos de 30%." },
      { el: '.line [data-f="p"]', titulo: "Precio unitario",
        texto: "¿Prefieres poner el precio? Escríbelo y el % se ajusta. Si cambias el costo, se respeta lo último que escribiste." }
    ]
  }
];

let activo = false;
const vistos = () => ls.get("tours", []);
function marcarVisto(id) { const v = vistos(); if (!v.includes(id)) ls.set("tours", [...v, id]); }
const visible = (sel) => { const el = document.querySelector(sel); return el && el.getClientRects().length ? el : null; };

// Algo en pantalla que un recorrido no debe tapar: escáner, hoja inferior, botón cargando, rescate o app en segundo plano.
function pantallaOcupada() {
  return document.visibilityState !== "visible" || !!document.querySelector(".scanner, #sheet-root > *, #guia-root > *, .loading, [aria-busy=\"true\"], #kk-rescue");
}

// Se llama al final de cada render. `ocupada()` dice si la app está en algo que no se debe interrumpir (p. ej. un envío).
export function maybeTour(ocupada = () => false) {
  setTimeout(() => {
    if (activo || ocupada() || pantallaOcupada()) return;
    const v = vistos();
    const n = NOVEDADES.find((x) => !v.includes(x.id) && location.hash.startsWith(x.ruta) && visible(x.pasos[0].el));
    if (n) startTour(n.id);
  }, 400);
}

// forzar (desde Ajustes): ignora los vistos, no exige que existan los elementos y no cambia la marca de visto.
export function startTour(id, { forzar = false } = {}) {
  const n = NOVEDADES.find((x) => x.id === id);
  if (!n || activo || !(window.driver && window.driver.js && window.driver.js.driver)) return;
  activo = true;
  try {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // cierra el teclado
    const d = window.driver.js.driver({
      showProgress: true, progressText: "{{current}} de {{total}}",
      nextBtnText: "Siguiente", prevBtnText: "Atrás", doneBtnText: "Entendido", closeBtnLabel: "Cerrar",
      allowClose: true, overlayClickBehavior: "close", smoothScroll: true, stagePadding: 6,
      // Pasos cuyo elemento no está en pantalla salen como burbuja centrada.
      steps: n.pasos.map((p) => ({ element: visible(p.el) || undefined, popover: { title: p.titulo, description: p.texto } })),
      onDestroyed: () => { activo = false; if (!forzar) marcarVisto(n.id); }
    });
    d.drive();
  } catch (e) {
    // Un recorrido roto no se vuelve a intentar.
    activo = false;
    logError({ tipo: "tour", mensaje: `${n.id}: ${e.message || e}` });
    marcarVisto(n.id);
  }
}
