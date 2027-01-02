import { retireHistory, recoverHistory } from './chat-outbox.js';
import { renderNotifications } from './notifications.js';
import { installNetState } from './net-state.js';
import { beginConsoleOutbox, getConsoleOutbox } from './outbox-runner.js';
// Instar console — shell, auth, routing, Home rendering.
// Spec: docs/specs/console-makeover.md. Home is read-only; the Promises page
// can close or resume a promise through its existing bearer-protected routes.
//
// SAFETY CONTRACT: every dynamic value reaches the DOM through textContent.
// The only innerHTML writes are the static SVG icon strings from nav-model.js.

import {
  failure, buildDoing, buildPromised, buildRunning, buildAllowed, headline, ago, machineNames,
} from './home-model.js';
import { GROUPS, legacyHref, icon, tabHref, LEGACY_DASHBOARD, isPhoneMode, pagePath, DOORS, doorHref, doorOf, resolveRoute, startDoor, FLEET_TILES } from './nav-model.js';
import { homeNeedsModel, mountNeedsStrip, stripModel } from './needs-strip.js';
import { mountAgentHealthNote } from './agent-health-note.js';
import { fillPartial } from './home-model.js';
import { readHeaders } from './needs-actions.js';
import { renderPromises, topicLink } from './promises.js';
import { renderMachines } from './machines.js';
import { renderMachineCare } from './machine-care.js';
import { renderRepos } from './repos.js';
import { renderHealth } from './health.js';
import { renderAccounts } from './accounts.js';
import { renderMessages } from './messages.js';
import { renderAllowed } from './allowed.js';
import { renderPlans } from './plans.js';
import { renderCosts } from './costs.js';
import { renderSchedule } from './schedule.js';
import { renderDevelopment, groupExtras } from './development.js';
import { renderAgents } from './agents.js';
import { renderReach } from './reach.js';
import { renderMandates } from './mandates.js';
import { renderSecrets } from './secrets.js';
import { renderLearned } from './learned.js';
import { topicNameMap } from './topic-names.js';
import { renderInside } from './inside.js';
import { renderFiles } from './files.js';
import { renderContext } from './context.js';
import { forgetSessionInputs, renderSessions } from './sessions.js';
import { renderMaturation, maturationTile } from './maturation-board.js';
import { renderProjectMetrics } from './project-metrics.js';
import { renderIdeas, ideasTile } from './ideas.js';
import { renderWork } from './work.js';
import { renderConversations, conversationsTile } from './conversations.js';
import { paceCard } from './pace.js';
import { WORDS as LINKED_WORDS, isLinkedToken, signedOutByUser, setSignedOut, keepLinkedSession, openSession, phoneOffer, takeOverLinked } from './linked-dashboard.js';
import { takeTicket, signInAtBoot, validToken } from './ticket-model.js';
import { createLifecycle, splitHash } from './page-lifecycle.js';
import { renderChats } from './chats.js';
import { UNFINISHED_KEY } from './chats-model.js';
import { renderDocuments } from './documents.js';
import { signInRefused, sheetIsOpen, closeSheet, unlockCheck, machineIssue, MACHINES_PAGE, newArrival, refreshHeld, setKids, rememberOperatorSession, rememberCardProof, forgetCardProof, hasDrafts, forgetDrafts } from './ui.js';

const TOKEN_KEY = 'instar_token';      // shared with the legacy dashboard
const LOGOUT_FENCE_KEY = 'instar_console_logout_fence';
const THEME_KEY = 'instar_console_theme';
const TIMEOUT_MS = 20000;
// Cross-machine reads can outlive a local read. A missed browser deadline is
// retried while Home is open; it is never treated as a final check result.
const POOL_TIMEOUT_MS = 25000;
const COMMITMENTS_TIMEOUT_MS = 25000;
const REFRESH_MS = 30000;

let token = '';
let authGeneration = 0;
let authLogoutFence = null;
const alertVisit = globalThis.location?.hash?.startsWith('#/work/chats?') &&
  new URLSearchParams(location.hash.split('?')[1]).get('alert') === '1';
let authLogoutFenceBound = false;
let outboxStart = null;
let outboxProblem = '';
let refreshTimer = null;
let refreshCurrent = null; // the current page's in-place refresh, for net-state's onBack
let lastGood = {};                      // card id → last model that was not unknown
const expanded = new Set();             // cards the operator expanded; kept across refreshes
const openRows = new Set();             // rows the operator opened; kept across refreshes
let rowSeq = 0;
let homeChatId = null;
// The agent-wide Attention topic, where every attention item is posted.
let attentionTopicId = null;
let homeRun = null;
const LAST_DOOR_KEY = 'console.lastDoor';
// One visit per page render (page-lifecycle.js): disposers, query-only changes, self-refreshing pages.
const lifecycle = createLifecycle({ report: (e) => { try { console.warn('console: a page clean-up failed', e); } catch { /* no console */ } } });
// Phone mode (?phone=1, or phone=1 in the hash's query): the Instar app shows one
// page in its own frame, so the console draws no top bar, nav or Legacy link.
// Sticky for this page load: once on, every hash change stays in phone mode.
let phone = false;

// ── tiny DOM helpers ──────────────────────────────────────────────────────
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'icon') n.insertAdjacentHTML('afterbegin', icon(v));
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid);
  return n;
}
const $ = (sel) => document.querySelector(sel);

// ── theme ─────────────────────────────────────────────────────────────────
function readTheme() {
  try { const t = localStorage.getItem(THEME_KEY); if (t === 'light' || t === 'dark') return t; } catch { /* storage blocked */ }
  return 'dark'; // the site's own default
}
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  const b = $('#themeToggle');
  if (b) { b.replaceChildren(); b.insertAdjacentHTML('afterbegin', icon(t === 'dark' ? 'sun' : 'moon')); b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); }
}
function toggleTheme() {
  const t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  try { localStorage.setItem(THEME_KEY, t); } catch { /* storage blocked */ }
  applyTheme(t);
}

// ── fetch with an honest failure reason ───────────────────────────────────
// Every page reads through this one function, so robustness lives here once:
// no read gives up sooner than MIN_TIMEOUT_MS (a page's own shorter deadline is
// raised to it), and a timeout, a dropped connection or a server error (5xx,
// except 503 "switched off") is retried once on its own before any page is
// told "can't tell". Cross-machine reads in particular can be slow for a moment.
const MIN_TIMEOUT_MS = 20000;
const RETRY_DELAY_MS = 0; // retry at once: a timeout already waited MIN_TIMEOUT_MS
async function getOnce(path, timeoutMs, extra) {
  const signIn = authGeneration;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(path, { headers: { ...readHeaders(path, token), ...extra }, signal: ctl.signal, cache: 'no-store' });
    // An answer to an earlier sign-in says nothing about the present one.
    if (signIn !== authGeneration) return { ...failure('not signed in'), status: r.status };
    const needs = path.split('?', 1)[0] === '/needs';
    if (needs && r.headers.has('X-Instar-Saved-At')) return failure('a current list was not available');
    if (r.status === 403 && needs) return { ...failure('the server answered 403'), status: r.status };
    if (await signInRefused(r)) {
      if (signIn === authGeneration) signInEnded();
      return { ...failure('not signed in'), status: r.status };
    }
    if (r.status === 503) return failure('switched off on this agent');
    if (!r.ok) return { ...failure(`the server answered ${r.status}`), status: r.status, retryable: r.status >= 500 };
    try { return { ok: true, data: await r.json() }; } catch { return failure('the answer was not readable'); }
  } catch (e) {
    return { ...failure(e && e.name === 'AbortError' ? `no answer within ${Math.round(timeoutMs / 1000)} seconds` : 'the server could not be reached'), retryable: true };
  } finally { clearTimeout(t); }
}
/** `extra`: headers of one page's own proof, e.g. a PIN just entered for it. */
async function get(path, timeoutMs = TIMEOUT_MS, extra = {}) {
  const ms = Math.max(Number(timeoutMs) || 0, MIN_TIMEOUT_MS);
  const first = await getOnce(path, ms, extra);
  if (first.ok || !first.retryable) return first;
  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  const second = await getOnce(path, ms, extra);
  if (second.ok) return second;
  const { retryable: _r, ...out } = second;
  return { ...out, reason: `${out.reason}, twice` };
}

