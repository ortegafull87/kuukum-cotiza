# Kumi v2 en Cotiza — reescritura por función sobre `main`

12 dic 2026 · Estado: **por iniciar** (decisión 1/6 tomada; 2/6 a 6/6 abiertas). Sin secretos en este archivo.

## Por qué
La rama `feature/kumi-odoo` (0.5.0, 14 commits del 27–30 nov, = `origin/staging`) quedó atrás de `main`
(21 commits: Fases 3–7, 0.4.29 → 0.4.35). Fusionarla da 12 archivos en conflicto (7 solo de versión; reales:
`functions/api/catalogo.js`, `public/js/pdf.js`, `public/js/app.js`, `public/js/novedades.js`, `scripts/mock-odoo.mjs`).
**Decisión de Victor (1/6):** no fusionar. Leer la rama vieja, conceptualizar cada función y escribirla de nuevo en
`feature/kumi-v2` desde `main`. La rama vieja queda intacta como referencia (`git show feature/kumi-odoo:<ruta>`).
Ojo: `feature/kumi-odoo` local va 2 commits adelante de `origin/feature/kumi-odoo` (d10e150, eb14c7a); usar la local.

## Contrato fijo (lo que consume Kumi en n8n — NO cambia)
Repo del bot: `Kuukum/kumi` (`lib/agente.js`, `lib/archivos.js`, flujos en `n8n/`). Base: `proxy_url` de la Configuración de
n8n (hoy `https://staging.kuukum-cotiza.pages.dev`). Credencial n8n `httpHeaderAuth` → `Authorization: Bearer <BOT_TOKEN>`.

| Ruta | Uso en Kumi |
|---|---|
| `GET /api/bot/productos?q=&cantidad=&limite=` | herramienta `buscar_productos`; devuelve `{productos:[…]}` con clave `k`, precio con IVA por cantidad, sin costos ni proveedores |
| `POST /api/bot/cotizaciones` | `crear_cotizacion`; cuerpo `{conversacion, cliente:{nombre, tel, email?, empresa?}, partidas:[{k, cantidad}], notas?, canal?}`; folio `AP-B####`, borrador en Odoo, sellada; idempotente por conversación+partidas+cliente (KV `bot:idem:*`); tope 30 llamadas/min por conversación (429) |
| `GET /api/bot/cotizaciones/<folio>` | limpieza de archivos del diseño: estado en Odoo (procede, vencida) |
| `GET /api/bot/cotizaciones/<folio>/pdf` | comando PDF |
| `POST /api/bot/cotizaciones/<folio>/enviada` | marcar enviada |
| `POST /api/bot/cotizaciones/<folio>/descartar` | descartar |
| cualquier otra `/api/bot/*` | 404 "Ruta no disponible para el bot" (lista cerrada) |

Ajuste que Kumi respeta: `kumi_total_maximo` (default $15,000) en Ajustes de Cotiza: arriba de ese total no se genera PDF; pasa a Eunice.
Usuario de auditoría del bot: `kumi@kuukum.mx`. Secreto de Pages: `BOT_TOKEN` (nunca en el teléfono ni en el repo).

## Funciones a reescribir (referencia en la rama vieja)
1. **Token del bot y lista cerrada** — `lib/tokens.js` (comparación en tiempo constante sobre SHA-256), `_middleware.js`
   (`/api/bot/*` solo con `BOT_TOKEN`; ese token no abre otras rutas y la cookie de la app no abre las del bot), `functions/api/bot/[[ruta]].js`.
2. **Búsqueda para el bot** — `lib/bot-productos.js` (relevancia, un resultado por modelo con colores juntos, plurales, género,
   sinónimos, frases largas, índice en memoria), `catalogoBot` (catálogo que no vence y se recarga en segundo plano).
   **Nuevo:** construir sobre el catálogo ACTUAL de `main` (precios por fórmula, técnicas, `?tmpl=`, USB), no sobre el de noviembre.
   Disponibilidad: usar `x_prov_estado` / `x_prov_llegada` del sincronizador (no `x_existencia_*`).
