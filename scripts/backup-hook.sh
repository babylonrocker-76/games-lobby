#!/usr/bin/env bash
# =============================================================================
# GAMES LOBBY - hook di backup: dump COERENTI di PostgreSQL e Redis, prova di ripristino, ripristino.
# Lo chiama da solo il backup dell'edge stack (edge-stack/scripts/backup.sh) per ogni stack che ha
# scripts/backup-hook.sh; si puo' anche usare a mano, da root:
#
#   bash scripts/backup-hook.sh volumi              volumi Docker gestiti qui (il backup non li copia "a freddo")
#   bash scripts/backup-hook.sh dump DIR            DIR/postgres.dump (pg_dump -Fc), DIR/postgres-globals.sql (ruoli),
#                                                   DIR/redis.rdb (snapshot di Redis), DIR/info.txt (righe per tabella)
#   bash scripts/backup-hook.sh verifica DIR        prova di ripristino in container usa e getta, senza rete:
#                                                   pg_restore completo + conteggio righe, controllo dell'RDB
#   bash scripts/backup-hook.sh ripristina-db FILE [--yes]     sostituisce il DB della lobby con FILE (postgres.dump)
#   bash scripts/backup-hook.sh ripristina-redis FILE [--yes]  sostituisce i dati di Redis con FILE (redis.rdb)
#
# Il dump si fa a caldo (pg_dump legge una fotografia coerente in una transazione; Redis scrive uno snapshot):
# la lobby non si ferma. Il ripristino invece ferma l'app per qualche secondo e prima salva un dump di sicurezza.
# I container si trovano dalle etichette di docker compose (progetto "games-lobby", servizi db/redis/app).
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

say() { printf '\033[1;36m==> %s\033[0m\n' "$*"; }
ok()  { printf '\033[1;32m[ok]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[errore] %s\033[0m\n' "$*" >&2; exit 1; }

PROJECT=$(grep -E '^COMPOSE_PROJECT_NAME=' .env 2>/dev/null | tail -n1 | cut -d= -f2- || true)
PROJECT="${PROJECT:-games-lobby}"

# id del container (anche fermo con -a) del servizio compose $1
cid() { docker ps ${2:-} -q --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=$1" | head -n1; }
need_running() { local c; c=$(cid "$1"); [ -n "$c" ] || die "il servizio '$1' della lobby non e' in esecuzione (docker compose up -d $1)"; echo "$c"; }
confirm() {  # confirm TESTO  (salta con --yes)
  [ "$YES" = 1 ] && return 0
  [ -t 0 ] || die "serve una conferma: rilancia con --yes"
  printf '%s\nScrivi SI per continuare: ' "$1"; read -r a; [ "$a" = SI ] || die "annullato"
}
psql_live() { docker exec -i -u postgres "$1" sh -c 'psql -X -q -t -A -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'; }
# le tabelle del forum possono mancare (lobby non ancora aggiornata): contate solo se esistono
fcount() { echo "(CASE WHEN to_regclass('$1') IS NULL THEN 0 ELSE (xpath('/row/c/text()', query_to_xml('SELECT count(*) AS c FROM $1', false, true, '')))[1]::text::bigint END)"; }
counts_sql="SELECT 'users='||(SELECT count(*) FROM users)||' scores='||(SELECT count(*) FROM scores)||' auth_events='||(SELECT count(*) FROM auth_events)||' forum_threads='||$(fcount forum_threads)||' forum_posts='||$(fcount forum_posts);"

CMD="${1:-}"; shift || true
YES=0; ARGS=()
for a in "$@"; do case "$a" in --yes) YES=1 ;; *) ARGS+=("$a") ;; esac; done

