// Utility condivise: chiamate API con token CSRF, toast, helper DOM sicuri.
let csrfToken = null;

async function fetchCsrf() {
  const r = await fetch('/api/csrf', { credentials: 'same-origin', cache: 'no-store' });
  const data = await r.json();
  csrfToken = data.token;
  return csrfToken;
}

export async function api(path, { method = 'GET', body } = {}) {
  const opts = {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  };
  if (method !== 'GET') {
    if (!csrfToken) await fetchCsrf();
    opts.headers['Content-Type'] = 'application/json';
    opts.headers['X-CSRF-Token'] = csrfToken;
    opts.body = JSON.stringify(body ?? {});
  }
  let res = await fetch(path, opts);
  // token scaduto/ruotato: ne chiediamo uno nuovo e ritentiamo una volta
  if (res.status === 403 && method !== 'GET') {
    opts.headers['X-CSRF-Token'] = await fetchCsrf();
    res = await fetch(path, opts);
  }
  let data = {};
  try { data = await res.json(); } catch { /* risposta vuota */ }
  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    window.location.assign('/?login=1');
  }
  if (!res.ok) {
    const err = new Error(data.error || `Errore ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const initCsrf = fetchCsrf;

// creazione elementi solo via textContent: nessun innerHTML con dati utente (no XSS)
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('data-')) node.setAttribute(k, v);
    else node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function toast(message, ms = 3500) {
  const t = el('div', { class: 'toast', role: 'status', text: message });
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

export function fmt(n) {
  return Number(n || 0).toLocaleString('it-IT');
}
