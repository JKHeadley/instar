// The whole dashboard on a computer the owner has linked (docs/specs/instar-document-viewer.md §3.6b).
// The computer signs with the key it got when it was linked (dashboard/docs/doc-page.js keeps it); the
// owner says yes once on the phone. From then on this page gets its session by itself: no PIN, no reload.
import { signText, newRequestId, createClock } from './browser-device.js';

export const TOKEN_KEY = 'instar_token';                 // the sign-in every dashboard page shares
export const LINKED_KEY = 'instar_dashboard_linked';     // {token, expiresAt}: that sign-in came from a link
export const POLL_MS = 3000;
/** Links this computer with the phone, without a document (dashboard/docs/doc-page.js). */
export const LINK_PAGE = '/docs/_computer';
/** This tab's note between the two pages: {back, ended?, refused?, pin?, done?}. Never a sign-in, never a code. */
export const LINK_NOTE = 'instar_link';
const RENEW_CHECK_MS = 10 * 60_000;
const STILL_LINKED_MS = 10_000;                          // an open page asks whether its link still stands
const STILL_LINKED_HIDDEN_MS = 60_000;
const DOCS_DB = 'instar-docs';                           // written only by the document page
const DOCS_STORE = 'device';

export const WORDS = Object.freeze({
  open: 'Open with your phone',
  title: 'Open the whole dashboard on this computer',
  until: (iso) => `This computer can then open the dashboard until ${longDay(iso)}.`,
  key: 'Check that your phone shows the same key:',
  phone: 'On your phone, open the Instar app, tap Approve and confirm with Face ID.',
  waiting: 'Waiting for your phone…',
  pin: 'Enter your PIN instead',
  declined: 'Your phone declined. Nothing was opened.',
  ranOut: 'The time to approve is over. Ask your phone again.',
  notApproved: 'This computer can no longer open the dashboard. Ask again with your phone, or enter your PIN.',
  unlinked: 'This computer is no longer linked to your phone. Link it again with your phone, or enter your PIN.',
  unlinkedPin: 'This computer is no longer linked to your phone. Enter your PIN.',
  removed: 'This computer was removed. Link it again to continue.',
  removedPin: 'This computer was removed. Enter your PIN.',
  elsewhere: 'Your agent runs on several computers. The one that knows this link does not answer right now. Try again later, or enter your PIN.',
  later: 'Your agent cannot check this computer right now. Try again in a minute, or enter your PIN.',
});

export function longDay(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The exact text one act is signed over (src/server/linkedDashboard.ts dashboardActString). */
export function actText(act, deviceId, host, timeMs, nonce) {
  return `instar-dashboard-v1\n${act}\n${deviceId}\n${String(host).toLowerCase()}\n${timeMs}\n${nonce}`;
}

/** What one answer to "give me a session" means for the page. */
export function sessionOutcome(status, data) {
  if (status === 200 && data && typeof data.token === 'string') return 'open';
  if (status === 403 && data && data.error === 'dashboard-not-approved') return 'ask';
  if (status === 404 && data && data.error === 'unknown-computer') return 'elsewhere';
  // Only this answer means that the link is over. Any other refusal is uncertain: the key and the PIN both stay.
  if (status === 401 && data && data.error === 'link-ended') return 'unlinked';
  return 'later';
}

const read = (key) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
function linkedSession() { try { return JSON.parse(read(LINKED_KEY) || 'null'); } catch { return null; } }
// Keep the computer grant, but never exchange it automatically after a deliberate sign-out.
let lockedHere = false;
export function signedOutByUser() { return lockedHere || linkedSession()?.signedOut === true; }
export function setSignedOut(value) {
  lockedHere = value;
  try {
    if (value) localStorage.setItem(LINKED_KEY, JSON.stringify({ signedOut: true }));
    else if (linkedSession()?.signedOut) localStorage.removeItem(LINKED_KEY);
  } catch { /* Storage blocked. The current tab still observes the lock. */ }
}

/** Did this sign-in come from a link (and not from a PIN)? */
export function isLinkedToken(token) { const s = linkedSession(); return !!token && !!s && s.token === token; }

/** Null: the store could not be read, which is not the same as an empty one. */
function readRecords() {
  return new Promise((resolve) => {
    const f = globalThis.indexedDB;
    if (!f) { resolve(null); return; }
    const r = f.open(DOCS_DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(DOCS_STORE)) r.result.createObjectStore(DOCS_STORE, { keyPath: 'machineId' }); };
    r.onerror = r.onblocked = () => resolve(null);
    r.onsuccess = () => {
      const db = r.result;
      try {
        const q = db.transaction(DOCS_STORE, 'readonly').objectStore(DOCS_STORE).getAll();
        q.onsuccess = () => { db.close(); resolve(q.result || []); };
        q.onerror = () => { db.close(); resolve(null); };
      } catch { db.close(); resolve(null); }
    };
  });
}
const linkedRecords = async () => (await readRecords()) || [];

