// UPDATER - aggiorna i server dei giochi dai loro repository git.
// Servizio interno, NON esposto: lo chiama solo l'orchestratore con UPDATER_TOKEN.
//   GET  /updates                 stato degli aggiornamenti di ogni server gestito (dalla cache)
//   POST /updates/check           ricontrolla adesso tutti i repository (in background)
//   POST /updates/<gioco>         aggiorna il gioco: git pull, build dell'immagine, riavvio del container
//   GET  /updates/<gioco>/job     avanzamento dell'ultimo aggiornamento del gioco (log compreso)
//
// Per ogni container con l'etichetta games-lobby.managed=true legge dalle etichette di docker compose
// la cartella del progetto: se e' un repository git, fa "git fetch" e conta i commit nuovi del ramo remoto.
// Segnala anche quando l'immagine in esecuzione e' piu' vecchia del codice (o di un'immagine gia' ricostruita).
// L'aggiornamento usa edge-stack/scripts/app.sh <app> up se il gioco e' pubblicato dall'edge stack
// (stesse variabili e stessa variante Traefik di quando lo lanci a mano), altrimenti
// git pull --ff-only + docker compose up -d --build <servizio>.
// Ha il socket Docker (= root sull'host): accetta solo id di giochi validi, solo container gestiti, solo
// cartelle dentro STACKS_DIR, e lancia i comandi senza shell (execFile).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { requiredEnv, checkBearer, send, GAME_ID, log } from './common.js';

const PORT = Number(process.env.PORT || 7200);
const SOCKET = process.env.DOCKER_SOCKET || '/var/run/docker.sock';
const TOKEN = requiredEnv('UPDATER_TOKEN');
const STACKS_DIR = path.resolve(process.env.STACKS_DIR || '/opt/docker-project');
const CHECK_EVERY_MS = Number(process.env.UPDATE_CHECK_MINUTES || 30) * 60_000;
const FORCED_CHECK_GAP_MS = 15_000;
const JOB_TIMEOUT_MS = Number(process.env.UPDATE_TIMEOUT_MINUTES || 20) * 60_000;
const LOG_LINES = 200;
const LABEL = 'games-lobby.managed=true';
// ultimo aggiornamento riuscito di ogni gioco: immagine del container e commit da cui e' stata costruita.
// Serve a non segnalare "da ricostruire" quando un commit non cambia l'immagine (es. solo il README):
// in quel caso la build riusa la cache e l'immagine resta "piu' vecchia" del commit.
const STATE_FILE = process.env.UPDATER_STATE || '/data/state.json';
let built = {};
try { built = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {}; } catch { built = {}; }
function saveBuilt() {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(built)); } catch (e) { log('updater_state_error', { message: e.message }); }
}

// git senza prompt; ssh in batch, host nuovi accettati la prima volta (known_hosts in /tmp, la ~/.ssh e' in sola lettura)
const GIT_ENV = {
  ...process.env,
  GIT_TERMINAL_PROMPT: '0',
  GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/tmp/known_hosts -o GlobalKnownHostsFile=/root/.ssh/known_hosts',
  // i repository sull'host possono appartenere a un altro utente
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'safe.directory',
  GIT_CONFIG_VALUE_0: '*',
};

// ------------------------------------------------------------------ Docker API
function docker(method, p) {
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath: SOCKET, method, path: p, timeout: 20_000, headers: { Host: 'docker' } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 4_000_000) req.destroy(new Error('risposta troppo grande')); });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout Docker')));
    req.on('error', reject);
    req.end();
  });
}

async function dockerJson(p) {
  const r = await docker('GET', p);
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error(`Docker ha risposto ${r.status}`);
  return JSON.parse(r.body);
}

// cartella dentro STACKS_DIR (risolve i link), altrimenti null
function insideStacks(p) {
  if (!p || !path.isAbsolute(p)) return null;
  try {
    const real = fs.realpathSync(p);
    return real === STACKS_DIR || real.startsWith(STACKS_DIR + path.sep) ? real : null;
  } catch {
    return null;
  }
}

