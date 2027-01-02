// Instar Documents — the document page (spec §3.6, §3.8; app contract items 2 and 7).
//
// Served at /docs/<id> under a strict CSP (script-src 'self', require-trusted-types-for 'script'):
// every node is built with createElement + textContent. Nothing from a document, a comment or a
// name is ever parsed as markup, and links survive only as http, https or mailto.
//
// ── Page ↔ app bridge (inside the Instar iPhone app's WKWebView) ─────────────────────────────────
// Detected by `window.webkit.messageHandlers.instarDocs`. In the app the composer and Send are
// NATIVE: the page never shows its own comment box or Send bar, and never signs anything.
//
// Page → app, via window.webkit.messageHandlers.instarDocs.postMessage(message):
//   {type:'ready', docId, title, openComments}       after the first render
//   {type:'selection', docId, start, end}             Comment was tapped on a text selection:
//                                                     projection offsets in the LATEST version. The
//                                                     app opens its own sheet at once and cuts the
//                                                     quote itself, so selecting alone never sends it
//   {type:'write', id, op, docId, fields, text?}      a thread action: op ∈ reply | resolve |
//                                                     reopen | edit; `fields` are the signed
//                                                     payload's fields WITHOUT hashes
//                                                     (reply {docId, commentKey, replyId};
//                                                     resolve|reopen|edit {docId, commentKey});
//                                                     `text` (plain) for reply and edit; the app
//                                                     makes the salted blob, signs under
//                                                     instar-docpage-v1 and POSTs /docs/<id>/w/<op>.
//                                                     `id` is a uuid the page matches the result by;
//                                                     a retry of the same draft reuses replyId.
//   {type:'expired'}                                  the read cookie is gone (a 401): the app
//                                                     re-mints a code and reloads url#code=…
//
// App → page, via window.dispatchEvent(new CustomEvent('instar-docs', {detail})):
//   {type:'write-result', id, status, body}           the answer to a `write` (HTTP status + JSON)
//   {type:'refresh'}                                  re-fetch page data (after a native comment or Send)
//   {type:'focus-comment', commentKey}                open / scroll to that thread
//
// Opening: the app loads url#code=<code>[&comment=<commentKey>]; the page trades the code for its
// read cookie and removes the fragment. A computer browser signs an `open` with a device key
// instead: an owner's approved console key (IndexedDB 'instar-console', read only) or a key linked
// from a member's phone (IndexedDB 'instar-docs', §3.6a).

import * as M from './doc-page-model.js';

const DOC_ID = M.docIdFromPath(location.pathname);
const FOR_DASHBOARD = location.pathname === M.COMPUTER_PATH; // no document: the way into the dashboard
const bridge = (() => {
  try { return (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.instarDocs) || null; } catch { return null; }
})();
const IN_APP = Boolean(bridge);
const main = document.getElementById('doc');
const textStart = new WeakMap(); // text node → projection offset of its first character

const state = {
  page: null,
  versionId: null,
  projection: '',
  textNodes: [],
  device: null, // { bd, rec, privateKey, clock }
  focusKey: null,
  selection: null,
  pendingBridge: new Map(),
  pendingBatch: null,
  sendingComments: false,
  sentPrimaryRow: null,
  readySent: false,
  reopenTried: false,
  wanted: null, // the newest page asked for: { versionId }
  reading: null, // stops the request under way
  loading: null, // the one running read; every caller waits for it
  computerEndsAt: null, // a joined computer's end, from the session answer (member-browser-any-computer §3.1 step 8)
  sheet: null,
  compareOpen: false,
  allPlaces: false, // every further conversation is named, not only the first five
  appOps: null, // what the app said it can do (document-decisions §3.3); null until it says
  decisionPoll: 0,
};

// ── small DOM helpers (text only) ──────────────────────────────────────────────────────────────

function el(tag, opts = {}, children = []) {
  const n = document.createElement(tag);
  if (opts.cls) n.className = opts.cls;
  if (opts.text !== undefined && opts.text !== null) n.textContent = String(opts.text);
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : String(v));
  if (opts.on) for (const [k, f] of Object.entries(opts.on)) n.addEventListener(k, f);
  for (const c of children) if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
}
const button = (text, onClick, cls = 'btn', attrs = {}) => el('button', { cls, text, attrs: { type: 'button', ...attrs }, on: { click: onClick } });
const isWide = () => window.matchMedia('(min-width: 900px)').matches;
const randomUuid = () => crypto.randomUUID();
const newSalt = () => M.saltHex(crypto.getRandomValues(new Uint8Array(16)));

function storageGet(k) { try { return window.localStorage.getItem(k); } catch { return null; } }
function storageSet(k, v) { try { window.localStorage.setItem(k, v); } catch { /* storage unavailable: drafts are a convenience */ } }
function storageDel(k) { try { window.localStorage.removeItem(k); } catch { /* storage unavailable */ } }

function loadDraft(key) {
  const d = M.parseDraft(storageGet(key));
  return d || { text: '', id: randomUuid(), salt: newSalt() };
}
function saveDraft(key, d) { storageSet(key, JSON.stringify(d)); }

function showMessage(words, { tone = 'info' } = {}) {
  main.replaceChildren(el('div', { cls: `page-message ${tone}`, attrs: { role: tone === 'bad' ? 'alert' : 'status' } }, [el('p', { text: words })]));
}

let noticeTimer = 0;
function notice(words, tone = 'bad') {
  const n = document.getElementById('doc-notice');
  if (!n) { showMessage(words, { tone }); return; }
  n.className = `notice ${tone}`;
  n.textContent = words;
  n.hidden = false;
  clearTimeout(noticeTimer);
  if (tone !== 'bad') noticeTimer = setTimeout(() => { n.hidden = true; }, 6000);
}

const errCtx = () => ({ inApp: IN_APP, agentName: state.page ? state.page.agentName : null, conversation: state.page && state.page.primary ? state.page.primary.name : null });

// ── network ────────────────────────────────────────────────────────────────────────────────────

async function fetchJson(path, init = {}) {
  const sentAt = Date.now();
  let r;
  try { r = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...init }); } catch { return { ok: false, status: 0, data: null }; }
  const receivedAt = Date.now();
  if (state.device) state.device.clock.observeDateHeader(r.headers.get('Date'), sentAt, receivedAt);
  const data = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, data };
}

/** The read cookie expired or is missing. */
async function expired() {
  if (IN_APP) {
    showMessage('Opening the document again…');
    try { bridge.postMessage({ type: 'expired' }); } catch { showMessage('This page timed out. Open the document again from the app.', { tone: 'bad' }); }
    return false;
  }
  if (!state.reopenTried) {
    state.reopenTried = true;
    if (await browserOpen()) return true;
    return false;
  }
  showMessage('This page timed out. Reload it to continue.', { tone: 'bad' });
  return false;
}

// ── the computer browser's device key ──────────────────────────────────────────────────────────

// Linked-computer records live in their own IndexedDB database, 'instar-docs' (same shape as the
// console's records, keyed by machineId), so the page never writes the console's 'instar-console'
// store for documents and the console never mistakes a documents-only key for its own. The console's
// records are READ here (an owner's already-approved console browser can open documents with its key)
// and written once: when one yes on the phone also approved this browser for conversations (§3.6c).
const DOCS_DB = 'instar-docs';
const DOCS_STORE = 'device';

function docsDb() {
  return new Promise((resolve, reject) => {
    const f = globalThis.indexedDB;
    if (!f) { reject(new Error('indexeddb-unavailable')); return; }
    const r = f.open(DOCS_DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(DOCS_STORE)) r.result.createObjectStore(DOCS_STORE, { keyPath: 'machineId' }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('indexeddb-open-failed'));
  });
}
async function docsTx(mode, fn) {
  const db = await docsDb();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(DOCS_STORE, mode);
      let out;
      fn(t.objectStore(DOCS_STORE), (v) => { out = v; });
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error || new Error('indexeddb-failed'));
      t.onabort = () => reject(t.error || new Error('indexeddb-aborted'));
    });
  } finally { db.close(); }
}
const docsReadAll = () => docsTx('readonly', (s, set) => { const r = s.getAll(); r.onsuccess = () => set(r.result || []); });
const docsRead = (machineId) => docsTx('readonly', (s, set) => { const r = s.get(String(machineId)); r.onsuccess = () => set(r.result || null); });
const docsWrite = (rec) => docsTx('readwrite', (s) => { s.put(rec); });
/** Keeps a key of a link: on the way into the dashboard never over a key that works. False: that other key stays. */
const keepLinkKey = async (rec) => {
  if (FOR_DASHBOARD) return docsTx('readwrite', (s, set) => M.putUnlessHeld(s, rec, dashboardNote().refused, set));
  await docsWrite(rec);
  return true;
};

const keyOf = (rec) => (rec ? ((rec.keyPair && rec.keyPair.privateKey) || rec.privateKey || null) : null);
// The newest active record for this address: a key linked or joined later replaces an older one that may have been removed.
const activeFor = (recs, host) => (recs || []).filter((r) => r && r.deviceId && String(r.host || '').toLowerCase() === host && r.status === 'active' && keyOf(r))
  .sort((a, b) => String(b.linkedAt || b.createdAt || '').localeCompare(String(a.linkedAt || a.createdAt || '')))[0];

/**
 * The key this page signs with: an active console record for this address first, else an active
 * linked-computer record, else none (the page offers to link). `skipConsole` after the console's
 * key was refused for documents, so a linked key on the same browser still works.
 */
async function loadDevice({ skipConsole = false } = {}) {
  if (state.device) return state.device;
  try {
    const bd = await import('/dashboard/console/browser-device.js');
    const host = location.host.toLowerCase();
    let rec = null; let source = null;
    if (!skipConsole) { rec = activeFor(await bd.readAllRecords().catch(() => []), host); if (rec) source = 'console'; }
    if (!rec) { rec = activeFor(await docsReadAll().catch(() => []), host); if (rec) source = 'docs'; }
    if (!rec) return null;
    state.device = { bd, rec, privateKey: keyOf(rec), clock: bd.createClock(), source };
    return state.device;
  } catch {
    return null; // no IndexedDB, not a secure context, or the console module is unavailable
  }
}

