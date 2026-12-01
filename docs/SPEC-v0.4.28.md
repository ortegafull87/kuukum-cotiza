# Cotiza 0.4.28 — Descuentos de 3 %, 8 % y 12 %

## Para qué
Eunice necesita descuentos intermedios para cerrar ventas sin regalar margen (por ejemplo, 3 % en un pedido grande).

## Qué cambia
- Paso 3, tarjeta «Descuento por volumen»: los botones pasan de 0/5/10/15/20 % a **0/3/5/8/10/12/15/20 %**.
- El cálculo no cambia: `q.desc` sigue siendo el porcentaje sobre el subtotal (`calc.js`), se manda a Odoo como `discount`
  en cada línea (`functions/api/sync.js`) y sale igual en el PDF y en el texto para WhatsApp.
- Novedad `0.4.28-descuentos`: una burbuja sobre el botón de 3 % que recuerda revisar «Tu ganancia».
