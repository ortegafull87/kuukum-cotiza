# Kumi cotiza desde Odoo — diseño (26 nov 2026)

Estado: **aprobado por Victor el 26 nov 2026.**

## Por qué
Kumi ya atiende el WhatsApp de Kuu Kum (+52 442 616 9021) a través de Chatwoot → n8n → Groq, pero solo platica: no sabe precios ni existencias, así que todo lo que es cotizar termina con Eunice.
Hoy Eunice cotiza a mano en Kuukum Cotiza y, para saber si hay un producto, le llama al proveedor.
Meta de Victor: que Kumi consulte productos, precios y existencias, arme la cotización en Odoo, mande **el mismo PDF que hoy sale de Cotiza** y deje a Eunice solo los clientes difíciles.
Restricción de origen: la llave de Odoo es la de Loida y tiene mucho poder. No se crea otro usuario de Odoo y la llave no sale de Cloudflare: Kumi entra por un **proxy dentro de kuukum-cotiza** que solo permite lo que Kumi necesita.

## Metas / no-metas / anti-metas
- Metas:
  - **Fuente de existencias de proveedor** en Odoo, una sola para Odoo, Cotiza y la tienda. En este proyecto solo se crea y se lee; quien la alimenta viene después.
  - Proxy `/api/bot/*` en kuukum-cotiza con token propio: buscar productos (precio por volumen, técnicas y existencia) y crear cotizaciones en borrador.
  - El PDF de Cotiza generado en el servidor, idéntico al del teléfono.
  - Kumi (n8n) usa el proxy como herramientas: busca, cotiza y, con aprobación de un agente, manda el PDF por WhatsApp.
  - Handoff de los casos difíciles directo a Eunice en Chatwoot.
- No-metas (por ahora):
  - Quién alimenta la existencia: el proceso que leerá los micrositios de proveedores y el cambio de la sincronización de USB a los campos nuevos.
  - Que la tienda (geek-sync) y la app de Cotiza muestren la existencia nueva. La fuente queda lista para ellas.
  - Cotizaciones comparativas, descuentos, revisiones (`-R2`) y "Producto libre" hechos por Kumi.
  - Confirmar pedidos, cobrar anticipos o facturar.
  - Pasar Kumi a modo automático: este proyecto termina en modo supervisado.
- Anti-metas (si pasa esto, falló aunque funcione):
  - Que Kumi diga un precio, una existencia o un tiempo que no salió de Odoo, o un precio distinto al que daría Cotiza.
  - Que Kumi vea o diga **costos, márgenes, nombres o códigos de proveedor**.
  - Que el token del bot permita algo fuera de su lista (leer facturas, confirmar, borrar, cambiar precios).
  - Que un PDF le llegue al cliente sin que una persona lo haya aprobado.
  - Que Kumi cree una cotización sin que el cliente haya confirmado el resumen **y** dicho que sí la quiere, o con algo distinto a lo que confirmó.
  - Que una cotización de Kumi se vea distinta o no pase **Verificar sello** en Cotiza.
  - Duplicar cotizaciones en Odoo por reintentos.
  - Que cotizaciones de prueba ensucien el Odoo real.

## Contexto actual (lo que ya existe)
- **Kumi**: workflow de n8n `KumiChatwootBot1` en la Mac (`https://n8n.kuukum.mx`), con los nodos "Configuración" (`modo`, `modelo`) y "Contexto" (prompt). Está en modo **supervisado**: deja una nota privada con su sugerencia y guarda en la memoria lo que el agente envía de verdad. La Data Table "Kumi entrenamiento" guarda cada pareja sugerencia/respuesta. El modelo es Groq `openai/gpt-oss-120b`. El Agent Bot de Chatwoot "Kumi" (id 1) responde con su propio token.
- **kuukum-cotiza**: Cloudflare Pages Functions con `ODOO_API_KEY` (la llave de Loida) como secreto.
  - `functions/api/catalogo.js` arma el catálogo con precios por volumen y técnicas. Responde también con costo (`c`) y códigos de proveedor (`prov`).
  - `functions/api/sync.js` crea la `sale.order` en borrador: busca o crea el cliente por teléfono, pone el canal y es idempotente por `uuid` en KV.
  - `lib/core.js → sealFor(env, email, q, t)` sella del lado del servidor con una llave derivada por correo. `config.prefijos` da la letra del folio.
  - `public/js/pdf.js` arma el PDF con jsPDF + autotable + qrcode en el navegador.
  - `_middleware.js` exige la sesión de Google en todo `/api/*` salvo `/api/auth/*`.
