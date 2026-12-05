#!/usr/bin/env sh
# Prepara la lobby per il server Docker in rete locale:
#  - .env con segreti casuali (non sovrascrive un .env esistente)
#  - certificato TLS self-signed valido per localhost e per l'IP/nome del server
#
#   ./scripts/init.sh                 rileva da solo l'IP del server in rete locale
#   ./scripts/init.sh 192.168.1.50    usa questo IP (o nome host) per raggiungere la lobby
set -eu
cd "$(dirname "$0")/.."

rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }

# IP o nome con cui gli altri PC della rete apriranno la lobby
detect_ip() {
  ip=$( (hostname -I 2>/dev/null || true) | awk '{print $1}')
  if [ -z "$ip" ]; then
    ip=$( (ip route get 1.1.1.1 2>/dev/null || true) | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')
  fi
  echo "${ip:-localhost}"
}
LOBBY_HOST="${1:-$(detect_ip)}"

if [ ! -f .env ]; then
  touch .env && chmod 600 .env   # segreti leggibili solo dal proprietario
  cat > .env <<EOF
# Indirizzo del server in rete locale (la lobby sara' su https://LOBBY_HOST:HTTPS_PORT)
LOBBY_HOST=${LOBBY_HOST}
HTTPS_PORT=8443
HTTP_PORT=8080
# --- segreti generati automaticamente ---
POSTGRES_DB=arcade
POSTGRES_USER=arcade
POSTGRES_PASSWORD=$(rand 40)
REDIS_PASSWORD=$(rand 40)
SESSION_SECRET=$(rand 64)
# --- solo se usi docker-compose.traefik.yml ---
# LOBBY_DOMAIN=lobby.example.com
# TRAEFIK_NETWORK=traefik
# TRAEFIK_ENTRYPOINT=websecure
EOF
  echo "[ok] .env creato con segreti casuali (LOBBY_HOST=${LOBBY_HOST})"
else
  echo "[skip] .env gia' presente"
  LOBBY_HOST=$(grep -E '^LOBBY_HOST=' .env | cut -d= -f2- || true)
  LOBBY_HOST="${LOBBY_HOST:-localhost}"
fi

mkdir -p nginx/certs
chmod 755 nginx/certs
if [ ! -f nginx/certs/server.crt ]; then
  case "$LOBBY_HOST" in
    *[!0-9.]*) SAN_EXTRA="DNS:${LOBBY_HOST}" ;;   # nome host
    *)         SAN_EXTRA="IP:${LOBBY_HOST}" ;;    # indirizzo IPv4
  esac
  SAN="DNS:localhost,IP:127.0.0.1"
  [ "$LOBBY_HOST" != "localhost" ] && SAN="${SAN},${SAN_EXTRA}"
  openssl req -x509 -newkey rsa:3072 -nodes -days 825 \
    -keyout nginx/certs/server.key -out nginx/certs/server.crt \
    -subj "/CN=${LOBBY_HOST}" \
    -addext "subjectAltName=${SAN}" >/dev/null 2>&1
  chmod 644 nginx/certs/server.crt
  chmod 644 nginx/certs/server.key   # letto dall'utente non-root di nginx nel container
  echo "[ok] certificato self-signed creato in nginx/certs/ per: ${SAN}"
else
  echo "[skip] certificato gia' presente (cancella nginx/certs/ per rigenerarlo)"
fi

echo
echo "Avvia con:  docker compose up -d --build"
echo "Poi apri:   https://${LOBBY_HOST}:$(grep -E '^HTTPS_PORT=' .env | cut -d= -f2- || echo 8443)"
