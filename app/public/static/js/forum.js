// Forum della sala: elenco sezioni, discussioni di una sezione, discussione con risposte.
// Navigazione con l'hash dell'indirizzo (#/, #/s/<sezione>, #/t/<id>/<pagina>), cosi' il tasto
// indietro del telefono funziona e ogni pagina ha il suo link.
// Tutto il testo degli utenti arriva in pagina via textContent (el()), mai come HTML.
import { api, el, toast, fmt, initCsrf } from './common.js';
import { isNew, markSeen } from './forum-seen.js?v=1';

const $ = (id) => document.getElementById(id);
const ROLE_LABEL = { admin: '★ ADMIN', premium: 'PREMIUM', guest: 'GUEST' };

let me = null;
let limits = { titleMax: 80, bodyMax: 3000 };

// ------------------------------ utilita' ------------------------------------
function ago(iso) {
  const d = new Date(iso);
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'ora';
  if (s < 3600) return `${Math.floor(s / 60)} min fa`;
  if (s < 86400) return `${Math.floor(s / 3600)} h fa`;
  if (s < 2 * 86400) return 'ieri';
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
const fullDate = (iso) => new Date(iso).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
const timeEl = (iso) => el('time', { datetime: iso, title: fullDate(iso), text: ago(iso) });

function tierBadge(role) {
  if (!role) return null;
  return el('span', { class: `tier ${role}`, text: ROLE_LABEL[role] });
}

// nome dell'autore: porta ai messaggi privati della lobby (tranne il proprio)
function who(name, role) {
  if (!name) return el('span', { class: 'f-who gone', text: 'utente eliminato' });
  const node = name === me.user.username
    ? el('span', { class: 'f-who me', text: name })
    : el('a', { class: 'f-who', href: `/lobby#dm=${encodeURIComponent(name)}`, title: `Scrivi in privato a ${name}`, text: name });
  const box = el('span', { class: 'f-author' }, node);
  const t = tierBadge(role);
  if (t) box.append(t);
  return box;
}

function crumbs(...items) {
  const nav = $('crumbs');
  nav.replaceChildren();
  items.forEach((it, i) => {
    if (i) nav.append(el('span', { class: 'sep', 'aria-hidden': 'true', text: '▸' }));
    nav.append(it.href ? el('a', { href: it.href, text: it.text }) : el('span', { 'aria-current': 'page', text: it.text }));
  });
}

function pager(page, pages, hrefFor) {
  if (pages <= 1) return null;
  const nav = el('nav', { class: 'f-pager', 'aria-label': 'Pagine' });
  const add = (p, label, cls = '') => {
    if (p < 1 || p > pages) { nav.append(el('span', { class: `f-pg off ${cls}`, text: label })); return; }
    nav.append(p === page
      ? el('span', { class: 'f-pg cur', 'aria-current': 'page', text: label })
      : el('a', { class: `f-pg ${cls}`, href: hrefFor(p), text: label }));
  };
  add(page - 1, '◀');
  const from = Math.max(1, Math.min(page - 2, pages - 4));
  for (let p = from; p <= Math.min(pages, from + 4); p++) add(p, String(p));
  add(page + 1, '▶');
  return nav;
}

// pulsante "pericoloso": il primo tocco chiede conferma, il secondo esegue (niente finestre di dialogo)
function confirmBtn(label, cls, action) {
  const b = el('button', { type: 'button', class: `f-btn ${cls}`, text: label });
  let armed = null;
  b.addEventListener('click', async () => {
    if (!armed) {
      b.textContent = 'SICURO?';
      b.classList.add('armed');
      armed = setTimeout(() => { armed = null; b.textContent = label; b.classList.remove('armed'); }, 3500);
      return;
    }
    clearTimeout(armed);
    armed = null;
    b.disabled = true;
    try { await action(); } catch (e) { toast(e.message); b.disabled = false; b.textContent = label; b.classList.remove('armed'); }
  });
  return b;
}

// area di testo con contatore caratteri
function bodyField(id, placeholder) {
  const ta = el('textarea', { id, rows: '6', maxlength: String(limits.bodyMax), placeholder, required: '' });
  const count = el('span', { class: 'chat-count', text: String(limits.bodyMax) });
  const update = () => {
    const left = limits.bodyMax - [...ta.value].length;
    count.textContent = String(left);
    count.classList.toggle('low', left < 100);
  };
  ta.addEventListener('input', update);
  return { ta, count, update };
}

function loading() {
  $('view').replaceChildren(el('p', { class: 'f-empty', text: 'CARICAMENTO...' }));
}

// ------------------------------ home ----------------------------------------
async function showHome() {
  crumbs({ text: 'FORUM' });
  loading();
  const [ov, { threads }] = await Promise.all([api('/api/forum'), api('/api/forum/latest')]);
  limits = ov.limits;
  const view = $('view');
  view.replaceChildren();

  const latest = el('section', { class: 'f-panel f-latest', 'aria-labelledby': 'f-latest-title' },
    el('h2', { id: 'f-latest-title', class: 'f-panel-title', text: '⚡ ULTIME DISCUSSIONI' }));
  const list = el('ul', { class: 'f-threads' });
  if (!threads.length) list.append(el('li', { class: 'f-empty', text: 'Ancora nessuna discussione: apri la prima in una sezione qui sotto!' }));
  threads.forEach((t) => list.append(threadRow(t, true)));
  latest.append(list);
  view.append(latest);

  for (const g of ov.groups) {
    const sec = el('section', { class: 'f-group', 'aria-labelledby': `fg-${g.id}` });
    sec.style.setProperty('--cc', g.color);
    sec.append(el('header', { class: 'cat-head' }, el('h2', { id: `fg-${g.id}`, text: g.title })));
    const ul = el('ul', { class: 'f-sections' });
    for (const s of ov.sections.filter((x) => x.group === g.id)) ul.append(sectionRow(s));
    sec.append(ul);
    view.append(sec);
  }
}

function sectionRow(s) {
  const a = el('a', { class: 'f-section', href: `#/s/${encodeURIComponent(s.id)}` });
  a.style.setProperty('--sc', s.color);
  const main = el('div', { class: 'f-sec-main' },
    el('h3', { text: s.title }, s.adminOnly ? el('span', { class: 'f-tag', text: 'SOLO ADMIN' }) : null),
    s.subtitle ? el('p', { text: s.subtitle }) : null);
  const nums = el('div', { class: 'f-sec-nums' },
    el('span', {}, el('b', { text: fmt(s.threads) }), ' DISCUSSIONI'),
    el('span', {}, el('b', { text: fmt(s.posts) }), ' MESSAGGI'));
  const last = el('div', { class: 'f-sec-last' });
  if (s.last) {
    if (isNew(s.last, me.user.username)) { a.classList.add('has-new'); last.append(el('span', { class: 'f-new', text: 'NUOVO' })); }
    last.append(el('span', { class: 'f-last-title', text: s.last.title }),
      el('span', { class: 'f-last-meta' }, s.last.lastUser ? `${s.last.lastUser} · ` : '', timeEl(s.last.lastPostAt)));
  } else {
    last.append(el('span', { class: 'f-last-meta', text: 'nessuna discussione' }));
  }
  a.append(main, nums, last);
  return el('li', {}, a);
}

function threadRow(t, withSection = false) {
  const nuovo = isNew(t, me.user.username);
  const a = el('a', { class: `f-thread${t.pinned ? ' pinned' : ''}${nuovo ? ' has-new' : ''}`, href: `#/t/${t.id}/last` });
  const title = el('span', { class: 'f-t-title' });
  if (t.pinned) title.append(el('span', { class: 'f-ico', title: 'Fissata in alto', text: '📌' }));
  if (t.locked) title.append(el('span', { class: 'f-ico', title: 'Chiusa', text: '🔒' }));
  if (nuovo) title.append(el('span', { class: 'f-new', text: 'NUOVO' }));
  title.append(el('span', { class: 'f-t-text', text: t.title }));
  const meta = el('span', { class: 'f-t-meta' });
  if (withSection) meta.append(el('span', { class: 'f-t-sec', text: t.sectionTitle }), ' · ');
  meta.append(`di ${t.author ?? 'utente eliminato'}`);
  const stats = el('span', { class: 'f-t-stats' },
    el('span', { class: 'f-t-replies' }, el('b', { text: fmt(t.replies) }), t.replies === 1 ? ' RISPOSTA' : ' RISPOSTE'),
    el('span', { class: 'f-t-last' }, t.lastUser ? `${t.lastUser} · ` : '', timeEl(t.lastPostAt)));
  a.append(title, meta, stats);
  return el('li', {}, a);
}

// ------------------------------ sezione -------------------------------------
async function showSection(id, page) {
  loading();
  const data = await api(`/api/forum/s/${encodeURIComponent(id)}?page=${page}`);
  const s = data.section;
  crumbs({ text: 'FORUM', href: '#/' }, { text: s.title });
  const view = $('view');
  view.replaceChildren();

  const head = el('header', { class: 'f-sec-head' });
  head.style.setProperty('--sc', s.color);
  head.append(el('div', {}, el('h2', { text: s.title }), s.subtitle ? el('p', { text: s.subtitle }) : null));
  const actions = el('div', { class: 'f-sec-actions' });
  if (s.game) actions.append(el('a', { class: 'f-btn ghost', href: '/lobby', text: '🎮 AL CABINATO' }));
  if (s.canPost) {
    const nb = el('button', { type: 'button', class: 'srv-btn start f-new-btn', text: '+ NUOVA DISCUSSIONE' });
    nb.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.querySelector('input').focus(); });
    actions.append(nb);
  }
  head.append(actions);
  view.append(head);

  const form = newThreadForm(s);
  form.hidden = data.total > 0;
  if (s.canPost) view.append(form);
  else view.append(el('p', { class: 'f-note', text: 'In questa sezione aprono discussioni solo gli amministratori: puoi rispondere a quelle che ci sono.' }));

  const list = el('ul', { class: 'f-threads' });
  if (!data.threads.length) list.append(el('li', { class: 'f-empty', text: s.canPost ? 'Nessuna discussione: scrivi tu la prima!' : 'Ancora nessun annuncio.' }));
  data.threads.forEach((t) => list.append(threadRow(t)));
  view.append(list);
  const pg = pager(data.page, data.pages, (p) => `#/s/${encodeURIComponent(s.id)}/${p}`);
  if (pg) view.append(pg);
}