/** The instar-docpage-v1 headers for one signed operation. */
async function docpageHeaders(op, payload) {
  const { bd, rec, privateKey, clock } = state.device;
  const requestId = bd.newRequestId(clock.now());
  const timeMs = String(Math.floor(clock.now()));
  const message = await M.docpageString({ deviceId: rec.deviceId, host: location.host, docId: DOC_ID, op, requestId, timeMs }, payload, bd.sha256Hex);
  return {
    'X-Instar-Device': rec.deviceId,
    'X-Instar-Device-Time': timeMs,
    'X-Instar-Docpage-Sig': await bd.signText(privateKey, message),
    'X-Instar-Docpage-Payload': bd.b64url(new TextEncoder().encode(M.canonicalJson(payload))),
    'X-Instar-Request-Id': requestId,
  };
}

/** Signs an `open` for this document and trades it for the read cookie. */
async function browserOpen() {
  let dev = await loadDevice();
  if (!dev) { showNoKey(); return false; }
  let r;
  for (;;) {
    let headers;
    try { headers = await docpageHeaders('open', M.buildPayload('open', { docId: DOC_ID })); } catch { showMessage('This browser could not sign in to the document.', { tone: 'bad' }); return false; }
    r = await fetchJson(`/docs/${DOC_ID}/session`, { method: 'POST', headers: { ...headers, 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body: '{}' });
    // The console's key refused for documents: try a linked-computer key once before linking.
    if (r.status === 401 && dev.source === 'console') {
      state.device = null;
      dev = await loadDevice({ skipConsole: true });
      if (dev) continue;
    }
    break;
  }
  if (r.ok) { state.computerEndsAt = (r.data && r.data.computerEndsAt) || null; return true; }
  // A refused key stays stored (it may be refused for a passing reason, e.g. the browser switch off);
  // a key linked or joined afterwards takes its machine's slot and is the newest, so it is the one used.
  if (r.status === 401) { state.device = null; showNoKey(); return false; }
  showMessage(M.errorWords(r.status, r.data, errCtx()), { tone: 'bad' });
  return false;
}

// ── a member's own computer: its end date and Forget (member-browser-any-computer §3.1, §3.3.5) ──

/** Only on a computer using a documents key (not the owner's console key, not in the app). */
function renderComputerFooter() {
  const dev = state.device;
  if (IN_APP || !dev || dev.source !== 'docs' || !dev.rec || !dev.rec.deviceId) return null;
  const items = [];
  const line = M.computerEndLine(state.computerEndsAt, dev.rec.ownerName);
  if (line) items.push(el('p', { cls: 'note', text: line }));
  else if (state.computerEndsAt) {
    const day = new Date(state.computerEndsAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
    items.push(el('p', { cls: 'scope', text: `This computer can open documents until ${day}.` }));
  }
  items.push(button('Forget this computer', () => { void forgetThisComputer(); }, 'link-btn'));
  return el('footer', { cls: 'computer-footer' }, items);
}

async function forgetThisComputer() {
  const dev = state.device;
  if (!dev || !window.confirm('Forget this computer? It will stop opening documents, and its unsent comments here are cleared.')) return;
  const timeMs = String(Date.now());
  let sig;
  try { sig = await dev.bd.signText(dev.privateKey, M.joinForgetString({ deviceId: dev.rec.deviceId, host: location.host, timeMs })); } catch { notice('This computer could not be forgotten. Try again.'); return; }
  const r = await fetchJson('/docs/_link/forget-self', { method: 'POST', headers: { 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceId: dev.rec.deviceId, timeMs, sig }) });
  if (!r.ok && r.status !== 404) { notice(M.errorWords(r.status, r.data, errCtx())); return; }
  // Forget also ends the dashboard on a linked computer, even with its tab closed.
  try { localStorage.setItem('instar_chat_history_fence', 'erase:' + (globalThis.crypto?.randomUUID?.() || Date.now())); }
  catch { /* Browser storage may be unavailable. */ }
  void import('/dashboard/console/chat-outbox.js').then(m => m.recoverHistory()).catch(() => { /* Retry on next open. */ });
  // Clear this computer's own state: the key, and every unsent comment draft (a shared computer's next person starts clean).
  try { await docsTx('readwrite', (st) => { st.delete(String(dev.rec.machineId)); }); } catch { /* storage unavailable */ }
  try { for (let i = window.localStorage.length - 1; i >= 0; i--) { const k = window.localStorage.key(i); if (k && k.startsWith(M.DRAFT_PREFIX)) window.localStorage.removeItem(k); } } catch { /* storage unavailable */ }
  state.device = null;
  showMessage('This computer was forgotten. It can no longer open documents.', { tone: 'info' });
}

/** On a computer with no key for this address: the agent's other addresses, display only (§3.6). */
async function otherAddresses() {
  if (FOR_DASHBOARD) return null;
  const r = await fetchJson('/docs/_join/addresses', {});
  const here = location.origin.toLowerCase();
  const list = r.ok && r.data && Array.isArray(r.data.addresses) ? r.data.addresses.filter((a) => typeof a === 'string' && a.toLowerCase() !== here) : [];
  if (!list.length) return null;
  return el('p', { cls: 'scope' }, [
    'Set up this computer on another of this agent\'s addresses? Open the document there: ',
    ...list.flatMap((a, i) => [i ? ' · ' : '', el('a', { text: new URL(a).host, attrs: { href: `${a}/docs/${DOC_ID}`, rel: 'noopener' } })]),
  ]);
}

// ── linking this computer to the member's phone (§3.6a) ────────────────────────────────────────
//
// No usable key for this address: make one (non-extractable, kept in the page's own IndexedDB
// database 'instar-docs' under this machine's id with status 'linking'), ask the server for a
// single-use nonce bound to it, and show a QR code with {key, nonce, machine, host} plus the key's
// fingerprint. The member's app scans it, shows the same fingerprint, asks for Face ID and links
// the key. The page polls the nonce's status; once linked, the record becomes an active device
// and the page opens normally.

let allThreeFor = null; // the code for which the phone showed the choice "all three" or "documents only"
let linkRun = 0; // bumps on every new code; a poll from an older code stops itself

/** A code's state. POST with the nonce in the body, so it never sits in a URL (logs, history). */
async function linkStatus(nonce) {
  const r = await fetchJson('/docs/_link/status', { method: 'POST', headers: { 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nonce }) });
  if (r.data && r.data.consent) allThreeFor = nonce;
  return r;
}

const LINK_SCOPE_WORDS = 'This computer can only read and comment on documents you can see. You can remove it from your phone at any time.';

function dashboardNote() { try { return JSON.parse(sessionStorage.getItem(M.LINK_NOTE) || 'null') || {}; } catch { return {}; } }
/** Back to the dashboard page that sent this computer here, with what was chosen (`pin`) or done (`done`). */
function toDashboard(say) {
  const back = M.dashboardReturn(dashboardNote().back, location.origin);
  try { sessionStorage.setItem(M.LINK_NOTE, JSON.stringify(say)); } catch { /* storage blocked: the dashboard then shows its PIN by itself */ }
  location.replace(back);
}

function linkView(children) {
  const ended = FOR_DASHBOARD && dashboardNote().ended;
  main.replaceChildren(el('div', { cls: 'page-message link-computer' }, [
    ...(ended ? [el('p', { cls: 'link-ended', attrs: { role: 'status' }, text: ended === 'removed' ? M.COMPUTER_WORDS.removed : M.COMPUTER_WORDS.ended })] : []),
    ...children,
  ]));
  if (!FOR_DASHBOARD) return;
  // The code, its check code and the PIN stand on the first screen in every size; the help on removing comes last.
  const view = main.firstElementChild;
  view.classList.add('for-dashboard');
  (view.querySelector('.link-scan') || view).append(el('p', { cls: 'link-pin' }, [button(M.COMPUTER_WORDS.pin, () => toDashboard({ pin: true }), 'link-btn')]));
  const limits = view.querySelector('.link-limits');
  if (limits) view.append(limits);
}

/** No key here to open the document: a phone gets the app first, a computer the link code. */
function showNoKey() {
  const phone = M.prefersAppOpen({
    inApp: IN_APP,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    canHover: window.matchMedia('(hover: hover)').matches,
  });
  const link = phone ? M.appDocLink(location.origin, DOC_ID, state.focusKey) : null;
  if (link) showOpenInApp(link); else showLinkComputer();
}

/**
 * On a phone: open the document in the Instar app. Never a scan-this-code screen here, since the
 * phone that would scan it is the one showing it (fb-54b4d850-0de).
 */
function showOpenInApp(link) {
  linkRun++; // stops any link-code poll from an earlier screen
  linkView([
    el('h1', { cls: 'link-title', text: 'Open this document in the Instar app' }),
    el('p', { text: 'On your phone, documents open in the Instar app, where you can read them and comment.' }),
    el('p', {}, [el('a', { cls: 'btn primary open-app', text: 'Open in the Instar app', attrs: { href: link, rel: 'noopener' } })]),
    el('p', { cls: 'scope', text: 'If the app doesn\'t open: open Instar yourself, go to the conversation this document belongs to, and tap it under Documents.' }),
    el('p', { cls: 'scope' }, [
      'On a computer instead? ',
      button('Link a computer', () => showLinkComputer(), 'link-btn'),
    ]),
  ]);
}

/** This computer has no linked browser key for this address: offer to link it. */
export function showLinkComputer() {
  const run = ++linkRun;
  linkView([el('p', { attrs: { role: 'status' }, text: 'Preparing a code to link this computer…' })]);
  startLink(run).catch(() => {
    if (run === linkRun) linkFailed('This browser can\'t be linked here. It needs a recent browser with private storage turned on.');
  });
}

function linkFailed(words) {
  linkView([
    el('p', { cls: 'bad', attrs: { role: 'alert' }, text: words }),
    button('Try again', () => showLinkComputer(), 'btn'),
    ...(FOR_DASHBOARD ? [] : [el('p', { cls: 'scope', text: LINK_SCOPE_WORDS })]), // on the way to the dashboard it is not only documents
  ]);
}

