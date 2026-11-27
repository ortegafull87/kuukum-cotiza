// Lista cerrada: cualquier ruta del bot que no esté implementada responde 404.
import { json } from "../../../lib/core.js";
export const onRequest = () => json({ error: "Ruta no disponible para el bot" }, 404);