function newThreadForm(s) {
  const title = el('input', { id: 'f-title', type: 'text', maxlength: String(limits.titleMax), placeholder: 'Titolo della discussione', required: '', autocomplete: 'off' });
  const body = bodyField('f-body', 'Scrivi il primo messaggio...');
  const submit = el('button', { type: 'submit', class: 'srv-btn start', text: 'PUBBLICA' });
  const form = el('form', { class: 'f-form', autocomplete: 'off' },
    el('h3', { text: `NUOVA DISCUSSIONE IN ${s.title}` }),
    el('label', { class: 'sr-only', for: 'f-title', text: 'Titolo' }), title,
    el('label', { class: 'sr-only', for: 'f-body', text: 'Messaggio' }), body.ta,
    el('div', { class: 'f-form-foot' }, body.count, submit));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const r = await api(`/api/forum/s/${encodeURIComponent(s.id)}`, { method: 'POST', body: { title: title.value, body: body.ta.value } });
      window.location.hash = `#/t/${r.id}/1`;
    } catch (err) {
      toast(err.message);
      submit.disabled = false;
    }
  });
  return form;
}

// ---------------------------- discussione -----------------------------------
async function showThread(id, page, focusPost) {
  loading();
  const data = await api(`/api/forum/t/${id}?page=${page}`);
  const t = data.thread;
  // pagina "ultima": l'indirizzo diventa quello della pagina vera (senza nuova voce di cronologia)
  if (String(page) !== String(data.page)) history.replaceState(null, '', `#/t/${t.id}/${data.page}`);
  if (data.page === data.pages) markSeen(t);
  crumbs({ text: 'FORUM', href: '#/' }, { text: t.sectionTitle, href: `#/s/${encodeURIComponent(t.section)}` }, { text: t.title });
  document.title = `${t.title} - FORUM`;
  const view = $('view');
  view.replaceChildren();

  const head = el('header', { class: 'f-thread-head' });
  const h = el('h2', {});
  if (t.pinned) h.append(el('span', { class: 'f-ico', title: 'Fissata in alto', text: '📌' }));
  if (t.locked) h.append(el('span', { class: 'f-ico', title: 'Chiusa', text: '🔒' }));
  h.append(t.title);
  head.append(h);
  const tools = el('div', { class: 'f-tools' });
  if (t.canModerate) {
    const flag = (action, on, labelOn, labelOff) => {
      const b = el('button', { type: 'button', class: 'f-btn', text: on ? labelOff : labelOn });
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          await api(`/api/forum/t/${t.id}/${action}`, { method: 'POST', body: { value: !on } });
          await showThread(t.id, data.page);
        } catch (e) { toast(e.message); b.disabled = false; }
      });
      return b;
    };
    tools.append(flag('pin', t.pinned, '📌 FISSA IN ALTO', 'TOGLI DALL\'ALTO'), flag('lock', t.locked, '🔒 CHIUDI', '🔓 RIAPRI'));
  }
  if (t.canDelete) {
    tools.append(confirmBtn('🗑 ELIMINA DISCUSSIONE', 'danger', async () => {
      await api(`/api/forum/t/${t.id}/delete`, { method: 'POST' });
      toast('Discussione eliminata.');
      window.location.hash = `#/s/${encodeURIComponent(t.section)}`;
    }));
  }
  if (tools.childElementCount) head.append(tools);
  view.append(head);

  const pgHref = (p) => `#/t/${t.id}/${p}`;
  const top = pager(data.page, data.pages, pgHref);
  if (top) view.append(top);

  const ol = el('ol', { class: 'f-posts' });
  for (const p of data.posts) ol.append(postCard(p, t, data.page));
  view.append(ol);
  const bottom = pager(data.page, data.pages, pgHref);
  if (bottom) view.append(bottom);

  if (!t.canReply) {
    view.append(el('p', { class: 'f-note', text: '🔒 Discussione chiusa: non si puo\' piu\' rispondere.' }));
  } else {
    view.append(replyForm(t));
  }
  if (focusPost) document.getElementById(`post-${focusPost}`)?.scrollIntoView({ block: 'center' });
  else window.scrollTo(0, 0);
}

