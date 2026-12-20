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
#   --with-shogun    LAN: Shogun gia' attivo sull'host (porta 3000) giocabile dalla lobby su :8444
#                    dietro Traefik: scheda di Shogun che apre https://shogun.<dominio> (solo utenti loggati)
#   --without-shogun disattiva il collegamento a Shogun
#   --with-spacex    dietro Traefik: scheda di Dominio Profondo che apre https://spacex.<dominio>
#   --without-spacex disattiva il collegamento a Dominio Profondo
#   --with-continente    dietro Traefik: scheda di Terre Perdute che apre https://continente-perduto.<dominio>
#   --without-continente disattiva il collegamento a Terre Perdute
#   --with-labirinto     dietro Traefik: scheda di Labirinto Maledetto che apre https://labirinto.<dominio>
#   --without-labirinto  disattiva il collegamento a Labirinto Maledetto
#   --with-battlesim     dietro Traefik: scheda di Fratelli d'Armi (solo premium/admin) che apre https://battlesim.<dominio>
#   --without-battlesim  disattiva il collegamento a Fratelli d'Armi
#   --with-ashgrove      dietro Traefik: scheda di Ombre su Ashgrove (coming soon, solo admin) che apre https://ashgrove.<dominio>
#   --without-ashgrove   disattiva il collegamento a Ombre su Ashgrove
#   --with-battlesuit    dietro Traefik: scheda di Battlesuit (coming soon, solo admin) che apre https://battlesuit.<dominio>
#   --without-battlesuit disattiva il collegamento a Battlesuit
#   --with-my-survival   dietro Traefik: scheda di The Last Winter (coming soon, solo admin) che apre https://my-survival.<dominio>
#   --without-my-survival disattiva il collegamento a The Last Winter
#   --domain NOME    pubblica la lobby su Internet dietro l'edge stack (Traefik), es. lobby.babylonrocker.eu
#                    (l'edge stack deve essere gia' installato: repo babylonrocker-76/edge-stack)
#   --no-traefik     torna alla modalita' LAN (HTTPS self-signed su :8443, Portainer della lobby su :9443)
#   --with-monitoring    collega la lobby al monitoring dell'edge stack (Prometheus/Grafana): metriche
#                        dell'app, di PostgreSQL e di Redis (l'edge stack deve avere --monitoring on)
#   --without-monitoring scollega la lobby dal monitoring
#   --edge-dir DIR   cartella dell'edge stack (default: ../edge-stack accanto alla lobby)
# =============================================================================
set -euo pipefail

REPO="git@github.com:babylonrocker-76/games-lobby.git"
DIR=""; HOST=""; RESET=0; YES=0; ADMIN=""; PREMIUM=""; SHOGUN=""; SPACEX=""; CONTINENTE=""; LABIRINTO=""; BATTLESIM=""; ASHGROVE=""; BATTLESUIT=""; MYSURVIVAL=""; TRAEFIK=""; DOMAIN=""
MONITORING=""; EDGE_DIR=""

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
    --with-spacex) SPACEX=on; shift ;;
    --without-spacex) SPACEX=off; shift ;;
    --with-continente) CONTINENTE=on; shift ;;
    --without-continente) CONTINENTE=off; shift ;;
    --with-labirinto) LABIRINTO=on; shift ;;
    --without-labirinto) LABIRINTO=off; shift ;;
    --with-battlesim) BATTLESIM=on; shift ;;
    --without-battlesim) BATTLESIM=off; shift ;;
    --with-ashgrove) ASHGROVE=on; shift ;;
    --without-ashgrove) ASHGROVE=off; shift ;;
    --with-battlesuit) BATTLESUIT=on; shift ;;
    --without-battlesuit) BATTLESUIT=off; shift ;;
    --with-my-survival) MYSURVIVAL=on; shift ;;
    --without-my-survival) MYSURVIVAL=off; shift ;;
    --domain) TRAEFIK=on; DOMAIN="$2"; shift 2 ;;
    --no-traefik) TRAEFIK=off; shift ;;
    --with-monitoring) MONITORING=on; shift ;;
    --without-monitoring) MONITORING=off; shift ;;
    --edge-dir) EDGE_DIR="$2"; shift 2 ;;
    -h|--help) sed -n '2,41p' "$0"; exit 0 ;;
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
  # rete di sicurezza: dump del database e copia di .env/secrets prima di cancellare (se la lobby e' accesa)
  SAFE="backup-pre-reset-$(date +%Y%m%d-%H%M%S)"
  if bash scripts/backup-hook.sh dump "$SAFE" >/dev/null 2>&1; then
    cp -a .env "$SAFE/" 2>/dev/null || true; cp -a secrets "$SAFE/" 2>/dev/null || true
    echo "   [ok] copia di sicurezza in $(pwd)/$SAFE (ripristino: bash scripts/backup-hook.sh ripristina-db $SAFE/postgres.dump)"
  else
    rm -rf "$SAFE"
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