/**
 * This browser's key for conversations, proven together with the key for documents, so one yes on the
 * phone can open documents, dashboard and chats (§3.6c). Null means documents only, as before: an older
 * agent, or a browser whose conversations already work with a key of their own.
 */
async function proveChatKey(bd, { rec, prior, data, host }) {
  const own = (await bd.readAllRecords()).filter((r) => r && r.deviceId && r.keyPair && String(r.host || '').toLowerCase() === host);
  for (const r of own) {
    if (r.status === 'pending') return null;
    const headers = await bd.signRequest({ record: r, privateKey: r.keyPair.privateKey, method: 'GET', path: '/mobile/device', timeMs: Date.now() });
    if ((await fetchJson('/mobile/device', { headers })).status !== 401) return null;
  }
  const chat = (prior && prior.chat) || await bd.generateDeviceKey();
  const chatKeyHash = await bd.keyHashOf(chat.publicKey);
  const text = M.linkKeysText({ host: data.host || host, machineId: data.machineId, nonce: data.nonce, computerKeyHash: rec.keyHash, chatKeyHash });
  const body = JSON.stringify({ nonce: data.nonce, chatPublicKey: chat.publicKey, proofComputer: await bd.signText(rec.keyPair.privateKey, text), proofChat: await bd.signText(chat.keyPair.privateKey, text) });
  if (!(await keepLinkKey({ ...rec, chat }))) return null; // kept before it is sent, so the yes always finds its key here
  const r = await fetchJson('/docs/_link/v2/keys', { method: 'POST', headers: { 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body });
  if (!r.ok || !r.data || !r.data.machineId) return null;
  return { ...chat, keyHash: chatKeyHash, machineId: r.data.machineId, comparison: (await bd.sha256Hex(M.linkCompareText(rec.keyHash, chatKeyHash))).slice(0, 16).toUpperCase().match(/.{4}/g).join('-') };
}

async function startLink(run) {
  // The way into the dashboard never replaces a key that works: back to the dashboard, which signs with it. A key
  // store that cannot be read is no empty one either; it ends in the words below, with nothing written.
  if (FOR_DASHBOARD) {
    const held = M.heldLink(await docsReadAll(), location.host.toLowerCase(), dashboardNote().refused);
    if (run !== linkRun) return;
    if (held) { toDashboard({}); return; }
  }
  const bd = await import('/dashboard/console/browser-device.js');
  // The key is made first; the record is keyed by the machine id the nonce answer names.
  const recs = await docsReadAll().catch(() => []);
  const host = location.host.toLowerCase();
  let prior = (recs || []).find((r) => r && r.linkedFor === M.LINK_PURPOSE && r.status === 'linking' && String(r.host || '').toLowerCase() === host && r.keyPair && r.publicKey);
  // An earlier code from this tab or another may already have been scanned.
  if (prior) {
    const st = await linkStatus(prior.linkNonce);
    const d = M.linkPollDecision({ httpStatus: st.status, answer: st.data, nowMs: Date.now(), deadlineMs: prior.linkDeadline });
    if (run !== linkRun) return;
    if (d.next === 'linked') { await finishLink(bd, prior, d, run); return; }
    if (M.linkResumes(d)) { await showCode(bd, prior, prior.chat && prior.chat.comparison ? prior.chat : null, run); return; }
    if (!M.linkKeepsKeys(d)) prior = null;
  }
  const key = prior ? { keyPair: prior.keyPair, publicKey: prior.publicKey } : await bd.generateDeviceKey();

  const sentAt = Date.now();
  let r;
  try {
    r = await fetch('/docs/_link/nonce', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ browserPublicKey: key.publicKey }) });
  } catch { r = null; }
  if (run !== linkRun) return;
  if (!r) { linkFailed('The agent couldn\'t be reached. Check your connection and try again.'); return; }
  const data = await r.json().catch(() => null);
  if (r.status === 429) { linkFailed('Too many link codes are waiting from this computer\'s network. Wait a few minutes, then try again.'); return; }
  if (!r.ok || !data || typeof data.nonce !== 'string' || typeof data.machineId !== 'string') { linkFailed(M.errorWords(r.status, data, errCtx())); return; }

  // Only the page's own database: nothing is approved yet.
  const existing = await docsRead(data.machineId).catch(() => null);
  const slot = M.linkSlot(existing);
  const deadline = M.linkDeadline({ expiresAt: data.expiresAt, serverDate: r.headers.get('Date'), receivedAt: Date.now() });
  const fingerprint = await bd.fingerprintOf(key.publicKey);
  const rec = {
    machineId: data.machineId,
    keyPair: key.keyPair,
    publicKey: key.publicKey,
    keyHash: await bd.keyHashOf(key.publicKey),
    fingerprint,
    status: 'linking',
    linkedFor: M.LINK_PURPOSE,
    host,
    createdAt: (slot === 'reuse' && existing.createdAt) || new Date().toISOString(),
    deviceName: null,
    linkNonce: data.nonce,
    ...(data.host && data.host !== host ? { linkHost: data.host } : {}),
    linkDeadline: deadline,
  };
  const kept = await keepLinkKey(rec); // stored before the code is shown, so a scan always finds its key here
  if (run !== linkRun) return;
  if (!kept) { toDashboard({}); return; } // another tab linked this computer meanwhile
  const chat = await proveChatKey(bd, { rec, prior, data, host }).catch(() => null);
  if (chat) rec.chat = chat;
  const still = await keepLinkKey(rec);
  if (run !== linkRun) return;
  if (!still) { toDashboard({}); return; }
  await showCode(bd, rec, chat, run);
}

/** The code of this record on the screen, with its keys, until the phone answers or the code ends. */
async function showCode(bd, rec, chat, run) {
  const { fingerprint } = rec;
  let payload;
  try { payload = M.linkPayload({ browserPublicKey: rec.publicKey, nonce: rec.linkNonce, machineId: rec.machineId, host: rec.linkHost || rec.host }); } catch { linkFailed('Something went wrong on the agent. Try again in a moment.'); return; }
  const { qrSvg } = await import('./qr-code.js');
  const W = FOR_DASHBOARD ? { ...M.LINK_WORDS, ...M.COMPUTER_WORDS, steps: [{ text: M.COMPUTER_WORDS.first }, ...M.LINK_WORDS.steps.slice(1)] } : M.LINK_WORDS;
  const code = el('div', { cls: 'link-qr' }, [qrSvg(document, payload, { scale: 6, quiet: 4, label: W.qrLabel })]);
  const shownKey = (label, value, size = '') => [
    el('p', { cls: 'link-eyebrow', text: label }),
    el('p', { cls: `link-fingerprint${size}`, attrs: { 'aria-label': `${label}: ${value.split('-').join(' ')}` }, text: value }),
  ];
  const oneCode = () => [...shownKey(W.onlyLabel, fingerprint), el('p', { cls: 'link-hint', text: W.codeHint })];
  const keys = el('div', { cls: 'link-keys', attrs: { 'aria-live': 'polite' } }, [button(W.older, () => { if (!keys.dataset.shown) showOne(); }, 'link-btn')]);
  const showOne = () => { keys.dataset.shown = '1'; keys.replaceChildren(...oneCode()); };
  // A phone that can approve all three asked: each choice has its own key, under the same heading as on the phone.
  const scanned = ({ looked, both }) => {
    if (!(both && chat)) { if ((looked || both) && !keys.dataset.shown) showOne(); return; }
    if (keys.dataset.both) return;
    keys.dataset.both = '1';
    keys.dataset.shown = '1';
    keys.replaceChildren(el('p', { cls: 'link-hint', text: W.twoCodesHint }), ...shownKey(W.bothLabel, chat.comparison), ...shownKey(W.onlyLabel, fingerprint, ' link-fingerprint-small'));
    lead.textContent = W.bothLead;
    limits.textContent = W.bothLimits;
  };
  const status = el('p', { cls: 'link-status', attrs: { role: 'status', 'aria-live': 'polite' }, text: W.waiting });
  // Steps on the left, the code to scan on the right (stacked on a narrow window); each button name is shown as the app says it.
  const steps = el('ol', { cls: 'link-steps' }, W.steps.map((st, i) => el('li', { attrs: { 'aria-label': `Step ${i + 1}: ${M.linkStepText(st)}` } }, [
    el('span', { cls: 'link-step-n', text: String(i + 1), attrs: { 'aria-hidden': 'true' } }),
    el('span', { cls: 'link-step-text' }, st.button ? [st.text, el('strong', { cls: 'link-btn-name', text: st.button }), st.after || ''] : [st.text]),
  ])));
  const lead = el('p', { cls: 'link-lead', text: W.lead });
  const limits = el('p', { cls: 'link-limits', text: W.limits });
  linkView([
    el('header', { cls: 'link-head' }, [
      el('h1', { cls: 'link-title', text: W.title }),
      lead,
      limits,
    ]),
    el('div', { cls: 'link-grid' }, [
      el('section', { cls: 'link-card link-how', attrs: { 'aria-label': W.stepsTitle } }, [
        el('h2', { cls: 'link-eyebrow', text: W.stepsTitle }),
        steps,
        el('p', { cls: 'link-fallback', text: W.fallback }),
      ]),
      el('section', { cls: 'link-card link-scan', attrs: { 'aria-label': 'Scan this code' } }, [
        code,
        keys,
        el('div', { cls: 'link-wait' }, [el('span', { cls: 'link-pulse', attrs: { 'aria-hidden': 'true' } }), status]),
      ]),
    ]),
  ]);
  // A computer set up on another of the agent's addresses has its key there (§3.6): a way back.
  otherAddresses().then((p) => { if (p && run === linkRun) main.querySelector('.link-computer')?.appendChild(p); }).catch(() => { /* display only */ });
  pollLink(bd, rec, rec.linkDeadline, run, status, code, scanned);
}

