// Registro dei giochi lato client (whitelist: nessun import dinamico da input utente)
import * as starCatcher from './star-catcher.js';
import * as synthRunner from './synth-runner.js';
import * as orbitGuard from './orbit-guard.js';
import * as neonStack from './neon-stack.js';
import * as voidSiege from './void-siege.js';

export const GAME_MODULES = Object.freeze({
  'star-catcher': starCatcher,
  'synth-runner': synthRunner,
  'orbit-guard': orbitGuard,
  'neon-stack': neonStack,
  'void-siege': voidSiege,
});