- **Existencias hoy**: Odoo no lleva inventario: ningún producto vendible es almacenable. Hay dos campos con nombre heredado de Geek en `product.product`: `x_geek_disponible` (entero) y `x_geek_llegada` (texto). geek-sync los llena para USB Technology. **Geek sale de la ecuación como proveedor de promocionales** (decisión de Victor, 26 nov 2026); se queda solo como taller de técnicas.
- **Chatwoot** manda al bot todos los mensajes de la bandeja: entrantes, salientes y notas privadas, con `sender.type` (`contact`, `user`, `agent_bot`). Acepta adjuntos al crear mensajes. Eunice es Loida Eunice Godínez Reyna, el agente `id 1` de la cuenta 1.

## Enfoques considerados

### Dónde vive la fuente de existencias
- **A. Campos en Odoo (elegida por Victor).** Odoo es el centro: Eunice lo ve en el producto, Cotiza y Kumi lo leen por el proxy y la tienda por geek-sync. Desventaja: quien alimenta escribe en Odoo; se resuelve con un endpoint del proxy que solo escribe esos campos.
- B. Base propia en Cloudflare D1. Rápida y con historial, pero Odoo no la ve. Va contra "una sola fuente global". Descartada.
- C. D1 más un resumen en Odoo. Más de lo que hace falta hoy; se puede llegar ahí desde A. Descartada.

Dentro de A se propuso reusar `x_geek_*`. Como Geek sale de la ecuación, se crean campos con nombres genéricos (ver abajo) y los `x_geek_*` se retiran cuando la tienda y USB pasen a los nuevos (no-meta de este proyecto).

### Dónde vive el proxy
- **Dentro de kuukum-cotiza (elegida por Victor).** La llave ya está ahí y se reusan el catálogo, los precios, el sello, los folios y el PDF.
- Servicio nuevo en la Mac. Habría que copiar la llave fuera de Cloudflare y duplicar la lógica. Descartada.

## Diseño

### 1. Fuente de existencias (Odoo, `product.product`)
Campos nuevos, por variante porque la existencia cambia por color:

| Campo | Tipo | Significado |
|---|---|---|
| `x_disp_proveedor` | entero | Piezas disponibles con el proveedor en la última lectura. |
| `x_llegada_fecha` | fecha | Fecha de la próxima llegada que reporta el proveedor (vacía si no hay). |
| `x_llegada_cantidad` | entero | Piezas de esa próxima llegada. |
| `x_existencia_actualizada` | fecha y hora (UTC) | Cuándo se leyó. **Vacío = nunca se ha leído.** |
| `x_existencia_fuente` | texto | De dónde salió (p. ej. "USB Technology API", "Micrositio <proveedor>"). |

Reglas de lectura, en un solo lugar (`lib/existencias.js`) para que Cotiza, Kumi y la tienda digan lo mismo:
- `fresca` si `x_existencia_actualizada` tiene menos de `existencia_horas_frescura` (configuración de Cotiza; **propuesto: 24 h**).
- Estado para el cliente:
  - `disponible`: fresca y alcanza la cantidad pedida.
  - `parcial`: fresca, pero alcanza solo una parte.
  - `llegada`: no alcanza, pero hay `x_llegada_fecha`.
  - `por_confirmar`: sin dato o dato viejo.
  - `agotado`: fresca, con 0 piezas y sin llegada.
- Kumi nunca dice el número exacto de piezas del proveedor, solo si alcanza para lo que pide el cliente. Así no se expone el inventario del proveedor.

Los campos se crean con un script del repo (`scripts/odoo-campos-existencia.mjs`) que usa la llave por `wrangler` en local, idempotente: solo crea los que falten. Se corre una vez con el visto bueno de Victor.

**Endpoint para quien alimenta (se construye ahora, se usa después):** `POST /api/existencias` con su propio token (`FEEDER_TOKEN`).
- Cuerpo: `{ fuente, filas: [{ sku | id, disponible, llegada_fecha?, llegada_cantidad? }] }`.
- Solo puede escribir esos 5 campos. `x_existencia_actualizada` la pone el servidor.
- Máximo 500 filas por llamada. Los SKU desconocidos se regresan en `no_encontrados`, sin error.