async function getCommitments() {
  const path = '/commitments?scope=mesh';
  const first = await get(path, COMMITMENTS_TIMEOUT_MS);
  if (first.ok || first.status === 403 || first.reason === 'not signed in') return first; // a refusal is an answer
  // A single missed read should not erase the operator's action queue.
  await new Promise((resolve) => setTimeout(resolve, 300));
  return get(path, COMMITMENTS_TIMEOUT_MS);
}

/** POST with the bearer token; returns { ok, data } or { ok:false, reason } with the server's own words. */
async function post(path, body) {
  try {
    const r = await fetch(path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const data = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, data };
    return { ok: false, reason: (data && (data.error || data.message)) ? String(data.error || data.message) : `The server answered ${r.status}.` };
  } catch { return { ok: false, reason: 'The server could not be reached.' }; }
}

// ── auth ──────────────────────────────────────────────────────────────────
function outboxProblemNode() {
  return outboxProblem ? el('p', { class: 'card-line chat-note console-outbox-problem', role: 'status', text: outboxProblem }) : null;
}
function showOutboxProblem(message) {
  outboxProblem = message;
  const existing = document.querySelector('.console-outbox-problem');
  if (existing) existing.textContent = message;
  else if (token) document.querySelector('.app')?.prepend(outboxProblemNode());
}
async function ensureConsoleOutbox() {
  const current = getConsoleOutbox();
  if (current) return current;
  if (outboxStart) return outboxStart;
  const generation = authGeneration;
  outboxStart = beginConsoleOutbox({ bearer: () => token }).then((controller) => {
    if (generation !== authGeneration || !token) { controller.dispose(); return controller; }
    outboxProblem = '';
    return controller;
  }).catch((error) => {
    if (generation === authGeneration && token) outboxProblem = 'This browser could not open its saved messages. Your draft stays in place if a message cannot be saved.';
    throw error;
  });
  return outboxStart;
}
/** A sibling's logout ends this local session; it never signs in as the sibling's replacement. */
function signedOutElsewhere(message = 'You were signed out in another tab. Unlock again to continue.', mayAlert = true) {
  if (!token) return;
  const controller = getConsoleOutbox();
  authGeneration++;
  authLogoutFenceBound = false;
  token = '';
  controller?.dispose();
  lifecycle.dispose();
  forgetCardProof(); forgetDrafts(); forgetSessionInputs();
  net.clear();
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  refreshCurrent = null;
  outboxStart = null;
  try { sessionStorage.removeItem(UNFINISHED_KEY); } catch { /* the durable retirement fence still forbids later import */ }
  // Clear private content synchronously, even if the sign-in check stalls.
  document.body.replaceChildren();
  const warn = mayAlert && globalThis.Notification && Notification.permission === 'granted';
  void renderUnlock(message + (warn ? ' If you enabled reply alerts, they continue here. Unlock Chats to turn off alerts or forget this browser.' : ''));
}
function checkStoredSignIn() {
  if (!token) return false;
  try {
    takeOverLinked(token, localStorage.getItem(TOKEN_KEY) || '');
    if ((localStorage.getItem(TOKEN_KEY) || '') !== token
      || (authLogoutFenceBound && localStorage.getItem(LOGOUT_FENCE_KEY) !== authLogoutFence)) {
      signedOutElsewhere();
      return false;
    }
  } catch { /* storage may be unavailable; durable queue epochs remain the network-admission authority */ }
  return true;
}
window.addEventListener('storage', (event) => {
  if (!token) return;
  if (event.key === TOKEN_KEY && event.newValue !== token) { if (!takeOverLinked(token, event.newValue)) signedOutElsewhere(); }
  else if (event.key === LOGOUT_FENCE_KEY && authLogoutFenceBound && event.newValue !== authLogoutFence) signedOutElsewhere();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkStoredSignIn();
});
window.addEventListener('pageshow', checkStoredSignIn);
window.addEventListener('focus', checkStoredSignIn);

