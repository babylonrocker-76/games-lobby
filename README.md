# NEON NIGHT ARCADE · games-lobby

Lobby web in stile sala giochi anni 80, accessibile dal browser e completamente containerizzata con Docker.

- **Home page arcade**: tramonto synthwave, griglia al neon animata, cabinati, effetto CRT e il pulsante **INSERT COIN**.
- **Musica lo-fi anni 80 originale**, sintetizzata dal vivo nel browser con la Web Audio API (pad detunati, basso, drum machine, arpeggio con delay, wow & flutter da nastro, crepitio di vinile). Non usa file audio né brani esistenti.
- **Login e registrazione** con profili **GUEST** o **PREMIUM**.
- **Lobby** con una sezione per ogni gioco: anteprima animata, stato del game server, giocatori in partita, classifica e record personale, tutto aggiornato in tempo reale.
- **3 giochi demo originali**: STAR CATCHER, SYNTH RUNNER e ORBIT GUARD (solo PREMIUM).

## Architettura

```
Browser ──HTTPS──► proxy (nginx, non-root)  ──►  app (Node.js 22 / Express 5, non-root)
                    TLS, rate limit, anti-DoS        │
                                                     ├──► db (PostgreSQL 17): utenti, hash password, profili, punteggi
                                                     └──► redis (Redis 7): sessioni, rate limit, cache statistiche,
                                                                            classifiche, stato dei game server
```

`db` e `redis` stanno su una rete Docker `internal`, quindi non sono raggiungibili né da Internet né dall'host.

## Avvio rapido

Requisiti: Docker con Docker Compose v2, e `openssl` sull'host.

```bash
./scripts/init.sh              # genera .env con segreti casuali e un certificato TLS self-signed
docker compose up -d --build
```

Poi apri **https://localhost:8443**. Il certificato è self-signed, quindi il browser mostrerà un avviso: accettalo per lo sviluppo locale. In produzione sostituisci `nginx/certs/server.crt` e `server.key` con un certificato valido (per esempio Let's Encrypt) e imposta `PUBLIC_ORIGIN` nel file `.env`, ad esempio `PUBLIC_ORIGIN=https://arcade.miodominio.it`.

### Promuovere un giocatore a PREMIUM

```bash
docker compose exec app node src/cli/set-tier.js <username> premium
docker compose exec app node src/cli/set-tier.js <username> guest
```

## Sicurezza

| Area | Misure |
|---|---|
| **Password** | argon2id (parametri OWASP: m=19 MiB, t=2, p=1), rehash automatico, policy di almeno 12 caratteri con 3 classi di caratteri, blocco delle password comuni e di quelle che contengono lo username |
| **Brute force** | blocco dell'account per 15 minuti dopo 5 tentativi falliti, limite per IP sui login falliti, hash fittizio per gli utenti inesistenti (niente user enumeration via timing), messaggi d'errore generici |
| **Sessioni** | cookie `__Host-sid` con `HttpOnly`, `Secure`, `SameSite=Strict`; salvate in Redis con scadenza di 2 ore (rolling); rigenerate al login (anti session fixation); legate allo user-agent; distrutte al logout; nessuna sessione per i visitatori anonimi |
| **CSRF** | token firmato HMAC e legato alla sessione, double-submit (cookie `__Host-csrf` + header `X-CSRF-Token`), controllo di `Origin` e `Sec-Fetch-Site` |
| **XSS e iniezioni** | CSP restrittiva (`script-src 'self'`, nessuno script o stile inline, nessuna risorsa esterna), DOM costruito solo con `textContent`, query SQL sempre parametrizzate, validazione `zod` stretta (rifiuta i campi extra, quindi niente mass assignment) |
| **Header** | HSTS, X-Frame-Options DENY, frame-ancestors 'none', COOP/COEP/CORP, Referrer-Policy no-referrer, Permissions-Policy, nosniff, `X-Powered-By` e versione di nginx nascosti |
| **DoS** | nginx: `limit_req` per IP (zone separate per auth, API e pagine), `limit_conn`, timeout brevi contro slowloris, body massimo 16 KB, solo i metodi GET/HEAD/POST. App: rate limit distribuito su Redis, body JSON massimo 4 KB, semaforo sui calcoli argon2 (max 4 in parallelo con coda limitata, poi 503), statement timeout su PostgreSQL, timeout HTTP lato Node. Docker: limiti di CPU e memoria per container, `maxmemory` su Redis |
| **Anti-cheat** | ogni partita ha un `runId` monouso (niente replay), punteggio massimo plausibile calcolato in base alla durata, rate limit sugli invii; i tentativi sospetti finiscono nella tabella `auth_events` |
| **Container** | utenti non-root, filesystem `read_only`, `cap_drop: ALL`, `no-new-privileges`, npm rimosso dall'immagine finale, codice di proprietà di root e non modificabile dal processo, segreti generati casualmente in `.env` (permessi 600, escluso da git), Redis con password e comandi pericolosi disabilitati (FLUSHALL, CONFIG, DEBUG…), PostgreSQL con SCRAM-SHA-256 |
| **Audit** | login, logout, tentativi falliti, blocchi e punteggi rifiutati registrati nella tabella `auth_events` |

## Struttura

```
docker-compose.yml        stack: proxy, app, db, redis
nginx/nginx.conf          reverse proxy TLS, rate limiting, hardening
scripts/init.sh           generazione dei segreti e del certificato
app/
  Dockerfile              build multi-stage, immagine non-root
  src/server.js           routing, sessioni, API
  src/security.js         header, CSRF, rate limiter, semaforo argon2
  src/auth.js             registrazione, login, logout, middleware
  src/stats.js            cache Redis: presenze, classifiche, game server, statistiche
  src/db.js               pool PostgreSQL e schema
  src/games.js            catalogo dei giochi
  src/cli/set-tier.js     promozione guest/premium
  public/                 home, lobby, pagina di gioco, CSS e JS
    static/js/music.js    motore musicale lo-fi (Web Audio)
    static/js/games/      i 3 giochi demo originali
```

## Aggiungere un nuovo gioco

1. Aggiungi una voce in `app/src/games.js` (id, titolo, tier, colore, limiti anti-cheat).
2. Crea `app/public/static/js/games/<id>.js` che esporta `drawPreview(ctx, w, h, t)` e `createGame(canvas, hooks)`.
3. Registralo in `app/public/static/js/games/index.js`.

## Chiavi Redis

| Chiave | Contenuto |
|---|---|
| `sess:*` | sessioni utente |
| `rl:*`, `auth:fail:*`, `auth:lock:*` | rate limit e blocchi anti brute force |
| `lobby:online` | giocatori online (sorted set per timestamp) |
| `game:<id>:playing` / `:leaderboard` / `:plays` | giocatori in partita, classifica, contatore partite |
| `gameserver:<id>` | stato del cabinato/game server (status, giocatori, capacità, tick, uptime) |
| `cache:lobby:stats`, `cache:user:*`, `cache:bests:*` | cache delle statistiche e dei profili |
| `run:<id>` | partite in corso (monouso, TTL 1 ora) |