case "$CMD" in
  volumi)
    echo "${PROJECT}_db-data"
    echo "${PROJECT}_redis-data"
    ;;

  dump)
    OUT="${ARGS[0]:-}"; [ -n "$OUT" ] || die "uso: backup-hook.sh dump DIR"
    mkdir -p "$OUT"; chmod 700 "$OUT"; umask 077
    DB=$(need_running db); R=$(need_running redis)

    # PostgreSQL: formato custom compresso (pg_restore selettivo), poi controllo che sia leggibile
    docker exec -u postgres "$DB" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 6' > "$OUT/postgres.dump.tmp" \
      || die "pg_dump fallito"
    docker exec -i -u postgres "$DB" pg_restore --list < "$OUT/postgres.dump.tmp" > /dev/null \
      || die "il dump di PostgreSQL non e' leggibile (pg_restore --list)"
    mv "$OUT/postgres.dump.tmp" "$OUT/postgres.dump"
    # ruoli (arcade, metrics) con le loro password cifrate SCRAM: servono a ripristinare su un server nuovo
    docker exec -u postgres "$DB" sh -c 'pg_dumpall -U "$POSTGRES_USER" --globals-only' > "$OUT/postgres-globals.sql" \
      || die "pg_dumpall --globals-only fallito"

    # Redis: snapshot RDB coerente (BGSAVE, in background: Redis non si blocca), poi copia di dump.rdb.
    # (redis-cli --rdb - aggiunge in coda il marcatore della replica e il file non si ricarica come AOF base)
    rcli() { docker exec "$R" sh -c 'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning "$@"' rcli "$@"; }
    T0=$(rcli LASTSAVE | tr -d '\r'); sleep 1   # LASTSAVE ha la risoluzione del secondo
    rcli BGSAVE SCHEDULE >/dev/null || die "BGSAVE di Redis rifiutato"
    for _ in $(seq 1 120); do
      [ "$(rcli LASTSAVE | tr -d '\r')" != "$T0" ] && break; sleep 1
    done
    [ "$(rcli LASTSAVE | tr -d '\r')" != "$T0" ] || die "Redis non ha finito lo snapshot in 2 minuti"
    rcli INFO persistence | grep -q '^rdb_last_bgsave_status:ok' || die "snapshot di Redis fallito (INFO persistence)"
    docker exec "$R" sh -c 'cat dump.rdb' > "$OUT/redis.rdb.tmp" || die "non riesco a leggere dump.rdb di Redis"
    [ "$(head -c 5 "$OUT/redis.rdb.tmp")" = REDIS ] || die "lo snapshot di Redis non e' un file RDB valido"
    mv "$OUT/redis.rdb.tmp" "$OUT/redis.rdb"

    {
      echo "data=$(date -Is)"
      echo "postgres_image=$(docker inspect -f '{{.Config.Image}}' "$DB")"
      echo "redis_image=$(docker inspect -f '{{.Config.Image}}' "$R")"
      echo "postgres_version=$(docker exec -u postgres "$DB" sh -c 'psql -X -t -A -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SHOW server_version"')"
      echo "righe: $(echo "$counts_sql" | psql_live "$DB")"
      echo "redis_chiavi=$(docker exec "$R" sh -c 'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning dbsize')"
    } > "$OUT/info.txt"
    ok "lobby: $(du -h "$OUT/postgres.dump" | cut -f1) di PostgreSQL ($(grep '^righe' "$OUT/info.txt" | cut -d' ' -f2-)), $(du -h "$OUT/redis.rdb" | cut -f1) di Redis"
    ;;

  verifica)
    IN="${ARGS[0]:-}"; [ -n "$IN" ] && [ -s "$IN/postgres.dump" ] || die "uso: backup-hook.sh verifica DIR (con DIR/postgres.dump)"
    IN=$(cd "$IN" && pwd)
    IMG=$(sed -n 's/^postgres_image=//p' "$IN/info.txt" 2>/dev/null || true); IMG="${IMG:-postgres:17-alpine}"
    RIMG=$(sed -n 's/^redis_image=//p' "$IN/info.txt" 2>/dev/null || true); RIMG="${RIMG:-redis:7.4-alpine}"
    NAME="lobby-verifica-backup-$$"
    trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
    # PostgreSQL usa e getta: niente rete, dati in RAM, password casuale; sparisce alla fine.
    # I file del backup (600, root) entrano dallo stdin di docker exec: nessun volume montato
    docker run -d --name "$NAME" --network none --tmpfs /var/lib/postgresql/data:size=1g \
      -e POSTGRES_PASSWORD="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
      "$IMG" >/dev/null || die "non riesco ad avviare $IMG"
    for _ in $(seq 1 60); do
      docker exec "$NAME" pg_isready -q -h 127.0.0.1 -U postgres 2>/dev/null && break; sleep 1
    done
    docker exec "$NAME" pg_isready -q -h 127.0.0.1 -U postgres || die "il PostgreSQL di prova non parte"
    # ruoli (l'errore "role postgres already exists" e' atteso), poi il database completo
    docker exec -i -u postgres "$NAME" psql -X -q -U postgres -d postgres < "$IN/postgres-globals.sql" >/dev/null 2>&1 || true
    docker exec -i -u postgres "$NAME" pg_restore -U postgres -d postgres --create --exit-on-error < "$IN/postgres.dump" \
      || die "pg_restore del backup FALLITO"
    DBN=$(docker exec -i -u postgres "$NAME" pg_restore --list < "$IN/postgres.dump" | sed -n 's/^;[[:space:]]*dbname: //p' | head -n1)
    GOT=$(docker exec -u postgres "$NAME" psql -X -t -A -U postgres -d "${DBN:-arcade}" -c "$counts_sql") \
      || die "il database ripristinato non contiene le tabelle della lobby"
    EXP=$(sed -n 's/^righe: //p' "$IN/info.txt" 2>/dev/null || true)
    ok "PostgreSQL ripristinato in un container di prova: $GOT${EXP:+ (al momento del backup: $EXP)}"
    if [ -s "$IN/redis.rdb" ]; then
      docker run --rm --network none --entrypoint redis-check-rdb -v "$IN:/backup:ro" "$RIMG" /backup/redis.rdb > "$IN/.redis-check.log" 2>&1 \
        || { cat "$IN/.redis-check.log" >&2; die "redis.rdb danneggiato"; }
      ok "Redis: redis.rdb integro"
      rm -f "$IN/.redis-check.log"
    fi
    ;;

  ripristina-db)
    FILE="${ARGS[0]:-}"; [ -s "$FILE" ] || die "uso: backup-hook.sh ripristina-db FILE [--yes]"
    DB=$(need_running db)
    docker exec -i -u postgres "$DB" pg_restore --list < "$FILE" >/dev/null || die "$FILE non e' un dump valido"
    confirm "Il database della lobby verra' SOSTITUITO con $FILE (utenti, punteggi, eventi). La lobby si ferma per qualche secondo."
    SAFE="backup-pre-ripristino-$(date +%Y%m%d-%H%M%S).dump"
    say "Dump di sicurezza dello stato attuale: $(pwd)/$SAFE"
    (umask 077; docker exec -u postgres "$DB" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$SAFE") || die "dump di sicurezza fallito: non tocco niente"
    APP=$(cid app)
    [ -z "$APP" ] || { say "Fermo l'app"; docker stop "$APP" >/dev/null; }
    say "Ripristino (una sola transazione: se fallisce non cambia nulla)"
    if docker exec -i -u postgres "$DB" sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --single-transaction --exit-on-error' < "$FILE"; then
      ok "database ripristinato: $(echo "$counts_sql" | psql_live "$DB")"
    else
      [ -z "$APP" ] || docker start "$APP" >/dev/null
      die "ripristino fallito: il database e' rimasto com'era (dump di sicurezza in $SAFE)"
    fi
    [ -z "$APP" ] || { say "Riavvio l'app"; docker start "$APP" >/dev/null; }
    ;;

  ripristina-redis)
    FILE="${ARGS[0]:-}"; [ -s "$FILE" ] || die "uso: backup-hook.sh ripristina-redis FILE [--yes]"
    [ "$(head -c 5 "$FILE")" = REDIS ] || die "$FILE non e' un file RDB"
    R=$(cid redis -a); [ -n "$R" ] || die "container redis della lobby non trovato (docker compose up -d redis)"
    VOL=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}' "$R")
    [ -d "$VOL" ] || die "volume dati di Redis non trovato"
    confirm "I dati di Redis (sessioni, chat, cache) verranno SOSTITUITI con $FILE. Tutti gli utenti dovranno rifare il login."
    APP=$(cid app)
    [ -z "$APP" ] || docker stop "$APP" >/dev/null
    docker stop "$R" >/dev/null
    OWN=$(stat -c %u:%g "$VOL")
    STAMP=$(date +%Y%m%d-%H%M%S)
    mkdir -p "$VOL/pre-ripristino-$STAMP"
    find "$VOL" -mindepth 1 -maxdepth 1 ! -name "pre-ripristino-*" -exec mv {} "$VOL/pre-ripristino-$STAMP/" \;
    # con appendonly attivo Redis legge SOLO l'AOF (e ignorerebbe dump.rdb): lo snapshot diventa la base
    # di un AOF multi-parte (Redis >= 7) con un incrementale vuoto
    A="$VOL/appendonlydir"
    install -d -m 750 -o "${OWN%:*}" -g "${OWN#*:}" "$A"
    install -m 600 -o "${OWN%:*}" -g "${OWN#*:}" "$FILE" "$A/appendonly.aof.1.base.rdb"
    install -m 600 -o "${OWN%:*}" -g "${OWN#*:}" /dev/null "$A/appendonly.aof.1.incr.aof"
    printf 'file appendonly.aof.1.base.rdb seq 1 type b\nfile appendonly.aof.1.incr.aof seq 1 type i\n' > "$A/appendonly.aof.manifest"
    chown "$OWN" "$A/appendonly.aof.manifest"; chmod 600 "$A/appendonly.aof.manifest"
    install -m 600 -o "${OWN%:*}" -g "${OWN#*:}" "$FILE" "$VOL/dump.rdb"
    docker start "$R" >/dev/null
    for _ in $(seq 1 30); do
      docker exec "$R" sh -c 'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning ping' 2>/dev/null | grep -q PONG && break; sleep 1
    done
    ok "Redis ripristinato: $(docker exec "$R" sh -c 'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning dbsize') chiavi (vecchi file in $VOL/pre-ripristino-$STAMP)"
    [ -z "$APP" ] || docker start "$APP" >/dev/null
    ;;

  *) sed -n '2,20p' "$0"; exit 2 ;;
esac