function pollLink(bd, rec, deadline, run, statusEl, codeEl, scanned) {
  const tick = async () => {
    if (run !== linkRun || !statusEl.isConnected) return; // a newer code, or the page moved on
    const st = await linkStatus(rec.linkNonce);
    if (run !== linkRun || !statusEl.isConnected) return;
    const d = M.linkPollDecision({ httpStatus: st.status, answer: st.data, nowMs: Date.now(), deadlineMs: deadline });
    if (d.next === 'linked') { statusEl.textContent = FOR_DASHBOARD ? M.COMPUTER_WORDS.linked : 'Linked. Opening the document…'; await finishLink(bd, rec, d, run); return; }
    scanned(d);
    if (d.next === 'expired') {
      codeEl.remove();
      statusEl.textContent = 'This code expired.';
      statusEl.after(button('Show a new code', () => showLinkComputer(), 'btn primary'));
      return;
    }
    statusEl.textContent = d.next === 'retry' ? 'Waiting for your phone… (the agent isn\'t answering right now; still trying)' : 'Waiting for your phone…';
    setTimeout(tick, M.LINK_POLL_MS);
  };
  setTimeout(tick, M.LINK_POLL_MS);
}

/** The phone linked this key: make it an active device and open the document, without a reload. */
async function finishLink(bd, rec, { deviceId, chatDeviceId }, run) {
  const { keyPair, publicKey, keyHash, machineId } = rec.chat || {};
  const end = await M.settleLink({
    current: () => run === linkRun,
    keepLink: () => keepLinkKey(M.linkedRecord(rec, { deviceId, host: location.host })),
    // Approved for chats too: the console finds its conversations key where it keeps its own. If that fails, the
    // conversations page offers to set the browser up, as before.
    keepChat: async () => { if (chatDeviceId && machineId) await bd.writeRecord({ machineId, keyPair, publicKey, keyHash, fingerprint: await bd.fingerprintOf(publicKey), status: 'active', deviceId: chatDeviceId, host: location.host.toLowerCase(), createdAt: new Date().toISOString(), deviceName: null }).catch(() => { /* see above */ }); },
  });
  if (end === 'over') return;
  if (end === 'other') { toDashboard({}); return; }
  // Who could have chosen the dashboard on the phone and took documents only is not asked again by itself.
  if (FOR_DASHBOARD) { toDashboard({ done: allThreeFor === rec.linkNonce ? 'chosen' : 'ask' }); return; }
  state.device = null;
  state.reopenTried = true; // a refusal right after linking shows the code again, never loops
  if (!(await loadDevice({ skipConsole: true }))) { linkFailed('This computer was linked, but its key couldn\'t be read back. Try again.'); return; }
  if (!(await browserOpen())) return;
  installGlobalHandlers();
  await load(null);
}

/** A signed page write from this computer. → {ok, status, data} */
async function writeSigned(op, fields, text, salt) {
  if (!state.device) return { ok: false, status: 403, data: { error: 'not-allowed' } };
  const f = { ...fields, docId: DOC_ID };
  let body = '{}';
  if (text !== undefined) {
    const s = salt || newSalt();
    f.bodyHash = await state.device.bd.sha256Hex(M.blobHashInput(s, text));
    body = JSON.stringify({ blobs: [{ salt: s, text }] });
  }
  let headers;
  try { headers = await docpageHeaders(op, M.buildPayload(op, f)); } catch { return { ok: false, status: 0, data: null }; }
  return fetchJson(`/docs/${DOC_ID}/w/${op}`, { method: 'POST', headers: { ...headers, 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body });
}

/** A thread action through the app (in-app) — resolves with the app's write-result. */
function writeBridge(op, fields, text) {
  const id = randomUuid();
  return new Promise((resolve) => {
    const timer = setTimeout(() => { state.pendingBridge.delete(id); resolve({ ok: false, status: 0, data: null }); }, 60_000);
    state.pendingBridge.set(id, (res) => { clearTimeout(timer); resolve(res); });
    const msg = { type: 'write', id, op, docId: DOC_ID, fields: M.bridgeFields(op, { ...fields, docId: DOC_ID }) };
    if (text !== undefined) msg.text = text;
    try { bridge.postMessage(msg); } catch { clearTimeout(timer); state.pendingBridge.delete(id); resolve({ ok: false, status: 0, data: null }); }
  });
}

const canWrite = () => IN_APP || Boolean(state.device);
function threadWrite(op, fields, text, salt) {
  return IN_APP ? writeBridge(op, fields, text) : writeSigned(op, fields, text, salt);
}

// ── boot ───────────────────────────────────────────────────────────────────────────────────────

async function boot() {
  if (!main) return;
  if (FOR_DASHBOARD) { document.title = M.COMPUTER_WORDS.title; showLinkComputer(); return; }
  if (!M.isUuid4(DOC_ID) && !/^[0-9a-f-]{36}$/.test(DOC_ID)) { showMessage('This isn\'t a document address.', { tone: 'bad' }); return; }
  const frag = M.parseFragment(location.hash);
  state.focusKey = frag.comment;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);

  if (!IN_APP) await loadDevice();
  if (frag.code) {
    const r = await fetchJson(`/docs/${DOC_ID}/session`, { method: 'POST', headers: { 'X-Instar-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: frag.code }) });
    if (!r.ok) {
      if (r.status === 401) { await expired(); if (IN_APP) return; } else { showMessage(M.errorWords(r.status, r.data, errCtx()), { tone: 'bad' }); return; }
    }
  }
  installGlobalHandlers();
  await load(null);
}

/** Shows a version (null: the newest). One read runs at a time: a newer wish stops the request and takes its place. */
function load(versionId) {
  state.wanted = { versionId: versionId || null };
  state.versionId = state.wanted.versionId; // a refresh before the answer asks for the same version
  state.reading?.abort();
  state.loading ??= readPage();
  return state.loading;
}

async function readPage() {
  try {
    for (;;) {
      const wanted = state.wanted;
      const q = wanted.versionId ? `?version=${encodeURIComponent(wanted.versionId)}` : '';
      state.reading = new AbortController();
      const r = await fetchJson(`/docs/${DOC_ID}/page-data${q}`, { signal: state.reading.signal });
      if (wanted !== state.wanted) continue;
      if (r.status === 401) {
        // Signed in again: read what is wanted by now. Refused: its own words stay on the page.
        if (await expired()) continue;
        return;
      }
      showPage(r);
      return;
    }
  } finally { state.loading = null; }
}

function showPage(r) {
  if (!r.ok || !r.data) {
    const words = M.errorWords(r.status, r.data, errCtx());
    if (!state.page) { showMessage(words, { tone: 'bad' }); return; }
    state.versionId = state.page.version ? state.page.version.id : null;
    notice(words);
    return;
  }
  state.reopenTried = false;
  state.page = r.data;
  state.versionId = r.data.version ? r.data.version.id : null;
  render();
  if (IN_APP && !state.readySent) {
    state.readySent = true;
    try { bridge.postMessage({ type: 'ready', docId: DOC_ID, title: r.data.title, openComments: M.openCount(r.data) }); } catch { /* the app reads the page anyway */ }
  }
  if (state.focusKey) { const k = state.focusKey; state.focusKey = null; focusThread(k); }
}

// ── render ─────────────────────────────────────────────────────────────────────────────────────

function render() {
  const page = state.page;
  closeSheet(false);
  hidePill();
  document.title = page.title || 'Document';
  state.projection = M.projectionOf(page.blocks || []);
  state.textNodes = [];

  const article = el('article', { cls: 'doc-body', attrs: { id: 'doc-body', 'aria-label': 'Document text' } });
  renderBlocks(article, page);
  const threads = el('aside', { cls: 'threads', attrs: { id: 'doc-threads', 'aria-label': 'Comments' } });
  renderThreads(threads, page);

  const children = [
    renderHeader(page),
    el('p', { cls: 'notice', attrs: { id: 'doc-notice', role: 'status', 'aria-live': 'polite', hidden: true } }),
  ];
  const decision = renderDecision(page);
  if (decision) children.push(decision);
  if (state.compareOpen) children.push(renderCompare(page));
  if (page.version && !page.version.latest) {
    children.push(el('p', { cls: 'note older' }, [
      'You\'re reading an older version. Each comment shows here only where its passage is in this version. ',
      button('Go to the newest version', () => load(null), 'link-btn'),
    ]));
  }
  if (!IN_APP && page.me && page.me.canComment && canWrite() && page.version && page.version.latest) {
    children.push(el('p', { cls: 'hint', text: isWide() ? 'Select text to comment or copy. Press C with a selection to open the comment box.' : 'Select text to comment or copy.' }));
  }
  children.push(el('div', { cls: 'layout' }, [article, threads]));
  const computer = renderComputerFooter();
  if (computer) children.push(computer);
  if (!IN_APP) children.push(renderBar(page));
  main.replaceChildren(...children);
  main.classList.toggle('in-app', IN_APP);
  main.classList.toggle('with-bar', !IN_APP);
  requestAnimationFrame(positionThreads);
}

// Full screen. Asked of the browser each time: a phone, or an app that does not allow it, gets no button.
const fullScreenWords = () => (document.fullscreenElement ? 'Leave full screen' : 'Full screen');
const FULL_SCREEN_REFUSED = 'Your browser did not change the full screen view. Try again.';
function fullScreenButton() {
  if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) return null;
  return button(fullScreenWords(), async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();
    } catch { notice(FULL_SCREEN_REFUSED); }
  }, 'btn small', { id: 'doc-full-screen' });
}