### 2. Proxy del bot: `/api/bot/*`
- **Autenticación:** `_middleware.js` deja pasar `/api/bot/*` sin cookie si trae `Authorization: Bearer <BOT_TOKEN>`. `BOT_TOKEN` es un secreto nuevo de Pages, comparado en tiempo constante. `/api/existencias` hace lo mismo con `FEEDER_TOKEN`. Los demás `/api/*` no cambian.
- **Identidad de Kumi:** correo `kumi@kuukum.mx` (no tiene que existir el buzón), letra de folio `B` en `config.prefijos`. No entra en `usuarios_permitidos`: el token del bot no abre la app.
- **Lista cerrada de operaciones** (cualquier otra ruta bajo `/api/bot/` responde 404):

`GET /api/bot/productos?q=<texto>&cantidad=<n>&limite=<≤10>`
- Busca como el buscador de Cotiza: SKU nuevo y anterior, nombre y categoría. Usa el catálogo de `catalogo.js` (cacheado en KV unos 10 min para no pegarle a Odoo en cada mensaje).
- Responde **solo**: `k` (clave de la opción), `sku`, `nombre` (con la técnica si aplica), `categoria`, `color`, `iva`, `min` (mínimo de piezas), `tramos` (`[[piezas, precio c/u con IVA]]`, redondeado como en la ficha), `precio_para_cantidad` (si viene `cantidad`) y `existencia` (`{ estado, llegada_fecha?, actualizada? }`).
- **Nunca** devuelve `c`, `prov`, `x_costo_desglose` ni nombres de proveedor. Hay una prueba que recorre la respuesta y falla si aparece alguna de esas llaves.

`POST /api/bot/cotizaciones`
- Cuerpo: `{ conversacion, cliente: { nombre, tel, empresa? }, partidas: [{ k, cantidad }], notas? }`.
- El servidor **recalcula todo** desde el catálogo: precio por tramo, IVA, anticipo, vigencia, tiempo de entrega (`entrega_texto`), términos y banco salen de la configuración. Kumi no manda precios, descuentos, costos ni tiempos de entrega. La cotización lleva IVA (`iva: true`) si al menos una partida tiene impuesto en Odoo (`iva` del catálogo). En la app, una cotización nueva empieza sin IVA y la persona decide; Kumi siempre cotiza el precio final que paga el cliente, igual al del resumen.
- Los precios que Kumi dice en el chat (`tramos`, `precio_para_cantidad`) salen de la misma función de cálculo y redondeo (`calc.js`) que el PDF. Prueba: para cualquier producto y cantidad, el precio unitario con IVA de `/productos` es igual al del renglón del PDF.
- Rechaza con 422 y un motivo legible si: una clave no existe, la cantidad es menor al mínimo, hay más de 10 partidas o el total con IVA pasa de `kumi_total_maximo` (configuración de Cotiza, editable en **Ajustes**; **valor inicial $5,000**, decidido por Victor el 26 nov 2026). En ese caso Kumi pasa la conversación a Eunice.
- Arma una cotización igual a las de la app (`uuid`, folio `AP-B####`, `canal: "WA"`, `creadoPor: kumi@kuukum.mx`), la sella con `sealFor` y la crea reusando las funciones de `sync.js`: se extraen `orderVals` y `sealRecord` a `lib/cotizacion.js` para que la app y el bot usen exactamente lo mismo. Agrega una nota interna "Creada por Kumi · conversación Chatwoot #<id>".
- Idempotencia: la llave es `conversacion + hash(partidas, cliente)`. Si se repite, regresa la misma cotización.
- Responde `{ folio, odoo, total, anticipo, vigencia, partidas: [{ nombre, cantidad, precio, importe }], pdf_url }`.

`GET /api/bot/cotizaciones/<folio>/pdf`
- Regresa el PDF (`application/pdf`). Solo de folios con letra `B`.

`POST /api/bot/cotizaciones/<folio>/enviada`
- La marca como "Enviada" en Odoo con `markSent`, con las mismas reglas que la app: solo si sigue en borrador. Se llama cuando el PDF ya salió al cliente.