function postCard(p, t, page) {
  const li = el('li', { class: `f-post${p.mine ? ' mine' : ''}${p.first ? ' first' : ''}`, id: `post-${p.id}` });
  const head = el('div', { class: 'f-post-head' }, who(p.author, p.role), timeEl(p.createdAt), el('span', { class: 'f-post-n', text: `#${p.n}` }));
  if (p.canDelete) {
    head.append(confirmBtn('ELIMINA', 'danger small', async () => {
      await api(`/api/forum/p/${p.id}/delete`, { method: 'POST' });
      await showThread(t.id, page, p.id);
    }));
  }
  li.append(head);
  if (p.deleted) {
    li.classList.add('deleted');
    li.append(el('p', { class: 'f-body gone', text: p.deleted === 'mod' ? 'Messaggio eliminato da un moderatore.' : 'Messaggio eliminato dall\'autore.' }));
  } else {
    li.append(el('div', { class: 'f-body', text: p.body }));
  }
  return li;
}

function replyForm(t) {
  const body = bodyField('f-reply', 'Scrivi una risposta...');
  const submit = el('button', { type: 'submit', class: 'srv-btn start', text: 'RISPONDI' });
  const form = el('form', { class: 'f-form f-reply', autocomplete: 'off' },
    el('h3', { text: 'RISPONDI' }),
    el('label', { class: 'sr-only', for: 'f-reply', text: 'Risposta' }), body.ta,
    el('div', { class: 'f-form-foot' }, body.count, submit));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const r = await api(`/api/forum/t/${t.id}`, { method: 'POST', body: { body: body.ta.value } });
      const target = `#/t/${t.id}/${r.page}`;
      if (window.location.hash === target) await showThread(t.id, r.page, r.id);
      else { pendingFocus = r.id; window.location.hash = target; }
    } catch (err) {
      toast(err.message);
      submit.disabled = false;
    }
  });
  return form;
}

