// Registro dei giochi lato client (whitelist: nessun import dinamico da input utente)
import * as starCatcher from './star-catcher.js';
import * as synthRunner from './synth-runner.js';
import * as armataStellare from './armata-stellare.js?v=4';
import * as neonStack from './neon-stack.js';
import * as voidSiege from './void-siege.js';
import * as fronteDiFuoco from './fronte-di-fuoco.js?v=3';
import * as cieliDiFuoco from './cieli-di-fuoco.js?v=3';
import * as ultimoBastione from './ultimo-bastione.js?v=4';

export const GAME_MODULES = Object.freeze({
  'star-catcher': starCatcher,
  'synth-runner': synthRunner,
  'armata-stellare': armataStellare,
  'neon-stack': neonStack,
  'void-siege': voidSiege,
  'fronte-di-fuoco': fronteDiFuoco,
  'cieli-di-fuoco': cieliDiFuoco,
  'ultimo-bastione': ultimoBastione,
});