Límites: cada endpoint del bot registra en el log como cualquier otro (`usuario: kumi@kuukum.mx`). Hay un tope de 30 llamadas por minuto por conversación (contador en KV) para que un error de Kumi no inunde Odoo.

### 3. PDF en el servidor
- `public/js/pdf.js` se divide en:
  - `buildPdfDoc(jsPDF, q, cfg, assets)`, que no toca `window` y recibe jsPDF, autotable, qrcode, el logo y los íconos.
  - El envoltorio de siempre para el navegador. El teléfono no cambia.
- En el servidor se importan las mismas librerías de `public/vendor/`, y el logo y los íconos van como data URL generados por un script (igual que `build-redes-icons.mjs`).
- **Riesgo**: jsPDF puede necesitar polyfills en Workers (FileReader, canvas). **El primer paso es un spike**: generar en `wrangler pages dev` el PDF de una cotización existente y compararlo contra el del teléfono. Si no queda idéntico en una tarde, se vuelve a esta spec antes de seguir.
- Prueba: el mismo `q` produce en navegador y servidor PDFs con el mismo texto extraído y el mismo QR.

### 4. Kumi en n8n
- **Herramientas** (tool calling de Groq, formato OpenAI): `buscar_productos(q, cantidad?)`, `crear_cotizacion(cliente, partidas, entrega?, notas?)`, `pasar_a_eunice(motivo)`. El workflow ejecuta la herramienta con HTTP al proxy y le regresa el resultado al modelo. Máximo 4 vueltas por mensaje; si se pasa, pasa a Eunice.
  - Implementación propuesta: un bucle en un Code node + HTTP Request (como el flujo actual), no el nodo AI Agent, para conservar la memoria propia y el modo supervisado. Queda a criterio de quien construya si el AI Agent lo resuelve igual de limpio.
  - `BOT_TOKEN` va en una credencial Header Auth de n8n ("Proxy Cotiza Kumi"), igual que el token de Chatwoot.
- **Datos del cliente:** el teléfono sale del contacto de Chatwoot (el número de WhatsApp) y nunca se le pregunta. El nombre siempre se pregunta en el paso 5 del flujo de confirmación, porque el nombre del contacto en WhatsApp suele ser un apodo.
- **Flujo de confirmación antes de cotizar** (pedido de Victor, 26 nov 2026). Una cotización es un documento oficial: Kumi no la crea hasta que el cliente confirma qué quiere y que sí la quiere.
  1. **Entender:** Kumi pregunta lo que falte hasta tener, por cada producto, qué es, cantidad, color, técnica (o si lleva logo) y fecha en que lo necesita. Usa `buscar_productos` para aterrizarlo a opciones reales del catálogo.
     - Los mensajes que llegan desde la tienda en línea traen el SKU (p. ej. «Hola, quiero cotizar 100 pza(s) de Bolígrafo … (KK-PLU-A2955-AZU) con mi logo»). Kumi busca ese SKU con `buscar_productos` y no pregunta qué producto es; solo pregunta lo que falte. No repite preguntas que el cliente ya contestó en su mensaje. (Pre-entrenamiento, 27 nov 2026.)
  2. **Resumir:** le escribe al cliente un resumen claro, en lenguaje de cliente y sin claves internas. Ejemplo:
     > Te confirmo lo que necesitas:
     > • 30 termos de acero inoxidable color negro, con tu logo en grabado láser
     > • Los necesitas para el 15 de diciembre
     > Precio aproximado: $166 c/u con IVA, $4,980 en total.
     > ¿Es correcta la información?
  3. **Corregir:** si el cliente dice que no o cambia algo, Kumi ajusta y vuelve al paso 2. No hay límite de vueltas; a la tercera corrección sin acuerdo pasa a Eunice.
  4. **Preguntar:** si confirma, Kumi pregunta "¿Creo tu cotización?".
     - Si dice que **no**: Kumi se despide, le dice que queda al pendiente y que puede escribir cuando quiera. La conversación queda en espera con el resumen guardado; si el cliente regresa, Kumi parte de ahí.
     - Si dice que **sí**: sigue al paso 5.
  5. **Nombre:** Kumi pregunta "¿A nombre de quién la hago?", con empresa opcional.
  6. **Cotizar:** con el nombre, Kumi llama a `crear_cotizacion` con **exactamente** las partidas del resumen confirmado y adjunta el PDF **en el mismo chat**. En modo supervisado el PDF pasa primero por la aprobación del agente (ver abajo). En automático sale directo.
  - **Lo controla el workflow, no solo el prompt.** n8n guarda por conversación el estado (`recopilando → confirmando_resumen → preguntando_crear → pidiendo_nombre → cotizada | en_pausa`) y las partidas confirmadas (`[{ k, cantidad }]` + el texto del resumen). La herramienta `crear_cotizacion` solo existe para el modelo en el estado `pidiendo_nombre`, y el workflow le pasa al proxy las partidas guardadas, no las que el modelo vuelva a armar. Si el cliente cambia algo después de confirmar, el estado regresa a `confirmando_resumen`.
  - El precio del resumen sale de `/api/bot/productos` con la misma función de cálculo que el PDF, así que el total del resumen y el del PDF coinciden. Si no coinciden (porque cambió un precio en Odoo entre el resumen y la cotización), Kumi avisa del precio nuevo y vuelve a pedir confirmación antes de mandar el PDF.
