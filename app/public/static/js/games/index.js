// Registro dei giochi lato client (whitelist: nessun import dinamico da input utente)
import * as starCatcher from './star-catcher.js';
import * as synthRunner from './synth-runner.js';
import * as orbitGuard from './orbit-guard.js';

export const GAME_MODULES = Object.freeze({
  'star-catcher': starCatcher,
  'synth-runner': synthRunner,
  'orbit-guard': orbitGuard,
});
