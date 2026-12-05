// Pannello SICUREZZA della lobby: verifica in due passaggi (app di autenticazione).
// Nessun innerHTML: tutto costruito con el() / textContent.
import { api, el, toast } from './common.js';

const $ = (id) => document.getElementById(id);

function codeInput(name, placeholder) {
  return el('input', {
    name, type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '16',
    placeholder, required: 'required', spellcheck: 'false', autocapitalize: 'off',
  });
}

function showRecovery(body, codes, onDone) {
  const list = el('ol', { class: 'recovery-codes' });
  for (const c of codes) list.append(el('li', { text: c }));
  const copy = el('button', { class: 'btn-ghost', type: 'button', text: 'COPIA' });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(codes.join('\n')); toast('Codici copiati.'); } catch { toast('Copia non riuscita: trascrivili a mano.'); }
  });
  const done = el('button', { class: 'btn-neon', type: 'button', text: 'HO SALVATO I CODICI' });
  done.addEventListener('click', onDone);
  body.replaceChildren(
    el('p', { class: 'sec-ok', text: 'CODICI DI RECUPERO' }),
    el('p', { class: 'small', text: 'Ognuno vale UNA volta, al posto del codice dell\'app, se perdi il telefono. Conservali in un posto sicuro: non verranno mostrati di nuovo.' }),
    list,
    el('div', { class: 'sec-actions' }, copy, done),
  );
}

function form(fields, submitText, onSubmit) {
  const f = el('form', { class: 'auth-form sec-form', novalidate: 'novalidate' });
  const err = el('p', { class: 'form-error', role: 'alert' });
  const btn = el('button', { class: 'btn-neon', type: 'submit', text: submitText });
  for (const x of fields) f.append(x);
  f.append(btn, err);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true; err.textContent = '';
    try { await onSubmit(new FormData(f)); } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  });
  return f;
}

export async function initSecurityPanel(me, { forced = false, onActivated } = {}) {
  const panel = $('security-panel');
  const body = $('security-body');
  const toggle = $('security-toggle');
  panel.hidden = !forced;
  toggle.addEventListener('click', () => {
    if (forced) return;   // 2FA obbligatoria da attivare: il pannello resta aperto
    panel.hidden = !panel.hidden;
    if (!panel.hidden) render();
  });

  async function render() {
    const st = await api('/api/2fa/status');
    toggle.textContent = st.enabled ? '🔒 2FA: ON' : '🔓 2FA: OFF';
    if (!st.enabled) return renderOff(st);
    return renderOn(st);
  }

  function renderOff(st) {
    const start = el('button', { class: 'btn-neon', type: 'button', text: 'ATTIVA LA VERIFICA IN DUE PASSAGGI' });
    start.addEventListener('click', beginSetup);
    body.replaceChildren(
      forced || st.required
        ? el('p', { class: 'sec-warn', text: 'Per il tuo account la verifica in due passaggi e\' obbligatoria: attivala per continuare.' })
        : el('p', { class: 'small', text: 'Oltre alla password ti verra\' chiesto un codice di 6 cifre generato dal telefono (Google Authenticator, Microsoft Authenticator, Aegis, 1Password...). Vale per la lobby e per tutti i giochi.' }),
      start,
    );
  }

  async function beginSetup() {
    const s = await api('/api/2fa/setup', { method: 'POST' });
    const img = el('img', { src: s.qr, alt: 'Codice QR da inquadrare con l\'app di autenticazione', width: '240', height: '240', class: 'sec-qr' });
    const secret = el('code', { class: 'sec-secret', text: s.secret.replace(/(.{4})/g, '$1 ').trim() });
    body.replaceChildren(
      el('p', { class: 'small', text: '1. Inquadra il QR con l\'app di autenticazione (oppure inserisci a mano la chiave qui sotto).' }),
      img, secret,
      el('p', { class: 'small', text: '2. Scrivi il codice di 6 cifre che mostra l\'app.' }),
      form([el('label', {}, 'CODICE', codeInput('code', '123456'))], 'CONFERMA', async (fd) => {
        const r = await api('/api/2fa/enable', { method: 'POST', body: { code: String(fd.get('code') || '') } });
        showRecovery(body, r.recoveryCodes, () => {
          toast('Verifica in due passaggi attiva.');
          if (onActivated) onActivated(); else render();
        });
        toggle.textContent = '🔒 2FA: ON';
      }),
    );
    body.querySelector('input').focus();
  }

  function renderOn(st) {
    const regen = el('button', { class: 'btn-ghost', type: 'button', text: 'NUOVI CODICI DI RECUPERO' });
    const off = el('button', { class: 'btn-ghost', type: 'button', text: 'DISATTIVA' });
    const area = el('div');
    regen.addEventListener('click', () => area.replaceChildren(
      form([el('label', {}, 'CODICE DELL\'APP', codeInput('code', '123456'))], 'GENERA', async (fd) => {
        const r = await api('/api/2fa/recovery-codes', { method: 'POST', body: { code: String(fd.get('code') || '') } });
        showRecovery(body, r.recoveryCodes, render);
      }),
    ));
    off.addEventListener('click', () => area.replaceChildren(
      form([
        el('label', {}, 'PASSWORD', el('input', { name: 'password', type: 'password', autocomplete: 'current-password', maxlength: '128', required: 'required' })),
        el('label', {}, 'CODICE DELL\'APP', codeInput('code', '123456')),
      ], 'DISATTIVA', async (fd) => {
        await api('/api/2fa/disable', { method: 'POST', body: { password: String(fd.get('password') || ''), code: String(fd.get('code') || '') } });
        toast('Verifica in due passaggi disattivata.');
        render();
      }),
    ));
    const actions = el('div', { class: 'sec-actions' }, regen);
    if (!st.required) actions.append(off);
    body.replaceChildren(
      el('p', { class: 'sec-ok', text: 'VERIFICA IN DUE PASSAGGI ATTIVA' }),
      el('p', { class: 'small', text: `Codici di recupero rimasti: ${st.recoveryLeft}.${st.required ? ' Per il tuo account e\' obbligatoria.' : ''}` }),
      actions, area,
    );
  }

  toggle.textContent = me.twofa?.enabled ? '🔒 2FA: ON' : '🔓 2FA: OFF';
  if (forced) await render();
}