// container gestiti, uno per gioco, con i dati di docker compose che servono ad aggiornarli
async function managed() {
  const filters = encodeURIComponent(JSON.stringify({ label: [LABEL] }));
  const list = await dockerJson(`/containers/json?all=1&filters=${filters}`);
  const out = new Map();
  for (const c of list || []) {
    const L = c.Labels || {};
    const game = L['games-lobby.game'];
    if (!game || !GAME_ID.test(game) || out.has(game)) continue;
    out.set(game, {
      game,
      title: L['games-lobby.title'] || game,
      container: (c.Names?.[0] || '').replace(/^\//, ''),
      state: c.State,
      image: c.Image,          // es. battlesim:latest
      imageId: c.ImageID,      // immagine con cui e' stato creato il container
      project: L['com.docker.compose.project'] || null,
      service: L['com.docker.compose.service'] || null,
      workdir: L['com.docker.compose.project.working_dir'] || null,
      configFiles: (L['com.docker.compose.project.config_files'] || '').split(',').map((s) => s.trim()).filter(Boolean),
    });
  }
  return out;
}

// --------------------------------------------------------------------- git
function run(cmd, args, { cwd, timeout = 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { cwd, timeout, env: GIT_ENV, maxBuffer: 2_000_000 }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || err.message || '').toString().trim().split('\n').filter(Boolean).slice(-2).join(' ');
        reject(new Error(msg || 'comando fallito'));
      } else resolve(stdout.toString().trim());
    });
  });
}
const git = (dir, ...args) => run('git', ['-C', dir, ...args]);

// https://github.com/<owner>/<repo> a partire dall'url del remote (ssh o https), per i link ai commit
function webUrl(remote) {
  const m = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/(?:[^@/]+@)?github\.com\/)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(remote || '');
  return m ? `https://github.com/${m[1]}/${m[2]}` : null;
}

async function checkGame(s) {
  const info = {
    game: s.game, title: s.title, container: s.container, image: s.image,
    repo: null, branch: null, local: null, remote: null, behind: 0, ahead: 0, commits: [],
    imageRebuilt: false, imageOlderThanCode: false, updatable: false, available: false,
    checkedAt: Date.now(), error: null,
  };
  const dir = insideStacks(s.workdir);
  if (!dir) { info.error = 'cartella del progetto fuori da STACKS_DIR o non trovata'; return info; }
  if (!fs.existsSync(path.join(dir, '.git'))) { info.error = 'la cartella del progetto non e\' un repository git'; return info; }
  info.updatable = true;
  try {
    const remoteUrl = await git(dir, 'remote', 'get-url', 'origin').catch(() => '');
    info.repo = webUrl(remoteUrl) || remoteUrl.replace(/\/\/[^@/]+@/, '//') || null;
    info.branch = await git(dir, 'rev-parse', '--abbrev-ref', 'HEAD');
    await run('git', ['-C', dir, 'fetch', '--quiet', '--no-tags', 'origin'], { timeout: 90_000 });
    const upstream = await git(dir, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}').catch(() => `origin/${info.branch}`);
    info.local = await git(dir, 'rev-parse', '--short', 'HEAD');
    info.remote = await git(dir, 'rev-parse', '--short', upstream);
    const [behind, ahead] = (await git(dir, 'rev-list', '--left-right', '--count', `${upstream}...HEAD`)).split(/\s+/).map(Number);
    info.behind = behind || 0;
    info.ahead = ahead || 0;
    if (info.behind) {
      const lines = await git(dir, 'log', '--format=%h%x09%ct%x09%an%x09%s', '-n', '15', `HEAD..${upstream}`);
      info.commits = lines.split('\n').filter(Boolean).map((l) => {
        const [sha, ts, author, ...msg] = l.split('\t');
        return { sha, ts: Number(ts) * 1000, author, message: msg.join('\t').slice(0, 200) };
      });
    }
    // immagine del container in esecuzione vs immagine attuale del tag e vs ultimo commit locale
    const tagged = s.image ? await dockerJson(`/images/${encodeURIComponent(s.image)}/json`) : null;
    if (tagged && s.imageId && tagged.Id !== s.imageId) info.imageRebuilt = true;
    const running = s.imageId ? await dockerJson(`/images/${encodeURIComponent(s.imageId)}/json`) : null;
    const headTs = Number(await git(dir, 'log', '-1', '--format=%ct')) * 1000;
    const head = await git(dir, 'rev-parse', 'HEAD');
    const known = built[s.game];
    const sameBuild = known && known.imageId === s.imageId && known.commit === head;
    if (!sameBuild && running?.Created && headTs > Date.parse(running.Created) + 60_000) info.imageOlderThanCode = true;
  } catch (e) {
    info.error = `controllo fallito: ${e.message}`.slice(0, 300);
  }
  info.available = info.behind > 0 || info.imageRebuilt || info.imageOlderThanCode;
  return info;
}