- **Contexto (prompt):** se agregan las reglas de uso:
  - Buscar antes de afirmar que algo existe.
  - Dar precios solo de `tramos` o `precio_para_cantidad`.
  - Decir la existencia solo con el `estado`.
  - Para cotizar, juntar producto, cantidad, técnica o logo y fecha.
  - Nunca hablar de costos ni de proveedores.
- **Flujo en modo supervisado** (el de este proyecto):
  0. Los pasos 1 a 5 del flujo de confirmación ocurren igual, pero como sugerencias: el agente envía (o ajusta) cada mensaje. El estado avanza con lo que Kumi sugirió y con lo que contesta el cliente. Las partidas confirmadas son las del último resumen sugerido; si el agente envió un resumen distinto al de Kumi, debe corregirlo con `/kumi` antes de que se cree la cotización.
  1. En el paso 6, Kumi crea la cotización en borrador y deja una **nota privada** con el resumen (folio, partidas, total, anticipo, existencia) y el PDF adjunto.
  2. El agente revisa. Para mandarla escribe una **nota privada** con `/enviar AP-B0007`. Para corregirla escribe `/kumi <instrucción>` (p. ej. `/kumi que sean 30 piezas y con grabado láser`): Kumi descarta la anterior y arma una nueva con otro folio. `/kumi` también sirve **en cualquier momento de la conversación** para guiar la siguiente sugerencia (p. ej. `/kumi ofrécele gorras en vez de termos`, `/kumi pregúntale si necesita factura`): la instrucción entra a la memoria de Kumi como indicación del equipo, nunca como mensaje del cliente, y Kumi deja una nueva sugerencia. Si la instrucción cambia lo que el cliente ya había confirmado, el estado regresa a `confirmando_resumen` y Kumi tiene que volver a pedir confirmación. Las cotizaciones de Kumi **no se editan desde la app de Cotiza**: no están en ningún teléfono y su autor no es un usuario de la app. Si hace falta algo que Kumi no sabe cotizar, el agente la descarta y cotiza en Cotiza como hoy.
  3. n8n ve la nota (`private: true`, `sender.type: user`, empieza con `/enviar`), manda el PDF al cliente como mensaje **público** con adjunto por la API de Chatwoot, llama a `.../enviada` y deja una nota "PDF enviado por <agente>".
  4. Otros comandos: `/descartar AP-B0007` cancela la cotización en borrador en Odoo (`action_cancel`, solo si sigue en borrador; el proxy agrega `POST /api/bot/cotizaciones/<folio>/descartar` con esa única regla) y no le manda nada al cliente. Un comando desconocido deja una nota de ayuda. Las notas privadas que no empiezan con `/` se ignoran.
  5. La Data Table "Kumi entrenamiento" agrega `cotizacion_folio` y `cotizacion_enviada` (sí/no) para medir qué tanto se aprueba tal cual.
- **Modo automático** (cuando Victor lo active, no en este proyecto): el paso 2 se salta y el PDF sale solo. El código lo soporta detrás del interruptor `modo`, pero se entrega apagado.