# ---- 3b. modalita' (LAN o dietro Traefik) e giochi esterni: file compose scelti in .env ----
setenv() { sed -i.bak "/^$1=/d" .env && rm -f .env.bak; [ -z "$2" ] || echo "$1=$2" >> .env; }
CUR=$(grep -E '^COMPOSE_FILE=' .env | cut -d= -f2- || true)
case "$CUR" in *traefik*) TRAEFIK_ON=on ;; *) TRAEFIK_ON=off ;; esac
case "$CUR" in *shogun*)  SHOGUN_ON=on ;;  *) SHOGUN_ON=off ;; esac
case "$CUR" in *monitoring*) MONITORING_ON=on ;; *) MONITORING_ON=off ;; esac
[ -z "$MONITORING" ] || MONITORING_ON="$MONITORING"
grep -qE '^SHOGUN_URL=.+' .env && SHOGUN_ON=on
grep -qE '^DOMINIO_PROFONDO_URL=.+' .env && SPACEX_ON=on || SPACEX_ON=off
[ -z "$SPACEX" ] || SPACEX_ON="$SPACEX"
grep -qE '^TERRE_PERDUTE_URL=.+' .env && CONTINENTE_ON=on || CONTINENTE_ON=off
[ -z "$CONTINENTE" ] || CONTINENTE_ON="$CONTINENTE"
grep -qE '^LABIRINTO_URL=.+' .env && LABIRINTO_ON=on || LABIRINTO_ON=off
[ -z "$LABIRINTO" ] || LABIRINTO_ON="$LABIRINTO"
grep -qE '^BATTLESIM_URL=.+' .env && BATTLESIM_ON=on || BATTLESIM_ON=off
[ -z "$BATTLESIM" ] || BATTLESIM_ON="$BATTLESIM"
grep -qE '^ASHGROVE_URL=.+' .env && ASHGROVE_ON=on || ASHGROVE_ON=off
[ -z "$ASHGROVE" ] || ASHGROVE_ON="$ASHGROVE"
grep -qE '^BATTLESUIT_URL=.+' .env && BATTLESUIT_ON=on || BATTLESUIT_ON=off
[ -z "$BATTLESUIT" ] || BATTLESUIT_ON="$BATTLESUIT"
grep -qE '^MY_SURVIVAL_URL=.+' .env && MYSURVIVAL_ON=on || MYSURVIVAL_ON=off
[ -z "$MYSURVIVAL" ] || MYSURVIVAL_ON="$MYSURVIVAL"
[ -z "$TRAEFIK" ] || TRAEFIK_ON="$TRAEFIK"
[ -z "$SHOGUN" ] || SHOGUN_ON="$SHOGUN"