let computer = null;
/** This computer's own key for this address, or null: then there is nothing to offer. */
export async function linkedComputer() {
  const host = location.host.toLowerCase();
  const rec = (await linkedRecords()).filter((r) => r && r.deviceId && r.status === 'active' && String(r.host || '').toLowerCase() === host && r.keyPair && r.keyPair.privateKey)
    .sort((a, b) => String(b.linkedAt || b.createdAt || '').localeCompare(String(a.linkedAt || a.createdAt || '')))[0];
  if (!rec) return null;
  if (!computer || computer.id !== rec.deviceId) computer = { id: rec.deviceId, key: rec.keyPair.privateKey, clock: createClock() };
  return computer;
}

let plainFetch = (...a) => globalThis.fetch(...a);
/** One signed act. Status 0: the agent could not be reached. */
async function act(name, fields = {}) {
  const c = await linkedComputer();
  if (!c) return { status: 401, data: { error: 'link-ended' } };
  for (let attempt = 0; ; attempt++) {
    const timeMs = String(Math.floor(c.clock.now()));
    const nonce = newRequestId(c.clock.now());
    try {
      const sig = await signText(c.key, actText(name, c.id, location.host, timeMs, nonce));
      const sentAt = Date.now();
      const r = await plainFetch(`/docs/_dashboard/${name}`, {
        method: 'POST', cache: 'no-store', headers: { 'X-Instar-Request': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, deviceId: c.id, timeMs, nonce, sig }),
      });
      const data = await r.json().catch(() => null);
      if (attempt === 0 && data && data.error === 'clock-skew') { c.clock.observeDateHeader(r.headers.get('Date'), sentAt, Date.now()); continue; }
      return { status: r.status, data };
    } catch { return { status: 0, data: null }; }
  }
}

const known = new Set();
let onToken = () => {};
let onLost = () => {};
/**
 * A session for this computer, shared by every tab: one tab fetches it, the others take it over.
 * `lost` is the sign-in that stopped working.
 */
export async function openSession(lost = '') {
  const run = async () => {
    if (signedOutByUser()) return { state: 'later' };
    const now = linkedSession();
    if (lost && now && now.token !== lost && read(TOKEN_KEY) === now.token) return { state: 'open', token: now.token };
    const a = await act('session');
    // A renewal already in flight must not write a token over a later sign-out.
    if (signedOutByUser()) return { state: 'later' };
    const state = sessionOutcome(a.status, a.data);
    if (state !== 'open') return { state, ...(state === 'unlinked' && a.data.removed === true ? { removed: true } : {}) };
    // The mark first: another tab that sees the new sign-in must already know where it came from.
    try {
      localStorage.setItem(LINKED_KEY, JSON.stringify({ token: a.data.token, expiresAt: a.data.sessionExpiresAt }));
      localStorage.setItem(TOKEN_KEY, a.data.token);
    } catch { /* storage blocked: this tab still opens */ }
    return { state, token: a.data.token };
  };
  const s = globalThis.navigator && navigator.locks ? await navigator.locks.request('instar-dashboard-session', run) : await run();
  if (s.state === 'open') { known.add(s.token); onToken(s.token); }
  return s;
}

