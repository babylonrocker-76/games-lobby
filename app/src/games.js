// Catalogo dei giochi disponibili nella lobby (giochi demo originali).
// maxPointsPerSecond / basePoints: limiti di plausibilita' per i punteggi inviati dal client.
export const GAMES = Object.freeze({
  'star-catcher': Object.freeze({
    id: 'star-catcher',
    title: 'STAR CATCHER',
    tagline: 'Raccogli le stelle, evita le meteore',
    description: 'Muovi il carrello al neon e raccogli le stelle cadenti. Ogni meteora presa ti costa una vita.',
    controls: 'FRECCE / A-D o trascina',
    tier: 'guest',
    color: '#ff2bd6',
    server: 'CAB-01 / EU-SOUTH',
    capacity: 64,
    maxPointsPerSecond: 80,
    basePoints: 100,
  }),
  'synth-runner': Object.freeze({
    id: 'synth-runner',
    title: 'SYNTH RUNNER',
    tagline: 'Corri sulla griglia infinita',
    description: 'Salta i blocchi di dati sulla autostrada synthwave. Piu\' resisti, piu\' la velocita\' sale.',
    controls: 'SPAZIO / FRECCIA SU o tocco',
    tier: 'guest',
    color: '#00f0ff',
    server: 'CAB-02 / EU-SOUTH',
    capacity: 64,
    maxPointsPerSecond: 40,
    basePoints: 0,
  }),
  'orbit-guard': Object.freeze({
    id: 'orbit-guard',
    title: 'ORBIT GUARD',
    tagline: 'Proteggi il nucleo pulsante',
    description: 'Ruota lo scudo orbitale per respingere le particelle che convergono sul nucleo. Solo per giocatori PREMIUM.',
    controls: 'FRECCE SX/DX / A-D o mouse',
    tier: 'premium',
    color: '#ffe100',
    server: 'CAB-03 / EU-WEST',
    capacity: 32,
    maxPointsPerSecond: 50,
    basePoints: 0,
  }),
  // --- giochi dell'autore in arrivo: per ora solo la scheda informativa ---
  'dominio-profondo': Object.freeze({
    id: 'dominio-profondo',
    title: 'DOMINIO PROFONDO',
    tagline: "Oltre l'ultima stella c'e' ancora spazio per sognare",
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
    title: 'SHOGUN',
    tagline: "L'ascesa dei Daimyo",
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
});

export const GAME_IDS = Object.keys(GAMES);

// Giochi ESTERNI: girano come servizio a parte e la lobby li apre tramite il proxy
// (porta dedicata, accesso solo per utenti loggati). Si attivano con una variabile
// d'ambiente che contiene la porta HTTPS del proxy, es. SHOGUN_PORT=8444.
const EXTERNAL = { shogun: 'SHOGUN_PORT' };
const externalPort = {};
for (const [id, envName] of Object.entries(EXTERNAL)) {
  const port = Number(process.env[envName] || 0);
  if (Number.isInteger(port) && port > 0 && port < 65536) externalPort[id] = port;
}
export function externalLaunch(game) {
  return externalPort[game.id] ? { port: externalPort[game.id] } : null;
}

// giochi integrati nella lobby (con punteggi e classifiche)
export const PLAYABLE_IDS = GAME_IDS.filter((id) => !GAMES[id].status);

export function isPlayable(game) {
  return !game.status;
}

// un utente puo' aprire il gioco esterno?
export function canLaunch(user, game) {
  return Boolean(externalLaunch(game)) && (game.tier === 'guest' || user.tier === 'premium');
}

export function canPlay(user, game) {
  return isPlayable(game) && (game.tier === 'guest' || user.tier === 'premium');
}

// Vista pubblica del catalogo (niente parametri anti-cheat)
export function publicGame(g) {
  const { maxPointsPerSecond, basePoints, ...rest } = g;
  const launch = externalLaunch(g);
  return launch ? { ...rest, status: 'external', launch } : rest;
}