/** The server no longer accepts this sign-in. Every tab locks; saved sends stay encrypted for this browser. */
function signInEnded(removed = false, explicit = false, mayAlert = true) {
  try {
    // Another tab may have unlocked again already, even with the same key: then only this tab locks.
    if ((localStorage.getItem(TOKEN_KEY) || '') === token
      && (!authLogoutFenceBound || localStorage.getItem(LOGOUT_FENCE_KEY) === authLogoutFence)) {
      if (explicit) setSignedOut(true);
      // Unlike the bearer, this changes even when the next PIN unlock returns the same token.
      localStorage.setItem(LOGOUT_FENCE_KEY, globalThis.crypto?.randomUUID?.() || `${Date.now()}:${Math.random()}`);
      void retireHistory().catch(() => { /* Invalidation is retried at the next open. */ });
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // A blocked store cannot carry the marker across reloads. Keep this tab locked.
    if (explicit) setSignedOut(true);
  }
  if (removed) { signedOutElsewhere(LINKED_WORDS.removed); return; }
  const waiting = getConsoleOutbox()?.stored ? ' Messages you already sent from here are saved in this browser until they go out.' : '';
  const typed = hasDrafts() || [...document.querySelectorAll('textarea')].some((t) => t.value !== t.defaultValue) ? ' Text you had only typed is lost.' : '';
  signedOutElsewhere(`Your sign-in has ended. Unlock to continue.${waiting}${typed}`, mayAlert);
}

/** A sign-in that came from a link renews itself while this page is open. */
function keepLinked() { keepLinkedSession(token, (t) => { token = t; }, signInEnded); }

async function renderUnlock(message) {
  // Never show a PIN box this connection will refuse; point to the secure address.
  const check = await unlockCheck();
  document.getElementById('console-opening')?.remove();
  if (!check.accepted) {
    document.body.append(el('main', { class: 'unlock' }, el('div', { class: 'unlock-card' },
      el('img', { src: new URL('../logo.png', import.meta.url).href, alt: '' }),
      el('h1', { text: 'Instar console' }),
      el('p', { text: check.reason }),
      check.secureUrl
        ? el('a', { class: 'btn-primary', href: check.secureUrl, text: 'Open the secure address' })
        : el('p', { text: 'Open this dashboard from your usual dashboard link, or on the machine itself.' }),
    )));
    return;
  }
  const input = el('input', { class: 'pin-input', type: 'password', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '12', 'aria-label': 'Dashboard PIN', placeholder: '••••••' });
  const err = el('div', { class: 'unlock-error', role: 'alert', text: message || '' });
  const btn = el('button', { class: 'btn-primary', type: 'submit', text: 'Unlock' });
  const form = el('form', { class: 'unlock-card' },
    el('img', { src: new URL('../logo.png', import.meta.url).href, alt: '' }),
    el('h1', { text: 'Instar console' }),
    el('p', { text: 'Enter your dashboard PIN to continue.' }),
    input, btn, err,
  );
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true; err.textContent = '';
    try {
      const r = await fetch('/dashboard/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: input.value }) });
      const data = await r.json().catch(() => ({}));
      if ((r.status === 404 || r.status === 503) && await validToken(input.value)) {
        // No PIN configured here: the legacy dashboard accepts the raw token too.
        try { localStorage.removeItem('instar_chat_session_end'); localStorage.setItem(TOKEN_KEY, input.value); } catch { /* storage blocked */ }
        setSignedOut(false);
        token = input.value; start(); return;
      }
      if (!r.ok || typeof data.token !== 'string') {
        err.textContent = data.error ? `${data.error}${typeof data.attemptsRemaining === 'number' ? ` · ${data.attemptsRemaining} tries left` : ''}` : 'That did not work. Try again.';
        btn.disabled = false; input.select(); return;
      }
      // The bearer follows the existing dashboard storage policy. Human proof
      // stays only in page memory for owner-only pages, until server expiry.
      try { localStorage.setItem('instar_chat_session_end', data.sessionExpiresAt || ''); localStorage.setItem(TOKEN_KEY, data.token); } catch { /* storage blocked */ }
      setSignedOut(false);
      rememberOperatorSession(data);
      input.value = '';
      token = data.token;
      start();
    } catch { err.textContent = 'The server could not be reached.'; btn.disabled = false; }
  });
  document.body.append(el('main', { class: 'unlock' }, form));
  input.focus();
  // A computer the owner has linked opens with the phone instead; the PIN stays the other way in.
  // With a message this page was open until now: it stays, and says what is saved and what is lost.
  if (alertVisit || signedOutByUser()) return;
  const offer = await phoneOffer({ className: 'btn-primary', stay: !!message, pinParts: () => [form.querySelector(':scope > p'), input, btn], opened: (t) => { token = t; keepLinked(); start(); } });
  if (!offer || !form.isConnected) return;
  if (offer.querySelector('[data-removed]')) err.textContent = ''; // the offer says it, with the way back
  form.insertBefore(offer, form.querySelector('p'));
}