3. **Crear cotización oficial** — `lib/cotizacion.js` (creación compartida con la app), `lib/bot-cotizacion.js`, `functions/api/bot/cotizaciones/index.js`.
4. **PDF compartido navegador/servidor** — `public/js/pdf-doc.js`, `lib/pdf-servidor.js`, `lib/pdf-assets.js`, `scripts/build-pdf-assets.mjs`.
   **Mayor riesgo:** el PDF de `main` también cambió (líneas pendientes, colores); partir del `pdf.js` actual.
5. **Estado, enviada, descartar** — `functions/api/bot/cotizaciones/[folio]/{index,pdf,enviada,descartar}.js`.
6. **Ajustes de Kumi** — `functions/api/config.js` (`kumi_total_maximo`) y su UI en Ajustes.

**Fuera de alcance (no se reescribe):** `/api/existencias`, `FEEDER_TOKEN`, `lib/existencias.js`,
`scripts/odoo-campos-existencia.mjs` y los 5 campos de Odoo `x_disp_proveedor`, `x_existencia_fuente`, `x_existencia_actualizada`,
`x_llegada_fecha`, `x_llegada_cantidad` (product.product; ya existen en Odoo). Lo cubre el sincronizador (`x_prov_*`).

## Pruebas de aceptación
Traer de la rama vieja y adaptar: `scripts/test-bot-productos.mjs`, `scripts/test-bot-cotizacion.mjs`, `scripts/test-pdf.mjs`,
`scripts/e2e.mjs`, `scripts/mock-odoo.mjs` (partes del bot). Criterio: pasan contra `feature/kumi-v2` y Kumi (n8n) funciona
igual contra staging sin tocar sus flujos. Más las pruebas actuales de `main` (`npm run test:*`, `check:version`).

## Puntos abiertos (cerrar uno por uno)
1. ~~Enfoque~~ → reescribir por función sobre `main` en `feature/kumi-v2`. ✅
2. Campos `x_existencia_*` en Odoo: ¿quitarlos o dejarlos por ahora? (borrar en Odoo solo con autorización).
3. Búsqueda del bot: ¿incluye productos con precio por fórmula y los 90 de USB (Tecnología)? ¿Cómo muestra disponibilidad (sobre pedido / agotado)?
4. Publicación: staging (`staging.kuukum-cotiza.pages.dev`, donde apunta n8n) → prueba de Eunice → producción. Versión sugerida 0.5.0.
5. Con Eunice (`kumi/PENDIENTES.md`): cotización a nombre de razón social (`cliente.empresa` hoy se ignora); ¿envío por correo además de WhatsApp?
6. Repo `kumi` sin `origin`: crear `ortegafull87/kumi` (privado) y `git push -u origin main`.

## Reglas de trabajo
Un paso a la vez; plan y aprobación antes de construir; puntos abiertos numerados (1/N…). Autorización antes de
crear/modificar/borrar en Odoo, Cloudflare, Drive o la Platform. Cotiza: convención de tours en `NOVEDADES`, `bump-version.mjs`
al publicar, `/api/health` + UptimeRobot + pushward. Push a `main` = deploy por GitHub Actions; git push lo hace Victor.
La carpeta `Kuukum/kuukum-cotiza-kumi-odoo` es una copia suelta (worktree "prunable"): no usarla.

## Prompt para la nueva sesión
"Proyecto Sincronización de catálogos. Lee `Kuukum/kuukum-cotiza/docs/kumi-v2/README.md` y `Kuukum/CONTEXTO.md`.
Retomamos Kumi v2: reescribir por función sobre `main` en la rama `feature/kumi-v2` el contrato de las 6 rutas del bot.
Revisa el código actual de `main` y la rama `feature/kumi-odoo` como referencia, y propón el plan; cierra los puntos abiertos
2/6 a 6/6 uno por uno antes de construir. Carpeta local: /Users/vikcode/Private/Kuukum"
