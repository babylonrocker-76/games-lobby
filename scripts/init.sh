#!/usr/bin/env sh
# Genera i segreti casuali in .env (non sovrascrive un .env esistente).
#   ./scripts/init.sh           produzione dietro Traefik (il TLS lo gestisce Traefik)
#   ./scripts/init.sh --local   in piu' crea un certificato self-signed per https://localhost:8443
set -eu
cd "$(dirname "$0")/.."

rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }

if [ ! -f .env ]; then
  touch .env && chmod 600 .env   # segreti leggibili solo dal proprietario
  cat > .env <<EOF
# --- dominio e Traefik ---
LOBBY_DOMAIN=lobby.example.com
TRAEFIK_NETWORK=traefik
TRAEFIK_ENTRYPOINT=websecure
# --- segreti generati automaticamente ---
POSTGRES_DB=arcade
POSTGRES_USER=arcade
POSTGRES_PASSWORD=$(rand 40)
REDIS_PASSWORD=$(rand 40)
SESSION_SECRET=$(rand 64)
# --- solo per l'uso locale (docker-compose.local.yml) ---
HTTPS_PORT=8443
HTTP_PORT=8080
EOF
  echo "[ok] .env creato con segreti casuali: imposta LOBBY_DOMAIN e TRAEFIK_NETWORK"
else
  echo "[skip] .env gia' presente"
fi

if [ "${1:-}" = "--local" ]; then
  mkdir -p nginx/certs
  chmod 755 nginx/certs
  if [ ! -f nginx/certs/server.crt ]; then
    openssl req -x509 -newkey rsa:3072 -nodes -days 365 \
      -keyout nginx/certs/server.key -out nginx/certs/server.crt \
      -subj "/CN=localhost" \
      -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" >/dev/null 2>&1
    chmod 644 nginx/certs/server.crt
    chmod 644 nginx/certs/server.key   # letto dall'utente non-root di nginx nel container
    echo "[ok] certificato self-signed creato in nginx/certs/ (solo per uso locale)"
  else
    echo "[skip] certificato locale gia' presente"
  fi
fi