function renderHeader(page) {
  const meta = el('div', { cls: 'meta' });
  if (page.versions && page.versions.length) {
    const select = el('select', { attrs: { id: 'doc-version', 'aria-label': 'Version' }, on: { change: (e) => load(e.target.value) } });
    for (const v of page.versions) {
      const o = el('option', { text: `Version ${v.label}`, attrs: { value: v.id } });
      if (page.version && v.id === page.version.id) o.selected = true;
      select.appendChild(o);
    }
    meta.appendChild(el('span', { cls: 'version' }, [el('span', { cls: 'version-words', text: M.versionWords(page) }), select]));
    if (page.versions.length > 1) meta.appendChild(button(state.compareOpen ? 'Hide changes' : 'Compare', () => { state.compareOpen = !state.compareOpen; render(); }, 'btn small', { 'aria-expanded': String(state.compareOpen) }));
  }
  const full = fullScreenButton();
  if (full) meta.appendChild(full);
  const lines = [];
  const discussion = ({ name, href }) => {
    const label = name || 'a conversation';
    return page.me?.isOwner && href ? el('a', { text: label, attrs: { href, target: '_blank', rel: 'noopener' } }) : label;
  };
  if (!M.primaryRemoved(page)) lines.push(el('p', { cls: 'discussed' }, ['Discussed in: ', discussion(page.primary)]));
  else lines.push(el('p', { cls: 'discussed warn', text: 'This document\'s conversation was removed' }));
  const others = page.discussions || [];
  if (others.length) {
    const also = el('p', { cls: 'discussed' });
    const fill = () => {
      const shown = state.allPlaces ? others : others.slice(0, 5);
      also.replaceChildren('Also in: ', ...shown.flatMap((other, i) => (i ? [', ', discussion(other)] : [discussion(other)])));
      if (shown.length < others.length) also.append(' ', button(`and ${others.length - shown.length} more`, () => { state.allPlaces = true; fill(); }, 'link-btn'));
    };
    fill();
    lines.push(also);
  }
  if (page.audience) lines.push(el('p', { cls: 'audience', text: page.audience }));
  if (page.concurrentEdits) lines.push(el('p', { cls: 'note', text: 'Two versions were written at the same time; showing the newest.' }));
  return el('header', { cls: 'doc-header' }, [el('h1', { text: page.title || 'Untitled' }), meta, ...lines]);
}

function renderBlocks(article, page) {
  const blocks = page.blocks || [];
  const ranges = M.highlightRanges(page);
  const numbers = M.itemNumbers(blocks);
  if (!blocks.length) { article.appendChild(el('p', { cls: 'empty', text: page.textMissing ? 'The text of this document isn’t available on your agent’s computer yet. Please open it again later.' : 'This document is empty.' })); return; }
  let table = null; // the table the previous row went into: { body, quote }
  blocks.forEach((b, i) => {
    if (b.kind === 'row' && Array.isArray(b.align)) { table = renderRow(article, b, ranges, table); return; }
    table = null;
    let node;
    if (b.kind === 'heading') node = el(`h${Math.min(6, Math.max(1, (b.level || 1) + 1))}`, { cls: 'blk heading' });
    else if (b.kind === 'code') node = el('pre', { cls: 'blk code' });
    else if (b.kind === 'html') node = el('pre', { cls: 'blk html' });
    else if (b.kind === 'item') {
      node = el('div', { cls: `blk item ${b.ordered ? 'ordered' : 'bullet'}`, attrs: { role: 'listitem' } });
      node.style.marginInlineStart = `${Math.min(6, (b.level || 1)) * 1.25}em`;
      if (numbers[i] !== null) node.setAttribute('data-n', `${numbers[i]}.`);
    } else if (b.kind === 'row') node = el('div', { cls: `blk row${b.header ? ' header' : ''}` });
    else node = el('p', { cls: 'blk para' });
    if (b.quote) { node.classList.add('quoted'); node.style.borderInlineStartWidth = `${Math.min(4, b.quote) * 3}px`; }
    node.setAttribute('data-start', String(b.start));
    const host = b.kind === 'code' ? node.appendChild(el('code')) : node;
    const pieces = M.segmentBlock(b, ranges);
    let runIndex = -1; let runEl = null;
    for (const piece of pieces) {
      if (piece.runIndex !== runIndex) { runIndex = piece.runIndex; runEl = runElement(b.runs[runIndex], b.kind === 'code'); host.appendChild(runEl.outer); }
      const t = document.createTextNode(piece.text);
      textStart.set(t, piece.start);
      state.textNodes.push(t);
      if (piece.keys.length) {
        const mark = el('mark', { cls: 'hl', attrs: { 'data-keys': piece.keys.join(' ') } });
        if (piece.keys.length > 1) mark.classList.add('multi');
        mark.appendChild(t);
        runEl.inner.appendChild(mark);
      } else runEl.inner.appendChild(t);
    }
    article.appendChild(node);
  });
}

/**
 * A table row as a real table row. A header row starts a new table; a body row joins the table the
 * previous row went into. Each run lands in the cell its `cell` index names (so an empty cell stays
 * empty and the columns line up); the " | " joiner runs are part of the projection text but are not
 * shown, and a selection or quote across cells still maps to exact offsets through the text nodes.
 */
function renderRow(article, b, ranges, table) {
  const quote = b.quote || 0;
  if (b.header || !table || table.quote !== quote) {
    const wrap = el('div', { cls: 'blk table-wrap', attrs: { role: 'region', tabindex: '0', 'aria-label': 'Table' } });
    if (quote) { wrap.classList.add('quoted'); wrap.style.borderInlineStartWidth = `${Math.min(4, quote) * 3}px`; }
    const tbl = el('table', { cls: 'doc-table' });
    const head = el('thead'); const body = el('tbody');
    tbl.appendChild(head); tbl.appendChild(body); wrap.appendChild(tbl);
    article.appendChild(wrap);
    table = { head, body, quote };
  }
  const tr = el('tr', { attrs: { 'data-start': String(b.start) } });
  const cols = Math.max(b.align.length, 1 + b.runs.reduce((m, r) => (Number.isInteger(r.cell) ? Math.max(m, r.cell) : m), -1));
  const cells = [];
  for (let c = 0; c < cols; c++) {
    const cell = el(b.header ? 'th' : 'td');
    if (b.header) cell.setAttribute('scope', 'col');
    const a = b.align[c];
    if (a === 'left' || a === 'center' || a === 'right') cell.style.textAlign = a;
    cells.push(cell); tr.appendChild(cell);
  }
  const pieces = M.segmentBlock(b, ranges);
  let runIndex = -1; let runEl = null;
  for (const piece of pieces) {
    const run = b.runs[piece.runIndex];
    if (run.sep) continue;
    if (piece.runIndex !== runIndex) {
      runIndex = piece.runIndex; runEl = runElement(run, false);
      cells[Number.isInteger(run.cell) && run.cell < cols ? run.cell : cols - 1].appendChild(runEl.outer);
    }
    const t = document.createTextNode(piece.text);
    textStart.set(t, piece.start);
    state.textNodes.push(t);
    if (piece.keys.length) {
      const mark = el('mark', { cls: 'hl', attrs: { 'data-keys': piece.keys.join(' ') } });
      if (piece.keys.length > 1) mark.classList.add('multi');
      mark.appendChild(t);
      runEl.inner.appendChild(mark);
    } else runEl.inner.appendChild(t);
  }
  (b.header ? table.head : table.body).appendChild(tr);
  return table;
}

/** Nested inline elements for a run's marks; text goes into `inner`. */
function runElement(run, inCode) {
  let outer = null; let inner = null;
  const wrap = (n) => { if (!outer) outer = n; else inner.appendChild(n); inner = n; };
  const marks = run.marks || [];
  if (marks.includes('link')) {
    const href = M.safeHref(run.href);
    if (href) wrap(el('a', { attrs: { href, rel: 'noopener noreferrer', target: '_blank' } }));
    else wrap(el('span', { cls: 'link-text' }));
  }
  if (run.image) { // the document's own picture; its caption stays text, so comments keep their place
    wrap(el('span', { cls: 'picture' }));
    inner.appendChild(el('img', { attrs: { src: run.image, alt: '' }, on: { load: () => positionThreads() } }));
    wrap(el('span', { cls: 'caption' }));
  }
  if (marks.includes('strong')) wrap(el('strong'));
  if (marks.includes('em')) wrap(el('em'));
  if (marks.includes('del')) wrap(el('del'));
  if (marks.includes('code') && !inCode) wrap(el('code'));
  if (!outer) wrap(el('span'));
  return { outer, inner };
}

// ── threads ────────────────────────────────────────────────────────────────────────────────────

function nameOf(authorKey) {
  const page = state.page;
  if (page.me && authorKey === page.me.key) return 'You';
  const c = (page.comments || []).find((x) => x.author === authorKey && x.authorName);
  if (c) return c.authorName;
  if (authorKey === 'owner') return 'Owner';
  if (String(authorKey).startsWith('agent.')) return page.agentName || 'Agent';
  return String(authorKey);
}

function renderThreads(aside, page) {
  const comments = page.comments || [];
  const placed = comments.filter((c) => !c.resolved && c.anchorState !== 'orphaned').sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const orphaned = comments.filter((c) => !c.resolved && c.anchorState === 'orphaned');
  const resolved = comments.filter((c) => c.resolved);
  aside.appendChild(el('h2', { cls: 'threads-title', text: M.openWords(placed.length + orphaned.length) }));
  if (!comments.length) aside.appendChild(el('p', { cls: 'empty', text: 'No comments yet.' }));
  const list = el('div', { cls: 'thread-list' });
  for (const c of placed) list.appendChild(threadCard(c));
  aside.appendChild(list);
  if (orphaned.length) {
    aside.appendChild(el('h3', { cls: 'threads-sub', text: 'Not in this version' }));
    const l2 = el('div', { cls: 'thread-list static' });
    for (const c of orphaned) l2.appendChild(threadCard(c));
    aside.appendChild(l2);
  }
  if (resolved.length) {
    const d = el('details', { cls: 'resolved' }, [el('summary', { text: `Resolved (${resolved.length})` })]);
    for (const c of resolved) d.appendChild(threadCard(c));
    aside.appendChild(d);
  }
}

/** "from Mia's computer" after the author's name, for writes signed by a linked computer (§3.6a). */
function originSpan(item, mine) {
  const words = M.originLabel(item, mine);
  return words ? el('span', { cls: 'origin', text: ` · ${words}` }) : null;
}

