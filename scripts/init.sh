#!/usr/bin/env sh
# Genera segreti casuali (.env) e un certificato TLS self-signed per lo sviluppo.
# Non sovrascrive file esistenti.
set -eu
cd "$(dirname "$0")/.."

rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }

if [ ! -f .env ]; then
  touch .env && chmod 600 .env   # segreti leggibili solo dal proprietario
  cat > .env <<EOF
POSTGRES_DB=arcade
POSTGRES_USER=arcade
POSTGRES_PASSWORD=$(rand 40)
REDIS_PASSWORD=$(rand 40)
SESSION_SECRET=$(rand 64)
HTTPS_PORT=8443
HTTP_PORT=8080
# PUBLIC_ORIGIN=https://arcade.miodominio.it
EOF
  echo "[ok] .env creato con segreti casuali"
else
  echo "[skip] .env gia' presente"
fi

mkdir -p nginx/certs
chmod 755 nginx/certs
if [ ! -f nginx/certs/server.crt ]; then
  openssl req -x509 -newkey rsa:3072 -nodes -days 365 \
    -keyout nginx/certs/server.key -out nginx/certs/server.crt \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" >/dev/null 2>&1
  chmod 644 nginx/certs/server.crt
  chmod 644 nginx/certs/server.key   # letto dall'utente non-root di nginx nel container
  echo "[ok] certificato self-signed creato in nginx/certs/ (sostituiscilo in produzione)"
else
  echo "[skip] certificato gia' presente"
fi
