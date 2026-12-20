// Tipologie della lobby, nell'ordine in cui compaiono. Ogni gioco DEVE avere un campo
// category con uno di questi id (senza, finisce in "ALTRI GIOCHI"): un nuovo flipper va in 'arcade'.
export const CATEGORIES = Object.freeze([
  Object.freeze({ id: 'arcade', title: 'ARCADE', subtitle: 'Partite veloci, punteggi e classifiche', color: '#ff2bd6' }),
  Object.freeze({ id: 'strategia', title: 'STRATEGIA', subtitle: 'Giochi da tavolo, conquista e battaglie a turni', color: '#e0b84a' }),
  Object.freeze({ id: 'avventura', title: 'AVVENTURE IN PRIMA PERSONA', subtitle: 'Esplora, sopravvivi, combatti in 3D', color: '#7fd1b9' }),
]);

// summary: una riga breve mostrata sulla scheda; description, controls e features vanno in "PIU' INFO".
// Catalogo dei giochi disponibili nella lobby (giochi demo originali).
// maxPointsPerSecond / basePoints: limiti di plausibilita' per i punteggi inviati dal client.
export const GAMES = Object.freeze({
  'star-catcher': Object.freeze({
    id: 'star-catcher',
    category: 'arcade',
    title: 'STAR CATCHER',
    tagline: 'Raccogli le stelle, evita le meteore, scatena la supernova',
    summary: "Prendi le stelle col carrello, schiva meteore e buchi neri, scatena la SUPERNOVA.",
    description: "Muovi il carrello al neon attraverso cinque settori stellari (ORIONE, LIRA, ANDROMEDA, DRAGO, FENICE) che poi ricominciano piu' veloci. Ogni settore ha un obiettivo di stelle e chiude con un bonus, doppio se non hai preso colpi. Comete, stelle danzanti e stelle d'oro valgono di piu'; meteore, macigni che a terra si spezzano in schegge, piogge di meteore annunciate dai segnali rossi e buchi neri che inghiottono le stelle ti mettono alla prova. Le prese di fila alzano la CATENA fino a x5, le capsule danno MAGNETE, SCUDO, LASER, CARRELLO LARGO, RALLENTA e VITA EXTRA, e le lettere N-O-V-A scatenano la SUPERNOVA: otto secondi di sole stelle a punti doppi. Lo SCATTO ti rende intoccabile per un attimo.",
    controls: "TELEFONO: frecce in basso o trascina il dito sullo schermo, pulsante SCATTO. TASTIERA: FRECCE / A-D per muoverti, SPAZIO o SHIFT per lo scatto, M musica on/off",
    features: ['5 SETTORI', 'CATENA FINO A x5', 'SUPERNOVA', '6 POTENZIAMENTI', 'BUCHI NERI', 'PIOGGE DI METEORE', 'MACIGNI', 'SCATTO', 'SYNTHWAVE'],
    tier: 'guest',
    color: '#ff2bd6',
    server: 'CAB-01 / EU-SOUTH',
    capacity: 64,
    // simulazione con un bot che non perde mai vite (5 minuti, 8 settori): ~170 pt/s di media,
    // supernova e bonus di settore danno picchi; un giocatore vero resta ben sotto
    maxPointsPerSecond: 800,
    basePoints: 20000,
  }),
  'synth-runner': Object.freeze({
    id: 'synth-runner',
    category: 'arcade',
    title: 'SYNTH RUNNER',
    tagline: 'Corri, salta, scivola e accendi il TURBO',
    summary: "Corri tra cinque zone synthwave: salta, scivola e accendi il TURBO.",
    description: "Corri sull'autostrada synthwave attraverso cinque zone, ognuna col suo paesaggio e ostacoli nuovi: NEON CITY, DESERTO DIGITALE, TUNNEL DI DATI, MAINFRAME e IL VUOTO, poi si ricomincia piu' veloci. Salta i blocchi (tieni premuto per saltare piu' in alto), usa il DOPPIO SALTO per le torri e i buchi nella strada, SCIVOLA sotto droni e barriere laser e scegli il momento giusto contro i droni che oscillano. I bit di dati riempiono la barra TURBO: cinque secondi invincibili a tutta velocita' che sfondano ogni ostacolo. Ostacoli superati di fila alzano la CATENA fino a x5, i passaggi AL PELO danno punti extra, a ogni zona nuova un checkpoint ti ridà una vita. Capsule: SCUDO, MAGNETE, PUNTI DOPPI e VITA.",
    controls: "TELEFONO: pulsante SALTA (di nuovo in aria = doppio salto, tienilo premuto per saltare piu' in alto) o tocco sullo schermo, freccia GIU' per scivolare (in aria = picchiata), TURBO quando la barra e' piena. TASTIERA: SPAZIO / FRECCIA SU salta, FRECCIA GIU' / S scivola, SHIFT / X turbo, M musica on/off",
    features: ['5 ZONE', 'DOPPIO SALTO', 'SCIVOLATA', 'TURBO', 'CATENA FINO A x5', 'BONUS AL PELO', '7 OSTACOLI', 'CHECKPOINT', 'POTENZIAMENTI', 'SYNTHWAVE'],
    tier: 'guest',
    color: '#00f0ff',
    server: 'CAB-02 / EU-SOUTH',
    capacity: 64,
    // simulazione con un bot che non perde mai vite (2 minuti e mezzo, 12 zone col vecchio percorso corto):
    // ~430 pt/s di media a x5 fisso; un giocatore vero resta ben sotto
    maxPointsPerSecond: 1500,
    basePoints: 20000,
  }),
  'armata-stellare': Object.freeze({
    id: 'armata-stellare',
    category: 'arcade',
    title: 'ARMATA STELLARE',
    tagline: 'Flipper di battaglia galattica',
    summary: "Flipper spaziale: completa le missioni e scatena la tempesta a 5 palline.",
    description: "La flotta ribelle della Nebulosa di Vela attacca la corazzata ORDA NERA. Rampa iperspaziale, orbita e orbita inversa con spinner, tunnel WARP a portali, squadriglia di caccia, hangar e asteroidi. Completa 5 missioni per l'assalto finale, raccogli 5 cristalli per scatenare la TEMPESTA STELLARE a 5 palline, cattura l'ANOMALIA, concatena le combo e sali di grado da CADETTO a LEGGENDA.",
    controls: 'TELEFONO: barra in basso a tutta larghezza, pollice sinistro = paletta sinistra, pollice destro = paletta destra (o tocca le due meta\' dello schermo); quando la pallina aspetta la barra diventa LANCIO: tieni premuto per caricare, rilascia per lanciare. Premere le palette sposta le corsie accese in alto. TASTIERA: FRECCE SX/DX o Z/M per le palette, SPAZIO per lanciare',
    features: ['RAMPA', 'ORBITA + SPINNER', 'TUNNEL WARP', 'SQUADRIGLIA', 'HANGAR', '5 MISSIONI', 'TEMPESTA A 5 PALLINE', 'MULTIBALL', 'ANOMALIA', 'COMBO', 'PIOGGIA DI METEORE', 'GRADI'],
    tier: 'guest',
    color: '#ff8a00',
    server: 'CAB-03 / EU-WEST',
    capacity: 32,
    // jackpot, tempesta a 5 palline e anomalia valgono molto: un bot con riflessi perfetti
    // sta sui 2000 pt/s e arriva a ~4500 pt/s nelle partite con la tempesta
    maxPointsPerSecond: 6000,
    basePoints: 200000,
  }),
  'fronte-di-fuoco': Object.freeze({
    id: 'fronte-di-fuoco',
    category: 'arcade',
    title: 'FRONTE DI FUOCO',
    tagline: 'Flipper di guerra a due piani, rampe al neon, maelstrom e battaglia aerea',
    summary: "Flipper di guerra su due piani: rampe, loop e battaglia aerea.",
    description: "La Brigata Falco difende la valle di Kastra dalla Legione di Ferro. Tre piani di gioco: la VALLE (trincea con radar, plotone, bunker luminosi, un carro armato che pattuglia e il CIRCUITO DEL PONTE con giro della morte), la FORTEZZA in alto (rampe CAMMINO DI RONDA e TORRE con loop, bersagli MUNIZIONI, BOTTINO di guerra a tempo, portone, bandiera e polveriera) e il CIELO, una battaglia aerea dove piloti il caccia contro stormi, bombardieri, contraeree e la fortezza volante COLOSSO. Accendi tre SCINTILLE per scatenare il MAELSTROM: un vortice con 6 palline e jackpot crescenti. Colonna sonora che cambia a ogni fase, sei operazioni, medaglie, BOMBARDAMENTO, CONTRATTACCO e gradi da RECLUTA a GENERALE.",
    controls: "TELEFONO: barra in basso a tutta larghezza, pollice sinistro = paletta sinistra, pollice destro = paletta destra (o tocca le due meta' dello schermo); quando la pallina aspetta la barra diventa LANCIO: tieni premuto per caricare, rilascia per lanciare. Nella BATTAGLIA AEREA i lati della barra virano, si spara da soli, il pulsante BOMBA al centro (con le bombe rimaste) sgancia la bomba. TASTIERA: FRECCE SX/DX o Z/M, SPAZIO",
    features: ['2 PIANI + CIELO', '5 RAMPE E LOOP', 'MAELSTROM A 6 PALLINE', 'BATTAGLIA AEREA', 'BOSS COLOSSO', 'CARRO MOBILE', 'BOTTINO A TEMPO', 'MUNIZIONI', '6 OPERAZIONI', 'BOMBARDAMENTO', 'CONTRATTACCO', 'COLONNA SONORA DINAMICA', 'GRADI'],
    tier: 'guest',
    color: '#ff6a1f',
    server: 'CAB-06 / EU-SOUTH',
    capacity: 32,
    // simulazioni con un bot dai riflessi quasi perfetti (10 minuti senza perdere palline): 7500-19000 pt/s di media,
    // picchi nel maelstrom e nei multiball; un giocatore vero resta ben sotto
    maxPointsPerSecond: 25000,
    basePoints: 500000,
  }),
  'cieli-di-fuoco': Object.freeze({
    id: 'cieli-di-fuoco',
    category: 'arcade',
    title: 'ASSO DEI CIELI',
    tagline: 'Sparatutto aereo della seconda guerra mondiale',
    summary: "Scegli fazione e aereo e vola in 5 operazioni contro stormi, navi, portaerei e boss.",
    description: "Sparatutto a scorrimento verticale nato dalla battaglia aerea di FRONTE DI FUOCO. Scegli la fazione e l'aereo: P-38 LIGHTNING (Stati Uniti), SPITFIRE (Regno Unito), IL-2 STURMOVIK (Unione Sovietica) o MC.202 FOLGORE (Italia), ognuno con armi, velocita', corazza e bomba speciale diverse. Cinque operazioni: Normandia, Canale di Sicilia, El Alamein, Mar dei Coralli e la Fortezza del Nord, con caccia in formazione, assi, bombardieri, carri, contraeree, cannoniere, cacciatorpediniere, sommergibili e portaerei che lanciano lo stormo. In fondo a ogni operazione un boss: il carro MAMMUT, la PORTAEREI LEVIATANO, il COLOSSO, la CORAZZATA TITANO e l'ALA NERA. Potenziamenti rari e da guadagnare: la potenza massima dura 25 secondi, chi viene abbattuto perde due livelli di fuoco, i gregari cadono al primo colpo e piu' sei forte piu' il nemico spara fitto. Medaglie a catena e un secondo giro piu' duro.",
    controls: "TELEFONO: trascina il dito sulla barra sotto lo schermo per spostare l'eroe a destra e sinistra (si spara da soli; va bene anche il dito sullo schermo), pulsante BOMBARDA per l'artiglieria; tra le ondate tocca i pulsanti grandi e le postazioni sulle mura. TASTIERA/MOUSE: FRECCE / A-D o mouse per muoverti, SPAZIO bombarda, al negozio frecce + SPAZIO o clic, M musica on/off",
    features: ['4 FAZIONI', '4 AEREI', '5 OPERAZIONI', '5 BOSS', 'PORTAEREI', 'NAVI E SOMMERGIBILI', 'POTENZIAMENTI', 'GREGARI', 'BOMBE SPECIALI', 'MEDAGLIE', 'SYNTH FUTURISTICA'],
    tier: 'guest',
    color: '#ffb020',
    server: 'CAB-07 / EU-SOUTH',
    capacity: 64,
    // simulazioni con un bot che vede tutti i proiettili (25 minuti, due giri della campagna): 2000-6600 pt/s di media,
    // e il moltiplicatore cresce a ogni giro; un giocatore vero resta ben sotto
    maxPointsPerSecond: 15000,
    basePoints: 600000,
  }),
  'ultimo-bastione': Object.freeze({
    id: 'ultimo-bastione',
    category: 'arcade',
    title: 'ULTIMO BASTIONE',
    tagline: "Difendi l'ultima colonia dall'invasione aliena",
    summary: "Difendi la colonia dall'invasione aliena: armi al plasma sempre piu' forti e torri da costruire.",
    description: "Sparatutto di difesa fantascientifico: in esotuta sei l'ultimo difensore sulle mura corazzate di una colonia su un pianeta alieno, e l'invasione arriva a ondate. Razziatori, soldati xeno, assaltatori, corazzati (la corazza riduce i colpi deboli), predatori alati che piombano su di te, artiglieri che sparano da lontano, replicanti che si dividono e titani che sfondano lo scudo. Dalla settima ondata l'orda cambia tattica e gli attaccanti crescono a ogni ondata: kamikaze che si fanno esplodere sulle mura, cecchini che ti prendono di mira col raggio rosso, mortai che bombardano mura e torri, droni bomba che si schiantano sulle postazioni, e dalla decima anche gli assaltatori sparano. All'inizio spari da solo e tra un'ondata e l'altra compri armi sempre piu' forti all'ARMERIA (dalla PISTOLA AL PLASMA fino al FUCILE A ROTAIA, alla TEMPESTA DI PLASMA, alla FALCE QUANTICA e al GIUDIZIO STELLARE, i cui colpi esplodono); dopo la seconda ondata costruisci sulle cinque postazioni delle mura MINIGUN, SHOTGUN, LANCIAFIAMME, MISSILI, LASER, ELETTRICITA' (fulmini a catena che paralizzano), CRIOGENO (congela i gruppi), CANNONE A ROTAIA (trapassa tutta la fila) e RAGGIO ORBITALE (colpisce dal cielo il gruppo piu' fitto), ognuna su tre livelli. Ripara e rinforza le mura, chiama la BOMBARDA orbitale e affronta un boss ogni 5 ondate: COLOSSO MECCANICO, MADRE ALVEARE, BEHEMOTH e IL NUCLEO. Ondate infinite e sempre piu' dure: si perde se crollano le mura o se cade l'eroe.",
    controls: "TELEFONO: trascina il dito sulla barra sotto lo schermo per spostare l'eroe a destra e sinistra (si spara da soli; va bene anche il dito sullo schermo), tocca il pannello BOMBARDA in basso a destra del gioco (mostra i colpi rimasti) per l'artiglieria; tra le ondate tocca i pulsanti grandi e le postazioni sulle mura. TASTIERA/MOUSE: FRECCE / A-D o mouse per muoverti, SPAZIO bombarda, al negozio frecce + SPAZIO o clic, M musica on/off",
    features: ['ONDATE INFINITE', '12 ALIENI', '4 BOSS ANIMATI', '10 ARMI', '9 TORRI', '3 LIVELLI PER TORRE', 'ARMERIA', 'BOMBARDA', 'SYNTH FUTURISTICA'],
    tier: 'guest',
    color: '#4f8bff',
    server: 'CAB-08 / EU-SOUTH',
    capacity: 64,
    // simulazioni con un bot che non viene mai colpito: 1300-1500 pt/s di media fino alla 30a ondata,
    // poi bonus d'ondata e boss (fino a 180.000 pt in un colpo) alzano il ritmo; un giocatore vero resta ben sotto
    maxPointsPerSecond: 8000,
    basePoints: 400000,
  }),
  'neon-stack': Object.freeze({
    id: 'neon-stack',
    category: 'arcade',
    title: 'NEON STACK',
    tagline: 'Incastra, completa, accendi la griglia',
    summary: "Incastra i blocchi e completa le righe prima che la griglia si riempia.",
    description: 'Puzzle a blocchi che cadono pensato per lo smartphone. Incastra i pezzi e completa le righe: ogni 10 righe si sale di livello e si va piu\' veloci. Blocchi al neon percorsi da scariche elettriche: doppie, triple e quattro righe in un colpo scatenano fulmini sempre piu\' grandi. Combo, quattro righe e griglia pulita valgono punti extra.',
    controls: 'TELEFONO: pulsanti in basso, oppure tocca = ruota, trascina = sposta, scorri giu\' = caduta, scorri su = riserva. TASTIERA: frecce, SU/X ruota, Z ruota indietro, SPAZIO caduta, C riserva',
    tier: 'guest',
    color: '#c042ff',
    server: 'CAB-04 / EU-SOUTH',
    capacity: 64,
    // il punteggio cresce col livello: limite largo per i giocatori forti, ma ferma i valori assurdi
    maxPointsPerSecond: 1500,
    basePoints: 10000,
  }),
  'void-siege': Object.freeze({
    id: 'void-siege',
    category: 'arcade',
    title: 'VOID SIEGE',
    tagline: 'Lo stormo scende: difendi la base',
    summary: "Abbatti lo stormo alieno prima che atterri. Ogni 5 ondate arriva la corazzata.",
    description: 'Sparatutto a ondate pensato per lo smartphone. Abbatti lo stormo alieno prima che atterri, riparati dietro gli scudi, raccogli i potenziamenti e affronta la corazzata ogni 5 ondate. Dalla seconda ondata gli alieni scendono anche in picchiata.',
    controls: 'TELEFONO: pulsanti in basso (frecce + FUOCO), oppure trascina il dito sullo schermo: finche\' lo tieni giu\' la nave spara da sola. TASTIERA: frecce / A-D, SPAZIO per sparare',
    tier: 'guest',
    color: '#39ff14',
    server: 'CAB-05 / EU-SOUTH',
    capacity: 64,
    maxPointsPerSecond: 150,
    basePoints: 3000,
  }),
  // --- giochi dell'autore in arrivo: per ora solo la scheda informativa ---
  'dominio-profondo': Object.freeze({
    id: 'dominio-profondo',
    category: 'strategia',
    title: 'DOMINIO PROFONDO',
    tagline: "Oltre l'ultima stella c'e' ancora spazio per sognare",
    summary: "Conquista la galassia a turni: esplora, colonizza, ricerca e combatti.",
    description: "Strategia spaziale a turni nell'anno 2187. Scegli tra SpaceX, NASA, Agenzia Spaziale Russa e Agenzia Spaziale Cinese, esplora una galassia a esagoni sempre diversa, fonda colonie, ricerca nuove tecnologie e combatti con flotte, invasioni di terra e armi segrete.",
    controls: 'MOUSE · partite online con codice di 5 lettere o contro l\'IA',
    features: ['1-4 GIOCATORI', '4 FAZIONI', '26 NAVI', '32 EDIFICI', '19 RICERCHE', '56 CARTE', 'IA 3 LIVELLI', 'DIPLOMAZIA', 'TUTORIAL'],
    genre: 'STRATEGIA 4X A TURNI',
    image: '/static/img/games/dominio-profondo.jpg',
    status: 'coming-soon',
    tier: 'guest',
    color: '#b388ff',
    server: 'DEEP-01 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  shogun: Object.freeze({
    id: 'shogun',
    category: 'strategia',
    title: 'SHOGUN',
    tagline: "L'ascesa dei Daimyo",
    summary: "Guida il tuo clan nel Giappone feudale e conquista Kyoto.",
    description: "Gioco da tavolo digitale nel Giappone del periodo Sengoku. Guida il tuo clan su una mappa realistica a esagoni, raccogli koku e materiali, costruisci castelli, arruola eroi e truppe e conquista Kyoto per diventare Shogun.",
    controls: 'MOUSE · rotella zoom, trascina per spostarti',
    features: ['1-4 GIOCATORI', '6 CLAN', '49 CARTE', '~235 PROVINCE', 'MERCATO', 'IA 3 LIVELLI', 'PARTITA GUIDATA', 'SALVATAGGI'],
    genre: 'STRATEGIA DA TAVOLO',
    image: '/static/img/games/shogun.jpg',
    status: 'coming-soon',
    tier: 'guest',
    color: '#ff3355',
    server: 'DOJO-01 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  'terre-perdute': Object.freeze({
    id: 'terre-perdute',
    category: 'strategia',
    title: 'TERRE PERDUTE',
    tagline: 'Un gioco di conquista e dominio',
    summary: "Esplora un continente fantasy, sconfiggi i mostri e conquista il trono.",
    description: "Gioco da tavolo fantasy su un continente a esagoni sempre diverso. Sbarca con il tuo eroe, esplora terre ignote, razzia i mostri, conquista territori e costruisci torri, citta', castelli e fortezze. Guida i tuoi eserciti fino al trono del Vulcano.",
    controls: 'MOUSE · partite online con codice di 6 caratteri o in locale sullo stesso schermo',
    features: ['1-4 GIOCATORI', '4 FAZIONI', 'MAPPA CASUALE', 'MOSTRI ERRANTI', 'INDIGENI', 'CARTE RARE', 'BATTAGLIE A ROUND', 'MUSICA ORIGINALE'],
    genre: 'STRATEGIA FANTASY A TURNI',
    image: '/static/img/games/terre-perdute.jpg',
    status: 'coming-soon',
    tier: 'guest',
    color: '#e0b84a',
    server: 'VULCANO-01 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  labirinto: Object.freeze({
    id: 'labirinto',
    category: 'strategia',
    title: 'LABIRINTO MALEDETTO',
    tagline: 'Entrate insieme, uscite vivi',
    summary: "Fino a 4 amici nello stesso labirinto: scegliete la classe e uscite vivi.",
    description: "Avventura cooperativa in tempo reale fino a 4 giocatori. Scegli tra Guerriero, Mago, Ladro e Chierica, esplora il labirinto, combatti i mostri a turni con poteri di classe, raccogli armi, armature e pozioni e aiuta la squadra a sopravvivere.",
    controls: 'TASTIERA / MOUSE · tutti nello stesso labirinto, max 4 giocatori',
    features: ['1-4 GIOCATORI', 'COOPERATIVO', '4 CLASSI', '16 POTERI', 'EQUIPAGGIAMENTO', 'LIVELLI', 'TEMPO REALE'],
    genre: 'DUNGEON CRAWLER COOPERATIVO',
    image: '/static/img/games/labirinto.jpg',
    status: 'coming-soon',
    tier: 'guest',
    color: '#5cff8a',
    server: 'CRIPTA-01 / EU-SOUTH',
    capacity: 4,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  // per ora solo PREMIUM e ADMIN: la lobby lo fa rispettare anche in /launch e /auth-check (canLaunch)
  battlesim: Object.freeze({
    id: 'battlesim',
    category: 'strategia',
    title: "FRATELLI D'ARMI",
    tagline: 'Battaglie campali del XII secolo',
    summary: "Battaglie medievali a esagoni, in due online o contro il computer.",
    description: "Battaglie tra eserciti medievali su campi a esagoni, giocabili in due dal browser o contro il computer. Scegli il tuo condottiero, schiera fanti, arcieri e cavalieri, gioca carte e poteri e guida la Campagna d'Italia del 1176, dalle Alpi alla Sicilia, tra regni, condotte, assedi e giorni di paga.",
    controls: "MOUSE · partite online con codice o contro il computer, Campagna d'Italia",
    features: ['1-2 GIOCATORI', 'CAMPAGNA D\'ITALIA', 'CONDOTTIERI', 'ASSEDI', 'CARTE E POTERI', 'IA 4 LIVELLI', 'SALVATAGGI'],
    genre: 'STRATEGIA MEDIEVALE A TURNI',
    image: '/static/img/games/battlesim.jpg',
    status: 'coming-soon',
    tier: 'premium',
    color: '#d4a640',
    server: 'LEGNANO-01 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  // in anteprima ("coming soon"): per ora solo ADMIN, anche in /launch e /auth-check (canLaunch)
  ashgrove: Object.freeze({
    id: 'ashgrove',
    category: 'avventura',
    title: 'OMBRE SU ASHGROVE',
    tagline: 'Sopravvivi fino all\'alba',
    summary: "Horror in prima persona: sopravvivi alla notte in una citta' al buio.",
    description: "Survival horror in prima persona ispirato al cosmic horror. Un meteorite cade su Ashgrove e la citta' resta al buio: esplora le strade di notte con la torcia, raccogli armi e bende, leggi i documenti, proteggi il gatto Pepe e tieni salda la sanita' mentale mentre qualcosa si muove nell'ombra. Audio 3D: meglio con le cuffie.",
    controls: 'TASTIERA + MOUSE · WASD, mouse per guardare, E interagisci, F torcia (solo desktop)',
    features: ['1 GIOCATORE', 'PRIMA PERSONA', 'COSMIC HORROR', 'SANITA\' MENTALE', 'ARMI E KARATE', 'AUDIO 3D', 'COLONNA SONORA ADATTIVA'],
    genre: 'SURVIVAL HORROR',
    image: '/static/img/games/ashgrove.jpg',
    status: 'coming-soon',
    preview: true,          // resta "COMING SOON" anche quando e' online (gli admin lo aprono in anteprima)
    tier: 'admin',
    color: '#7fd1b9',
    server: 'CRATERE-01 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  // in anteprima ("coming soon"): per ora solo ADMIN, anche in /launch e /auth-check (canLaunch)
  battlesuit: Object.freeze({
    id: 'battlesuit',
    category: 'avventura',
    title: 'BATTLESUIT',
    tagline: 'Caduta orbitale',
    summary: "Sopravvivi all'invasione, costruisci il tuo mech pezzo per pezzo e combatti.",
    description: "Sopravvivenza e costruzione in prima persona durante un'invasione aliena. Unico superstite di un trasporto abbattuto, esplori i rottami, raccogli parti e risorse, scegli una base e in officina assembli e ripari il tuo Telaio Corazzato pezzo per pezzo, tra slot, carico ed energia del reattore. Poi sali a bordo e affronti i droni dei Vael.",
    controls: 'TASTIERA + MOUSE · WASD, Shift corri, E interagisci, F sali/scendi dal Telaio, B officina (solo desktop)',
    features: ['1 GIOCATORE', 'PRIMA PERSONA', 'MECHA', 'OFFICINA E COSTRUZIONE', 'SOPRAVVIVENZA', 'ABILITA\''],
    genre: 'MECHA SURVIVAL 3D',
    image: '/static/img/games/battlesuit.jpg',
    status: 'coming-soon',
    preview: true,          // resta "COMING SOON" anche quando e' online (gli admin lo aprono in anteprima)
    tier: 'admin',
    color: '#ff8a3d',
    server: 'GRIFONE-3 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
  // in anteprima ("coming soon"): per ora solo ADMIN, anche in /launch e /auth-check (canLaunch)
  'my-survival': Object.freeze({
    id: 'my-survival',
    category: 'strategia',
    title: 'THE LAST WINTER',
    tagline: 'Sopravvivi, e ritrovali',
    summary: "Survival post-nucleare sulla mappa reale del Nord Italia: sopravvivi all'inverno e ritrova la famiglia.",
    description: "Gioco di sopravvivenza ed esplorazione con visuale dall'alto, ambientato nel Nord Italia dopo una guerra nucleare (storia di fantasia). Il 19 dicembre 2026 l'auto si ferma sulla provinciale a un chilometro da casa e i missili sono gia' in volo. Il mondo nasce dalla mappa satellitare reale con le quote vere, diviso in esagoni da 1 e da 20 km: fruga in case, negozi, armerie e ospedali, tieni a bada fame, sete, freddo e radiazioni, accendi fuochi e costruisci rifugi, impara le abilita', evita i posti di blocco e i predoni, combatti a turni e cerca la tua famiglia. Tre livelli di difficolta' e salvataggi in 3 slot.",
    controls: "MOUSE + TASTIERA · clic sinistro vai, clic destro interagisci/attacca, WASD muovi, E interagisci, F combatti, Z furtivo, I zaino, C crea, M mappa, K abilita', P pausa e salvataggi (solo desktop)",
    features: ['1 GIOCATORE', 'MAPPA REALE', 'ESAGONI', 'SOPRAVVIVENZA', 'RADIAZIONI', 'COMBATTIMENTO A TURNI', 'ABILITA\'', 'COSTRUZIONI', 'ANIMALI E CAVALLI', '3 DIFFICOLTA\'', 'SALVATAGGI'],
    genre: 'SURVIVAL POST-NUCLEARE',
    image: '/static/img/games/my-survival.jpg',
    status: 'coming-soon',
    preview: true,          // resta "COMING SOON" anche quando e' online (gli admin lo aprono in anteprima)
    tier: 'admin',
    color: '#e07a45',
    server: 'CASATENOVO-01 / EU-SOUTH',
    capacity: 32,
    maxPointsPerSecond: 0,
    basePoints: 0,
  }),
});

export const GAME_IDS = Object.keys(GAMES);

const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
for (const id of GAME_IDS) {
  // non blocca l'avvio: la lobby lo mostra in "ALTRI GIOCHI" finche' non si aggiunge la tipologia
  if (!CATEGORY_IDS.has(GAMES[id].category)) console.warn(`[games] ${id}: category mancante o non valida (${GAMES[id].category}), finisce in ALTRI GIOCHI`);
}

// Giochi ESTERNI: girano come servizio a parte e la lobby li apre in una nuova scheda.
// Si attivano con variabili d'ambiente:
//  - <GIOCO>_URL  indirizzo HTTPS su un sottodominio (dietro Traefik), es. SHOGUN_URL=https://shogun.babylonrocker.eu
//                 con pass: true l'accesso passa dal pass della lobby (vedi gamepass.js e /launch/:gameId)
//  - <GIOCO>_PORT porta HTTPS del proxy della lobby (modalita' LAN), es. SHOGUN_PORT=8444
const EXTERNAL = {
  shogun: { port: 'SHOGUN_PORT', url: 'SHOGUN_URL', pass: true },
  'dominio-profondo': { url: 'DOMINIO_PROFONDO_URL', pass: true },
  'terre-perdute': { url: 'TERRE_PERDUTE_URL', pass: true },
  labirinto: { url: 'LABIRINTO_URL', pass: true },
  battlesim: { url: 'BATTLESIM_URL', pass: true },
  ashgrove: { url: 'ASHGROVE_URL', pass: true },
  battlesuit: { url: 'BATTLESUIT_URL', pass: true },
  'my-survival': { url: 'MY_SURVIVAL_URL', pass: true },
};
const externalCfg = {};
for (const [id, env] of Object.entries(EXTERNAL)) {
  const rawUrl = env.url ? String(process.env[env.url] || '').trim() : '';
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol === 'https:' && !u.username && !u.password) {
        externalCfg[id] = { url: u.origin + '/', pass: env.pass };
        continue;
      }
    } catch { /* ignorato sotto */ }
    console.error(`[config] ${env.url} non valido (serve un indirizzo https://): ignorato`);
  }
  const port = Number((env.port && process.env[env.port]) || 0);
  if (Number.isInteger(port) && port > 0 && port < 65536) externalCfg[id] = { port };
}
export function externalLaunch(game) {
  return externalCfg[game.id] || null;
}
// giochi integrati nella lobby (con punteggi e classifiche)
export const PLAYABLE_IDS = GAME_IDS.filter((id) => !GAMES[id].status);

export function isPlayable(game) {
  return !game.status;
}

// Ruolo mostrato nella lobby: l'amministratore vince sul profilo (premium/guest)
export function userRole(user) {
  if (user?.isAdmin === true) return 'admin';
  return user?.tier === 'premium' ? 'premium' : 'guest';
}

// admin e premium aprono anche i cabinati premium
export function hasPremiumAccess(user) {
  return userRole(user) !== 'guest';
}

// tier: guest = tutti, premium = premium e admin, admin = solo amministratori
function tierAllows(user, game) {
  if (game.tier === 'admin') return userRole(user) === 'admin';
  return game.tier === 'guest' || hasPremiumAccess(user);
}

// un utente puo' aprire il gioco esterno?
export function canLaunch(user, game) {
  return Boolean(externalLaunch(game)) && tierAllows(user, game);
}

export function canPlay(user, game) {
  return isPlayable(game) && tierAllows(user, game);
}

// Vista pubblica del catalogo (niente parametri anti-cheat)
export function publicGame(g) {
  const { maxPointsPerSecond, basePoints, ...rest } = g;
  const launch = externalLaunch(g);
  if (!launch) return rest;
  // gioco protetto dal pass: si passa da /launch/<id>, che crea il pass e reindirizza
  const pub = launch.url ? { url: launch.pass ? `/launch/${g.id}` : launch.url } : { port: launch.port };
  return { ...rest, status: 'external', launch: pub };
}