if [ "$TRAEFIK_ON" = on ]; then
  if [ -n "$DOMAIN" ]; then
    [[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || die "dominio non valido: $DOMAIN"
    setenv LOBBY_DOMAIN "$DOMAIN"
  fi
  grep -qE '^LOBBY_DOMAIN=.+' .env || die "manca il dominio: rilancia con --domain lobby.tuodominio.it"
  grep -qE '^TRAEFIK_NETWORK=' .env || setenv TRAEFIK_NETWORK edge
  NET=$(grep -E '^TRAEFIK_NETWORK=' .env | cut -d= -f2-)
  docker network inspect "$NET" >/dev/null 2>&1 \
    || die "la rete docker '$NET' non esiste: installa e avvia prima l'edge stack (babylonrocker-76/edge-stack)"
fi

FILES="docker-compose.yml"
if [ "$TRAEFIK_ON" = on ]; then
  FILES="$FILES:docker-compose.traefik.yml"
  # giochi sui sottodomini del dominio padre (lobby.babylonrocker.eu -> shogun.babylonrocker.eu)
  PARENT=$(grep -E '^LOBBY_DOMAIN=' .env | cut -d= -f2-); PARENT="${PARENT#*.}"
  setenv GAME_PASS_DOMAIN "$PARENT"
  if [ "$SHOGUN_ON" = on ]; then setenv SHOGUN_URL "https://shogun.$PARENT"; else setenv SHOGUN_URL ""; fi
  if [ "$SPACEX_ON" = on ]; then setenv DOMINIO_PROFONDO_URL "https://spacex.$PARENT"; else setenv DOMINIO_PROFONDO_URL ""; fi
  if [ "$CONTINENTE_ON" = on ]; then setenv TERRE_PERDUTE_URL "https://continente-perduto.$PARENT"; else setenv TERRE_PERDUTE_URL ""; fi
  if [ "$LABIRINTO_ON" = on ]; then setenv LABIRINTO_URL "https://labirinto.$PARENT"; else setenv LABIRINTO_URL ""; fi
  if [ "$BATTLESIM_ON" = on ]; then setenv BATTLESIM_URL "https://battlesim.$PARENT"; else setenv BATTLESIM_URL ""; fi
  if [ "$ASHGROVE_ON" = on ]; then setenv ASHGROVE_URL "https://ashgrove.$PARENT"; else setenv ASHGROVE_URL ""; fi
  if [ "$BATTLESUIT_ON" = on ]; then setenv BATTLESUIT_URL "https://battlesuit.$PARENT"; else setenv BATTLESUIT_URL ""; fi
  if [ "$MYSURVIVAL_ON" = on ]; then setenv MY_SURVIVAL_URL "https://my-survival.$PARENT"; else setenv MY_SURVIVAL_URL ""; fi
elif [ "$SHOGUN_ON" = on ]; then
  FILES="$FILES:docker-compose.shogun.yml"
fi
# monitoring dell'edge stack: rete "edge-metrics" e token delle metriche creati dall'edge stack
if [ "$MONITORING_ON" = on ]; then
  EDGE_DIR="${EDGE_DIR:-$(cd .. && pwd)/edge-stack}"
  TOKEN_FILE="$EDGE_DIR/secrets/lobby_metrics_token"
  [ -s "$TOKEN_FILE" ] || die "non trovo $TOKEN_FILE: attiva prima il monitoring nell'edge stack con
        cd $EDGE_DIR && bash scripts/install.sh --monitoring on
        e poi rilancia questo comando (se l'edge stack e' altrove: --edge-dir CARTELLA)"
  MNET=$(grep -E '^METRICS_NETWORK=' .env | cut -d= -f2- || true); MNET="${MNET:-edge-metrics}"
  docker network inspect "$MNET" >/dev/null 2>&1 \
    || die "la rete docker '$MNET' non esiste: nell'edge stack lancia ./scripts/install.sh --monitoring on"
  TOKEN=$(cat "$TOKEN_FILE")
  [[ "$TOKEN" =~ ^[A-Za-z0-9]{32,}$ ]] || die "token delle metriche non valido in $TOKEN_FILE"
  setenv METRICS_TOKEN "$TOKEN"
  FILES="$FILES:docker-compose.monitoring.yml"
else
  setenv METRICS_TOKEN ""
fi
if [ "$FILES" = docker-compose.yml ]; then setenv COMPOSE_FILE ""; else setenv COMPOSE_FILE "$FILES"; fi
[ "$CUR" = "$(grep -E '^COMPOSE_FILE=' .env | cut -d= -f2- || true)" ] || say "Configurazione compose: $FILES"
if [ "$TRAEFIK_ON" = on ]; then
  # il Portainer della lobby non serve piu' (c'e' quello dell'edge stack): si ferma, i dati restano
  docker compose rm -sf portainer >/dev/null 2>&1 || true
fi

# ---- 4. build e avvio --------------------------------------------------------
say "Build e avvio dei container"
docker compose up -d --build --remove-orphans || true   # lo stato reale si controlla sotto
# il server di esempio non c'e' piu': se era rimasto, si toglie
docker ps -aq --filter label=games-lobby.game=demo-server | xargs -r docker rm -f >/dev/null 2>&1 || true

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

# utente PostgreSQL di sola osservazione per postgres-exporter (idempotente; la password arriva da stdin)
if [ "$MONITORING_ON" = on ]; then
  PGU=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2-); PGD=$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2-)
  PGM=$(grep -E '^PG_METRICS_PASSWORD=' .env | cut -d= -f2-)
  [[ "$PGM" =~ ^[A-Za-z0-9]+$ ]] || die "PG_METRICS_PASSWORD non valida in .env"
  if printf '%s\n' \
      "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'metrics') THEN CREATE ROLE metrics; END IF; END \$\$;" \
      "ALTER ROLE metrics WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 3 PASSWORD '$PGM';" \
      "GRANT pg_monitor TO metrics;" \
      | docker compose exec -T db psql -q -v ON_ERROR_STOP=1 -U "${PGU:-arcade}" -d "${PGD:-arcade}" >/dev/null; then
    echo "   [ok] utente PostgreSQL 'metrics' (sola lettura delle statistiche) pronto"
  else
    echo "   [!] non riesco a creare l'utente PostgreSQL 'metrics': le metriche del database mancheranno"
  fi
