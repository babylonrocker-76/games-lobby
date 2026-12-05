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
});

export const GAME_IDS = Object.keys(GAMES);

export function canPlay(user, game) {
  return game.tier === 'guest' || user.tier === 'premium';
}

// Vista pubblica del catalogo (niente parametri anti-cheat)
export function publicGame(g) {
  const { maxPointsPerSecond, basePoints, ...rest } = g;
  return rest;
}
