#!/usr/bin/env bash
# Fase 3 (consultar proveedor): sube los secretos de Cotiza desde el Llavero de la Mac a Cloudflare, sin mostrarlos.
#   PLATFORM_KEY_COTIZA        ← Llavero (servicio kuukum-stock-runner, ya existe desde la Fase 1)
#   SYNC_ACCESS_CLIENT_ID/SECRET ← token de servicio "cotiza-consulta" de Access (se piden UNA vez y se guardan en el Llavero)
# También pone COTIZA_ACCESS_CLIENT_ID en el Worker stock-synchronizer (para que ese token solo entre a /v1/consulta).
# Uso (desde la carpeta kuukum-cotiza):  bash scripts/configurar-consulta.sh
set -euo pipefail
SERV=kuukum-stock-runner
PROY=kuukum-cotiza
SYNC_DIR="$(cd "$(dirname "$0")/../.." && pwd)/stock-synchronizer"
WR="npx -y wrangler@4.70.0"

llavero() { security find-generic-password -s "$SERV" -a "$1" -w 2>/dev/null || true; }
guardar() { security add-generic-password -U -s "$SERV" -a "$1" -w "$2"; }

for C in COTIZA_ACCESS_CLIENT_ID COTIZA_ACCESS_CLIENT_SECRET; do
  if [ -z "$(llavero $C)" ]; then
    read -r -s -p "Pega el ${C/COTIZA_ACCESS_/} del token de servicio cotiza-consulta (no se muestra): " V; echo
    [ -n "$V" ] || { echo "Vacío; cancelo."; exit 1; }
    guardar "$C" "$V"; unset V
  fi
done
[ -n "$(llavero PLATFORM_KEY_COTIZA)" ] || { echo "No encuentro PLATFORM_KEY_COTIZA en el Llavero ($SERV)."; exit 1; }

poner_pages() {   # $1 nombre en Pages, $2 cuenta del Llavero
  llavero "$2" | $WR pages secret put "$1" --project-name "$PROY" >/dev/null && echo "  ✓ Pages producción: $1"
}
echo "Cotiza (Pages, producción):"
poner_pages PLATFORM_KEY_COTIZA PLATFORM_KEY_COTIZA
poner_pages SYNC_ACCESS_CLIENT_ID COTIZA_ACCESS_CLIENT_ID
poner_pages SYNC_ACCESS_CLIENT_SECRET COTIZA_ACCESS_CLIENT_SECRET

echo "Sincronizador (Worker):"
(cd "$SYNC_DIR" && llavero COTIZA_ACCESS_CLIENT_ID | $WR secret put COTIZA_ACCESS_CLIENT_ID >/dev/null && echo "  ✓ COTIZA_ACCESS_CLIENT_ID")
echo "Listo. Nada se imprimió en pantalla."