// ------------------------------- router -------------------------------------
let pendingFocus = null;
const baseTitle = document.title;

async function route() {
  document.title = baseTitle;
  const parts = window.location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  try {
    if (parts[0] === 's' && parts[1]) {
      await showSection(parts[1], Math.max(1, Number(parts[2]) || 1));
      window.scrollTo(0, 0);
    } else if (parts[0] === 't' && /^\d+$/.test(parts[1] || '')) {
      const page = parts[2] === 'last' ? 'last' : Math.max(1, Number(parts[2]) || 1);
      const focus = pendingFocus;
      pendingFocus = null;
      await showThread(Number(parts[1]), page, focus);
    } else {
      await showHome();
      window.scrollTo(0, 0);
    }
  } catch (e) {
    $('view').replaceChildren(el('p', { class: 'f-empty' }, e.message, ' ', el('a', { href: '#/', text: 'Torna al forum' })));
  }
}

$('logout').addEventListener('click', async () => {
  try { const r = await api('/api/auth/logout', { method: 'POST' }); window.location.assign(r.redirect || '/'); } catch { window.location.assign('/'); }
});

async function main() {
  await initCsrf();
  me = await api('/api/me');
  // 2FA obbligatoria ancora da attivare: si fa dalla lobby
  if (me.twofa?.mustSetup) { window.location.assign('/lobby'); return; }
  $('player-name').textContent = me.user.username;
  $('avatar').textContent = me.user.username.charAt(0).toUpperCase();
  const tier = $('player-tier');
  tier.textContent = ROLE_LABEL[me.user.role] || 'GUEST';
  tier.className = `tier ${me.user.role}`;
  window.addEventListener('hashchange', route);
  await route();
}

main().catch((e) => toast(e.message));
