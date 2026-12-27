import { retireHistory } from '../console/chat-outbox.js';
// Standalone maturation board (docs/specs/maturation-board.md §7). Shares the
// console's token (one PIN unlock covers both) and renders the same module.
import { el, signInRefused } from '../console/ui.js';
import { WORDS, isLinkedToken, keepLinkedSession } from '../console/linked-dashboard.js';
import { renderMaturation } from '../console/maturation-board.js';

const TOKEN_KEY = 'instar_token'; // shared with the console and the legacy dashboard
const LOGOUT_FENCE_KEY = 'instar_console_logout_fence'; // also the console's: changes with every sign-out
const THEME_KEY = 'instar_console_theme';
let token = '';
let signIn = 0; // counts sign-ins and sign-outs, so a late answer is known as one
let fence = null;
let timer = null;

function applyTheme() {
  let t = 'dark';
  try { const v = localStorage.getItem(THEME_KEY); if (v === 'light' || v === 'dark') t = v; } catch { /* storage blocked */ }
  document.documentElement.setAttribute('data-theme', t);
}

async function get(path, timeoutMs = 5000) {
  const mine = signIn;
  const late = { ok: false, reason: 'not signed in' }; // an answer to an earlier sign-in says nothing about this one
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(path, { headers: { Authorization: `Bearer ${token}` }, signal: ctl.signal, cache: 'no-store' });
    const refused = await signInRefused(r);
    if (mine !== signIn) return late;
    if (refused) { signOut(); return late; }
    if (r.status === 503) return { ok: false, reason: 'switched off on this agent' };
    if (!r.ok) return { ok: false, reason: `the server answered ${r.status}` };
    try { const data = await r.json(); return mine === signIn ? { ok: true, data } : late; } catch { return { ok: false, reason: 'the answer was not readable' }; }
  } catch (e) {
    return { ok: false, reason: e && e.name === 'AbortError' ? `no answer within ${Math.round(timeoutMs / 1000)} seconds` : 'the server could not be reached' };
  } finally { clearTimeout(t); }
}

const nav = {
  read() { return location.search; },
  write(q) { history.replaceState(null, '', location.pathname + q); },
  href(q) { return location.pathname + q; },
};

async function validToken(t) {
  if (!t) return false;
  try { return (await fetch('/sessions', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' })).ok; } catch { return false; }
}

function stored(name) { try { return localStorage.getItem(name); } catch { return null; } }

function signOut(message = 'Your sign-in has ended. Unlock to continue.') {
  signIn++;
  clearInterval(timer);
  try {
    // Another tab may have unlocked again already, even with the same key: then only this page locks.
    if (stored(TOKEN_KEY) === token && stored(LOGOUT_FENCE_KEY) === fence) {
      localStorage.setItem(LOGOUT_FENCE_KEY, globalThis.crypto?.randomUUID?.() || `${Date.now()}:${Math.random()}`);
      void retireHistory().catch(() => { /* Retry on next open. */ });
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch { /* storage blocked */ }
  token = '';
  renderUnlock(message);
}

function renderUnlock(message) {
  const input = el('input', { class: 'pin-input', type: 'password', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '12', 'aria-label': 'Dashboard PIN', placeholder: '••••••' });
  const err = el('div', { class: 'unlock-error', role: 'alert', text: message || '' });
  const btn = el('button', { class: 'btn-primary', type: 'submit', text: 'Unlock' });
  const form = el('form', { class: 'unlock-card' },
    el('img', { src: '/dashboard/logo.png', alt: '' }),
    el('h1', { text: 'Feature maturation' }),
    el('p', { text: 'Enter your dashboard PIN to continue.' }),
    input, btn, err);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    btn.disabled = true; err.textContent = '';
    try {
      const r = await fetch('/dashboard/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: input.value }) });
      const data = await r.json().catch(() => ({}));
      if ((r.status === 404 || r.status === 503) && await validToken(input.value)) {
        try { localStorage.removeItem('instar_chat_session_end'); localStorage.setItem(TOKEN_KEY, input.value); } catch { /* storage blocked */ }
        token = input.value; start(); return;
      }
      if (!r.ok || typeof data.token !== 'string') {
        err.textContent = data.error ? `${data.error}${typeof data.attemptsRemaining === 'number' ? ` · ${data.attemptsRemaining} tries left` : ''}` : 'That did not work. Try again.';
        btn.disabled = false; input.select(); return;
      }
      try { localStorage.setItem('instar_chat_session_end', data.sessionExpiresAt || ''); localStorage.setItem(TOKEN_KEY, data.token); } catch { /* storage blocked */ }
      token = data.token;
      start();
    } catch { err.textContent = 'The server could not be reached.'; btn.disabled = false; }
  });
  document.body.replaceChildren(el('main', { class: 'unlock' }, form));
  input.focus();
}

function start() {
  signIn++;
  fence = stored(LOGOUT_FENCE_KEY);
  const main = el('main', { class: 'main mb-standalone' });
  const top = el('header', { class: 'mb-top' },
    el('a', { href: '/dashboard/console/', text: '← Console' }),
    el('span', { class: 'mb-sub', text: 'Refreshes every minute' }));
  document.body.replaceChildren(top, main);
  const draw = () => renderMaturation(main, { get }, nav);
  draw();
  clearInterval(timer);
  timer = setInterval(() => { if (document.visibilityState === 'visible') draw(); }, 60_000);
}

(async function boot() {
  applyTheme();
  const seen = [stored(TOKEN_KEY), stored(LOGOUT_FENCE_KEY)];
  token = seen[0] || '';
  if (isLinkedToken(token)) keepLinkedSession(token, (t) => { token = t; }, (removed) => { if (token) signOut(removed ? WORDS.removedPin : undefined); });
  const valid = await validToken(token);
  // Signed out or in again elsewhere during the check: the answer is about a sign-in that is over.
  if (valid && stored(TOKEN_KEY) === token && (token === seen[0] || isLinkedToken(token)) && stored(LOGOUT_FENCE_KEY) === seen[1]) start(); else renderUnlock();
})();
