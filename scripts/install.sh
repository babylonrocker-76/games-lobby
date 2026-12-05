#!/usr/bin/env bash
# =============================================================================
# NEON NIGHT ARCADE - installazione / aggiornamento in un solo comando
#
#   bash install.sh                      # clona (o aggiorna) e avvia tutto
#   bash install.sh --reset              # RIPARTE DA ZERO: cancella utenti, punteggi e dati
#   bash install.sh --admin BabylonRocker --premium BabylonRocker
#
# Opzioni:
#   --dir DIR        cartella del progetto (default: questa, se e' gia' il repo; altrimenti ./games-lobby)
#   --repo URL       repository da clonare (default: git@github.com:babylonrocker-76/games-lobby.git)
#   --host IP|NOME   indirizzo del server in LAN per il certificato (default: rilevato da init.sh)
#   --reset          ferma tutto e cancella volumi, .env e secrets/ (chiede conferma)
#   --yes            non chiedere conferma per --reset
#   --admin USER     rende USER amministratore (l'utente deve essersi gia' registrato)
#   --premium USER   rende USER premium (l'utente deve essersi gia' registrato)
#   --with-shogun    TEST: Shogun gia' attivo sull'host (porta 3000) giocabile dalla lobby su :8444
#   --without-shogun disattiva il collegamento a Shogun
# =============================================================================
set -euo pipefail

REPO="git@github.com:babylonrocker-76/games-lobby.git"
DIR=""; HOST=""; RESET=0; YES=0; ADMIN=""; PREMIUM=""; SHOGUN=""

while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --reset) RESET=1; shift ;;
    --yes|-y) YES=1; shift ;;
    --admin) ADMIN="$2"; shift 2 ;;
    --premium) PREMIUM="$2"; shift 2 ;;
    --with-shogun) SHOGUN=on; shift ;;
    --without-shogun) SHOGUN=off; shift ;;
    -h|--help) sed -n '2,21p' "$0"; exit 0 ;;
    *) echo "Opzione sconosciuta: $1 (usa --help)"; exit 2 ;;
  esac
done