// ── shell ─────────────────────────────────────────────────────────────────
// The three doors (work-front-doors.md §2.3): Conversations, Work, Agent. Each front door's target
// depends on whether its page is switched on here (the same probes its tile always used).
const doorProbes = { chats: false, board: false, graph: null, preferChats: false, checked: false };
function probeDoors() {
  const probe = (path) => fetch(path, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).then((r) => r.ok).catch(() => false); // @silent-fallback-ok: an unreachable probe keeps the door on its always-present page
  // The hierarchy is off only when the server says so (503 conversation-graph-off); anything else keeps it.
  // Chats uses its signed browser-device read. Opening it must not also read the
  // hierarchy with dashboard credentials just to choose a navigation target.
  const onChats = pagePath(splitHash(location.hash).path, phone) === 'work/chats';
  const graphProbe = onChats ? Promise.resolve(null) : fetch('/conversation-graph/roots', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
    .then(async (r) => (r.status === 503 && (await r.json().catch(() => ({}))).code === 'conversation-graph-off' ? false : null))
    .catch(() => null); // @silent-fallback-ok: unknown keeps the hierarchy door
  return Promise.all([probe('/mobile/browser-devices/status'), probe('/work-board'), graphProbe]).then(([chats, board, graph]) => {
    const changed = chats !== doorProbes.chats || board !== doorProbes.board || graph !== doorProbes.graph || !doorProbes.checked;
    Object.assign(doorProbes, { chats, board, graph, preferChats: onChats, checked: true });
    if (changed) for (const a of document.querySelectorAll('nav.nav a[data-door]')) a.setAttribute('href', doorHref(a.dataset.door, doorProbes));
    // The board answered after the first paint: a page already showing the bare Work address moves onto the board.
    if (changed && board && /^#\/work\/?$/.test(location.hash)) location.replace('#/work/board');
  });
}
function navItems(active) {
  const nav = el('nav', { class: 'nav', 'aria-label': 'Console sections' });
  for (const d of DOORS) {
    const a = el('a', { href: doorHref(d.id, doorProbes), icon: d.icon, 'data-door': d.id, 'aria-current': d.id === active ? 'page' : null });
    a.append(el('span', { text: d.label }));
    nav.append(a);
  }
  nav.append(el('div', { class: 'nav-group-label', text: 'Elsewhere' }));
  const legacy = el('a', { href: LEGACY_DASHBOARD, icon: 'external' });
  legacy.append(el('span', { text: 'Legacy dashboard' }));
  legacy.classList.add('nav-sub-legacy');
  nav.append(legacy);
  return nav;
}

function renderShell(active) {
  if (phone) {
    // Only the page: the app's own frame holds the title bar and navigation.
    const main = el('main', { class: 'main', id: 'main' });
    document.body.replaceChildren(el('div', { class: 'app app-phone' }, previewBanner(), net.lineElement(), outboxProblemNode(), main));
    applyTheme(document.documentElement.getAttribute('data-theme') || readTheme());
    return main;
  }
  const legacyChip = el('a', { class: 'chip chip-legacy', href: LEGACY_DASHBOARD, text: 'Legacy' });
  const brand = el('a', { class: 'brand', href: doorHref('conversations', doorProbes) },
    el('img', { src: new URL('../logo.png', import.meta.url).href, alt: '' }),
    el('span', { text: 'instar' }),
    el('span', { class: 'agent', id: 'agentName' }),
  );
  const top = el('header', { class: 'topbar' }, brand, el('div', { class: 'spacer' }), legacyChip);
  const main = el('main', { class: 'main', id: 'main' });
  // The Needs-you list sits above both front doors (spec decision 2); the Agent door has none.
  const strip = active === 'conversations' || active === 'work' ? el('section', { class: 'needs-strip', id: 'needsStrip', 'aria-label': 'What needs you' }) : null;
  const column = strip ? el('div', { class: 'main-column' }, strip, main) : main;
  const app = el('div', { class: 'app' }, previewBanner(), net.lineElement(), outboxProblemNode(), top, navItems(active), column);
  document.body.replaceChildren(app);
  mountAgentHealthNote(app.querySelector('nav a[data-door="agent"]'), { get });
  if (strip) mountNeedsStrip(strip, { get, hrefFor: stripActionHref });
  applyTheme(document.documentElement.getAttribute('data-theme') || readTheme());
  fillAgentName();
  return main;
}

async function fillAgentName() {
  const r = await get('/health');
  const name = r.ok && r.data && r.data.project && (r.data.project.name || r.data.project);
  const n = $('#agentName');
  if (n && typeof name === 'string') n.textContent = `· ${name}`;
}

// ── Home ──────────────────────────────────────────────────────────────────
// col: which desktop column the card sits in. On a phone both columns stack.
const CARDS = [
  { id: 'promised', title: 'What I’ve promised', href: '#/work/promises', col: 'main' },
  { id: 'doing', title: 'What I’m doing', href: '#/work/sessions', col: 'main' },
  { id: 'running', title: 'Where I’m running', href: '#/capacity/machines', col: 'side' },
  { id: 'allowed', title: 'What I’m allowed to do', href: '#/settings/allowed', col: 'side' },
];

const STATE_WORD = { ok: null, attn: null, bad: 'failing', unknown: 'can’t tell', partial: 'not every check answered', stale: 'out of date' };

function actionHref(action) {
  if (!action) return null;
  if (action.kind === 'promise') {
    const params = new URLSearchParams({ id: String(action.id) });
    if (action.origin) params.set('origin', String(action.origin));
    return `#/work/promises?${params}`;
  }
  if (action.kind === 'topic') return topicLink(homeChatId, action.topicId);
  if (action.kind === 'href') return action.href || null;
  if (action.kind === 'attention') return attentionTopicId ? topicLink(homeChatId, attentionTopicId) : null;
  return null;
}

/** Where a Needs-you row opens in the console: a conversation in the console's own list when it is on. */
function stripActionHref(action) {
  if (action && action.kind === 'topic' && doorProbes.chats) return `#/work/chats?c=${encodeURIComponent(`telegram:${Number(action.topicId)}`)}`;
  return actionHref(action);
}

function cardShell(def) {
  const card = el('section', { class: `card${def.feature ? ' feature' : ''}`, id: `card-${def.id}`, 'data-state': 'loading', 'aria-busy': 'true' },
    el('div', { class: 'card-head' },
      el('span', { class: 'dot', 'aria-hidden': 'true' }),
      el('h2', { class: 'card-title', text: def.title }),
      el('span', { class: 'spacer' }),
      el('span', { class: 'card-age' }),
    ),
    el('div', { class: 'card-value' }, el('span', { class: 'skeleton', text: 'Loading value' })),
    el('p', { class: 'card-line' }, el('span', { class: 'skeleton', text: 'Loading the line under the value' })),
    el('div', { class: 'card-body' }),
    el('div', { class: 'card-foot' }),
  );
  return card;
}

function dotClass(state) {
  return state === 'attn' ? 'dot attn' : state === 'bad' ? 'dot bad' : (state === 'unknown' || state === 'partial' || state === 'stale') ? 'dot unknown' : 'dot live';
}

function paintCard(def, model, repaint = false) {
  const card = $(`#card-${def.id}`);
  if (!card) return;
  // Keep the last good data, labelled, when a refresh fails (spec §1). A repaint
  // (See all toggled) re-renders the model it was given without touching this.
  if (!repaint && model.state === 'unknown' && lastGood[def.id]) {
    const prev = lastGood[def.id];
    model = { ...prev.model, state: 'stale', retrying: model.retrying, line: `${model.line} Showing what I saw ${ago(prev.at)}.`, age: ago(prev.at) };
  } else if (!repaint && model.state !== 'unknown') {
    lastGood[def.id] = { model, at: Date.now() };
  }
  // Keep keyboard focus across a repaint (refresh or See all): remember which
  // control inside this card had it, and give it back to its replacement.
  const focused = card.contains(document.activeElement) ? document.activeElement.getAttribute('data-focus-key') : null;
  queueMicrotask(() => {
    if (!focused) return;
    const esc = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(focused) : focused.replace(/["\\]/g, '\\$&');
    const next = card.querySelector(`[data-focus-key="${esc}"]`);
    if (next) next.focus({ preventScroll: true });
  });
  const visual = model.state === 'partial' || model.state === 'stale' ? 'unknown' : model.state;
  card.setAttribute('data-state', visual);
  card.removeAttribute('aria-busy');
  card.classList.add('resolved');
  card.querySelector('.dot').className = dotClass(model.state);
  const age = card.querySelector('.card-age');
  const word = STATE_WORD[model.state];
  age.textContent = [model.coverageWords || (model.coverage && !word ? model.coverage : word), model.age && model.state !== 'stale' ? model.age : null].filter(Boolean).join(' · ');
  card.toggleAttribute('data-partial', Boolean(model.coverage));

  const value = card.querySelector('.card-value');
  value.replaceChildren();
  const m = /^(\d+)(.*)$/.exec(model.value || '');
  if (m && (model.state === 'attn' || model.state === 'bad' || model.valueTone)) value.append(el('span', { class: `n${model.valueTone ? ' ' + model.valueTone : ''}`, text: m[1] }), document.createTextNode(m[2]));
  else value.textContent = model.value || '';
  card.querySelector('.card-line').textContent = model.line || '';

  const body = card.querySelector('.card-body');
  body.replaceChildren();
  if (model.machines && model.machines.length) {
    const strip = el('div', { class: 'machines' });
    for (const mc of model.machines) {
      strip.append(el('div', { class: 'machine', 'data-state': mc.state === 'stale' ? 'unknown' : mc.state },
        el('span', { class: dotClass(mc.state === 'ok' ? 'ok' : mc.state) }),
        el('span', { class: 'm-name', text: mc.name }),
        el('span', { class: 'm-state' },
          el('span', { class: 'm-label' }, document.createTextNode(mc.label),
            typeof mc.perCore === 'number' ? el('span', { class: 'm-load mono', text: ` · ${mc.perCore.toFixed(1)}/core` }) : null),
          el('span', { class: 'm-age', text: mc.age || 'no reading' })),
      ));
    }
    body.append(strip);
  }
  if (model.meter) {
    const t = Object.values(model.meter).reduce((a, b) => a + b, 0) || 1;
    const meter = el('div', { class: 'meter', role: 'img', 'aria-label': `${model.meter.ok} on, ${model.meter.dry} watching only, ${model.meter.warn} off that should be on, ${model.meter.off} off by design` });
    for (const [k, cls] of [['ok', 'm-ok'], ['dry', 'm-dry'], ['warn', 'm-attn'], ['off', 'm-off']]) {
      if (model.meter[k] > 0) { const s = el('span', { class: cls }); s.style.width = `${(model.meter[k] / t) * 100}%`; meter.append(s); }
    }
    body.append(meter);
  }
  const expandedNow = expanded.has(def.id);
  const list = expandedNow && model.all ? model.all : model.rows;
  if (list && list.length) {
    const rows = el('div', { class: 'rows' });
    for (const r of list) {
      const href = actionHref(r.action);
      const expandable = !href && (r.expandable || r.detail);
      const row = el(href ? 'a' : expandable ? 'button' : 'div', { class: 'row', href, type: expandable ? 'button' : null,
        target: href && href.startsWith('https://') ? '_blank' : null, rel: href && href.startsWith('https://') ? 'noopener' : null },
        el('span', { class: r.tone === 'bad' ? 'dot bad' : r.tone === 'attn' ? 'dot attn' : r.tone === 'unknown' ? 'dot unknown' : 'dot' }),
        el('span', { class: 'row-main' }, el('span', { class: 'row-title', text: r.main || '' }), r.sub ? el('span', { class: r.mono ? 'row-sub mono' : 'row-sub', text: r.sub }) : null),
        el('span', { class: 'row-end', text: r.end || '' }),
      );
      if (href) {
        row.querySelector('.row-end').append(el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
        rows.append(row);
      } else if (expandable) {
        const id = `row-${++rowSeq}`;
        const key = `${def.id}:${r.key || r.main}`;
        row.setAttribute('data-focus-key', key);
        const isOpen = openRows.has(key);
        const d = el('p', { class: 'row-detail', id, text: r.detail || '', hidden: !isOpen });
        row.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        row.setAttribute('aria-controls', id);
        row.classList.toggle('open', isOpen);
        row.querySelector('.row-end').append(el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
        row.addEventListener('click', () => {
          const now = d.hidden; d.hidden = !now; row.classList.toggle('open', now);
          row.setAttribute('aria-expanded', now ? 'true' : 'false');
          if (now) openRows.add(key); else openRows.delete(key);
        });
        rows.append(row, d);
      } else rows.append(row);
    }
    body.append(rows);
  }
  if (model.note) body.append(el('p', { class: 'card-note', text: model.note }));
  const foot = card.querySelector('.card-foot');
  foot.replaceChildren();
  const extra = model.all ? model.all.length - (model.rows?.length || 0) : (model.more || 0);
  if (model.all && extra > 0) {
    const b = el('button', { class: 'link-btn', type: 'button', 'data-focus-key': `${def.id}:see-all`, 'aria-expanded': expandedNow ? 'true' : 'false', text: expandedNow ? 'Show fewer' : `See all ${model.all.length}` });
    b.addEventListener('click', () => { if (expanded.has(def.id)) expanded.delete(def.id); else expanded.add(def.id); paintCard(def, model, true); });
    foot.append(b);
  } else foot.append(el('span', { class: 'card-age', text: extra > 0 ? `and ${extra} more` : '' }));
  if (def.href) foot.append(el('a', { href: def.href, text: 'Open', 'aria-label': `Open ${def.title} in the dashboard` }));
  // An empty footer would leave a blank band (and its divider) under the rows.
  foot.hidden = !foot.textContent.trim() && !foot.querySelector('a, button');
  return model;
}

const headlineKeys = new WeakMap();
function paintHeadline(models) {
  const h = headline(models);
  const h1 = $('#heroTitle');
  const sub = $('#heroSub');
  if (!h1) return;
  h1.closest('.hero').setAttribute('data-tone', h.tone);
  const href = h.href || actionHref(h.action);
  const linked = (h.tone === 'attn' || h.tone === 'bad') && href;
  const key = linked ? JSON.stringify([models.needs?.firstId, href, h.text]) : null;
  const previous = h1.querySelector('a.hero-action');
  const keep = previous && linked && headlineKeys.get(previous) === key;
  const lostFocus = previous && document.activeElement === previous && !keep;
  if (!keep) h1.replaceChildren();
  if (keep) {
    previous.classList.remove('hero-first-line');
  } else if (linked) {
    const link = el('a', { class: 'hero-action', href, target: href.startsWith('https://') ? '_blank' : null,
      rel: href.startsWith('https://') ? 'noopener' : null, text: h.text });
    headlineKeys.set(link, key);
    h1.append(link);
  } else if (h.tone === 'ok') {
    const words = h.text.split(' ');
    h1.append(document.createTextNode(words.slice(0, -1).join(' ') + (words.length > 1 ? ' ' : '')), el('span', { class: 'accent', text: words[words.length - 1] }));
  } else h1.textContent = h.text;
  if (lostFocus) {
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  }
  // The count itself is explained by the "What needs you" card underneath; the sub-line only qualifies it.
  sub.textContent = h.sub || '';
  // A question too long for the headline's room stands in the card below; the headline then says how many there are.
  const hero = h1.closest('.home-hero');
  if (hero && h.short) {
    // Measured at the reserved height, so a long question never moves the page, not even for a moment.
    hero.style.height = hero.ownerDocument.defaultView.getComputedStyle(hero).minHeight;
    if (Math.max(h1.getBoundingClientRect().bottom, sub.getBoundingClientRect().bottom) > hero.getBoundingClientRect().bottom + 1) {
      // A generic count must never navigate to just one of several requests.
      const link = h1.querySelector('a');
      if (link) link.classList.add('hero-first-line');
      else h1.textContent = h.short;
      sub.textContent = link ? 'Open the first request.' : '';
    }
    hero.style.height = '';
  }
  const statusSummary = $('.home-details summary');
  if (statusSummary) {
    const incomplete = Object.values(models).some((m) => m && ['unknown', 'partial', 'stale'].includes(m.state));
    statusSummary.textContent = incomplete ? 'See agent status · some checks incomplete' : 'See agent status';
  }
  const statusNote = $('#homeStatusNote');
  if (statusNote) {
    const noteText = models.needs?.statusNote || '';
    statusNote.replaceChildren(document.createTextNode(noteText));
    // A machine that did not answer: link to where its state is shown.
    if (noteText && machineIssue(noteText)) statusNote.append(' ', el('a', { href: MACHINES_PAGE, text: 'See machines' }));
    statusNote.hidden = !noteText;
  }
  const issueLink = $('#heroIssueLink');
  if (issueLink) {
    issueLink.hidden = !((h.tone === 'bad' || h.tone === 'attn') && h.linkLabel && href);
    if (!issueLink.hidden) { issueLink.href = href; issueLink.textContent = `${h.linkLabel || 'Inspect the issue'} →`; }
  }
  $('#heroTime').textContent = `${h.tone === 'attn' ? 'What needs you' : 'Updated'} · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

// A machine that misses one pooled read (slow for a moment, or restarting)
// should not turn Home into "part could not be checked". While it is retried,
// its rows from the last complete answer stand in, for up to two minutes; the
// machines that did answer always show their fresh rows.
// Kept in session storage too, so reopening the app or reloading the page while a
// machine is slow still has it (page memory alone is lost on reload). Storage can be
// absent or full; then it is page memory only, as before.
const lastComplete = {};
const ROW_LISTS = { sessions: 'sessions' };
const LAST_COMPLETE_STORE = 'console.lastComplete.';
function rememberComplete(key, result) {
  if (!ROW_LISTS[key]) return;
  lastComplete[key] = { result, at: Date.now() };
  try { sessionStorage.setItem(LAST_COMPLETE_STORE + key, JSON.stringify(lastComplete[key])); } catch { /* @silent-fallback-ok: storage unavailable or full; page memory only, as before */ }
}
function storedComplete(key) {
  try {
    const v = JSON.parse(sessionStorage.getItem(LAST_COMPLETE_STORE + key) || 'null');
    return v && typeof v.at === 'number' && v.result ? v : null;
  } catch { return null; } // @silent-fallback-ok: unreadable storage means no stored answer
}
function fillFromLastComplete(key, fresh) {
  const prev = lastComplete[key] || (lastComplete[key] = storedComplete(key) || undefined);
  return ROW_LISTS[key] && prev ? fillPartial(fresh, prev.result, ROW_LISTS[key], Date.now(), prev.at) : null;
}

function loadHome(reconnecting = false) {
  const run = homeRun;
  if (!run || !run.active || run.document !== document) return;
  const { models, raw, results } = run;
  const readsInThisCatchup = [];
  run.inFlight ||= {};
  const paint = (id) => {
    const model = raw[id];
    if (!model) return; // nothing read yet for this card
    const shown = paintCard(CARDS.find((c) => c.id === id), model) || model;
    models[id] = shown;
  };
  const set = (id, model) => {
    raw[id] = model;
    paint(id);
    paintHeadline(models);
  };
  const annotate = (model, ...reads) => reads.some((r) => r && (r.retrying || (!r.ok && r.status !== 403 && r.reason !== 'not signed in' && r.reason !== 'switched off on this agent')))
    ? { ...model, retrying: true, line: [model.line, 'Checking again automatically.'].filter(Boolean).join(' ') } : model;
  const refresh = (key) => {
    const names = results.pool ? machineNames(results.pool) : {};
    if ((key === 'sessions' || key === 'pool' || key === 'topics') && results.sessions) set('doing', annotate(buildDoing(results.sessions, Date.now(), names, topicNameMap(results.topics)), results.sessions));
    if (key === 'pool' && results.pool) set('running', annotate(buildRunning(results.pool), results.pool));
    if ((key === 'commitments' || key === 'pool' || key === 'topics') && results.commitments) {
      const pool = results.pool;
      const peers = pool?.ok && Array.isArray(pool.data?.machines) ? pool.data.machines.filter((m) => m && !m.isSelf && m.machineId !== pool.data.selfMachineId).length : null;
      set('promised', annotate(buildPromised(results.commitments, Date.now(), peers, { topicNames: topicNameMap(results.topics), machineNames: names }), results.commitments));
    }
    if ((key === 'guards' || key === 'mandate') && results.guards && results.mandate) set('allowed', annotate(buildAllowed(results.guards, results.mandate), results.guards, results.mandate));
  };
  const read = (key, path, timeoutMs) => {
    if (run.inFlight[key]) { readsInThisCatchup.push(run.inFlight[key]); return; }
    if (run.pending[key]) {
      if (!reconnecting) return;
      if (run.pending[key] !== true) clearTimeout(run.pending[key]);
      run.pending[key] = null;
    }
    const attempt = async () => {
      if (!run.active || run.document !== document) return false;
      run.pending[key] = true;
      const result = await get(path, timeoutMs);
      if (!run.active || run.document !== document) return false;
      // A 200 that omitted a peer is a partial answer, so keep it visible and
      // retry for coverage just as we do after a transport timeout.
      const partial = result.ok && (key === 'sessions' && Array.isArray(result.data?.pool?.failed) && result.data.pool.failed.length > 0
        || key === 'topics' && ((result.data?.pool?.failed?.length || 0) > 0 || (result.data?.pool?.unresolved?.length || 0) > 0));
      const retryable = partial || (!result.ok && result.status !== 403 && !['not signed in', 'switched off on this agent'].includes(result.reason));
      const filled = partial ? fillFromLastComplete(key, result) : null;
      if (result.ok && !partial) rememberComplete(key, result);
      results[key] = filled || (partial ? { ...result, retrying: true } : result);
      if (key === 'systemTopics' && result.ok) {
        const t = Number(result.data?.topics?.attention);
        attentionTopicId = Number.isFinite(t) && t > 1 ? t : null;
      }
      if (key === 'pool' && result.ok) {
        const self = (result.data?.machines || []).find((m) => m.isSelf || m.machineId === result.data.selfMachineId);
        homeChatId = self?.servesChannels?.telegram?.chatIds?.[0] || null;
      }
      refresh(key);
      if (retryable) {
        run.failures[key] = (run.failures[key] || 0) + 1;
        const delay = Math.min(15000, 300 * (2 ** Math.min(run.failures[key] - 1, 6)));
        run.pending[key] = setTimeout(launch, delay);
      } else { run.failures[key] = 0; run.pending[key] = null; }
      return !retryable;
    };
    const launch = () => {
      const work = attempt().finally(() => { if (run.inFlight[key] === work) delete run.inFlight[key]; });
      run.inFlight[key] = work;
      return work;
    };
    readsInThisCatchup.push(launch());
  };
  read('pool', '/pool', POOL_TIMEOUT_MS);
  read('systemTopics', '/telegram/system-topics');
  read('sessions', '/sessions?scope=pool', POOL_TIMEOUT_MS);
  read('topics', '/telegram/topics?scope=pool', POOL_TIMEOUT_MS);
  read('commitments', '/commitments?scope=mesh', COMMITMENTS_TIMEOUT_MS);
  read('guards', '/guards', TIMEOUT_MS);
  read('mandate', '/mandate', TIMEOUT_MS);
  return Promise.allSettled(readsInThisCatchup).then((reads) => run.active && reads.every((r) => r.status === 'fulfilled' && r.value !== false));
}

function renderHome(main, ctx) {
  const models = Object.fromEntries(CARDS.map((c) => [c.id, { state: 'loading' }]));
  models.needs = homeNeedsModel(stripModel(null));
  const run = { active: true, document, models, raw: {}, results: {}, pending: {}, failures: {} };
  homeRun = run;
  main.replaceChildren(
    // The headline and the first request keep one room from the first drawing on (console.css).
    el('div', { class: 'home-top' },
      el('section', { class: 'hero home-hero' },
        el('div', { class: 'eyebrow', id: 'heroTime', text: 'Checking in' }),
        el('h1', { id: 'heroTitle', text: 'Checking in…' }),
        el('p', { id: 'heroSub' }),
        el('a', { id: 'heroIssueLink', class: 'hero-issue-link', hidden: true }),
      ),
      el('section', { class: 'needs-strip', id: 'homeNeedsStrip', 'aria-label': 'What needs you' }),
    ),
    el('details', { class: 'home-details' },
      el('summary', { text: 'See agent status' }),
      el('div', { class: 'home-cols' },
        el('div', { class: 'col col-main' }, CARDS.filter((c) => c.col === 'main').map(cardShell)),
        el('div', { class: 'col col-side' }, CARDS.filter((c) => c.col === 'side').map(cardShell)),
      ),
      // Under the cards: it comes late, and must not move them.
      el('p', { id: 'homeStatusNote', class: 'home-status-note', hidden: true }),
    ),
  );
  const stopNeeds = mountNeedsStrip(main.querySelector('#homeNeedsStrip'), {
    get, hrefFor: stripActionHref, home: true, open: true,
    onModel: (model) => {
      run.models.needs = homeNeedsModel(model);
      paintHeadline(run.models);
    },
  });
  loadHome();
  if (refreshTimer) clearInterval(refreshTimer);
  const timer = setInterval(() => { if (document.visibilityState === 'visible' && location.hash.startsWith('#/home')) loadHome(); }, REFRESH_MS);
  refreshTimer = timer;
  // Home's teardown is its own disposer, closing over this run: its retry timers and its refresh timer.
  if (ctx) ctx.onDispose(() => {
    run.active = false;
    stopNeeds();
    for (const p of Object.values(run.pending)) if (p && p !== true) clearTimeout(p);
    clearInterval(timer);
    if (refreshTimer === timer) refreshTimer = null;
    if (homeRun === run) homeRun = null;
  });
}

// ── Group pages (static directories) ──────────────────────────────────────
function tile(t, withIcon = true) {
  const a = el('a', { class: 'tile', href: tabHref(t.id) });
  if (withIcon) a.append(el('span', { class: 't-icon', icon: t.icon || 'arrow' }));
  a.append(el('span', {}, el('span', { class: 't-name', text: t.label }), el('span', { class: 't-desc', text: t.desc })));
  return a;
}

/**
 * A tile shown only when its probe answers 200 (e.g. Conversations, while its switch is on).
 * A plain fetch: a refusal here must never sign the operator out.
 */
function probedTile(t) {
  const host = el('div', { class: 'tiles tiles-inline', hidden: true }, tile(t));
  fetch(t.probe, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
    .then((r) => { host.hidden = !r.ok; })
    .catch(() => { /* @silent-fallback-ok: an unreachable probe leaves the tile hidden */ });
  return host;
}

/** Tiles whose pages are a front door (Conversations, the board): shown on the doors, not again under Agent. */
const FRONT_DOOR_TABS = ['chats', 'work-board'];

function groupParts(g, { asSection = false } = {}) {
  const extras = [
    ...(g.id === 'work' && !asSection ? [conversationsTile()] : []), // under Agent, Conversations is its own door
    ...groupExtras(g, { get }), // the Development tile (Work, maintainer mode only) and the developer-tools switch (Settings)
    ...(g.id === 'work' ? [maturationTile(get)] : []), // shown only when /maturation/board answers
    ...(g.id === 'work' ? [ideasTile(get)] : []), // shown only when /ecosystem-ideas answers
  ];
  // A conditional tile arrives in its own `.tiles` wrapper (shown or hidden after its
  // probe). Put the wrappers inside the one grid and let a shown wrapper's tile take a
  // cell there, so every tile lines up (2026-11-02: each sat alone in its own row).
  const tileHosts = extras.filter((n) => n && n.classList && n.classList.contains('tiles'));
  for (const h of tileHosts) h.classList.add('tiles-inline');
  const parts = [
    asSection
      ? el('h2', { class: 'agent-section-title', id: `agent-${g.id}` }, el('a', { href: `#/${g.id}`, text: g.label }))
      : el('section', { class: 'group-head' },
        el('div', { class: 'eyebrow', text: g.label }),
        el('h1', { text: g.question }),
      ),
    ...(asSection && ['work', 'capacity'].includes(g.id) ? [el('p', { class: 'card-line', text: g.question })] : []),
    // Under Agent, a page Fleet already lists, or a front door's own page, is not repeated in its section.
    el('div', { class: 'tiles' }, [...g.tabs.filter((t) => !asSection || !(FLEET_TILES.some((f) => f.id === t.id) || FRONT_DOOR_TABS.includes(t.id))).map((t) => (t.probe ? probedTile(t) : tile(t))), ...tileHosts]),
    ...extras.filter((n) => !tileHosts.includes(n)),
    ...(g.id === 'work' && !asSection ? [paceCard(get)] : []), // the Pace card: shown only when /queue-pace answers
  ];
  if (g.hood && g.hood.length) {
    parts.push(
      el('h3', { class: 'eyebrow section-label', text: 'Under the hood' }),
      el('div', { class: 'tiles tiles-hood' }, g.hood.map((t) => tile({ ...t, icon: 'wrench' }))),
    );
  }
  return parts;
}

function renderGroup(main, g) {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  const parts = groupParts(g);
  if (!phone) parts.push(footNote());
  main.replaceChildren(...parts);
}

/** The Agent door (spec §2.1): Fleet first, then today's four groups as sections, so every page keeps a home. Names and icons only on the menu; each page keeps its purpose line. */
function renderAgent(main) {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  const parts = [
    el('section', { class: 'group-head' },
      el('div', { class: 'eyebrow', text: 'Agent' }),
      el('h1', { text: 'How this agent runs' }),
    ),
    el('h2', { class: 'agent-section-title', id: 'agent-fleet', text: 'Fleet' }),
    el('div', { class: 'tiles' }, FLEET_TILES.map((t) => tile(t))),
    ...GROUPS.flatMap((g) => groupParts(g, { asSection: true })),
  ];
  if (!phone) parts.push(footNote());
  // Names and icons only here (spec §2.1); each page keeps its own purpose line.
  main.classList.add('agent-page');
  setKids(main, ...parts);
}

function footNote() {
  return el('p', { class: 'foot-note' },
    document.createTextNode('The older dashboard is still available: '),
    el('a', { href: LEGACY_DASHBOARD, text: 'open the legacy dashboard' }),
    document.createTextNode('.'),
  );
}

// ── routing ───────────────────────────────────────────────────────────────
// Native feature pages, by hash path. A feature not listed here still opens its legacy tab.
const NATIVE = {
  'work/conversations': renderConversations,
  'work/promises': renderPromises,
  'work/plans': renderPlans,
  'work/plans/in-the-way': renderPlans,
  'work/schedule': renderSchedule,
  'work/development': renderDevelopment,
  'work/maturation': renderMaturation,
  'work/metrics': renderProjectMetrics,
  'work/ideas': renderIdeas,
  'work/board': renderWork,
  'work/sessions': renderSessions,
  'work/chats': renderChats,
  'work/documents': renderDocuments,
  'capacity/machines': renderMachines,
  'capacity/machine-care': renderMachineCare,
  'capacity/repos': renderRepos,
  'capacity/health': renderHealth,
  'capacity/accounts': renderAccounts,
  'capacity/costs': renderCosts,
  'people/messages': renderMessages,
  'people/notifications': renderNotifications,
  'people/agents': renderAgents,
  'people/reach': renderReach,
  'people/mandates': renderMandates,
  'people/secrets': renderSecrets,
  'settings/allowed': renderAllowed,
  'settings/learned': renderLearned,
  'settings/inside': renderInside,
  'settings/files': renderFiles,
  'settings/context': renderContext,
};

// Pages that exist only in phone mode: the Work page's Pace card, on its own.
const PHONE_ONLY = {
  'work/pace': (main, { get: read }) => {
    const old = main.querySelector('.pace-card');
    const note = main.querySelector('.pace-missing') || el('p', { class: 'card-line pace-missing', hidden: true, text: 'Pace is not available on this agent right now.' });
    // A refresh keeps the card on screen and swaps in the new one once it has loaded.
    const card = paceCard(read, {
      onMissing: () => { if (!old) note.hidden = false; },
      onShown: () => { note.hidden = true; if (old && old.isConnected) old.replaceWith(card); },
    });
    if (!old) setKids(main, el('section', { class: 'group-head' }, el('h1', { text: 'Pace' })), card, note);
  },
};

function route() {
  if (!token || !checkStoredSignIn()) return;
  if (!phone && isPhoneMode('', location.hash)) phone = true;
  const { path: hashPath, query } = splitHash(location.hash);
  const path = pagePath(hashPath, phone);
  // Only the query changed on a page that handles that itself: no rebuild, no sheet close, no scroll.
  if (lifecycle.tryQuery(path, query)) return;
  // The previous visit's disposers run before anything new is drawn.
  lifecycle.dispose();
  if (homeRun) { homeRun.active = false; for (const p of Object.values(homeRun.pending)) if (p && p !== true) clearTimeout(p); homeRun = null; }
  closeSheet();
  newArrival();
  document.documentElement.toggleAttribute('data-phone', phone);
  const pages = phone ? { ...NATIVE, ...PHONE_ONLY } : NATIVE;
  const resolved = resolveRoute(path, { phone, ...doorProbes });
  // An old address (Home, an empty or unknown hash) lands on a door; the old link keeps working.
  if (resolved.kind === 'redirect' && !phone) { history.replaceState(null, '', resolved.to); route(); return; }
  const group = resolved.kind === 'group' ? GROUPS.find((g) => g.id === resolved.path) : null;
  const active = resolved.door;
  if (active === 'conversations' || active === 'work') { try { localStorage.setItem(LAST_DOOR_KEY, active); } catch { /* @silent-fallback-ok: storage blocked; the console opens on Conversations */ } }
  const main = renderShell(active);
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  refreshCurrent = null;
  const ctx = lifecycle.begin(path, query);
  const pageCtx = (c) => ({ signOut: mayAlert => signInEnded(false, true, mayAlert), get, post, getCommitments, onDispose: c.onDispose, onQuery: c.onQuery, onReconnect: c.onReconnect, selfRefreshing: c.selfRefreshing, isCurrent: c.isCurrent });
  if (pages[path]) {
    // Dedicated workspaces manage their own columns. Informational detail pages
    // share the available-width card layout, including future native detail pages.
    const workspace = new Set(['work/chats', 'work/conversations', 'work/sessions', 'work/board', 'work/documents', 'settings/files', 'capacity/accounts', 'accounts']);
    main.classList.toggle('detail-page', !workspace.has(path));
    pages[path](main, pageCtx(ctx));
    // Pages refresh in place every 30 s while visible, never over an open sheet or an
    // interaction in progress, and one at a time: a slow read cannot paint over a newer one.
    // A self-refreshing page (it registered ctx.selfRefreshing()) is never re-run by this cycle.
    if (!lifecycle.isSelfRefreshing()) {
      let refreshing = false;
      const refreshNow = () => {
        if (refreshing || lifecycle.isSelfRefreshing() || document.visibilityState !== 'visible' || sheetIsOpen() || refreshHeld(main) || splitHash(location.hash).path !== hashPath) return false;
        refreshing = true;
        // Each re-run is a new visit: the previous run's disposers are called first.
        const next = lifecycle.begin(path, splitHash(location.hash).query);
        return Promise.resolve().then(() => pages[path](main, pageCtx(next))).then(() => next.isCurrent(), () => false).finally(() => { refreshing = false; });
      };
      const timer = setInterval(refreshNow, REFRESH_MS);
      refreshCurrent = refreshNow;
      // Cleared by the next route() (and signedOutElsewhere), never by a re-run's own visit change.
      refreshTimer = timer;
    }
  } else if (group) renderGroup(main, group);
  else if (resolved.kind === 'agent') renderAgent(main);
  else renderHome(main, ctx); // phone mode keeps Home's own page for the app's frame
  window.scrollTo(0, 0);
}

async function start() {
  if (!token) return;
  if (!authLogoutFenceBound) {
    try { authLogoutFence = localStorage.getItem(LOGOUT_FENCE_KEY); } catch { authLogoutFence = null; }
    authLogoutFenceBound = true;
  }
  await ensureConsoleOutbox().catch(() => null);
  if (!token) return;
  phone = phone || isPhoneMode(location.search, location.hash);
  // Land on the front door used last (Conversations or Work), once the doors know which pages are on.
  await Promise.race([probeDoors(), new Promise((r) => setTimeout(r, 1500))]);
  if (phone) { if (!location.hash) history.replaceState(null, '', '#/home'); } // the app's frame keeps Home
  else if (!location.hash || /^#\/?(home)?(\?.*)?$/.test(location.hash)) {
    let last = null; try { last = localStorage.getItem(LAST_DOOR_KEY); } catch { /* @silent-fallback-ok: storage blocked */ }
    history.replaceState(null, '', doorHref(startDoor(last), doorProbes));
  }
  window.removeEventListener('hashchange', route);
  window.addEventListener('hashchange', route);
  route();
}

// ── Preview banner ────────────────────────────────────────────────────────
// The preview address serves work in progress; every screen says which work it
// is and when it was published, so it is never mistaken for the live dashboard.
const IS_PREVIEW = /\/dashboard\/preview\//.test(location.pathname);
let previewInfo = null;

async function loadPreviewInfo() {
  if (!IS_PREVIEW) return;
  try {
    const r = await fetch('preview.json', { cache: 'no-store' });
    previewInfo = r.ok ? await r.json() : {};
  } catch { previewInfo = {}; }
}

function previewBanner() {
  if (!IS_PREVIEW) return null;
  const p = previewInfo || {};
  const at = p.publishedAt ? ago(Date.parse(p.publishedAt)) : null;
  const what = [p.branch ? `work on ${p.branch}` : 'work in progress', at ? `updated ${at}` : null].filter(Boolean).join(' · ');
  return el('div', { class: 'preview-banner', role: 'note' },
    el('strong', { text: 'Preview' }),
    el('span', { text: ` ${what}. Not merged yet.` }),
    el('a', { href: '/dashboard/console/', text: 'Live dashboard' }));
}

// A weak or missing connection: saved status reads, a short first try, one plain line (net-state.js).
const net = installNetState({ getToken: () => token, onBack: async () => {
  if (!token) return false;
  const controller = getConsoleOutbox();
  // Uploads do not keep the conversation's received-history catch-up Updating.
  if (controller) void Promise.resolve(controller.reconnect()).catch(() => { showOutboxProblem('Saved messages could not be checked. Open Conversations to review them; their saved copies have not been discarded.'); });
  const reconnected = await lifecycle.reconnectCurrent();
  if (reconnected !== null) return reconnected;
  if (refreshCurrent) return (await refreshCurrent()) !== false;
  if (homeRun) return loadHome(true);
  return true;
} });

(async function boot() {
  // The HTML is readable while the stylesheet and module graph download.
  const style = document.getElementById('console-style');
  if (style) await new Promise((resolve) => {
    style.onload = style.onerror = resolve;
    style.rel = 'stylesheet';
  });
  applyTheme(readTheme());
  await loadPreviewInfo();
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch { token = ''; }
  // A sign-out in an older tab may have interrupted the physical erase.
  void recoverHistory().catch(() => { /* An unreadable store cannot display history. */ });
  // After a deliberate sign-out nothing opens by itself. A new ticket is the person's own tap on the phone.
  if (signedOutByUser()) token = '';
  // A notification is only a link. Never redeem tickets, renew a linked session or
  // accept an offline sign-in on this path. Preserve stored state for an ordinary visit.
  if (alertVisit) {
    if (!isLinkedToken(token) && await validToken(token, false)) start();
    else { token = ''; void renderUnlock('Unlock to read your replies.'); }
    return;
  }
  // An owner's paired phone opens signed in without the PIN (mobile-console-device-signin §3.5).
  let ticket = '';
  try { ticket = takeTicket(sessionStorage); } catch { ticket = ''; }
  const signIn = await signInAtBoot({ storedToken: token, ticket, fetchFn: (p, o) => fetch(p, o), keep: data => {
    rememberCardProof(data);
    try { localStorage.setItem('instar_chat_session_end', data.sessionExpiresAt || ''); } catch { /* storage blocked */ }
  } });
  if (token && signIn.via !== 'stored') void retireHistory().catch(() => { /* Retry at next open. */ });
  if (signIn.via === 'ticket') {
    setSignedOut(false);
    // Stored exactly as the PIN unlock stores it.
    try { localStorage.setItem(TOKEN_KEY, signIn.token); } catch { /* storage blocked */ }
  }
  token = signIn.token;
  if (signIn.via === 'pin') {
    // The owner's yes for this computer still stands: open without asking anybody.
    const linked = await openSession();
    if (linked.state === 'open') token = linked.token;
  }
  if (isLinkedToken(token)) keepLinked();
  if (!token) renderUnlock(); else start();
})();
