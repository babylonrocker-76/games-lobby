# NEON NIGHT ARCADE · games-lobby

Lobby web in stile sala giochi anni 80, accessibile dal browser e completamente containerizzata con Docker.

- **Home page arcade**: tramonto synthwave, griglia al neon animata, cabinati, effetto CRT e il pulsante **INSERT COIN**.
- **Musica lo-fi anni 80 originale**, sintetizzata dal vivo nel browser con la Web Audio API (pad detunati, basso, drum machine, arpeggio con delay, wow & flutter da nastro, crepitio di vinile). Non usa file audio né brani esistenti.
- **Login e registrazione** con profili **GUEST** o **PREMIUM**; in lobby il badge mostra **ADMIN**, **PREMIUM** o **GUEST** (l'admin vince sul profilo).
- **Lobby** con una sezione per ogni gioco: anteprima animata, stato del game server, giocatori in partita, classifica e record personale, tutto aggiornato in tempo reale. Le schede dei due flipper (ARMATA STELLARE e FRONTE DI FUOCO) hanno una locandina disegnata alla risoluzione reale dello schermo: il cabinato visto dal giocatore, con il tavolo animato in prospettiva, la testata con il vetro dipinto e il display a punti (`games/pinball-poster.js`).
- **6 giochi originali**: STAR CATCHER, SYNTH RUNNER e i quattro pensati per lo smartphone:
  - **ARMATA STELLARE** (aperto a tutti, guest compresi; ha preso il posto di MIDNIGHT FLIP): flipper di battaglia galattica con ambientazione originale. Percorsi: rampa iperspaziale, orbita e orbita inversa (con spinner), tunnel WARP a portali (la pallina riappare sotto la corazzata), squadriglia di 4 caccia, hangar della corazzata, asteroidi (bumper), slingshot e corsie in alto (moltiplicatore fino a x5, cambio corsia con le palette, tiro d'asso al lancio). Cinque missioni: PATTUGLIA (3 orbite), INTERCETTA (squadriglia), SALTO (3 rampe), WARP (2 tunnel), METEORE (40 asteroidi); completate tutte parte l'ASSALTO ALLA CORAZZATA (super jackpot nell'hangar) e si sale di grado (CADETTO, PILOTA, CAPITANO, COMMODORO, AMMIRAGLIO, LEGGENDA). Ogni missione vale un cristallo (l'assalto due, la combo x3 uno): con 5 cristalli l'hangar scatena la TEMPESTA STELLARE, multiball a 5 palline con scudo di 30 secondi e jackpot su ogni tiro. Altri bonus: ATTRACCO (2 palline attraccate = multiball a 3 con jackpot sulla rampa), ANOMALIA a tempo dopo il warp da catturare con un'orbita, combo tra tiri ravvicinati, PIOGGIA DI METEORE (asteroidi x3 per 30 secondi), scudo ricaricato dal moltiplicatore, pallina extra accesa dalla combo x4 e a 300.000 punti. Sul telefono: sotto lo schermo una barra a tutta larghezza, un pollice per parte (meta' sinistra = paletta sinistra, meta' destra = paletta destra; funziona anche toccare le due meta' dello schermo); quando la pallina aspetta nella corsia la barra diventa il LANCIO e si riempie mentre carichi la molla (durante il multiball il LANCIO compare al centro, tra le due palette). Effetti sonori propri, sintetizzati dal vivo con Web Audio (`games/pinball-audio.js`, nessun file audio): colpo delle palette, asteroidi accordati, laser ed esplosioni sulla squadriglia, motore della rampa, risucchio del warp, fanfare per missioni e jackpot, tuono della TEMPESTA STELLARE e pulsazione di battaglia durante multiball e tempesta, tutti in stereo secondo il punto del tavolo.
  - **NEON STACK**: puzzle a blocchi che cadono con livelli, riserva (HOLD), anteprima dei prossimi 3 pezzi, combo e bonus. Sul telefono: tocca per ruotare, trascina per spostare, scorri giu' per far cadere, scorri su per la riserva, oppure i pulsanti grandi in basso.
  - **FRONTE DI FUOCO** (aperto a tutti, categoria ARCADE): flipper di guerra con ambientazione originale (la Brigata Falco contro la Legione di Ferro nella valle di Kastra) su tre piani. **La VALLE** (tavolo inferiore): trincea e trincea inversa con radar (spinner), plotone di 4 soldati (bersagli), 3 bunker (bumper), un **carro armato che pattuglia** sul suo binario e punta la pallina (da colpire 3+ volte, poi resta il relitto in fiamme), sacchi di sabbia (slingshot), batterie in alto (moltiplicatore fino a x5), QG nemico (buca), galleria/pista al centro e la STRADA DEL PASSO (rampa) che porta la pallina al piano di sopra: la telecamera la segue mentre sale. **La FORTEZZA** (tavolo superiore, con le sue palette): portone ferrato da sfondare e bandiera da conquistare dietro, 3 cannoni (bumper), 6 sentinelle sulle mura, polveriera (buca); lassu' la pallina non si perde: tra le palette scende nel tubo e torna nella valle, e dopo 45 secondi d'assedio le palette si fermano (RITIRATA). **Il CIELO**: il plotone abbattuto o la polveriera accendono il DECOLLO e la pista apre la **BATTAGLIA AEREA**, uno sparatutto a scorrimento dentro il flipper: si pilota il caccia con le palette, si spara da soli, SPAZIO (o due dita) sgancia la bomba; sul telefono la barra a tutta larghezza (come in ARMATA STELLARE) ha le palette ai lati, il LANCIO che si riempie mentre carichi e, nella battaglia aerea, VIRA a sinistra e a destra con al centro il pulsante BOMBA e le bombe rimaste; stormi di caccia, aerei in picchiata, bombardieri, contraeree a terra, potenziamenti e alla fine la fortezza volante COLOSSO con 4 torrette. Sei operazioni (TRINCEA, PLOTONE, CARRO, PASSO, FORTEZZA, CIELO), ognuna vale una medaglia: con 5 medaglie il QG scatena il BOMBARDAMENTO (multiball a 4 palline, jackpot su ogni tiro, 40 secondi); tutte e sei aprono l'OFFENSIVA FINALE (super jackpot nel QG) e si sale di grado (da RECLUTA a GENERALE). Il carro distrutto accende i RINFORZI: CONTRATTACCO, multiball a 3 con jackpot sul passo e sul carro. Esplosioni a strati (palla di fuoco, onda d'urto, schegge, fumo e bruciature sul tavolo), fari che spazzano la valle, fuochi, colpi del carro. Effetti sonori propri sintetizzati con Web Audio (`games/fronte-audio.js`, nessun file audio): esplosioni con sub e saturazione, eco delle montagne, mitragliatrici, cannoni, colpi sulla corazza, sirena antiaerea, bombe che fischiano, trombe militari e tamburi; sottofondo di artiglieria lontana, marcia di tamburi nei multiball e motore dell'aereo in volo. **Novita' v2**: rampe in filo al neon con loop su entrambi i piani (CIRCUITO DEL PONTE con giro della morte nella valle; CAMMINO DI RONDA e TORRE nella fortezza), bersagli MUNIZIONI, secondo spinner, BOTTINO di guerra a tempo che si accende su un tiro della fortezza, tre SCINTILLE che accendono il **MAELSTROM** (vortice al centro della valle che trascina 6 palline, jackpot crescenti fino a x5 nel cuore), bunker e corsie multicolore con giochi di luce, e una **colonna sonora a sequencer** (batteria, basso, accordi, arpeggi e melodia) che cambia brano tra valle, fortezza, contrattacco, bombardamento, maelstrom e cielo. Il contrattacco dura 45 secondi e lo stesso circuito ripetuto di fila rende sempre meno.
  - **ASSO DEI CIELI** (prima CIELI DI FUOCO; id `cieli-di-fuoco`, aperto a tutti, categoria ARCADE): sparatutto aereo a scorrimento verticale nella seconda guerra mondiale, nato dalla battaglia aerea di FRONTE DI FUOCO. Si sceglie fazione e aereo: P-38 LIGHTNING (Stati Uniti, doppia raffica e razzi a ricerca, bombardamento a tappeto), SPITFIRE (Regno Unito, il piu' agile, salva di razzi), IL-2 STURMOVIK (Unione Sovietica, corazzato con scudo a ogni vita, razzi anticarro, katyusha) e MC.202 FOLGORE (Italia, ventaglio larghissimo, picchiata con onda d'urto). Cinque operazioni (Normandia, Canale di Sicilia, El Alamein, Mar dei Coralli, Fortezza del Nord) con terreni diversi, caccia in formazione e in picchiata, assi, caccia pesanti, bombardieri, trasporti carichi di potenziamenti, idrovolanti, jet, carri, contraeree, lanciarazzi, bunker, cannoniere, cacciatorpediniere, sommergibili che emergono, mercantili e portaerei che lanciano lo stormo; un boss per operazione (carro MAMMUT, PORTAEREI LEVIATANO, COLOSSO, CORAZZATA TITANO, ALA NERA) con torrette e motori da distruggere uno a uno, disegnati in dettaglio in `games/cieli-boss-art.js` (mimetica, pannelli, rivetti, sporco, cingoli e eliche che girano, fiamme dei reattori, schiuma di prua). Potenziamenti P (4 livelli di fuoco), B (bomba, max 4), S (scudo), G (gregari), 1UP, pensati per essere sudati: bonus casuali rari e mai a meno di 6 secondi l'uno dall'altro, la potenza massima dura 25 secondi (un'altra P la ricarica), chi viene abbattuto perde due livelli di fuoco e i gregari, i gregari fanno da scudo ma cadono al primo colpo, e piu' il giocatore e' potenziato piu' i nemici sparano fitto e veloce (rango); medaglie a catena, resoconto a fine missione e un secondo giro piu' duro. Effetti e colonna sonora sintetizzati (`games/cieli-audio.js`), un brano per operazione e uno per i boss (M accende/spegne la musica). Sul telefono si pilota trascinando il dito ovunque, si spara da soli e un secondo dito (o BOMBA nella pulsantiera) sgancia la bomba.
  - **ULTIMO BASTIONE** (id `ultimo-bastione`, aperto a tutti, categoria ARCADE): sparatutto di difesa fantascientifico in verticale. L'eroe in esotuta difende dalle mura corazzate di una colonia su un pianeta alieno un'invasione a ondate: razziatori, soldati xeno, assaltatori, corazzati (la corazza riduce i colpi deboli), predatori alati che piombano sull'eroe, artiglieri che tirano da lontano, replicanti che si dividono in tre e titani che sfondano lo scudo. Si spara da soli; tra un'ondata e l'altra l'ARMERIA vende dieci armi (dalla PISTOLA AL PLASMA all'ANNIENTATORE, poi le armi pesanti con i cannoni sulle spalle: FUCILE A ROTAIA, TEMPESTA DI PLASMA, FALCE QUANTICA e GIUDIZIO STELLARE, con colpi che esplodono), riparazioni e rinforzi per le mura, BOMBARDE orbitali e vite. Dopo la seconda ondata sulle cinque postazioni delle mura si costruiscono MINIGUN, SHOTGUN, LANCIAFIAMME, MISSILI a ricerca, LASER (perfora le corazze) ELETTRICITA' (fulmini a catena fino a 10 mostri che li paralizzano un attimo), CRIOGENO (dall'ondata 8: congela i gruppi, che restano quasi fermi e prendono +30% di danni), CANNONE A ROTAIA (dall'ondata 10: trapassa tutta la fila ignorando le corazze) e RAGGIO ORBITALE (dall'ondata 12: colpisce dal cielo il gruppo piu' fitto), ognuna su tre livelli, vendibili. Un boss ogni 5 ondate, animato a parti (COLOSSO MECCANICO, MADRE ALVEARE, BEHEMOTH che stordisce le torri, IL NUCLEO), poi si ricomincia piu' forti; ondate infinite e sempre piu' dure. Si perde se crollano le mura o se cade l'eroe (3 vite). Grafica neon con luci additive in `games/bastione-art.js`, boss in `games/bastione-boss.js`, effetti e colonna sonora synth in `games/bastione-audio.js` (M accende/spegne la musica). Sul telefono una barra di controllo su tutta la larghezza sotto lo schermo (comoda con uno o due pollici) sposta l'eroe a destra e sinistra (dove metti il dito sulla barra, li' va l'eroe; funziona anche il dito sullo schermo), si tocca il pannello BOMBARDA del gioco (con i colpi rimasti) per l'artiglieria; la grafica si adatta da sola ai telefoni meno potenti (risoluzione ed effetti); tra le ondate pulsanti grandi e postazioni toccabili.
  - **VOID SIEGE**: sparatutto a ondate con scudi distruttibili, alieni in picchiata, astronave madre, potenziamenti (colpo triplo, raffica, scudo, vita) e una corazzata ogni 5 ondate. Sul telefono: trascina il dito ovunque per muoverti, la nave spara finche' tieni il dito giu'.
  - Su telefono e tablet tutti e 6 i giochi mostrano una **pulsantiera touch** sotto lo schermo, nello stesso stile (frecce, SALTA, FUOCO, RUOTA, HOLD...). Ogni pulsante simula un tasto della tastiera, quindi i comandi sono gli stessi del desktop; su desktop la pulsantiera resta nascosta (per provarla aggiungi `?pad` all'indirizzo).
  - Su telefono e tablet, premendo START la partita va **a schermo intero**: il gioco occupa tutto lo spazio libero e i pulsanti stanno in basso. Col telefono in orizzontale le direzioni vanno a sinistra e le azioni a destra. Dove il browser lo consente (Android, tablet) si attiva anche il vero schermo intero senza barre, con l'orientamento giusto per il gioco. Il pulsante ✕ in alto a destra torna alla pagina normale.
  - Entrambi usano uno schermo verticale che si adatta all'altezza del telefono, senza zoom o scroll accidentali durante la partita.
- **Schede dei giochi in arrivo**: DOMINIO PROFONDO e SHOGUN, con immagine, descrizione, caratteristiche e stato "IN ARRIVO". Non sono ancora giocabili dalla lobby: la modalità di gioco verrà definita in seguito.

## Architettura

```
Browser ──HTTPS──► proxy (nginx, non-root)  ──►  app (Node.js 22 / Express 5, non-root)
                    TLS, rate limit, anti-DoS        │
                                                     ├──► db (PostgreSQL 17): utenti, hash password, profili, punteggi
                                                     └──► redis (Redis 7): sessioni, rate limit, cache statistiche,
                                                                            classifiche, stato dei game server
```

Portainer (porta 9443, solo HTTPS) è un servizio a parte per gestire i container: vedi la sezione dedicata.

`db` e `redis` stanno su una rete Docker `internal`, quindi non sono raggiungibili né da Internet né dall'host.

## Installazione in un comando

```bash
# prima volta (clona il repo privato: serve la chiave SSH o il login GitHub sul server)
curl -fsSL -H "Authorization: token <TOKEN>" https://raw.githubusercontent.com/babylonrocker-76/games-lobby/main/scripts/install.sh -o install.sh   # oppure copialo a mano
bash install.sh

# aggiornare (git pull + rebuild + riavvio), dalla cartella del progetto
./scripts/install.sh

# ripartire da zero (CANCELLA utenti e punteggi) e assegnare i ruoli
./scripts/install.sh --reset
./scripts/install.sh --admin <username> --premium <username>   # dopo che l'utente si e' registrato
```

`./scripts/install.sh --help` per tutte le opzioni.

## Avvio sul server Docker in rete locale

Requisiti: Docker con Docker Compose v2 e `openssl` sul server.

```bash
./scripts/init.sh                  # .env con segreti casuali + certificato self-signed
docker compose up -d --build
docker compose --profile games create   # crea (spenti) i server di gioco gestiti dalla lobby
```

Lo script rileva da solo l'IP del server in rete locale. Se preferisci un indirizzo o un nome preciso, passalo come argomento: `./scripts/init.sh 192.168.1.50` oppure `./scripts/init.sh arcade.lan`. Il certificato vale per quell'indirizzo, per `localhost` e per `127.0.0.1`.

Poi, da qualsiasi PC della rete, apri **https://IP-DEL-SERVER:8443** e accetta l'avviso del certificato self-signed. La porta 8080 reindirizza automaticamente all'HTTPS.

Note:
- Il controllo anti-CSRF accetta solo le pagine aperte da `https://LOBBY_HOST:8443` e `https://localhost:8443`. Se apri la lobby con un altro indirizzo (per esempio un secondo nome host), aggiungilo in `PUBLIC_ORIGIN` nel file `.env`, con i valori separati da virgola.
- Se cambi `LOBBY_HOST`, cancella `nginx/certs/` e rilancia `./scripts/init.sh` per rigenerare il certificato.
- Se cambi `HTTPS_PORT`, aggiorna anche il reindirizzamento in `nginx/sites-local/local.conf`.

### Se l'avvio fallisce (`app is unhealthy`)

```bash
docker compose logs app docker-guard --tail 50
```

- `PASSWORD RIFIUTATA`: i volumi dati sono di un'installazione precedente, creati con un altro `.env`. O rimetti il vecchio `.env` (e `secrets/`), oppure riparti da zero (**cancella utenti e punteggi**): `docker compose --profile games down -v && rm -f .env && rm -rf secrets && ./scripts/init.sh && docker compose up -d --build`. `init.sh` ora segnala da solo questa situazione.

## Server dei giochi on-demand (orchestratore)

La lobby può accendere e spegnere i server dei giochi solo quando servono, dal pannello **SALA MACCHINE** che vedono solo gli amministratori.

```
lobby (app) ──token──► orchestrator ──token──► docker-guard ──► /var/run/docker.sock
   rete "control"          rete "dockerapi"          (unico con il socket)
```

- **orchestrator**: servizio interno, non esposto. Accetta solo richieste con `ORCH_TOKEN`, gestisce solo i giochi elencati in `ALLOWED_GAMES` e impone una pausa di 5 secondi tra due comandi sullo stesso gioco.
- **docker-guard**: l'unico container con il socket Docker. Gira come utente non-root (con il gruppo del socket), richiede `GUARD_TOKEN` e consente **solo** elenco, avvio e arresto dei container con l'etichetta `games-lobby.managed=true`. Tutto il resto dell'API Docker viene rifiutato: create, exec, delete, kill, inspect, archive, images. Abbiamo scelto una guardia scritta apposta invece di `docker-socket-proxy`, perché quest'ultimo, per consentire start e stop, deve aprire anche exec e delete.
- Ogni accensione o spegnimento viene registrato nella tabella `auth_events`.

**Diventare amministratore**

```bash
docker compose exec app node src/cli/set-admin.js <username> on
```

**Aggiungere un gioco vero** (per esempio Dominio Profondo o Shogun, quando decideremo come integrarli):

1. Aggiungi il suo servizio al compose nel profilo `games`, con `restart: "no"` e queste etichette:
   ```yaml
   labels:
     games-lobby.managed: "true"
     games-lobby.game: shogun          # deve essere in ALLOWED_GAMES
     games-lobby.title: SHOGUN
   ```
2. Controlla che l'id sia in `ALLOWED_GAMES` (di default `dominio-profondo,shogun,terre-perdute,labirinto,battlesim,ashgrove,battlesuit,my-survival`).
3. `docker compose --profile games create <servizio>`: il server compare nella Sala macchine.

**Rischio residuo.** Il socket Docker equivale a un accesso root all'host. Qui lo vede solo la guardia, che ha un'allowlist di tre operazioni, un token, nessuna porta esposta e una rete interna raggiungibile solo dall'orchestratore.

**Aggiornare i giochi dalla Sala macchine (updater)**

Per ogni server la Sala macchine mostra se il suo repository git ha novità rispetto alla versione in esecuzione: **AGGIORNATO**, **⬆ N NOVITA' NEL REPOSITORY** (con l'elenco dei commit e il link a GitHub) oppure **DA RICOSTRUIRE E RIAVVIARE** (il codice sul server o l'immagine sono più nuovi del container acceso). Il pulsante **AGGIORNA E RIAVVIA** fa git pull, ricostruisce l'immagine e riavvia il container; il log dell'operazione si vede nel pannello. A fine aggiornamento il server resta acceso. **CONTROLLA ORA** ricontrolla subito i repository (altrimenti ogni 30 minuti, `UPDATE_CHECK_MINUTES`).

```
lobby ──► orchestrator ──token──► updater ──► socket Docker + /opt/docker-project
                                     └──► GitHub (git fetch / pull, rete "updates")
```

- L'updater trova da solo la cartella di ogni gioco dalle etichette di docker compose del container (`com.docker.compose.project.working_dir`): deve stare dentro `STACKS_DIR` (default `/opt/docker-project`), montata nel container con lo stesso percorso.
- Se il gioco è pubblicato dall'edge stack lancia `edge-stack/scripts/app.sh <app> up`, esattamente come faresti a mano (stesse variabili e variante Traefik); altrimenti `git pull --ff-only` e `docker compose up -d --build <servizio>`.
- I repository clonati con `git@github.com:` usano la chiave SSH di root sull'host (`/root/.ssh`, in sola lettura; cambia con `UPDATER_SSH_DIR`). Quelli clonati in HTTPS pubblici non chiedono niente.
- Un solo aggiornamento alla volta; ogni aggiornamento viene registrato in `auth_events` come `srv_update:<gioco>`.
- **Rischio**: come Portainer, l'updater ha il socket Docker in scrittura e la cartella degli stack (= root sull'host). Nessuna porta pubblicata, token proprio (`UPDATER_TOKEN`, creato da `init.sh`), raggiungibile solo dall'orchestratore, accetta solo giochi in `ALLOWED_GAMES` con l'etichetta `games-lobby.managed=true`, e lancia i comandi senza shell. Per spegnerlo: `docker compose stop updater` (accendere e spegnere continuano a funzionare).
- Dopo l'aggiornamento della lobby: `./scripts/init.sh` (aggiunge `UPDATER_TOKEN` a `.env`) e `docker compose up -d --build`.

## Su Internet: dietro l'edge stack (Traefik)

Per pubblicare la lobby su un dominio (es. `lobby.babylonrocker.eu`) si usa l'**edge stack**, un progetto separato
([babylonrocker-76/edge-stack](https://github.com/babylonrocker-76/edge-stack)) con Traefik, CrowdSec e Portainer
che fa da unico ingresso per tutte le applicazioni del dominio.

```bash
# 1. una volta: installa l'edge stack (vedi il suo README)
# 2. poi, da qui:
./scripts/install.sh --domain lobby.babylonrocker.eu                 # lobby su https://lobby.babylonrocker.eu
./scripts/install.sh --no-traefik                                    # torna alla modalita' LAN (:8443)
```

In questa modalità (`docker-compose.traefik.yml`, scelto in `.env` con `COMPOSE_FILE`):

- nginx **non pubblica porte** sull'host: il traffico entra solo da Traefik sulla rete Docker `edge`;
- certificato, HTTPS, HSTS, rate limit globale e blocco degli IP ostili (CrowdSec) sono dell'edge stack; nginx
  mantiene i suoi limiti per IP e accetta `X-Forwarded-For` solo dalle reti private Docker, quindi lavora sull'IP vero del giocatore;
- il **Portainer della lobby viene spento** (resta definito, i dati restano nel volume): si usa quello dell'edge stack,
  raggiungibile solo dalla LAN. `--no-traefik` lo riaccende;
- **Giochi sui sottodomini** (avviati dall'edge stack con `scripts/app.sh`, senza toccare i loro repository):
  - `--with-shogun`: la scheda di Shogun apre `https://shogun.babylonrocker.eu`, **solo per utenti loggati**.
    GIOCA passa da `/launch/shogun`, che crea un *pass* (cookie HttpOnly/Secure sul dominio padre, valido solo per
    Shogun, solo finché la sessione della lobby esiste e solo dallo stesso browser). Traefik chiede alla lobby
    `/auth-check/shogun` a ogni richiesta (forwardAuth): senza pass si torna al login della lobby; logout = pass annullato.
  - `--with-spacex`: la scheda di Dominio Profondo apre `https://spacex.babylonrocker.eu`, con lo stesso pass di Shogun
    (gli account interni del gioco sono spenti dall'edge stack: un solo login, quello della lobby).
  - `--with-continente`: la scheda di Terre Perdute apre `https://continente-perduto.babylonrocker.eu`, con lo stesso pass
    (il gioco non ha account suoi: entra solo chi è loggato nella lobby).
  - `--with-labirinto`: la scheda di Labirinto Maledetto apre `https://labirinto.babylonrocker.eu`, con lo stesso pass
    (la password d'ingresso del gioco è spenta dall'edge stack: un solo login, quello della lobby).
  - `--with-battlesim`: la scheda di Fratelli d'Armi apre `https://battlesim.babylonrocker.eu`, con lo stesso pass,
    ma **solo per giocatori PREMIUM e ADMIN**: i guest vedono il cabinato chiuso e la lobby li rifiuta anche in
    `/launch/battlesim` e in `/auth-check/battlesim` (a ogni richiesta verso il gioco, websocket compreso).
  - `--with-ashgrove`: la scheda di Ombre su Ashgrove apre `https://ashgrove.babylonrocker.eu`, con lo stesso pass,
    ma per ora e' un'**anteprima solo per gli ADMIN**: la scheda resta "COMING SOON" per tutti e la lobby rifiuta
    chi non e' admin anche in `/launch/ashgrove` e in `/auth-check/ashgrove` (a ogni richiesta verso il gioco).
    Per aprirlo a tutti: in `app/src/games.js` togli `preview: true` e metti `tier: 'guest'` (o `'premium'`).
  - `--with-battlesuit`: la scheda di Battlesuit apre `https://battlesuit.babylonrocker.eu`, con lo stesso pass;
    come Ashgrove e' un'**anteprima solo per gli ADMIN** (scheda "COMING SOON" per tutti, `/launch/battlesuit` e
    `/auth-check/battlesuit` rifiutano chi non e' admin). Per aprirlo a tutti: stesso cambio in `app/src/games.js`.
  - `--with-my-survival`: la scheda di The Last Winter (repo `my-survival`, tipologia Strategia) apre
    `https://my-survival.babylonrocker.eu`, con lo stesso pass; anche questa e' un'**anteprima solo per gli ADMIN**
    (`/launch/my-survival` e `/auth-check/my-survival` rifiutano chi non e' admin). Per aprirla a tutti: stesso cambio in `app/src/games.js`.
  - `--without-shogun` / `--without-spacex` / `--without-continente` / `--without-labirinto` / `--without-battlesim` / `--without-ashgrove` / `--without-battlesuit` / `--without-my-survival` tolgono le schede.

Se in `.env` avevi impostato a mano `PUBLIC_ORIGIN`, toglilo: dietro Traefik vale `https://<LOBBY_DOMAIN>`.

## Verifica in due passaggi (2FA)

Un solo accesso per tutto: il login della lobby (password + codice dell'app di autenticazione) apre anche
Shogun, Dominio Profondo, Terre Perdute, Labirinto Maledetto e Fratelli d'Armi, che dietro Traefik accettano solo il pass della lobby.

- Si attiva dalla lobby, pulsante **2FA** in alto: QR da inquadrare con Google/Microsoft Authenticator, Aegis,
  1Password..., poi 10 **codici di recupero** monouso da conservare (mostrati una sola volta).
- Al login, dopo la password, viene chiesto il codice di 6 cifre (oppure un codice di recupero).
- `REQUIRE_2FA` in `.env`: `admin` (default: obbligatoria per gli amministratori), `all` (per tutti), `off`.
  Chi deve attivarla vede solo il pannello di attivazione finché non lo fa; niente giochi.
- Sicurezza: segreti cifrati con AES-256-GCM (chiave `TOTP_KEY` in `.env`, generata da `init.sh`: **non cambiarla**,
  le 2FA attive smetterebbero di funzionare), codici di recupero salvati solo come hash, ogni codice vale una volta,
  dopo 5 codici sbagliati l'account si blocca per 15 minuti, limiti per IP.
- Telefono perso e niente codici di recupero: un amministratore può azzerare la 2FA dell'utente con
  `docker compose exec db psql -U arcade -d arcade -c "UPDATE users SET totp_enabled=false, totp_secret=NULL, totp_recovery=NULL WHERE lower(username)=lower('NOME')"`.

### Promuovere un giocatore a PREMIUM o AMMINISTRATORE

Sono due cose indipendenti: **premium** sblocca i cabinati riservati, **admin** mostra in lobby il pannello SALA MACCHINE (accendere/spegnere i server dei giochi). Nella lobby il badge accanto al nome mostra un solo ruolo: **ADMIN** se l'utente e' amministratore (qualunque sia il profilo), altrimenti **PREMIUM** o **GUEST**. Un admin apre anche i cabinati premium. Il cambio ha effetto al primo ricaricamento della lobby, senza rifare il login.

```bash
docker compose exec app node src/cli/set-tier.js <username> premium   # oppure guest
docker compose exec app node src/cli/set-admin.js <username> on       # oppure off
```

## Chat della sala e giocatori online

Nella lobby c'e' una **chat pubblica**: ogni utente loggato legge e scrive messaggi visibili a tutti, con il badge del suo ruolo. Si aggiorna ogni 5 secondi. Protezioni: massimo 280 caratteri, testo ripulito da caratteri invisibili/di controllo e mostrato sempre come testo (mai HTML), al massimo un messaggio ogni 2 secondi e 8 al minuto per utente. Restano in Redis gli ultimi 100 messaggi (in lobby si vedono gli ultimi 50). Gli **admin** vedono una ✕ accanto a ogni messaggio per cancellarlo (la cancellazione finisce in `auth_events` come `chat_delete`).

### Messaggi privati

Accanto alla scheda **SALA** c'e' la scheda **✉ PRIVATI**: a sinistra le conversazioni (la piu' recente in alto, con l'anteprima dell'ultimo messaggio) e i giocatori **online ora**, a destra la conversazione aperta. Si apre una conversazione toccando un giocatore online, oppure toccando il suo nome nella chat pubblica. Su telefono si vede una cosa alla volta (elenco oppure conversazione, con il tasto ◀ per tornare indietro).

I messaggi non letti compaiono come badge rosso sul pulsante **✉ MESSAGGI** in alto, sulla scheda PRIVATI e nel titolo della pagina (es. `(2) LOBBY`); quando ne arriva uno nuovo compare anche un avviso. Il controllo avviene ogni 5 secondi (solo con la pagina visibile).

Protezioni: stesso limite di 280 caratteri e stessa pulizia del testo della chat pubblica; al massimo un messaggio al secondo e 20 al minuto per utente; al massimo 10 conversazioni **nuove** all'ora (contro chi scrive a tutti); ognuno legge solo le proprie conversazioni. Con **BLOCCA** un giocatore non ti puo' piu' scrivere (e tu non puoi scrivere a lui finche' non lo sblocchi). Si conservano gli ultimi 100 messaggi per conversazione e le 50 conversazioni piu' recenti; una conversazione senza messaggi per 30 giorni viene cancellata. Gli admin **non** leggono i messaggi privati.

Sotto la SALA MACCHINE l'admin vede il pannello separato **GIOCATORI ONLINE**: chi e' in lobby o sta giocando, con ruolo, gioco in corso e ultimo segnale. Usa la stessa presenza delle statistiche: lobby negli ultimi 2 minuti, giochi interni con heartbeat negli ultimi 90 secondi, giochi esterni (Shogun) con una richiesta negli ultimi 10 minuti.

## Forum della sala

In alto nella lobby, accanto a **✉ MESSAGGI**, c'e' il pulsante **📰 FORUM** (pagina `/forum`). Il numero sul pulsante dice quante delle ultime discussioni hanno messaggi nuovi da quando le hai lette (il "gia' letto" resta nel browser).

- **Sezioni**: *LA SALA* con BAR DELLA SALA (chiacchiere libere), ANNUNCI (aprono discussioni solo gli admin, rispondono tutti) e IDEE E SEGNALAZIONI; poi una sezione per ogni gioco del catalogo, raggruppate per tipologia come nella lobby. Un gioco nuovo in `games.js` ha subito la sua sezione.
- **Discussioni e risposte**, 20 per pagina, con badge del ruolo (ADMIN, PREMIUM, GUEST), segno **NUOVO**, discussioni fissate in alto (📌) e chiuse (🔒). Toccando il nome di un autore si apre la conversazione privata con lui nella lobby.
- **Moderazione**: gli admin fissano in alto, chiudono/riaprono ed eliminano discussioni e singoli messaggi (restano come "eliminato da un moderatore"); ogni azione finisce in `auth_events` (`forum_pin_on`, `forum_lock_on`, `forum_thread_delete`, `forum_post_delete`...). Chi scrive puo' eliminare i propri messaggi e la propria discussione finche' non ha risposte. I pulsanti di eliminazione chiedono un secondo tocco di conferma.
- **Protezioni**: titolo 4-80 caratteri, messaggio fino a 3000 caratteri (gli a capo restano, tutto il resto ripulito come la chat e mostrato sempre come testo, mai HTML); un messaggio ogni 15 secondi, 10 scritture al minuto e 5 discussioni nuove all'ora per utente (gli admin ne sono esenti); stessa protezione CSRF e 2FA obbligatoria della lobby.
- **Dati**: tabelle `forum_threads` e `forum_posts` in PostgreSQL, create da sole all'avvio. Stanno nel `postgres.dump` del backup notturno e la prova di ripristino ne confronta le righe.

## Monitoring (Grafana dell'edge stack)

Con il modulo di monitoring dell'[edge stack](https://github.com/babylonrocker-76/edge-stack) attivo
(`./scripts/install.sh --monitoring on` là), la lobby si collega con:

```bash
./scripts/install.sh --with-monitoring      # una volta: resta attivo in .env (--without-monitoring per toglierlo)
```

In Grafana (`https://grafana.babylonrocker.eu`, dashboard **Lobby e giochi** e **Sicurezza**) compaiono:

| Metrica | Cosa misura |
|---|---|
| `lobby_users_online`, `lobby_players_in_game{game}` | utenti attivi negli ultimi 2 minuti, giocatori in partita per gioco |
| `lobby_users{tier}`, `lobby_users_by_role{role}`, `lobby_admins`, `lobby_users_2fa_enabled{role}` | utenti registrati, amministratori, quanti hanno la 2FA |
| `lobby_login_attempts_total{result}` | login con password: `ok`, `need_2fa`, `failed`, `locked` |
| `lobby_2fa_attempts_total{result}` | secondo passaggio: `ok`, `recovery_code`, `failed`, `locked`, `expired` |
| `lobby_auth_events_total{event}` | gli eventi della tabella `auth_events` (registrazioni, blocchi, 2FA attivata/disattivata, accensioni dalla Sala macchine) |
| `lobby_game_auth_checks_total{game,result}`, `lobby_game_launches_total{game}` | controllo del pass sui giochi esterni (`allowed`, `anonymous`, `denied`), pulsante GIOCA |
| `lobby_game_runs_total{game,phase}`, `lobby_game_run_duration_seconds` | partite iniziate, concluse, con punteggio respinto; durata |
| `lobby_http_request_duration_seconds{method,route,status}` | latenza per rotta (il percorso della rotta, mai l'URL reale) |
| `process_*`, `nodejs_*` | CPU, memoria, event loop e GC di Node |
| `pg_*`, `redis_*` | PostgreSQL e Redis (postgres-exporter e redis-exporter) |

Sicurezza: le metriche sono servite da un server HTTP separato sulla porta 9464, che **non** passa da nginx né da
Traefik, sta solo sulla rete interna `edge-metrics` (condivisa con Prometheus) e risponde solo con il token
`METRICS_TOKEN` (copiato da `edge-stack/secrets/lobby_metrics_token`, confronto a tempo costante); senza token il
server delle metriche non parte. Solo aggregati: nessun username, IP o id utente nelle etichette.
postgres-exporter usa l'utente `metrics` con il solo ruolo `pg_monitor` (statistiche, nessuna tabella); redis-exporter
usa l'utente Redis `metrics`, che può eseguire solo `INFO`, `PING` e pochi comandi di diagnostica e non vede alcuna chiave.
Nessuna porta pubblicata, immagini a versione fissata, read-only, `cap_drop: ALL`, limiti di CPU/RAM.

## Backup

I backup di tutto il server (lobby compresa) li fa l'edge stack: `bash scripts/backup.sh setup` nella cartella di
`edge-stack` (vedi il suo README, sezione *Backup*). Ogni notte salva cifrati `.env`, `secrets/`, `nginx/certs/`, i
volumi e, tramite **`scripts/backup-hook.sh`** di questo repo, i dati della lobby **a caldo e coerenti**:

| File nel backup | Contenuto |
|---|---|
| `postgres.dump` | `pg_dump -Fc` del database `arcade`: utenti (hash argon2id), 2FA, punteggi, eventi di accesso, forum |
| `postgres-globals.sql` | ruoli `arcade` e `metrics` con le password cifrate (SCRAM) |
| `redis.rdb` | snapshot `BGSAVE` di Redis: sessioni, chat della sala, messaggi privati, cache |
| `info.txt` | data, immagini, numero di righe per tabella (la prova di ripristino le confronta) |

> La chiave `TOTP_KEY` del `.env` cifra i segreti 2FA nel database: un dump senza il suo `.env` ripristina gli
> utenti ma non la loro 2FA. Il backup salva sempre entrambi insieme.

Ripristino (da root, nella cartella dell'edge stack; chiede conferma e prima fa un dump di sicurezza):

```bash
bash scripts/backup.sh ripristina db games-lobby       # database dall'ultimo backup (--snapshot ID per uno precedente)
bash scripts/backup.sh ripristina redis games-lobby    # Redis (tutti dovranno rifare il login)
bash scripts/backup.sh ripristina file games-lobby     # .env, secrets/, certificati
```

L'hook funziona anche da solo, senza l'edge stack:

```bash
bash scripts/backup-hook.sh dump /root/lobby-backup              # dump coerenti in una cartella
bash scripts/backup-hook.sh verifica /root/lobby-backup          # ripristino di prova in un PostgreSQL usa e getta
bash scripts/backup-hook.sh ripristina-db /root/lobby-backup/postgres.dump
```

Anche `./scripts/install.sh --reset`, prima di cancellare, salva database, `.env` e `secrets/` in
`backup-pre-reset-<data>/` (se la lobby è accesa).

## Portainer (gestione dei container)

Lo stack include **Portainer CE 2.45.4 LTS** (versione fissata) per vedere e gestire i container dal browser:

```
https://<IP-del-server>:9443      utente: admin
cat secrets/portainer_admin_password   # password generata da scripts/init.sh
```

Al primo accesso scegli l'ambiente **local** (il socket Docker è già montato). La password viene letta solo al primo avvio: se la cambi da Portainer, il file non conta più.

> ⚠️ **Rischio.** Portainer ha accesso **completo** al socket Docker: chi entra in Portainer può avviare container privilegiati e quindi controllare l'intero server (equivale a root sull'host). La lobby, invece, passa per l'orchestratore e la guardia, che permettono solo start/stop dei server di gioco etichettati. Tratta la password di Portainer come quella di root.

Protezioni applicate:

- solo **HTTPS** (`--http-disabled`), con lo stesso certificato della lobby; HTTP 9000 e tunnel Edge 8000 non sono pubblicati (il tunnel ascolta solo su `127.0.0.1` dentro il container); nessun agent;
- **password admin** casuale generata da `init.sh` e passata come Docker secret: la schermata di "crea amministratore" non è mai esposta;
- **database interno cifrato** con una chiave generata da `init.sh` (`secrets/portainer_db_key`);
- `secrets/` è in `.gitignore`, con permessi 700/600;
- rete Docker propria (`mgmt`), scollegata da DB, Redis, lobby e orchestratore;
- filesystem in sola lettura, `no-new-privileges`, tutte le capability tolte tranne `DAC_OVERRIDE`, limiti di CPU e RAM.

Per restringere ancora:

```bash
# in .env: pubblica Portainer su un solo indirizzo (es. solo dall'host, poi tunnel SSH)
PORTAINER_BIND=127.0.0.1        # ssh -L 9443:127.0.0.1:9443 utente@server
PORTAINER_PORT=9443
```

- firewall sull'host per aprire la 9443 solo al tuo PC;
- in Portainer: *Settings → Authentication* per ridurre la durata della sessione;
- quando non serve: `docker compose stop portainer` (la lobby continua a funzionare);
- **non** esporre mai la 9443 su Internet né dietro Traefik pubblico.
- quando la lobby va su Internet (`--domain`), questo Portainer si spegne da solo: usa quello dell'edge stack.

## Test: giocare a Shogun dalla lobby

Se Shogun gira già sull'host (porta 3000, es. con il suo `docker compose up -d`), la lobby lo può aprire:

```bash
./scripts/install.sh --with-shogun      # attiva
./scripts/install.sh --without-shogun   # disattiva
```

Si attiva il file `docker-compose.shogun.yml` (riga `COMPOSE_FILE=` in `.env`): nginx apre la porta **8444** in HTTPS e inoltra a Shogun (websocket compresi), ma **solo agli utenti loggati** nella lobby (ogni richiesta passa da `auth_request` → `/auth-check/shogun`; chi non è loggato torna al login). Nella lobby la scheda di Shogun diventa "ONLINE" e il pulsante GIOCA apre il gioco in una nuova scheda. Shogun usa percorsi assoluti (`/socket.io`, `/api`), per questo ha una porta dedicata invece di un sotto-percorso.

Variabili opzionali in `.env`: `SHOGUN_PROXY_PORT` (default 8444), `SHOGUN_UPSTREAM_HOST` (default `host-gateway`, cioè l'host Docker). Nota: la porta 3000 di Shogun resta raggiungibile direttamente in LAN; per obbligare il passaggio dalla lobby pubblica Shogun solo sull'IP del bridge Docker (es. `"172.17.0.1:3000:3000"` nel suo compose).

## Colonna sonora

"Midnight Coin" è un brano lo-fi jazz notturno **originale**, composto e sintetizzato da zero in `tools/music/render.py`: 64 battute a 78 BPM con swing, in Fa minore (intro, strofa, ritornello, break, ritornello finale, outro), armonie jazz (maj9#11, m11, 13, ii-V), spazzole e ride, contrabbasso walking, piano elettrico con tremolo, vibrafono, fiato sintetico soffuso, pad, sidechain, wow & flutter, vinile. 

"Midnight Groove" è il secondo brano, sorella di Midnight Coin: stesso suono lo-fi notturno in Fa minore ma più ritmato e funky, composto e sintetizzato da zero in `tools/music/render_funk.py`: 64 battute a 94 BPM con crome dritte, cassa sincopata, rullante con ghost notes, charleston a sedicesimi, clap e tamburello, basso elettrico a dita con note stoppate, clavinet, chitarra "chicken scratch" col wah, stab di fiati; il tema del ritornello è quello di Midnight Coin, reso staccato.

I due brani sono serviti come `static/audio/<nome>.ogg` (Opus) o `.mp3` e suonati uno dopo l'altro in scaletta con la Web Audio API (ognuno è un loop senza stacchi); il player della home mostra il titolo del brano in corso e il browser ricorda a quale brano eri arrivato. Se un file non è disponibile la pagina usa l'altro brano o, in mancanza di entrambi, il sintetizzatore in tempo reale. Per rigenerarli: `./tools/music/build.sh` (oppure `./tools/music/build.sh groove` per uno solo).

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
docker-compose.yml        stack: proxy, app, db, redis (HTTPS self-signed, rete locale)
docker-compose.traefik.yml override per stare dietro l'edge stack (Traefik)
docker-compose.monitoring.yml metriche per il monitoring dell'edge stack (--with-monitoring)
orchestrator/              orchestratore interno + guardia del socket Docker + updater (Dockerfile.updater)
nginx/nginx.conf          impostazioni globali, rate limiting, hardening
nginx/lobby-locations.conf regole comuni di proxy verso l'app
nginx/sites-local/        server block HTTPS self-signed (predefinito)
nginx/sites/              server block dietro Traefik
scripts/init.sh           generazione dei segreti e del certificato
scripts/backup-hook.sh    dump coerenti di PostgreSQL e Redis, prova di ripristino e ripristino (usato dai backup dell'edge stack)
app/
  Dockerfile              build multi-stage, immagine non-root
  src/server.js           routing, sessioni, API
  src/security.js         header, CSRF, rate limiter, semaforo argon2
  src/auth.js             registrazione, login, logout, middleware
  src/stats.js            cache Redis: presenze, classifiche, game server, statistiche
  src/metrics.js          metriche Prometheus (server separato con token, porta 9464)
  src/db.js               pool PostgreSQL e schema
  src/games.js            catalogo dei giochi
  src/cli/set-tier.js     promozione guest/premium
  src/cli/set-admin.js    ruolo amministratore (Sala macchine)
  src/orchestrator.js     client dell'orchestratore
  public/                 home, lobby, pagina di gioco, CSS e JS
    static/js/music.js    motore musicale lo-fi (Web Audio)
    static/js/games/      i 3 giochi demo originali
```

## Aggiungere un nuovo gioco

1. Aggiungi una voce in `app/src/games.js` (id, titolo, `category`, tier, colore, limiti anti-cheat). `category` e' obbligatorio e decide il gruppo nella lobby: `'arcade'`, `'strategia'` o `'avventura'` (avventure in prima persona); senza (o con un id diverso) il gioco finisce in "ALTRI GIOCHI" e all'avvio compare un avviso. Le tipologie sono in `CATEGORIES`, in cima allo stesso file. Con `status: 'coming-soon'` e un campo `image` il gioco compare come scheda "in arrivo", senza pagina di gioco.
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
| `chat:messages`, `chat:cooldown:<id>` | ultimi 100 messaggi della chat, pausa anti-spam per utente |
| `dm:conv:<a>:<b>`, `dm:inbox:<id>`, `dm:unread:<id>`, `dm:blocked:<id>` | messaggi privati (TTL 30 giorni), elenco conversazioni, non letti, giocatori bloccati |
| `dm:cooldown:<id>`, `dm:newconv:<id>`, `cache:uid:<nome>` | anti-spam dei privati, cache username → id |
| `forum:cooldown:<id>`, `forum:newthreads:<id>` | anti-spam del forum (pausa tra messaggi, discussioni nuove in un'ora); i contenuti del forum stanno in PostgreSQL |