say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m[errore] %s\033[0m\n' "$*" >&2; exit 1; }

command -v git >/dev/null || die "git non installato"
command -v docker >/dev/null || die "docker non installato"
docker compose version >/dev/null 2>&1 || die "serve il plugin 'docker compose' (v2)"
docker info >/dev/null 2>&1 || die "non riesco a parlare con Docker: aggiungi il tuo utente al gruppo docker o usa sudo"

# ---- 1. codice: clone o pull ------------------------------------------------
if [ -z "$DIR" ]; then
  HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  if [ -f "$HERE/../docker-compose.yml" ] && [ -d "$HERE/../.git" ]; then DIR="$(cd "$HERE/.." && pwd)"
  elif [ -f ./docker-compose.yml ] && [ -d ./.git ]; then DIR="$(pwd)"
  else DIR="$(pwd)/games-lobby"; fi
fi

if [ -d "$DIR/.git" ]; then
  say "Aggiorno il codice in $DIR (git pull)"
  git -C "$DIR" pull --ff-only || die "git pull fallito: hai modifiche locali? (git -C $DIR status)"
else
  say "Clono $REPO in $DIR"
  git clone "$REPO" "$DIR" || die "git clone fallito: controlla l'accesso al repository (chiave SSH o token)"
fi
cd "$DIR"
chmod +x scripts/*.sh

# ---- 2. reset opzionale -----------------------------------------------------
if [ "$RESET" = 1 ]; then
  say "RESET COMPLETO: verranno cancellati utenti, punteggi, sessioni, dati di Portainer, .env e secrets/"
  if [ "$YES" != 1 ]; then
    read -r -p "Scrivi CANCELLA per confermare: " ans
    [ "$ans" = "CANCELLA" ] || die "reset annullato"
  fi
  docker compose --profile games down -v --remove-orphans 2>/dev/null || true
  # se compose non riesce (es. .env gia' cancellato) si pulisce per etichetta del progetto
  P=games-lobby
  ids=$(docker ps -aq --filter "label=com.docker.compose.project=$P"); [ -z "$ids" ] || docker rm -f $ids >/dev/null
  vols=$(docker volume ls -q --filter "label=com.docker.compose.project=$P"); [ -z "$vols" ] || docker volume rm $vols >/dev/null
  nets=$(docker network ls -q --filter "label=com.docker.compose.project=$P"); [ -z "$nets" ] || docker network rm $nets >/dev/null 2>&1 || true
  [ -z "$(docker volume ls -q --filter "label=com.docker.compose.project=$P")" ] || die "non riesco a cancellare i volumi di $P"
  echo "   container, reti e volumi di $P rimossi"
  rm -f .env
  rm -rf secrets
fi

# ---- 3. configurazione, segreti e certificato -------------------------------
say "Configurazione (scripts/init.sh)"
if ! ./scripts/init.sh ${HOST:+"$HOST"}; then
  die "init.sh si e' fermato (vedi sopra). Se ci sono dati di una vecchia installazione: rilancia con --reset"
fi

# ---- 3b. giochi esterni opzionali (file compose aggiuntivo, scelto in .env) ----
if [ -n "$SHOGUN" ]; then
  sed -i.bak '/^COMPOSE_FILE=/d' .env && rm -f .env.bak
  if [ "$SHOGUN" = on ]; then
    echo "COMPOSE_FILE=docker-compose.yml:docker-compose.shogun.yml" >> .env
    say "Shogun collegato alla lobby (porta ${SHOGUN_PROXY_PORT:-8444})"
  else
    say "Shogun scollegato dalla lobby"
  fi
fi

# ---- 4. build e avvio --------------------------------------------------------
say "Build e avvio dei container"
docker compose up -d --build --remove-orphans || true   # lo stato reale si controlla sotto
docker compose --profile games create demo-server >/dev/null 2>&1 || true

say "Attendo che la lobby sia pronta"
ok=0
for _ in $(seq 1 60); do
  id=$(docker compose ps -q app 2>/dev/null || true)
  st=$( [ -n "$id" ] && docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo missing)
  if [ "$st" = "healthy" ]; then ok=1; break; fi
  printf '.'; sleep 3
done
echo
if [ "$ok" != 1 ]; then
  docker compose ps -a
  echo; docker compose logs app docker-guard --tail 40
  die "la lobby non e' partita (log qui sopra). Se vedi 'PASSWORD RIFIUTATA': rilancia con --reset"
fi
docker compose up -d >/dev/null 2>&1 || true   # avvia eventuali servizi saltati in attesa dell'app
docker compose ps

# ---- 5. ruoli opzionali -----------------------------------------------------
if [ -n "$ADMIN" ]; then
  say "Rendo amministratore: $ADMIN"
  docker compose exec -T app node src/cli/set-admin.js "$ADMIN" on || echo "   (registra prima l'utente dalla home, poi rilancia con --admin $ADMIN)"
fi
if [ -n "$PREMIUM" ]; then
  say "Rendo premium: $PREMIUM"
  docker compose exec -T app node src/cli/set-tier.js "$PREMIUM" premium || echo "   (registra prima l'utente dalla home, poi rilancia con --premium $PREMIUM)"
fi

# ---- 6. riepilogo ------------------------------------------------------------
LH=$(grep -E '^LOBBY_HOST=' .env | cut -d= -f2- || true)
HP=$(grep -E '^HTTPS_PORT=' .env | cut -d= -f2- || true)
PP=$(grep -E '^PORTAINER_PORT=' .env | cut -d= -f2- || true)
say "Fatto!"
echo "  Lobby:      https://${LH:-localhost}:${HP:-8443}"
echo "  Portainer:  https://${LH:-localhost}:${PP:-9443}   utente: admin"
if [ -r secrets/portainer_admin_password ]; then
  echo "              password: $(cat secrets/portainer_admin_password)   (valida solo al primo accesso, poi la gestisci da Portainer)"
fi
if grep -q '^COMPOSE_FILE=.*shogun' .env; then
  echo "  Shogun:     https://${LH:-localhost}:8444   (dalla lobby: pulsante GIOCA nella scheda di Shogun)"
fi
echo "  Il certificato e' self-signed: il browser chiedera' di accettarlo la prima volta."