fi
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
if [ "$TRAEFIK_ON" = on ]; then
  LD=$(grep -E '^LOBBY_DOMAIN=' .env | cut -d= -f2-)
  echo "  Lobby:      https://${LD}   (dietro l'edge stack: certificato e protezioni di Traefik)"
  echo "  Portainer:  quello dell'edge stack (https://portainer.<dominio>)"
  if [ "$SHOGUN_ON" = on ]; then echo "  Shogun:     https://shogun.${LD#*.}   (solo utenti loggati; avvialo con edge-stack/scripts/app.sh shogun up)"; fi
  if [ "$SPACEX_ON" = on ]; then echo "  Spacex:     https://spacex.${LD#*.}   (avvialo con edge-stack/scripts/app.sh spacex up)"; fi
  if [ "$CONTINENTE_ON" = on ]; then echo "  Terre Perdute: https://continente-perduto.${LD#*.}   (avvialo con edge-stack/scripts/app.sh continente-perduto up)"; fi
  if [ "$LABIRINTO_ON" = on ]; then echo "  Labirinto:  https://labirinto.${LD#*.}   (avvialo con edge-stack/scripts/app.sh labirinto up)"; fi
  if [ "$BATTLESIM_ON" = on ]; then echo "  Fratelli d'Armi: https://battlesim.${LD#*.}   (solo premium/admin; avvialo con edge-stack/scripts/app.sh battlesim up)"; fi
  if [ "$ASHGROVE_ON" = on ]; then echo "  Ombre su Ashgrove: https://ashgrove.${LD#*.}   (coming soon, solo admin; avvialo con edge-stack/scripts/app.sh ombre-su-ashgrove up)"; fi
  if [ "$BATTLESUIT_ON" = on ]; then echo "  Battlesuit: https://battlesuit.${LD#*.}   (coming soon, solo admin; avvialo con edge-stack/scripts/app.sh battlesuit up)"; fi
  if [ "$MYSURVIVAL_ON" = on ]; then echo "  The Last Winter: https://my-survival.${LD#*.}   (coming soon, solo admin; avvialo con edge-stack/scripts/app.sh my-survival up)"; fi
  if [ "$MONITORING_ON" = on ]; then echo "  Monitoring: metriche di lobby, PostgreSQL e Redis in Grafana (https://grafana.${LD#*.}, dashboard \"Lobby e giochi\")"; fi
else
  echo "  Lobby:      https://${LH:-localhost}:${HP:-8443}"
  echo "  Portainer:  https://${LH:-localhost}:${PP:-9443}   utente: admin"
  if [ -r secrets/portainer_admin_password ]; then
    echo "              password: $(cat secrets/portainer_admin_password)   (valida solo al primo accesso, poi la gestisci da Portainer)"
  fi
  if [ "$SHOGUN_ON" = on ]; then
    echo "  Shogun:     https://${LH:-localhost}:8444   (dalla lobby: pulsante GIOCA nella scheda di Shogun)"
  fi
  echo "  Il certificato e' self-signed: il browser chiedera' di accettarlo la prima volta."
fi
