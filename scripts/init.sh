#!/usr/bin/env sh
# Prepara la lobby per il server Docker in rete locale:
#  - .env con segreti casuali (non sovrascrive i valori esistenti, aggiunge solo quelli mancanti)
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
  # Nuovi segreti + vecchi volumi = DB/Redis/Portainer con password diverse: l'avvio fallirebbe.
  OLD_VOLS=$(docker volume ls -q 2>/dev/null | grep -E '^games-lobby_(db-data|redis-data|portainer-data)$' || true)
  if [ -n "$OLD_VOLS" ]; then
    echo "[!] Esistono gia' dati di un'installazione precedente:"
    echo "$OLD_VOLS" | sed 's/^/      /'
    echo "    Sono stati creati con password diverse da quelle che sto per generare."
    echo "    - per ripartire da zero (CANCELLA utenti e punteggi):  docker compose down -v"
    echo "    - per tenerli: rimetti qui il vecchio file .env (e la cartella secrets/)"
    echo "    Poi rilancia ./scripts/init.sh"
    exit 1
  fi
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
# --- dietro l'edge stack (Traefik): li scrive ./scripts/install.sh --domain <nome> ---
# LOBBY_DOMAIN=lobby.babylonrocker.eu
# TRAEFIK_NETWORK=edge
# COMPOSE_FILE=docker-compose.yml:docker-compose.traefik.yml
EOF
  echo "[ok] .env creato con segreti casuali (LOBBY_HOST=${LOBBY_HOST})"
else
  echo "[skip] .env gia' presente"
  LOBBY_HOST=$(grep -E '^LOBBY_HOST=' .env | cut -d= -f2- || true)
  LOBBY_HOST="${LOBBY_HOST:-localhost}"
fi

# Aggiunge al .env le chiavi mancanti (utile anche aggiornando un'installazione esistente)
ensure() {
  if ! grep -qE "^$1=" .env; then
    printf '%s=%s\n' "$1" "$2" >> .env
    echo "[ok] aggiunto $1 a .env"
  fi
}
ensure ORCH_TOKEN "$(rand 48)"     # lobby -> orchestratore
ensure GUARD_TOKEN "$(rand 48)"    # orchestratore -> guardia del socket Docker
ensure UPDATER_TOKEN "$(rand 48)"  # orchestratore -> updater (aggiornamenti dei giochi dai repository)
ensure TOTP_KEY "$(rand 48)"      # cifra i segreti della verifica in due passaggi (non cambiarla: le 2FA attive smetterebbero di funzionare)
ensure REQUIRE_2FA admin            # 2FA obbligatoria: off | admin | all
ensure PG_METRICS_PASSWORD "$(rand 40)"      # utente PostgreSQL "metrics" (solo pg_monitor) per il monitoring
ensure REDIS_METRICS_PASSWORD "$(rand 40)"   # utente Redis "metrics" (solo INFO e diagnostica) per il monitoring
# gruppo proprietario del socket Docker: la guardia gira non-root con questo gruppo aggiuntivo
DOCKER_GID=$(stat -c %g /var/run/docker.sock 2>/dev/null || stat -f %g /var/run/docker.sock 2>/dev/null || echo "")
if [ -n "$DOCKER_GID" ]; then
  ensure DOCKER_GID "$DOCKER_GID"
else
  echo "[!] socket Docker non trovato: imposta a mano DOCKER_GID in .env (gruppo di /var/run/docker.sock)"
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

# Password dell'amministratore di Portainer (letta solo al primo avvio di Portainer)
mkdir -p secrets && chmod 700 secrets
if [ ! -s secrets/portainer_admin_password ]; then
  (umask 077; printf '%s' "$(rand 28)" > secrets/portainer_admin_password)
  echo "[ok] password admin di Portainer creata in secrets/portainer_admin_password (utente: admin)"
else
  echo "[skip] password di Portainer gia' presente"
fi
if [ ! -s secrets/portainer_db_key ]; then
  (umask 077; printf '%s' "$(rand 48)" > secrets/portainer_db_key)
  echo "[ok] chiave di cifratura del database di Portainer creata"
fi

# dietro Traefik (install.sh --domain) gli indirizzi giusti li stampa install.sh alla fine
if ! grep -qE '^COMPOSE_FILE=.*traefik' .env; then
  echo
  echo "Avvia con:  docker compose up -d --build"
  echo "Poi apri:   https://${LOBBY_HOST}:$(grep -E '^HTTPS_PORT=' .env | cut -d= -f2- || echo 8443)"
  PP=$(grep -E '^PORTAINER_PORT=' .env | cut -d= -f2- || true)
  echo "Portainer:  https://${LOBBY_HOST}:${PP:-9443}  (utente admin, password: cat secrets/portainer_admin_password)"
fi
