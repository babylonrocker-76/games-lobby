import { api, initCsrf, fmt } from './common.js';
import { music, bindMusicToggle, wantsMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const modal = $('auth-modal');
const loginForm = $('login-form');
const registerForm = $('register-form');
const errorBox = $('auth-error');

bindMusicToggle($('music-toggle'));

function showTab(which) {
  const login = which === 'login';
  loginForm.hidden = !login;
  registerForm.hidden = login;
  $('tab-login').classList.toggle('active', login);
  $('tab-register').classList.toggle('active', !login);
  $('tab-login').setAttribute('aria-selected', String(login));
  $('tab-register').setAttribute('aria-selected', String(!login));
  errorBox.textContent = '';
  (login ? loginForm : registerForm).querySelector('input').focus();
}

async function openModal() {
  // se e' gia' loggato, si va dritti in lobby
  try {
    const s = await api('/api/session');
    if (s.authenticated) { window.location.assign('/lobby'); return; }
  } catch { /* continua con il login */ }
  modal.hidden = false;
  showTab('login');
}

function closeModal() { modal.hidden = true; }

$('insert-coin').addEventListener('click', () => {
  if (wantsMusic() && !music.playing) music.start();
  openModal();
});
$('auth-close').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) closeModal();
  if (e.key === 'Enter' && modal.hidden && document.activeElement === document.body) openModal();
});
$('tab-login').addEventListener('click', () => showTab('login'));
$('tab-register').addEventListener('click', () => showTab('register'));

async function submit(form, path, payload) {
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  errorBox.textContent = '';
  try {
    const res = await api(path, { method: 'POST', body: payload });
    errorBox.textContent = '';
    btn.textContent = 'GET READY...';
    setTimeout(() => window.location.assign(res.redirect || '/lobby'), 350);
  } catch (err) {
    errorBox.textContent = err.message;
    btn.disabled = false;
  }
}

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(loginForm);
  submit(loginForm, '/api/auth/login', {
    username: String(fd.get('username') || '').trim(),
    password: String(fd.get('password') || ''),
  });
});

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(registerForm);
  const username = String(fd.get('username') || '').trim();
  const password = String(fd.get('password') || '');
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) { errorBox.textContent = 'Username: 3-20 caratteri (lettere, numeri, _)'; return; }
  if (password.length < 12) { errorBox.textContent = 'La password deve avere almeno 12 caratteri'; return; }
  if (password !== fd.get('confirm')) { errorBox.textContent = 'Le password non coincidono'; return; }
  submit(registerForm, '/api/auth/register', { username, password });
});

async function loadStats() {
  try {
    const s = await api('/api/stats/public');
    $('st-online').textContent = fmt(s.online);
    $('st-players').textContent = fmt(s.players);
    $('st-plays').textContent = fmt(s.totalPlays);
  } catch { /* statistiche non critiche */ }
}

initCsrf().catch(() => {});
loadStats();
setInterval(loadStats, 15000);
if (new URLSearchParams(window.location.search).has('login')) openModal();