// ------------------------------------------------------------ cache dei controlli
const cache = new Map(); // gioco -> info
let checking = null;
let lastCheck = 0;

function checkAll() {
  if (checking) return checking;
  checking = (async () => {
    try {
      const list = await managed();
      for (const g of cache.keys()) if (!list.has(g)) cache.delete(g);
      for (const s of list.values()) {
        if (jobs.get(s.game)?.state === 'running') continue;
        cache.set(s.game, await checkGame(s)); // uno alla volta: niente raffiche di fetch
      }
      lastCheck = Date.now();
      log('updater_check', { games: list.size, available: [...cache.values()].filter((i) => i.available).map((i) => i.game) });
    } catch (e) {
      log('updater_check_error', { message: e.message });
    } finally {
      checking = null;
    }
  })();
  return checking;
}

async function recheck(game) {
  const s = (await managed()).get(game);
  if (s) cache.set(game, await checkGame(s));
}

// -------------------------------------------------------------- aggiornamenti
const jobs = new Map(); // gioco -> { state, startedAt, finishedAt, log: [], error }
let busy = null;        // un solo aggiornamento alla volta: le build pesano sul server

const strip = (t) => t.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '\n');

// comando da lanciare: app.sh dell'edge stack se il gioco e' una sua app, altrimenti compose diretto
function plan(s, dir) {
  const edge = path.join(STACKS_DIR, 'edge-stack');
  for (const f of s.configFiles) {
    const m = /^apps\/([a-z0-9][a-z0-9-]{0,40})\/docker-compose\.traefik\.yml$/.exec(path.relative(edge, f));
    if (m && fs.existsSync(path.join(edge, 'scripts', 'app.sh'))) {
      return [['bash', [path.join(edge, 'scripts', 'app.sh'), m[1], 'up', '--dir', dir]]];
    }
  }
  const files = s.configFiles.map((f) => insideStacks(f));
  if (!files.length || files.some((f) => !f) || !s.project || !s.service) return null;
  return [
    ['git', ['-C', dir, 'pull', '--ff-only']],
    ['docker', ['compose', '-p', s.project, '--project-directory', dir, ...files.flatMap((f) => ['-f', f]), 'up', '-d', '--build', '--no-deps', s.service]],
  ];
}

function step(job, cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    job.log.push(`$ ${cmd} ${args.map((a) => path.basename(a) === a ? a : a.replace(STACKS_DIR, '…')).join(' ')}`);
    const child = spawn(cmd, args, { cwd, env: { ...GIT_ENV, NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGTERM'), JOB_TIMEOUT_MS);
    let partial = '';
    const onData = (c) => {
      const lines = strip(partial + c.toString()).split('\n');
      partial = lines.pop();
      for (const l of lines) if (l.trim()) job.log.push(l.slice(0, 300));
      if (job.log.length > LOG_LINES) job.log.splice(0, job.log.length - LOG_LINES);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (partial.trim()) job.log.push(partial.slice(0, 300));
      if (code === 0) resolve();
      else reject(new Error(signal ? 'tempo scaduto' : `uscito con codice ${code}`));
    });
  });
}