function threadCard(c, { inSheet = false } = {}) {
  const page = state.page;
  const card = el('article', { cls: `thread${c.resolved ? ' is-resolved' : ''}`, attrs: { 'data-key': inSheet ? null : c.key, tabindex: '-1', 'aria-label': `Comment by ${c.authorName || nameOf(c.author)}` } });
  if (c.quote) card.appendChild(el('blockquote', { cls: 'quote', text: c.quote.length > 280 ? `${c.quote.slice(0, 280)}…` : c.quote }));
  const note = M.anchorNote(c.anchorState, c, page);
  if (note) card.appendChild(el('p', { cls: 'anchor-note', text: note }));
  if (c.nowReads) card.appendChild(el('p', { cls: 'anchor-note now-reads', text: `Now reads: ${c.nowReads.length > 280 ? `${c.nowReads.slice(0, 280)}…` : c.nowReads}` }));
  const badges = [];
  if (c.resolved) badges.push('Resolved');
  if (c.mine && c.sent) badges.push(`Sent to ${page.agentName}`);
  else if (c.mine && !c.resolved && !c.sent) badges.push('Not sent yet');
  card.appendChild(el('div', { cls: 'entry' }, [
    el('p', { cls: 'who' }, [el('span', { cls: 'name', text: (page.me && c.author === page.me.key) ? 'You' : (c.authorName || nameOf(c.author)) }), originSpan(c, page.me && c.author === page.me.key), c.time ? el('span', { cls: 'time', text: ` · ${c.time}` }) : null]),
    el('p', { cls: 'body', text: c.body === null || c.body === undefined ? '(This comment\'s text was removed.)' : c.body }),
  ]));
  for (const r of c.replies || []) {
    card.appendChild(el('div', { cls: 'entry reply' }, [
      el('p', { cls: 'who' }, [el('span', { cls: 'name', text: nameOf(r.author) }), originSpan(r, page.me && r.author === page.me.key), r.time ? el('span', { cls: 'time', text: ` · ${r.time}` }) : null]),
      el('p', { cls: 'body', text: r.body === null || r.body === undefined ? '(This reply\'s text was removed.)' : r.body }),
    ]));
  }
  if (badges.length) card.appendChild(el('p', { cls: 'badges', text: badges.join(' · ') }));

  const actions = el('div', { cls: 'actions' });
  const err = el('p', { cls: 'error', attrs: { role: 'alert' } });
  const firstVisible = page.blocks?.[0];
  if (!inSheet && page.version && firstVisible && Number.isInteger(c.start) && c.end > firstVisible.start && c.anchorState !== 'orphaned' && !c.resolved) {
    actions.appendChild(button('Show passage', () => showPassage(c.key), 'link-btn'));
  }
  // Not placed on this version: open the version it was made on, where it sits as highlighted.
  if (page.version && c.anchorState === 'orphaned' && c.onVersion && c.onVersion !== page.version.id && (page.versions || []).some((v) => v.id === c.onVersion)) {
    actions.appendChild(button(`Open version ${c.onVersionLabel ?? ''}`.trim(), () => load(c.onVersion), 'link-btn'));
  }
  if (canWrite()) {
    if (page.me && page.me.canComment) actions.appendChild(button('Reply', () => inlineEditor(card, c, 'reply'), 'btn small'));
    if (c.mine && c.body !== null) actions.appendChild(button('Edit', () => inlineEditor(card, c, 'edit'), 'btn small'));
    actions.appendChild(button(c.resolved ? 'Reopen' : 'Resolve', async (e) => {
      const b = e.currentTarget; b.disabled = true; err.textContent = '';
      const r = await threadWrite(c.resolved ? 'reopen' : 'resolve', { commentKey: c.key });
      b.disabled = false;
      if (r.ok) { closeSheet(false); await load(state.versionId); } else err.textContent = M.errorWords(r.status, r.data, errCtx());
    }, 'btn small'));
  }
  card.appendChild(actions);
  card.appendChild(err);
  return card;
}

/** A reply or edit box inside a thread card. Drafts survive reloads; retries reuse the same id. */
function inlineEditor(card, c, kind) {
  const existing = card.querySelector('.inline-editor');
  if (existing) { existing.querySelector('textarea').focus(); return; }
  const key = M.draftKey(DOC_ID, kind, c.key);
  const draft = loadDraft(key);
  if (kind === 'edit' && !draft.text) draft.text = c.body || '';
  const taId = `ta-${randomUuid()}`;
  const ta = el('textarea', { attrs: { id: taId, rows: '3' }, on: { input: () => { draft.text = ta.value; saveDraft(key, draft); } } });
  ta.value = draft.text;
  const err = el('p', { cls: 'error', attrs: { role: 'alert' } });
  const box = el('div', { cls: 'inline-editor' });
  const close = () => { box.remove(); };
  const post = button(kind === 'reply' ? 'Reply' : 'Save', async () => {
    const text = ta.value;
    const problem = M.bodyProblem(text);
    if (problem) { err.textContent = problem; return; }
    post.disabled = true; err.textContent = '';
    const r = kind === 'reply'
      ? await threadWrite('reply', { commentKey: c.key, replyId: draft.id }, text, draft.salt)
      : await threadWrite('edit', { commentKey: c.key }, text, draft.salt);
    post.disabled = false;
    if (r.ok) { storageDel(key); closeSheet(false); await load(state.versionId); } else err.textContent = M.errorWords(r.status, r.data, errCtx());
  }, 'btn primary small');
  box.append(
    el('label', { cls: 'label', text: kind === 'reply' ? 'Your reply' : 'Edit your comment', attrs: { for: taId } }),
    ta, err,
    el('div', { cls: 'row-buttons' }, [post, button('Cancel', () => { close(); }, 'btn small')]),
  );
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  card.insertBefore(box, card.querySelector('.error'));
  ta.focus();
}

function marksFor(key) {
  const article = document.getElementById('doc-body');
  if (!article) return [];
  return Array.from(article.querySelectorAll('mark.hl')).filter((m) => (m.getAttribute('data-keys') || '').split(' ').includes(key));
}

