// Tokens de máquina: BOT_TOKEN (Kumi, /api/bot/*) y FEEDER_TOKEN (quien alimenta existencias, /api/existencias).
// Comparación en tiempo constante sobre el SHA-256 de cada lado, para que el largo tampoco se filtre.
const enc = new TextEncoder();
const sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));

export async function tokenValido(request, secreto) {
  if (!secreto) return false;                       // sin secreto configurado, nadie entra
  const m = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const [a, b] = await Promise.all([sha(m[1].trim()), sha(String(secreto))]);
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

export const KUMI_EMAIL = "kumi@kuukum.mx";