async function startUpdate(game) {
  if (busy) return { status: 409, body: { error: `aggiornamento gia' in corso (${busy})` } };
  const s = (await managed()).get(game);
  if (!s) return { status: 404, body: { error: 'nessun container per questo gioco' } };
  const dir = insideStacks(s.workdir);
  if (!dir || !fs.existsSync(path.join(dir, '.git'))) return { status: 400, body: { error: 'progetto non aggiornabile (nessun repository git in STACKS_DIR)' } };
  const steps = plan(s, dir);
  if (!steps) return { status: 400, body: { error: 'progetto non aggiornabile (file compose fuori da STACKS_DIR)' } };

  const beforeId = (await dockerJson(`/containers/${encodeURIComponent(s.container)}/json`))?.Id || null;
  const job = { state: 'running', startedAt: Date.now(), finishedAt: null, log: [], error: null, from: cache.get(game)?.local || null };
  jobs.set(game, job);
  busy = game;
  log('updater_start', { game, project: s.project });
  (async () => {
    try {
      for (const [cmd, args] of steps) await step(job, cmd, args, dir);
      // a fine aggiornamento il server deve essere acceso con l'immagine nuova
      const after = (await managed()).get(game);
      if (after && after.state !== 'running') {
        job.log.push('$ avvio del container');
        const r = await docker('POST', `/containers/${encodeURIComponent(after.container)}/start`);
        if (r.status !== 204 && r.status !== 304) throw new Error(`avvio fallito: Docker ha risposto ${r.status}`);
      }
      const fresh = (await managed()).get(game);
      const head = await git(dir, 'rev-parse', 'HEAD').catch(() => null);
      if (fresh?.imageId && head) { built[game] = { imageId: fresh.imageId, commit: head, at: Date.now() }; saveBuilt(); }
      // stato ricontrollato prima di dire "fatto": il pannello non deve vedere ancora l'aggiornamento disponibile
      await recheck(game).catch(() => {});
      job.state = 'done';
      job.to = head ? head.slice(0, 7) : null;
      // compose ricrea il container solo se l'immagine (o la configurazione) e' cambiata
      const afterId = fresh ? (await dockerJson(`/containers/${encodeURIComponent(fresh.container)}/json`))?.Id : null;
      job.restarted = !beforeId || !afterId || beforeId !== afterId;
      job.log.push(job.restarted
        ? `Aggiornato e riavviato${job.to ? ` (versione ${job.to})` : ''}.`
        : `Gia' aggiornato${job.to ? ` (versione ${job.to})` : ''}: l'immagine non e' cambiata, il server non e' stato riavviato.`);
      log('updater_done', { game, from: job.from, to: job.to });
    } catch (e) {
      job.state = 'failed';
      job.error = e.message;
      job.log.push(`ERRORE: ${e.message}`);
      log('updater_failed', { game, message: e.message });
    } finally {
      job.finishedAt = Date.now();
      busy = null;
      if (job.state === 'failed') await recheck(game).catch(() => {});
    }
  })();
  return { status: 202, body: { ok: true, job: publicJob(job) } };
}

const publicJob = (j) => j && ({ state: j.state, startedAt: j.startedAt, finishedAt: j.finishedAt, error: j.error, from: j.from, to: j.to || null, restarted: j.restarted ?? null, log: j.log.slice(-80) });

// --------------------------------------------------------------------- server
const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/healthz' && req.method === 'GET') return send(res, 200, { ok: true });
    if (!checkBearer(req, TOKEN)) return send(res, 401, { error: 'non autorizzato' });

    if (req.method === 'GET' && req.url === '/updates') {
      if (!checking && Date.now() - lastCheck > CHECK_EVERY_MS) checkAll();
      const updates = [...cache.values()].map((i) => ({ ...i, job: jobs.get(i.game) ? { state: jobs.get(i.game).state, finishedAt: jobs.get(i.game).finishedAt } : null }));
      return send(res, 200, { updates, checking: Boolean(checking), lastCheck: lastCheck || null, busy });
    }
    if (req.method === 'POST' && req.url === '/updates/check') {
      if (!checking && Date.now() - lastCheck < FORCED_CHECK_GAP_MS) return send(res, 429, { error: 'controllo appena fatto: riprova tra qualche secondo' });
      checkAll();
      return send(res, 202, { ok: true, checking: true });
    }
    const m = /^\/updates\/([^/]+)(\/job)?$/.exec(req.url || '');
    if (m && GAME_ID.test(m[1])) {
      const game = m[1];
      if (req.method === 'GET' && m[2]) return send(res, 200, { job: publicJob(jobs.get(game)) || null });
      if (req.method === 'POST' && !m[2]) {
        const r = await startUpdate(game);
        return send(res, r.status, r.body);
      }
    }
    return send(res, 404, { error: 'non trovato' });
  } catch (e) {
    log('updater_exception', { message: e.message });
    return send(res, 500, { error: 'errore interno' });
  }
});

server.headersTimeout = 10_000;
server.requestTimeout = 30_000;
server.listen(PORT, () => {
  log('updater_listening', { port: PORT, stacks: STACKS_DIR, everyMin: CHECK_EVERY_MS / 60_000 });
  setTimeout(checkAll, 5_000);
  setInterval(() => { if (!checking && !busy) checkAll(); }, CHECK_EVERY_MS).unref();
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