### 5. Handoff a Eunice
- `pasar_a_eunice(motivo)` asigna la conversación al agente 1 (Eunice) con la API de asignaciones de Chatwoot (permitida al token del bot), la deja en `open` y escribe una nota privada con el motivo y un resumen de una línea.
- Criterios (en el Contexto, editables):
  - El cliente lo pide.
  - Queja, enojo o problema con un pedido.
  - Pide descuento o negocia precio.
  - Producto que no está en el catálogo, o diseño o maquila especial.
  - Fecha más corta que el tiempo de entrega estándar.
  - El proxy rechazó la cotización (por ejemplo, pasó `kumi_total_maximo`).
  - Después de dos intentos, Kumi no entiende qué quiere el cliente.
- El ID de Eunice va en el nodo "Configuración" (`agente_eunice_id = 1`), no en el código.

### 6. Pruebas y ambientes
- Todo el proxy se prueba contra `npm run mock-odoo`, extendido con `product.product` y los campos de existencia, y con `scripts/e2e.mjs` en estos casos:
  - Token válido y token inválido.
  - Rutas fuera de la lista.
  - La respuesta de productos no trae llaves prohibidas.
  - Mínimo de piezas.
  - Recálculo del precio aunque Kumi mande otro.
  - Idempotencia.
  - El sello verifica en `/api/verificar`.
  - PDF.
- Se despliega primero en la rama `staging` (preview de Pages, con su propio KV y `REPORTES_EMAIL` de Victor). Para no ensuciar Odoo, las cotizaciones de prueba en el Odoo real se hacen con el cliente "PRUEBA KUMI" y se cancelan al terminar.
- n8n usa una variable de Configuración, `proxy_url`, para apuntar a staging o a producción.
- Versión de Cotiza: 0.5.0. Hay que correr `bump-version` porque cambia `public/js/pdf.js`.

## Orden de construcción
1. Spike del PDF en Workers. Decide si se sigue con este diseño.
2. Campos de existencia en Odoo (script) y `lib/existencias.js`.
3. Middleware de tokens, `GET /api/bot/productos` y `POST /api/existencias`, con sus pruebas.
4. `lib/cotizacion.js` (extraído de `sync.js`, sin cambiar el comportamiento de la app), `POST /api/bot/cotizaciones`, PDF y `enviada`.
5. n8n: estados del flujo de confirmación, herramientas, comandos `/enviar`, `/kumi` y `/descartar`, y handoff a Eunice.
6. Prueba de punta a punta desde WhatsApp en modo supervisado.

## Lo que queda a criterio de quien construya
- Extraer de `functions/api/catalogo.js` una función de servidor reutilizable (p. ej. `lib/catalogo.js`) para el proxy, sin cambiar la respuesta de `/api/catalogo` para la app.
- Reusar la búsqueda de la app (`public/js/catalog.js` / `sku.js`) del lado del servidor, o reproducirla con pruebas que comparen resultados.
- Consecutivo de folios de Kumi: KV no es atómico. Antes de usar un número hay que verificar que `seal:<folio>` no exista y reintentar. Con el volumen esperado basta; si no, un Durable Object.
- El logo o diseño que mande el cliente por WhatsApp se queda en Chatwoot: no va en el PDF ni en Odoo en este proyecto.

## Decisiones que tomé (revísalas)
- Nombres de los campos de existencia y que estén en la variante (`product.product`).
- Frescura de 24 h y que Kumi no diga el número de piezas del proveedor, solo si alcanza.
- Identidad `kumi@kuukum.mx` con letra de folio `B`.
- Aprobación con notas privadas `/enviar`, `/kumi` y `/descartar`, en lugar de botones. Las cotizaciones de Kumi no se editan desde la app de Cotiza. `/kumi` también guía cualquier sugerencia (Victor estuvo de acuerdo).
- El resumen de confirmación incluye el precio aproximado (unitario con IVA y total), para que el cliente decida con el número antes de pedir la cotización.
- A la tercera corrección del resumen sin llegar a un acuerdo, la conversación pasa a Eunice.
- Si el cliente no quiere la cotización todavía, la conversación queda "en pausa" con el resumen guardado (hasta 7 días, como la memoria de Kumi).
- Bucle propio en n8n en lugar del nodo AI Agent.
- Kumi no hace descuentos, comparativas, revisiones ni "Producto libre".
- Los `x_geek_*` se quedan como están hasta que la tienda y USB migren (otro proyecto).