let kept = false;
/**
 * Keeps a linked sign-in going while the page is open: renewed before it ends, and after a restart of
 * the agent the refused request is sent once more with a new session. Only a refusal by the agent (the
 * link or the approval is gone) reaches the page as a lost sign-in; "cannot check now" does not.
 * It also asks by itself, so that what the page shows does not outlive the link: the conversations come with
 * another key, and a hidden tab asks for nothing else. `lost(true)`: the agent says this computer was removed.
 */
export function keepLinkedSession(token, changed, lost = () => {}) {
  onToken = changed;
  onLost = lost;
  if (isLinkedToken(token)) known.add(token);
  if (kept) return;
  kept = true;
  plainFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init) => {
    const answer = await plainFetch(input, init);
    if (answer.status !== 401 || typeof input !== 'string') return answer;
    const headers = new Headers((init && init.headers) || {});
    const used = (headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!known.has(used) || new URL(input, location.href).origin !== location.origin) return answer;
    const s = await openSession(used);
    if (s.state === 'later' || s.state === 'elsewhere') return new Response(JSON.stringify({ error: 'try-again', detail: WORDS[s.state] }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    if (s.state !== 'open') { onLost(!!s.removed); return answer; }
    headers.set('Authorization', `Bearer ${s.token}`);
    return plainFetch(input, { ...init, headers });
  };
  setInterval(() => {
    const s = linkedSession();
    if (!s || read(TOKEN_KEY) !== s.token || !known.has(s.token)) return;
    if (Date.parse(s.expiresAt) - Date.now() < 6 * 60 * 60_000) void openSession(s.token);
  }, RENEW_CHECK_MS);
  const doc = globalThis.document;
  let askedAt = Date.now();
  let asking = false;
  const mine = () => { const s = linkedSession(); return s && read(TOKEN_KEY) === s.token && known.has(s.token) ? s.token : ''; };
  const stillLinked = async () => {
    const used = mine();
    if (asking || !used) return;
    asking = true;
    askedAt = Date.now();
    try {
      // Without a key to ask with, only the document page's own mark says that the link is over.
      const a = await linkedComputer() ? await act('status', { requestId: '' }) : null;
      const over = a ? sessionOutcome(a.status, a.data) === 'unlinked' : await keyReplaced();
      if (over && mine() === used) onLost(!!a && a.data.removed === true);
    } finally { asking = false; }
  };
  setInterval(() => { if (doc.visibilityState === 'visible' || Date.now() - askedAt >= STILL_LINKED_HIDDEN_MS) void stillLinked(); }, STILL_LINKED_MS);
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') void stillLinked(); });
}

/**
 * Before a live connection (terminal, job events) is opened again: such a connection cannot say why it was
 * refused, so a plain request asks first. After a restart that brings a new session; after Forget the
 * page learns it here. Returns the sign-in to use, '' when it is gone.
 */
export async function signInForLive(token) {
  if (!known.has(token)) return token;
  try { await globalThis.fetch('/sessions', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } }).then((r) => { if (r.status === 401) token = ''; }); } catch { return token; }
  return token && ((linkedSession() || {}).token || token);
}

/** Another tab renewed the shared sign-in: this one goes on with it instead of locking. */
export function takeOverLinked(mine, stored) {
  if (!known.has(mine) || !isLinkedToken(stored)) return false;
  known.add(stored);
  onToken(stored);
  return true;
}

function linkNote() { try { return JSON.parse(sessionStorage.getItem(LINK_NOTE) || 'null') || {}; } catch { return {}; } }
/** Kept, and really readable again? The page only moves on by itself when it can also remember the choice of the PIN. */
function keepNote(note) { try { sessionStorage.setItem(LINK_NOTE, JSON.stringify(note)); return !!sessionStorage.getItem(LINK_NOTE); } catch { return false; } }

/**
 * A document's page met the end of the link first: it has put a new, not yet linked key in the place of the one
 * that opened this dashboard before. An unreadable store says nothing.
 */
async function keyReplaced() {
  const host = location.host.toLowerCase();
  return !!linkedSession() && (await linkedRecords()).some((r) => r && String(r.host || '').toLowerCase() === host && r.status !== 'active');
}