function showPassage(key) {
  const marks = marksFor(key);
  if (!marks.length) return;
  for (const m of document.querySelectorAll('mark.hl.active')) m.classList.remove('active');
  for (const m of marks) m.classList.add('active');
  marks[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/** Open a thread: a sheet on a phone, the margin card on a computer. */
function focusThread(key) {
  const page = state.page;
  const c = page && (page.comments || []).find((x) => x.key === key);
  if (!c) return;
  for (const m of document.querySelectorAll('mark.hl.active')) m.classList.remove('active');
  for (const m of marksFor(key)) m.classList.add('active');
  if (isWide()) {
    const card = document.querySelector(`.threads [data-key="${CSS.escape(key)}"]`);
    if (card) {
      const d = card.closest('details'); if (d) d.open = true;
      card.classList.add('flash');
      setTimeout(() => card.classList.remove('flash'), 1600);
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      card.focus({ preventScroll: true });
      return;
    }
  }
  openSheet('Comment thread', (body) => { body.appendChild(threadCard(c, { inSheet: true })); });
}

/** Threads beside their passages on a computer; a list when they'd overlap (or on a phone). */
function positionThreads() {
  const aside = document.getElementById('doc-threads');
  const article = document.getElementById('doc-body');
  if (!aside || !article) return;
  const list = aside.querySelector('.thread-list');
  const cards = list ? Array.from(list.children) : [];
  for (const c of cards) c.style.top = '';
  list && (list.style.minHeight = '');
  aside.classList.remove('margin');
  if (!isWide() || !state.page.version || !cards.length) return;
  const base = list.getBoundingClientRect().top;
  const items = [];
  for (const card of cards) {
    const m = marksFor(card.getAttribute('data-key'))[0];
    if (!m) return; // a thread without a highlight: keep the list
    items.push({ key: card.getAttribute('data-key'), top: m.getBoundingClientRect().top - base, height: card.offsetHeight });
  }
  const layout = M.marginLayout(items);
  if (layout.mode !== 'margin') return;
  aside.classList.add('margin');
  let bottom = 0;
  for (const card of cards) {
    const top = layout.tops[card.getAttribute('data-key')];
    card.style.top = `${Math.max(0, Math.round(top))}px`;
    bottom = Math.max(bottom, top + card.offsetHeight);
  }
  list.style.minHeight = `${Math.ceil(bottom)}px`;
}

// ── compare ────────────────────────────────────────────────────────────────────────────────────

function renderCompare(page) {
  const vs = page.versions || [];
  const mk = (id, label, sel) => {
    const s = el('select', { attrs: { id, 'aria-label': label } });
    for (const v of vs) { const o = el('option', { text: `Version ${v.label}`, attrs: { value: v.id } }); if (v.id === sel) o.selected = true; s.appendChild(o); }
    return s;
  };
  const cur = page.version ? vs.findIndex((v) => v.id === page.version.id) : vs.length - 1;
  const toIdx = cur >= 0 ? cur : vs.length - 1;
  const fromIdx = Math.max(0, toIdx - 1);
  const from = mk('cmp-from', 'Compare from', vs[fromIdx] && vs[fromIdx].id);
  const to = mk('cmp-to', 'Compare to', vs[toIdx] && vs[toIdx].id);
  const out = el('div', { cls: 'diff', attrs: { role: 'region', 'aria-label': 'Changes', 'aria-live': 'polite' } });
  const run = async () => {
    if (from.value === to.value) { out.replaceChildren(el('p', { cls: 'note', text: 'Pick two different versions.' })); return; }
    out.replaceChildren(el('p', { cls: 'note', text: 'Working out the changes…' }));
    const r = await fetchJson(`/docs/${DOC_ID}/page-compare?from=${encodeURIComponent(from.value)}&to=${encodeURIComponent(to.value)}`);
    if (r.status === 401) { await expired(); return; }
    if (!r.ok || !r.data) { out.replaceChildren(el('p', { cls: 'error', text: M.errorWords(r.status, r.data, errCtx()) })); return; }
    const text = el('div', { cls: 'diff-text' });
    const pieces = M.diffPieces(r.data.ops);
    for (const p of pieces) text.appendChild(p.kind === 'eq' ? document.createTextNode(p.text) : el(p.kind, { text: p.text }));
    const kids = [];
    if (!pieces.some((p) => p.kind !== 'eq')) kids.push(el('p', { cls: 'note', text: 'No changes between these versions.' }));
    kids.push(text);
    if (r.data.truncated) kids.push(el('p', { cls: 'note', text: 'Only part of the changes could be shown.' }));
    out.replaceChildren(...kids);
  };
  const panel = el('section', { cls: 'compare', attrs: { 'aria-label': 'Compare versions' } }, [
    el('div', { cls: 'compare-pick' }, [from, el('span', { text: '→' }), to, button('Show changes', run, 'btn small primary')]),
    el('p', { cls: 'legend' }, [el('ins', { text: 'added' }), ' ', el('del', { text: 'removed' })]),
    out,
  ]);
  setTimeout(run, 0);
  return panel;
}

// ── Decisions (document-decisions §3.3): made on the owner's phone, never by this page ────────────

function renderDecision(page) {
  const v = M.decisionPanel(page, { inApp: IN_APP, appOps: state.appOps });
  if (!v) return null;
  const kids = [el('p', { cls: 'decision-headline', text: v.headline })];
  if (v.question) kids.push(el('p', { cls: 'decision-question', text: v.question }));
  for (const line of v.lines) kids.push(el('p', { cls: 'decision-line', text: line }));
  const actions = el('div', { cls: 'decision-actions' });
  if (v.controls === 'app-buttons' && (v.waiting || v.changeAnswer || !page.decision.decision)) {
    const current = page.decision.decision && v.changeAnswer && !v.waiting ? page.decision.decision.verdict : null;
    if (current) actions.appendChild(el('span', { cls: 'decision-change', text: 'Change your answer:' }));
    if (current !== 'approve') actions.appendChild(button('Approve', () => askApp('approve'), 'btn primary'));
    if (current !== 'decline') actions.appendChild(button('Decline', () => askApp('decline'), current ? 'btn primary' : 'btn'));
  } else if (v.controls === 'update-app') {
    actions.appendChild(el('p', { cls: 'decision-line', text: 'Update the Instar app to decide here.' }));
  } else if (v.controls === 'other-device') {
    actions.appendChild(el('p', { cls: 'decision-line', text: 'Open this document on a device set up to approve decisions.' }));
  } else if (v.controls === 'phone-buttons' && (v.waiting || v.changeAnswer)) {
    // On a computer: the buttons stay on the document; one tap sends it to the phone for Face ID.
    // After an answer, only the other answer is offered (the current one is already recorded).
    const current = page.decision.decision && v.changeAnswer && !v.waiting ? page.decision.decision.verdict : null;
    if (current) actions.appendChild(el('span', { cls: 'decision-change', text: 'Change your answer:' }));
    if (current !== 'approve') actions.appendChild(button('Approve', (e) => askPhone(e.currentTarget, 'approve'), 'btn primary'));
    if (current !== 'decline') actions.appendChild(button('Decline', (e) => askPhone(e.currentTarget, 'decline'), current ? 'btn' : 'btn'));
    actions.appendChild(el('span', { cls: 'decision-line', text: 'You confirm on your phone with Face ID.' }));
  } else if (v.controls === 'open-in-app' && v.waiting) {
    const link = M.appDocLink(location.origin, DOC_ID);
    if (link) actions.appendChild(el('a', { cls: 'btn primary', text: 'Open in the Instar app to decide', attrs: { href: link } }));
    else actions.appendChild(el('p', { cls: 'decision-line', text: 'Open this document in the Instar app on your phone to decide.' }));
  } else if (v.controls === 'open-latest') {
    actions.appendChild(button('Open the latest version to decide', () => load(null), 'btn'));
  }
  if (actions.childNodes.length) kids.push(actions);
  return el('section', { cls: `decision ${v.tone}`, attrs: { id: 'doc-decision', role: 'region', 'aria-label': 'Decision' } }, kids);
}

/** In the app: hand the answer to the app's own sheet (it fetches the ask itself and asks for Face ID). */
function askApp(verdict) {
  const page = state.page;
  if (!IN_APP || !page || !page.version) return;
  try { bridge.postMessage({ type: 'decide', docId: DOC_ID, verdict, versionId: page.version.id }); } catch { notice('The app did not answer. Open the document again.'); }
}

/** In a browser: ask the owner's phone, then re-read until the answer arrives. */
async function askPhone(btn, verdict) {
  const page = state.page;
  const ask = page && page.decision && page.decision.ask;
  if (!ask || !state.device) return;
  btn.disabled = true;
  const r = await writeSigned('decide-on-phone', { askId: ask.askId, verdict });
  btn.disabled = false;
  const outcome = r.ok && r.data ? r.data.outcome : 'unavailable';
  const bad = outcome === 'unavailable' || outcome === 'no-phone';
  notice(M.phoneAskWords(outcome, verdict), bad ? 'bad' : 'info');
  if (bad) return;
  clearTimeout(state.decisionPoll);
  const delays = M.decisionPollDelays();
  const before = JSON.stringify(page.decision.decision || null);
  let failures = 0;
  const tick = async (i) => {
    if (i >= delays.length) { notice('Reload to see your answer.', 'info'); return; }
    const fresh = await fetchJson(`/docs/${DOC_ID}/page-data`);
    if (!fresh.ok) { failures++; if (failures >= 3) { notice('Reload to see your answer.', 'info'); return; } }
    else {
      failures = 0;
      if (JSON.stringify((fresh.data && fresh.data.decision && fresh.data.decision.decision) || null) !== before) { await load(null); return; }
    }
    state.decisionPoll = setTimeout(() => tick(i + 1), delays[i + 1] ?? 0);
  };
  state.decisionPoll = setTimeout(() => tick(0), delays[0]);
}

// ── Send (computer browser) ────────────────────────────────────────────────────────────────────

function renderBar(page) {
  const { sent, words } = M.commentSendStatus(page);
  const bar = el('div', { cls: 'bar', attrs: { role: 'region', 'aria-label': 'Send comments' } });
  bar.appendChild(el('span', { cls: 'count', text: words }));
  const label = state.sendingComments && !sent ? 'Sending…' : sent ? 'Sent ✓' : `Send comments to ${page.agentName || 'the agent'}`;
  const send = button(label, () => sendComments(send), 'btn primary');
  const ok = canWrite() && M.canSend(page);
  send.disabled = state.sendingComments || !ok;
  if (M.primaryRemoved(page)) send.title = 'This document’s conversation was removed';
  bar.appendChild(send);
  if (sent && !M.primaryRemoved(page)) {
    const currentDestination = state.sentPrimaryRow === page.primary.primaryRow && page.primary.name;
    const destination = currentDestination ? `the ${page.primary.name} conversation` : 'the original conversation';
    bar.appendChild(el('span', { cls: 'count send-destination', text: `Sent to ${destination}.`, attrs: { role: 'status' } }));
  }
  return bar;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendComments(btn) {
  const page = state.page;
  if (state.sendingComments || !state.device || !M.canSend(page)) return;
  state.sendingComments = true;
  btn.disabled = true;
  btn.textContent = 'Sending…';
  const { bd, rec, privateKey, clock } = state.device;
  const covered = M.unsentMine(page);
  const latest = (page.versions || [])[page.versions.length - 1];
  const text = M.sendMessage({ count: covered.length, title: page.title, label: latest ? latest.label : page.version.label, origin: location.origin, id: DOC_ID });
  notice('Sending…', 'info');
  try {
    const storageKey = `instar-doc-send:${DOC_ID}:${rec.deviceId}`;
    const commentSnapshot = covered.map(c => JSON.stringify([c.key, c.body, c.edited])).sort();
    const keys = await bd.sha256Hex(JSON.stringify([page.primary.primaryRow, commentSnapshot]));
    const retry = M.commentSendRetry(storageGet(storageKey), keys);
    if (retry.unreadable) {
      storageDel(storageKey);
      notice('This browser could not read the previous send. Check the original conversation before sending again.');
      return;
    }
    if (!state.pendingBatch || state.pendingBatch.keys !== keys) {
      state.pendingBatch = retry.batch || { batchId: bd.newRequestId(clock.now()), keys, messageSent: false };
    }
    const { batchId } = state.pendingBatch;
    const messageRequestId = M.messageRequestIdFor(batchId);
    storageSet(storageKey, JSON.stringify(state.pendingBatch));
    if (!state.pendingBatch.messageSent) {
      const path = page.primary.sendPath;
      const body = JSON.stringify({ text, requestId: messageRequestId });
      let r = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const h = await bd.signRequest({ record: rec, privateKey, method: 'POST', path, body, timeMs: clock.now() });
        r = await fetchJson(path, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body });
        if (r.status !== 202) break;
        await sleep(1500);
      }
      if (!r || !r.ok || r.status === 202) {
        notice(r && r.status === 202 ? 'The message is still on its way. Send again in a moment.' : M.errorWords(r ? r.status : 0, r ? r.data : null, errCtx()));
        return;
      }
      state.pendingBatch.messageSent = true;
      storageSet(storageKey, JSON.stringify(state.pendingBatch));
    }
    // The signed set is all my open comments; if it changed meanwhile (409 comments-changed),
    // re-read the page and sign the new set once more. The message itself is not re-sent.
    const sendRow = async (p) => writeSigned('send', { batchId, commentKeysHash: await bd.sha256Hex(M.commentKeysJson(M.myOpenKeys(p))), primaryRow: p.primary.primaryRow, messageRequestId });
    let w = await sendRow(page);
    if (!w.ok && w.data && w.data.error === 'comments-changed') {
      const fresh = await fetchJson(`/docs/${DOC_ID}/page-data${state.versionId ? `?version=${encodeURIComponent(state.versionId)}` : ''}`);
      // Retry only when the fresh set adds nothing the message didn't count: comments added since
      // (another tab, another device) must never be marked sent without being sent.
      const before = new Set(M.myOpenKeys(page));
      const after = fresh.ok && fresh.data ? M.myOpenKeys(fresh.data) : null;
      if (after && after.every((k) => before.has(k)) && fresh.data.primary && fresh.data.primary.primaryRow) w = await sendRow(fresh.data);
      else if (after) { state.pendingBatch = null; await load(state.versionId); notice('New comments arrived while sending. Tap Send again to include them.'); return; }
    }
    if (w.ok) {
      state.sentPrimaryRow = page.primary.primaryRow;
      const sentKeys = new Set(covered.map(comment => comment.key));
      if (state.page === page) {
        state.page = { ...page, comments: page.comments.map(comment => sentKeys.has(comment.key) ? { ...comment, sent: true } : comment) };
        render();
      }
      await load(state.versionId);
      return;
    }
    if (w.data && w.data.error === 'document-moved') { state.pendingBatch = null; await load(state.versionId); notice(M.errorWords(409, w.data, errCtx())); return; }
    notice(`Your message reached ${page.agentName}, but the comments couldn't be marked as sent. ${M.errorWords(w.status, w.data, errCtx())}`);
  } catch {
    notice('Could not confirm the send. Try again to check the same comment batch.');
  } finally {
    state.sendingComments = false;
    const current = main.querySelector('.bar .btn.primary');
    if (current) {
      const canSend = canWrite() && M.canSend(state.page);
      current.disabled = !canSend;
      if (current.textContent === 'Sending…') current.textContent = `Send comments to ${state.page.agentName || 'the agent'}`;
    }
  }
}

// ── selection, the selection menu and the composer ───────────────────────────────────────────────

/** A DOM boundary → projection offset, through the text-node map. */
function boundaryOffset(node, offset) {
  if (node.nodeType === Node.TEXT_NODE && textStart.has(node)) return textStart.get(node) + Math.min(offset, node.data.length);
  const nodes = state.textNodes;
  if (!nodes.length) return 0;
  const r = document.createRange();
  try { r.setStart(node, offset); } catch { return 0; }
  r.collapse(true);
  // First text node starting at or after the boundary (comparePoint is monotonic in document order).
  let lo = 0; let hi = nodes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    let cmp;
    try { cmp = r.comparePoint(nodes[mid], 0); } catch { cmp = 1; }
    if (cmp >= 0) hi = mid; else lo = mid + 1;
  }
  if (lo < nodes.length) return textStart.get(nodes[lo]);
  const last = nodes[nodes.length - 1];
  return textStart.get(last) + last.data.length;
}