const SIGN_IN = /^(?:.*[_-])?(?:token|auth|authorization|sig|signature|pin|code|key|secret|password)$/i;
/** The dashboard address to come back to: every part stays except parameters whose NAME says they are a sign-in. */
export function returnAddress(href) {
  const u = new URL(href);
  const name = (p) => { const raw = p.split('=')[0]; try { return decodeURIComponent(raw.replace(/\+/g, ' ')).trim(); } catch { return raw; } };
  const kept = (query) => query.split('&').filter((p) => p && !SIGN_IN.test(name(p))).join('&');
  const search = kept(u.search.slice(1));
  // `#/work/sessions?s=abc` has its parameters behind "?"; the older page's `#token=…` has nothing before them.
  const at = u.hash.indexOf('?');
  const page = at < 0 ? u.hash : u.hash.slice(0, at);
  const plain = !page.startsWith('#/') && page.includes('=') ? `#${kept(page.slice(1))}` : page;
  const inHash = at < 0 ? '' : kept(u.hash.slice(at + 1));
  return u.pathname + (search && `?${search}`) + (plain === '#' ? '' : plain) + (inHash && `?${inHash}`);
}

const touch = (q) => !!globalThis.matchMedia && globalThis.matchMedia(q).matches;
const onPhone = () => touch('(pointer: coarse)') && !touch('(hover: hover)');
/** Is the page with the code to scan really here? */
const codePageHere = () => plainFetch(LINK_PAGE, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
  .then((r) => r.ok && r.headers.get('X-Instar-Computer-Link') === '1').catch(() => false);

/**
 * Before the console is loaded: a computer with no sign-in and no link goes to the code to scan at once. True
 * when it went. Every doubt says no, and the console then decides with everything it knows. `undecided()` is false
 * as soon as the console was started.
 */
export async function goToCodeFirst(undecided) {
  const nothingHeld = () => {
    try {
      // The ticket of the owner's phone (ticket-model.js) is only looked at: the console alone takes it. A note
      // says that this tab was at the code already, so nobody is sent round in a circle.
      return !localStorage.getItem(TOKEN_KEY) && !localStorage.getItem(LINKED_KEY)
        && !sessionStorage.getItem('instar_console_ticket') && !sessionStorage.getItem(LINK_NOTE);
    } catch { return false; }
  };
  if (onPhone() || location.pathname.startsWith('/dashboard/preview/') || !nothingHeld()) return false;
  const host = location.host.toLowerCase();
  const [here, address, records] = await Promise.all([
    codePageHere(),
    plainFetch('/dashboard/unlock-check', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    readRecords(),
  ]);
  if (!here || !address || address.accepted !== true || !records || records.some((r) => !r || (r.status === 'active' && String(r.host || '').toLowerCase() === host))) return false;
  // From here to the move nothing waits, so nothing can change in between.
  if (!undecided() || !nothingHeld() || !keepNote({ back: returnAddress(location.href) })) return false;
  location.replace(LINK_PAGE);
  return true;
}

/**
 * No usable link here: the phone comes first, so the page goes to the code to scan (the PIN stays one tap away
 * there). It stays here with a button after "Use your PIN instead", while a PIN is being typed, where the
 * tab cannot remember that choice, and with `stay`: a page somebody works in, whose sign-in ended just now. Null (the PIN alone) on a phone and where the agent cannot link a computer.
 */
async function linkFirst({ className, pinParts, ended, removed, stay, refused = '' }) {
  const ready = !onPhone() && await codePageHere();
  if (!ready && !ended) return null;
  const go = () => {
    if (!keepNote({ back: returnAddress(location.href), ...(ended ? { ended: removed ? 'removed' : true } : {}), ...(refused ? { refused } : {}) })) return false;
    location.replace(LINK_PAGE);
    return true;
  };
  const typing = pinParts().some((n) => !!n.value);
  if (ready && !stay && !linkNote().pin && !typing && go()) return null;
  const box = document.createElement('div');
  box.className = 'linked-open';
  box.style.marginBottom = '24px';
  if (ended) { const p = document.createElement('p'); p.textContent = removed ? (ready ? WORDS.removed : WORDS.removedPin) : ready ? WORDS.unlinked : WORDS.unlinkedPin; p.setAttribute('role', 'status'); if (removed) p.dataset.removed = ''; box.append(p); }
  if (ready) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = className; b.textContent = WORDS.open;
    b.addEventListener('click', go);
    box.append(b);
  }
  return box;
}

/**
 * The sign-in offer above the PIN box; null when the page is on its way to the code to scan, or only the PIN
 * works here. `opened(token)` runs once
 * the session really works. `pinParts()` are the page's own PIN fields: out of the way while the phone is asked.
 * `stay`: the page was in use when its sign-in ended. It never leaves by itself, so what it says and holds is not lost.
 */
export async function phoneOffer({ opened, className = '', pinParts = () => [], stay = false }) {
  const note = linkNote();
  // The owner's yes on the phone happened a moment ago, for this very page: used once.
  if (note.done) keepNote({});
  const linkedNow = await linkedComputer();
  if (!linkedNow) return linkFirst({ className, pinParts, stay, ended: await keyReplaced() });
  // Did this browser open the dashboard through the link before? Then it says what changed.
  const before = !!linkedSession();
  const first = await openSession();
  if (first.state === 'open') { opened(first.token); return null; }
  if (first.state === 'unlinked') return linkFirst({ className, pinParts, stay, ended: before, removed: first.removed, refused: linkedNow.id });
  const box = document.createElement('div');
  box.className = 'linked-open';
  box.style.marginBottom = '24px';
  const showPin = (yes) => { for (const n of pinParts()) n.style.display = yes ? '' : 'none'; };
  const line = (tag, text, role) => { const n = document.createElement(tag); n.textContent = text; if (role) n.setAttribute('role', role); return n; };
  let run = 0;
  const offer = (message) => {
    run++;
    showPin(true);
    const b = document.createElement('button');
    b.type = 'button'; b.className = className; b.textContent = WORDS.open;
    b.addEventListener('click', () => { b.disabled = true; void ask(); });
    box.replaceChildren(...(message ? [line('p', message, 'status')] : []), b);
  };
  const finish = async () => {
    const s = await openSession();
    if (s.state === 'open') { opened(s.token); return true; }
    if (s.state === 'ask') return false;
    offer(WORDS[s.state]);
    return true;
  };
  const ask = async () => {
    // Approved already (another tab, or an earlier yes that still stands): nothing to ask.
    if (await finish()) return;
    const a = await act('request');
    if (a.status !== 201) { offer((a.data && a.data.detail) || WORDS[sessionOutcome(a.status, a.data)] || WORDS.later); return; }
    const mine = ++run;
    const key = line('strong', a.data.fingerprint);
    key.className = 'linked-key';
    const status = line('p', WORDS.waiting, 'status');
    const pin = line('button', WORDS.pin);
    pin.type = 'button'; pin.className = 'btn-quiet';
    pin.addEventListener('click', () => offer(''));
    box.replaceChildren(line('h2', WORDS.title), line('p', WORDS.until(a.data.until)), line('p', WORDS.phone), line('p', WORDS.key), key, status, pin);
    showPin(false);
    const tick = async () => {
      if (mine !== run || !box.isConnected) return;
      const s = await act('status', { requestId: a.data.requestId });
      if (mine !== run || !box.isConnected) return;
      const state = s.status === 200 && s.data ? s.data.state : 'waiting';
      if (state === 'approved') { if (!(await finish())) offer(WORDS.ranOut); return; }
      if (state === 'declined') { offer(WORDS.declined); return; }
      if (state === 'ended' || Date.now() > Date.parse(a.data.expiresAt) + POLL_MS) { offer(WORDS.ranOut); return; }
      if (sessionOutcome(s.status, s.data) === 'unlinked') { run++; showPin(true); box.replaceChildren(line('p', WORDS.unlinkedPin, 'status')); return; }
      setTimeout(tick, POLL_MS);
    };
    setTimeout(tick, POLL_MS);
  };
  offer(first.state !== 'ask' ? WORDS[first.state] : before ? WORDS.notApproved : '');
  // Linked for the dashboard just now: the phone is asked without another tap here. A page merely opened never asks it.
  if (first.state === 'ask' && note.done === 'ask') void ask();
  return box;
}