function selectedRange() {
  const sel = window.getSelection();
  const article = document.getElementById('doc-body');
  if (!sel || !article || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!article.contains(range.commonAncestorContainer)) return null;
  return range;
}

function currentSelection() {
  const range = selectedRange();
  if (!range) return null;
  const a = boundaryOffset(range.startContainer, range.startOffset);
  const b = boundaryOffset(range.endContainer, range.endOffset);
  const norm = M.normalizeSelection(a, b, state.projection);
  if (!norm) return null;
  return { ...norm, rect: range.getBoundingClientRect() };
}

let selTimer = 0;
function onSelectionChange() {
  clearTimeout(selTimer);
  selTimer = setTimeout(() => {
    if (state.sheet) return;
    const page = state.page;
    const s = page && mayComment() ? currentSelection() : null;
    state.selection = s;
    const comment = Boolean(s);
    const range = page && !IN_APP && selectedRange();
    if (!comment && !range) { hidePill(); return; }
    showPill(s || { rect: range.getBoundingClientRect() }, comment);
  }, 200);
}

function mayComment() {
  return state.page?.version?.latest && state.page.me?.canComment && canWrite();
}

async function copySelection() {
  if (!selectedRange()) return;
  // Native selection text preserves boundary spaces and the browser's paragraph breaks.
  const control = copyButton;
  let result;
  try {
    await navigator.clipboard.writeText(window.getSelection().toString());
    result = 'Copied';
  } catch {
    result = 'Copy failed';
  }
  if (control !== copyButton || menu.hidden) return;
  control.textContent = result;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { control.textContent = 'Copy'; }, 2000);
}

/** The Comment button: the page's own box in a browser, the app's sheet in the app. */
function commentOnSelection() {
  const s = state.selection;
  if (!IN_APP) { openComposer(s); return; }
  hidePill();
  if (!s) return;
  try { bridge.postMessage({ type: 'selection', docId: DOC_ID, start: s.start, end: s.end }); } catch { notice('The app did not answer. Open the document again.'); }
}

let menu = null;
let copyButton = null;
let copyTimer = 0;
function showPill(s, comment) {
  if (!menu) {
    menu = el('div', { cls: 'selection-menu', attrs: { role: 'group', 'aria-label': 'Selected text' } });
    menu.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the selection
    document.body.appendChild(menu);
  }
  menu.replaceChildren();
  if (comment) menu.appendChild(button('Comment', commentOnSelection, 'pill', { 'aria-label': IN_APP ? 'Comment on the selected text' : 'Comment on the selected text (C)' }));
  if (!IN_APP) {
    copyButton = button('Copy', copySelection, 'copy-selection', { 'aria-live': 'polite' });
    menu.appendChild(copyButton);
  }
  menu.hidden = false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const w = menu.offsetWidth || 96; const h = menu.offsetHeight || 40;
  // Above the selection, clear of the system copy menu (which sits right above it on touch).
  const above = s.rect.top - h - (coarse ? 64 : 10);
  const top = above >= 8 ? above : Math.min(window.innerHeight - h - 8, s.rect.bottom + (coarse ? 40 : 10));
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, s.rect.left + s.rect.width / 2 - w / 2));
  menu.style.top = `${Math.round(top)}px`;
  menu.style.left = `${Math.round(left)}px`;
}
function hidePill() {
  if (menu) { menu.hidden = true; menu.replaceChildren(); }
  copyButton = null;
}

function openComposer(s) {
  const page = state.page;
  if (!s || IN_APP || !mayComment()) return;
  hidePill();
  const quote = state.projection.slice(s.start, s.end);
  const key = M.draftKey(DOC_ID, 'comment', s.start, s.end);
  const draft = loadDraft(key);
  const onVersion = page.version.id;
  openSheet('Comment on the selected passage', (body, close) => {
    const taId = `ta-${randomUuid()}`;
    const ta = el('textarea', { attrs: { id: taId, rows: '4' }, on: { input: () => { draft.text = ta.value; saveDraft(key, draft); } } });
    ta.value = draft.text;
    const err = el('p', { cls: 'error', attrs: { role: 'alert' } });
    const post = button('Post', async () => {
      const text = ta.value;
      const problem = M.bodyProblem(text);
      if (problem) { err.textContent = problem; return; }
      post.disabled = true; err.textContent = '';
      saveDraft(key, draft);
      const r = await writeSigned('comment', { commentId: draft.id, onVersion, start: s.start, end: s.end }, text, draft.salt);
      post.disabled = false;
      if (r.ok) { storageDel(key); close(); window.getSelection()?.removeAllRanges(); await load(null); }
      else err.textContent = M.errorWords(r.status, r.data, errCtx());
    }, 'btn primary');
    body.append(
      el('blockquote', { cls: 'quote', text: quote.length > 400 ? `${quote.slice(0, 400)}…` : quote }),
      el('label', { cls: 'label', text: 'Your comment', attrs: { for: taId } }),
      ta, err,
      el('div', { cls: 'row-buttons' }, [post, button('Cancel', () => close(), 'btn')]),
    );
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) post.click(); });
    return ta;
  });
}

// ── sheets (dialogs) ───────────────────────────────────────────────────────────────────────────

function openSheet(label, build) {
  closeSheet(false);
  const returnTo = document.activeElement;
  const backdrop = el('div', { cls: 'sheet-backdrop' });
  const sheet = el('div', { cls: 'sheet', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': label } });
  const body = el('div', { cls: 'sheet-body' });
  const close = () => closeSheet(true);
  sheet.append(el('div', { cls: 'sheet-head' }, [el('h2', { text: label }), button('Close', close, 'btn small', { 'aria-label': 'Close' })]), body);
  backdrop.addEventListener('click', close);
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const f = Array.from(sheet.querySelectorAll('button, textarea, select, a[href], [tabindex]:not([tabindex="-1"])')).filter((n) => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  state.sheet = { backdrop, sheet, returnTo };
  document.body.append(backdrop, sheet);
  const first = build(body, close);
  (first || sheet.querySelector('textarea, button') || sheet).focus();
}

function closeSheet(restoreFocus) {
  const s = state.sheet;
  if (!s) return;
  state.sheet = null;
  s.backdrop.remove(); s.sheet.remove();
  if (restoreFocus && s.returnTo && typeof s.returnTo.focus === 'function' && document.contains(s.returnTo)) s.returnTo.focus();
}

// ── global handlers ────────────────────────────────────────────────────────────────────────────

let installed = false;
function installGlobalHandlers() {
  if (installed) return;
  installed = true;
  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    const typing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.isContentEditable);
    if (e.key === 'Escape') { if (state.sheet) closeSheet(true); else hidePill(); return; }
    if (!typing && !state.sheet && (e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const s = currentSelection();
      if (s && !IN_APP && mayComment()) { e.preventDefault(); openComposer(s); }
    }
  });
  main.addEventListener('click', (e) => {
    const mark = e.target && e.target.closest ? e.target.closest('mark.hl') : null;
    if (!mark) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return; // selecting, not tapping
    const keys = (mark.getAttribute('data-keys') || '').split(' ').filter(Boolean);
    if (keys.length) focusThread(keys[0]);
  });
  // Escape leaves full screen without asking the page, so the words follow the browser's own event.
  document.addEventListener('fullscreenchange', () => {
    const b = document.getElementById('doc-full-screen');
    if (b) b.textContent = fullScreenWords();
    const n = document.getElementById('doc-notice');
    if (n && n.textContent === FULL_SCREEN_REFUSED) n.hidden = true; // it worked after all
  });
  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(positionThreads, 150); });
  if (IN_APP) {
    window.addEventListener('instar-docs', (e) => {
      const ev = M.parseAppEvent(e.detail);
      if (!ev) return;
      if (ev.type === 'write-result') {
        const done = state.pendingBridge.get(ev.id);
        if (done) { state.pendingBridge.delete(ev.id); done({ ok: ev.status >= 200 && ev.status < 300, status: ev.status, data: ev.body }); }
      } else if (ev.type === 'refresh') {
        load(state.versionId);
      } else if (ev.type === 'focus-comment') {
        if (state.page) focusThread(ev.commentKey); else state.focusKey = ev.commentKey;
      } else if (ev.type === 'hello') {
        state.appOps = ev.ops;
        if (state.page) render();
      }
    });
  }
}

boot();
