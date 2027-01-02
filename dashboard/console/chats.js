import { chatRequestLinks, chatRequestsComplete, setInboxMode } from './needs-strip.js';
import { machineNames } from './home-model.js';
// Conversations (docs/specs/dashboard-conversations-browser-device.md §4.8): the iPhone app's chats
// in the dashboard — app conversations, Telegram topics and Slack conversations, newest first; the
// open conversation as chat bubbles; send text, photos and files; new, rename, delete.
//
// Every request to a conversation route is signed by this browser's own device key
// (browser-device.js); the Bearer token is used only for the setup and status routes.
//
// SAFETY: every server and third-party value reaches the DOM through textContent (ui.js el).
// No signed write (send, create, rename, delete, setup, forget) ever starts from a URL or hash
// parameter: each needs an action in the page. Only the media types in chats-model.js VIEWABLE_TYPES
// become a viewable blob:; everything else is a download.

import { exactId, reactionState, forwardDestinations, replyPreview } from './chat-message-actions.js';
import { el, setKids, sheet, closeSheet, askPin, cardProofHeaders, forgetOperatorSession, operatorSession } from './ui.js';
import { pictureSheet } from './chat-pictures.js';
import { frontCouldNotReach } from './net-state.js';
import { savedChats, savedPage, savedThread, savedWords, savedPosition, restorePosition } from './saved-chats.js';
import { sendPageAct } from './owner-send.js';
import { conversationSession } from './conversation-session.js';
import { ChatSearch } from './chat-search.js';
import { isLinkedToken } from './linked-dashboard.js';
import { takePromiseQuestion } from './promises.js';
import { beginConsoleOutbox, getConsoleOutbox, tryLiveStop, isOutboxStorageFailure, captureSignInFence, signInFenceMatches } from './outbox-runner.js';
import {
  fromB64url, sameDeviceIdentity, createBrowserDevice, consolePathAllowed, secureContextOk, newRequestId, sha256Hex, appMessageIdFor, DELETED_REASON, refusalWords, readRecord, readAllRecords, deleteRecord,
} from './browser-device.js';
import {
  UNNAMED_TELEGRAM_CONVERSATION, parseConversationRef, refString, refFromQuery, damagedConversationLink, messageFromQuery, hashFor, listRows, listMeta, mergeListPages, validTitle,
  bubbles, bubbleOf, mergeBubbles, applyEvents, deliveryLabel, mediaRefFor, declaredKindFor, checkFiles, humanSize,
  UNFINISHED_KEY, pollUnion, createScheduler, ANNOUNCE_EVERY_MS, readMarkFor, firstUnreadId, telegramReadOnlyNote,
  setupRefusal, approvalWords, privateChatWords, blobTypeFor, attachmentView, readAttachmentBrowsePage, listPinned, orderWithTree,
  pinsFrom, pinBarText, nextPinIndex, pinIdOf, pinsPathOf, pinOutcomeWords,
  listPinnedRows, listMutedRefs, listPinRefOf, splitPinned, listPinOutcomeWords, messageTime, messagePieces,
  LIST_VIEW_KEY, listViewFrom, inboxActivity, inboxSections, projectChatTree, projectRequest, HIERARCHY_MAX_PAGES, hierarchyIndex, groupRows, groupCountWords,
  effortMembers, trackedProjects, projectHref, projectsForGroups, groupSections, projectListRow, projectBranches, rebuildQuickPage,
  nestedMembers, groupExpanded, delegatedWorkers, agentWorkRows,
} from './chats-model.js';

/**
 * A message's text with its inline markdown shown as styling (bold, italic, code, strike, web links).
 * Built from text nodes and elements only: message text is untrusted, so it never goes through HTML.
 */
export function messageTextNode(text) {
  return el('div', { class: 'chat-text' }, messagePieces(text).map((p) => {
    let n = p.code ? el('code', { class: 'chat-code', text: p.text }) : document.createTextNode(p.text);
    if (p.strike) n = el('s', {}, n);
    if (p.italic) n = el('em', {}, n);
    if (p.bold) n = el('strong', {}, n);
    if (p.url) n = el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, n);
    return n;
  }));
}
import { chiefOfStaffNeedRows, chiefOfStaffCardRows } from './needs-model.js';
import { appStripFor, appPath, appNavigation } from './projects-model.js';
import { detectCredentialShape, CREDENTIAL_QUESTION } from './credential-shape.js';

// Use the same inline labels as the bubble. Fences can span many lines, including an unfinished block.
function spokenMessage(text) {
  const lines = [];
  let fence = '';
  for (const line of text.split(/\r?\n/)) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = '';
    } else if (marker) {
      if (!line.trim().slice(marker.length).endsWith(marker)) fence = marker;
    } else lines.push(line);
  }
  return messagePieces(lines.join('\n')).map(piece => piece.text).join('')
    .replace(/https?:\/\/\S+/gi, '').trim();
}

function localReader(v, repaint) {
  const speech = window.speechSynthesis;
  if (!speech?.getVoices || !window.SpeechSynthesisUtterance || !speech.speak || !speech.cancel) return null;
  function local() {
    try {
      const voices = speech.getVoices().filter(voice => voice.localService === true);
      const language = navigator.language.split('-')[0];
      return voices.find(voice => voice.default) || voices.find(voice => voice.lang?.split(/[-_]/)[0] === language) || voices[0];
    }
    catch { return null; } // @silent-fallback-ok: without a verified local voice the control stays absent.
  }
  let closed = false;
  let voice = local();
  let active = null;
  function finish(item) {
    if (item !== active) return;
    active = null;
    item.button.remove();
  }
  function stop() {
    if (!active) return;
    finish(active);
    speech.cancel();
  }
  function refresh() {
    const next = local();
    if (active && next !== voice) stop();
    const changed = Boolean(voice) !== Boolean(next);
    voice = next;
    if (changed) repaint();
  }
  speech.addEventListener?.('voiceschanged', refresh);
  window.addEventListener('pagehide', stop);
  return {
    get available() { return Boolean(voice); },
    canRead({ text }) { return Boolean(voice && text && spokenMessage(text)); },
    stopButton(id) { return active?.id === id ? active.button : null; },
    read({ id, text }) {
      if (closed || !v.live) return;
      refresh();
      const footer = v.nodes.get(id)?.querySelector('.chat-meta');
      if (!voice || !footer?.isConnected || !v.list.some(b => b.id === id && b.text === text)) return;
      const words = spokenMessage(text);
      if (!words) return;
      stop();
      const utterance = new window.SpeechSynthesisUtterance(words);
      utterance.voice = voice;
      if (utterance.voice?.localService !== true) return;
      const button = el('button', { class: 'btn-quiet chat-read-stop', type: 'button', text: 'Stop reading' });
      button.addEventListener('click', stop);
      const item = { id, utterance, button };
      active = item;
      footer.append(button);
      utterance.onend = utterance.onerror = () => finish(item);
      try { speech.speak(utterance); }
      catch (error) { finish(item); console.warn('The browser could not start reading.', error.name); }
    },
    removed(id) { if (active?.id === id) stop(); },
    dispose() {
      closed = true;
      speech.removeEventListener?.('voiceschanged', refresh);
      window.removeEventListener('pagehide', stop);
      stop();
      voice = null;
    },
  };
}

const TOKEN_KEY = 'instar_token';
const POLL_LOCK = 'instar-chat-poll';
const CHANNEL = 'instar-chat';
const LIST_PAGE_SIZE = 50;
const LIST_WINDOW_LIMIT = 200;
const FOLLOWER_LIST_REFRESH_MS = 60000;
const OWN_KEY = 'instar_chat_own:';
const OFF_TEXT = 'Conversations in the dashboard are switched off on this agent.';
// The hierarchy is read again at most this often (the list itself refreshes every 30 s).
const HIERARCHY_TTL_MS = 60000;

const PROJECTS_OPEN_KEY = 'instar_chat_projects_open';
const GROUPS_OPEN_KEY = 'instar_chat_groups_open';

const completeHistory = data => Array.isArray(data?.messages) && !data.partial
  && !data.failed?.length && !data.pool?.failed?.length;
/** How soon to ask again while a computer is still answering (0 = nobody is late). The server stops asking for it after about ten seconds. */
const lateIn = r => (r.ok && Number(r.data?.pool?.readAgainMs)) || 0;
const LATE_READS = 10;
const bearer = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const now = () => Date.now();

// Project apps (docs/specs/project-apps.md §3.5): the projects read behind the conversation's app
// strip, kept for 30 s and shared by every conversation opened meanwhile. A failed read is no strip.
const PROJECTS_TTL_MS = 30000;
let projectsCache = null; // { at, data } | { at, pending: Promise }
function projectsForStrip() {
  const fence = captureSignInFence();
  if (projectsCache && signInFenceMatches(projectsCache.fence) && now() - projectsCache.at < PROJECTS_TTL_MS) return projectsCache.pending || Promise.resolve(projectsCache.data);
  const pending = fetch('/work/projects', { headers: { 'X-Instar-Inbox': '1', Authorization: `Bearer ${bearer()}`, ...cardProofHeaders() }, cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((data) => {
      if (projectsCache?.pending !== pending || !signInFenceMatches(fence)) return null;
      projectsCache = data ? { at: now(), data, fence } : null;
      return data;
    });
  projectsCache = { at: now(), pending, fence };
  return pending;
}

/** The page. Self-refreshing: the console's 30 s cycle never re-runs it (§4.8 Lifecycle). */
export function renderChats(main, ctx = {}) {
  const page = new ChatsPage(main, ctx);
  if (ctx.selfRefreshing) ctx.selfRefreshing();
  if (ctx.onQuery) ctx.onQuery((q) => page.onQuery(q));
  if (ctx.onReconnect) ctx.onReconnect(() => page.reconnectPage());
  if (ctx.onDispose) ctx.onDispose(() => page.dispose());
  page.start();
  return page;
}

class ChatsPage {
  constructor(main, ctx) {
    this.main = main;
    this.ctx = ctx;
    this.live = true;
    this.timers = new Set();
    this.aborts = new Set();
    this.blobUrls = new Set();
    this.device = createBrowserDevice({ bearer });
    this.status = null;
    this.authFence = captureSignInFence();
    this.outbox = null;
    this.outboxStart = null;
    this.pendingSnapshot = null;
    this.promiseQuestion = takePromiseQuestion();
    this.promiseDestination = location.hash;
    this.rows = [];
    this.messageAttempts = new Map();
    this.meta = { nextCursor: null, failed: [] };
    this.peerNames = {};
    this.peerNamesAt = -Infinity;
    this.listRequest = null;
    this.listHasLoaded = false;
    this.listError = null;
    this.listRevision = 0;
    this.listDepth = LIST_PAGE_SIZE;
    this.followerListRefreshAt = -Infinity;
    this.listFeatureOff = false;
    this.view = null;           // the open conversation
    this.tabId = (globalThis.crypto && globalThis.crypto.randomUUID) ? globalThis.crypto.randomUUID() : String(Math.random());
    this.focusedAt = document.hasFocus && document.hasFocus() ? now() : 0;
    this.announcements = new Map();
    this.cursors = new Map();   // ref → events cursor (shared by broadcast so a new leader carries on)
    this.quickPages = new Map(); // ref → complete quick-page rows and their server-issued hashes
    this.leader = false;
    this.union = [];
    this.scheduler = createScheduler();
    this.retries401 = 0;
    // The list grouped by the conversation hierarchy: null until (and unless) the hierarchy read answers.
    this.hierarchy = null;
    this.hierarchyAt = 0;
    this.hierarchyLoading = false;
    this.groupProjects = new Map(); // effort key → the tracked project it is (Chief of Staff projects); empty → plain groups
    this.groupMemberCounts = new Map(); // complete hierarchy membership, including rows beyond the loaded page
    this.listView = (() => { try { return listViewFrom(localStorage.getItem(LIST_VIEW_KEY)); } catch { return 'grouped'; } })();
    this.groupChoices = new Map();
    try {
      const entries = JSON.parse(localStorage.getItem('instar_chat_group_folds') || '[]');
      if (Array.isArray(entries)) for (const pair of entries) {
        if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'boolean') this.groupChoices.set(pair[0], pair[1]);
      }
    } catch { /* blocked or unreadable: use the default view */ }
    this.inboxOpen = new Set();
    this.agentWorkOpen = false;
    this.inboxProjects = null;
    this.activitySample = null;
    this.projectsOpen = (() => {
      try {
        const raw = localStorage.getItem(PROJECTS_OPEN_KEY);
        return raw == null || raw === 'true' ? true : raw === 'false' ? false : true;
      } catch { return true; }
    })();
    this.groupsOpen = (() => {
      try {
        const raw = localStorage.getItem(GROUPS_OPEN_KEY);
        return raw == null || raw === 'true' ? true : raw === 'false' ? false : true;
      } catch { return true; }
    })();
  }

  // ── lifecycle ──
  later(fn, ms) {
    const t = setTimeout(() => { this.timers.delete(t); if (this.live) fn(); }, ms);
    this.timers.add(t);
    return t;
  }
  abortable() {
    const c = new AbortController();
    this.aborts.add(c);
    return c;
  }
  dispose() {
    this.view?.reader?.dispose();
    this.saved?.dispose();
    this.stopChatLinks?.();
    this.requestHost?.querySelectorAll('.chat-request-path').forEach(n => n.remove());
    this.live = false;
    if (this.view) this.showWorking(this.view);
    if (this.view?.attachmentSheet) closeSheet();
    this.outboxUnsubscribe?.();
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    for (const c of this.aborts) { try { c.abort(); } catch { /* already done */ } }
    this.aborts.clear();
    if (this.announceTimer) clearInterval(this.announceTimer);
    this.releaseLeadership();
    if (this.channel) { try { this.post({ type: 'withdraw', tab: this.tabId }); this.channel.close(); } catch { /* closed */ } this.channel = null; }
    if (this.onVisibility) document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.onFocus) window.removeEventListener('focus', this.onFocus);
    this.revokeBlobs();
    if (this.observer) { try { this.observer.disconnect(); } catch { /* gone */ } }
  }
  revokeBlobs() {
    for (const u of this.blobUrls) { try { URL.revokeObjectURL(u); } catch { /* gone */ } }
    this.blobUrls.clear();
    if (this.view) this.view.media = new Map();
  }

  // ── start: the status route decides what to show ──
  start() {
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.startImpl().finally(() => { this.startPromise = null; });
    return this.startPromise;
  }
  async startImpl() {
    if (!consolePathAllowed(location.pathname)) { this.paintNote('Conversations open only in the dashboard itself.'); return; }
    if (!secureContextOk()) {
      this.paintNote('Conversations need a secure address. Open the dashboard at its secure address (https), or on this computer at localhost.');
      return;
    }
    this.saved?.dispose();
    this.saved = savedChats(lock => this.hideSaved(lock));
    this.startOutcome = 'checking';
    if (!this.savedPageVisible) this.paintLoading();
    void this.showSavedPage(this.ctxQuery());
    void this.loadChiefOfStaffNeeds().then(() => { if (this.live) this.refreshNeedCard(); });
    const st = await this.device.status(null);
    if (!this.live) return;
    if (st.off) { this.saved.end(true); this.startOutcome = 'definite'; this.paintNote(OFF_TEXT); return; }
    if (!st.ok) {
      const network = st.networkError === true || st.error === 'unreachable' || frontCouldNotReach(Number(st.error?.split('-')[1]));
      this.startOutcome = network ? 'network' : 'definite';
      if (network) {
        void this.showSavedPage(this.ctxQuery());
        if (this.savedPageVisible) return;
      } else this.saved.end(['status-401', 'status-403', 'status-410'].includes(st.error));
      this.paintRetry(network ? 'Couldn\'t reach the agent to check this browser.' : 'The agent could not approve this browser status. Retry after checking your sign-in.', () => this.start()); return;
    }
    this.startOutcome = 'definite';
    this.status = st.data;
    let rec = null;
    try { rec = await this.device.load(st.data.machineId); } catch { rec = null; }
    if (!this.live) return;
    if (!rec || rec.status !== 'active' || !this.saved.matches(rec)) this.saved.end();
    if (!rec || rec.status === 'enrolling' || !rec.deviceId) {
      // No key for the machine answering this address: maybe this browser was set up on another
      // machine and the address moved (§4.6 elsewhere). Ask about that key; never delete it on a guess.
      const others = (await readAllRecords().catch(() => [])).filter((x) => x && x.machineId !== st.data.machineId && x.deviceId && x.keyHash);
      const prior = others.find((x) => x.status === 'active') || others[0] || null;
      if (prior && this.live) {
        const ps = await this.device.status(prior.keyHash);
        if (!this.live) return;
        const state = ps.ok && ps.data.key ? ps.data.key.state : 'unknown';
        if (state === 'revoked') {
          try {
            const removed = await deleteRecord(prior.machineId, prior);
            if (!removed) { this.paintRetry('This browser identity changed while it was being checked. Retry to check its current state.', () => this.start()); return; }
          } catch {
            this.paintRetry('This browser was removed, but clearing its saved messages did not finish. Retry cleanup.', () => this.start()); return;
          }
        }
        else {
          const where = state === 'elsewhere' && ps.data.key.nickname ? ps.data.key.nickname : 'another machine';
          this.paintSetup(`This browser was set up on ${where}; this address is now served by ${st.data.nickname || 'this machine'}.`, { replace: prior.status === 'active' && prior.keyPair ? { record: prior } : null });
          return;
        }
      }
      this.paintSetup();
      return;
    }
    if (rec.status === 'pending') { this.paintPending({ fingerprint: rec.fingerprint, approval: rec.approval, expiresAt: rec.expiresAt }); return; }
    if (new URLSearchParams(this.ctxQuery()).get('alert') === '1') {
      // A dashboard token alone does not establish that the alert's device still has access.
      const checked = await this.device.status(rec.keyHash);
      if (!this.live) return;
      const key = checked.ok && checked.data.key;
      if (key?.state !== 'active' || key.deviceId !== rec.deviceId || checked.data.machineId !== rec.machineId) {
        this.saved.end(key?.state === 'revoked');
        this.paintNote('This browser could not confirm access to Chats. Open Chats again to check this browser.');
        return;
      }
    }
    this.openApp();
  }

  hideSaved(lock) {
    if (!this.live) return;
    if (lock && this.pageEl) {
      this.teardownApp();
      this.rows = [];
      this.quickPages.clear();
      this.paintRetry('Check your sign-in to open conversations.', () => this.start());
    }
    if (this.savedPageVisible) {
      this.savedPageVisible = false;
      this.paintRetry('Check your sign-in to open conversations.', () => this.start());
    }
    if (this.view?.snapshot) {
      this.dropSnapshot(this.view);
      this.view.historyError = 'Check your sign-in to open conversations.';
      this.paintHistoryState(this.view);
    }
    this.savedList?.remove();
    this.savedList = null;
  }

  // This path may finish while the very first status request is still outstanding.
  // Do not mount a signer, composer, polling leader, or read observer in this view.
  async showSavedPage(query) {
    if (new URLSearchParams(this.ctxQuery()).get('alert') === '1') return;
    const saved = this.saved;
    const ref = refFromQuery(query);
    const visit = this.savedVisit = {};
    const valid = () => this.live && this.saved === saved && this.savedVisit === visit
      && !this.pageEl && saved.current() && this.startOutcome !== 'definite';
    try {
      const snapshot = ref ? await saved.read(null, refString(ref)) : null;
      if (ref && (!valid() || snapshot === undefined)) return;
      const titles = await saved.list();
      if (!valid() || (!titles.length && !snapshot)) return;
      const retry = () => this.start();
      this.savedPageVisible = true;
      savedPage(this.main, titles, ref, snapshot, this.startOutcome === 'network', retry, saved);
    } catch { /* The ordinary status and retry path stays available. */ }
  }

  async showSavedList(owner) {
    if (new URLSearchParams(this.ctxQuery()).get('alert') === '1') return;
    const saved = this.saved;
    const titles = await saved.list().catch(() => []);
    if (!this.live || !saved.current() || this.listEl !== owner || this.listHasLoaded || !titles.length) return;
    this.savedList?.remove();
    this.savedList = el('section', { class: 'saved-list' }, el('h2', { class: 'card-title', text: 'Chats saved in this browser' }),
      titles.map(t => el('a', { class: 'chat-row', text: t.title, href: hashFor(parseConversationRef(t.ref)) })));
    owner.before(this.savedList);
  }

  async showSnapshot(v) {
    if (new URLSearchParams(this.ctxQuery()).get('alert') === '1') return;
    const saved = this.saved;
    const value = await saved.read(this.device.record, refString(v.ref)).catch(() => null);
    if (!value || !this.live || !v.live || this.view !== v || !saved.current() || v.historyMissing || v.historyReady || v.list.length) return;
    const nodes = savedThread(value, !!v.historyError, () => this.loadFirst(v), saved);
    v.snapshot = { ...nodes, at: value.at, title: value.title };
    v.msgs.before(nodes.line, nodes.button);
    v.msgs.append(...nodes.messages);
    this.paintHistoryState(v);
    restorePosition(v.msgs, v.savedAnchor, nodes.messages.find(n => n.dataset.savedId === v.savedAnchor?.id));
    v.savedAnchor = null;
  }

  dropSnapshot(v) {
    const snapshot = v.snapshot;
    if (!snapshot) {
      const anchor = v.savedAnchor;
      v.savedAnchor = null;
      return anchor;
    }
    const anchor = savedPosition(v.msgs);
    this.saved?.releasePictures();
    snapshot.line.remove();
    snapshot.button.remove();
    for (const node of snapshot.messages) node.remove();
    v.snapshot = null;
    return anchor;
  }

  // ── Chief of Staff (chief-of-staff-topic.md §1.4/§5): what its projects need from the owner leads this page,
  // in place, with the same destination as the matching request. See needs-model.js.
  async loadChiefOfStaffNeeds() {
    this.cosNeeds = []; this.checkInHours = null;
    try {
      const r = this.ctx && this.ctx.get ? await this.ctx.get('/chief-of-staff') : await this.call('GET', '/chief-of-staff');
      const rows = chiefOfStaffNeedRows(r, now());
      this.cosNeeds = Array.isArray(rows) ? rows : [];
      this.checkInHours = r && r.ok && r.data && r.data.checkInHours > 0 ? Number(r.data.checkInHours) : null;
      this.cosName = r && r.ok && r.data && typeof r.data.displayName === 'string' ? r.data.displayName : 'Chief of Staff';
    } catch { this.cosNeeds = []; }
  }
  /** The slot the card renders into — one element for the page's life, so a late answer lands in place without a repaint. */
  needCard() {
    if (!this.needSlot) this.needSlot = el('div', { class: 'cos-need-slot' });
    this.refreshNeedCard();
    return this.needSlot;
  }
  refreshNeedCard() {
    if (!this.needSlot) return;
    // The Needs-you list above this page already shows each project's wait; then only the check-in stays here.
    const stripShown = typeof document !== 'undefined' && !!document.querySelector('#needsStrip:not([hidden])');
    const rows = chiefOfStaffCardRows(this.cosNeeds, { stripShown });
    if (!rows.length) { setKids(this.needSlot); return; }
    const wantsCheckIn = new URLSearchParams(this.ctxQuery()).get('checkIn') === '1';
    const lease = rows.find(r => r.key === 'need:cos:paused' || r.key === 'need:cos:expiring');
    const lead = (wantsCheckIn && lease) || rows[0];
    const more = rows.length - 1;
    const href = lead.action.href;
    const open = href === '#/work/chats?checkIn=1' ? null : el('a', {
      class: 'btn-primary', href, text: lead === lease ? `Open ${this.cosName || 'Chief of Staff'}`
        : href.startsWith('#/work/board?') ? 'Open project' : 'Open project conversation',
    });
    const checkIn = el('button', { class: open ? 'btn-quiet' : 'btn-primary', type: 'button', text: 'Check in' });
    checkIn.addEventListener('click', () => this.checkInWithChiefOfStaff(checkIn));
    setKids(this.needSlot, el('div', { class: 'need-card', 'data-operator-need': 'chief-of-staff' },
      el('p', { class: 'need-title', text: lead.main }),
      lead.sub ? el('p', { class: 'card-line', text: lead.sub }) : null,
      more > 0 ? el('p', { class: 'card-line chat-muted', text: `+${more} more ${more === 1 ? 'needs' : 'need'} you` }) : null,
      el('div', { class: 'chat-list-actions' }, open, checkIn)));
    if (wantsCheckIn && lease && checkIn.isConnected) checkIn.focus();
  }
  /** §4: the dashboard check-in. Only a tap on a button that says for how long the work then goes on, never by itself. */
  checkInWithChiefOfStaff(button) {
    const name = this.cosName || 'Chief of Staff';
    const h = this.checkInHours, days = h ? Math.round(h / 24) : 0;
    const long = !h ? 'the next few days' : days >= 2 ? `the next ${days} days` : `the next ${h} hour${h === 1 ? '' : 's'}`;
    const title = `Check in with your ${name}`;
    const explain = `This tells it you are still around. It then keeps restarting and closing work within what it may do today, for ${long}.`;
    const status = el('p', { class: 'action-status', role: 'status' });
    const go = el('button', { class: 'btn-primary btn-inline', type: 'button', text: `I am still around: go on for ${long}` });
    go.addEventListener('click', async () => {
      go.disabled = true; status.textContent = 'Working…';
      const r = await sendPageAct('/chief-of-staff/check-in', {}, { title, explain, stillWanted: () => status.isConnected });
      if (!r) { go.disabled = false; status.textContent = ''; return; }
      status.textContent = r.ok ? `Checked in. It goes on for ${long}.` : r.status === 503 ? 'The Chief of Staff is not switched on here.' : r.reason;
      if (!status.isConnected) sheet({ title }, status); // the PIN sheet took its place
      if (r.ok) { go.remove(); await this.loadChiefOfStaffNeeds(); this.refreshNeedCard(); } else go.disabled = false;
    });
    sheet({ title }, el('p', { class: 'confirm-text', text: explain }), el('div', { class: 'sheet-actions' }, go), status);
    if (button) button.disabled = false;
  }

  // ── simple states ──
  shell(...kids) { setKids(this.main, el('div', { class: 'chats-page chat-state' }, this.needCard(), el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: 'Work · Conversations' }), el('h1', { class: 'page-title', text: 'Conversations' })), ...kids)); }
  paintLoading() { this.shell(el('p', { class: 'card-line', text: 'Checking this browser…' })); }
  paintNote(text) { this.shell(el('p', { class: 'card-line chat-note', text })); }
  paintRetry(text, retry) {
    const b = el('button', { class: 'btn-quiet', type: 'button', text: 'Retry' });
    b.addEventListener('click', () => retry());
    this.shell(el('p', { class: 'card-line chat-note', text }), b);
  }

  // ── setup (§4.2 client side) ──
  defaultName() {
    const nav = globalThis.navigator || {};
    const ua = (nav.userAgent || '');
    const platform = (nav.userAgentData && nav.userAgentData.platform) || (/Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : 'this computer');
    const h = location.hostname;
    const via = h === 'localhost' || h === '127.0.0.1' ? 'localhost' : /\.ts\.net$/i.test(h) ? 'Tailscale' : 'tunnel';
    return `Browser on ${platform} (${via})`.slice(0, 60);
  }

  paintSetup(reason, opts = {}) {
    const name = el('input', { class: 'chat-input', type: 'text', maxlength: '60', value: this.defaultName(), 'aria-label': 'Name for this browser' });
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    const go = el('button', { class: 'btn-primary', type: 'button', text: opts.replace ? 'Set up this browser here' : 'Set up this browser' });
    const path = this.status && this.status.approvalPath;
    const how = path === 'telegram' && this.status && this.status.ownerPhoneApproves
      ? 'You will approve this browser on your iPhone with Face ID (a Telegram message comes too, as a backup).'
      : path === 'telegram'
      ? `You will approve this browser in ${privateChatWords(this.status && this.status.approvalChat)}, or on your phone.`
      : path === 'dashboard' ? 'You will be asked for your dashboard PIN, which approves this browser.' : 'You will be asked for your dashboard PIN, then to approve this browser.';
    go.addEventListener('click', async () => {
      go.disabled = true; err.textContent = '';
      const r = await this.device.setup({
        askSession: () => askPin({ title: 'Your PIN', explain: 'Type your dashboard PIN to set up this browser.', adapter: 'session' }).then((x) => (x && x.session) || null),
        forgetSession: forgetOperatorSession,
        deviceName: (name.value || '').trim() || this.defaultName(),
        replaceFrom: opts.replace || null,
      }).catch(() => ({ ok: false, status: 0, error: 'failed' }));
      if (!this.live) return;
      go.disabled = false;
      if (!r.ok) { if (r.error !== 'cancelled') err.textContent = setupRefusal(r.status, r.data || { error: r.error, detail: r.detail }); return; }
      const a = r.answer || {};
      if (a.status === 'active') { this.openApp(); return; }
      this.paintPending(a);
    });
    this.shell(
      reason ? el('p', { class: 'card-line chat-note', text: reason }) : null,
      el('section', { class: 'card chat-setup' },
        el('h2', { class: 'card-title', text: opts.replace ? 'Set up this browser on this machine' : 'Set up this browser' }),
        el('p', { class: 'card-line', text: isLinkedToken(bearer())
          ? 'You’ve opened the dashboard. Conversations needs one more approval so this browser can read your chats and sign the messages you send.'
          : 'To read and send your conversations here, this browser becomes a device of its own, like a second phone. It makes a private key that cannot be copied out of it, and every message it sends is signed with that key and marked as sent from a browser.' }),
        el('p', { class: 'card-line', text: how }),
        el('label', { class: 'chat-label' }, el('span', { text: 'Name' }), name),
        go, err),
    );
  }

  paintPending(answer) {
    const a = answer || {};
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    const code = el('input', { class: 'chat-input', type: 'text', autocomplete: 'one-time-code', 'aria-label': 'Approval code' });
    const confirm = el('button', { class: 'btn-quiet', type: 'button', text: 'Confirm code' });
    const left = el('p', { class: 'card-line chat-countdown' });
    // A computer the owner opened with the phone: the phone is at hand, the code is only the other way.
    const byPhone = a.approval === 'owner-phone' && isLinkedToken(bearer());
    confirm.addEventListener('click', async () => {
      const v = code.value.trim();
      if (!v) { err.textContent = 'Type the code from your private chat.'; return; }
      confirm.disabled = true;
      const r = await this.device.call('POST', '/mobile/device/confirm', { json: { code: v } });
      confirm.disabled = false;
      if (!this.live) return;
      if (r.ok && r.data && r.data.status === 'active') { await this.device.setStatus('active'); this.openApp(); return; }
      err.textContent = (r.data && (r.data.detail || r.data.error)) ? String(r.data.detail || r.data.error) : 'That code did not work.';
    });
    this.shell(el('section', { class: 'card chat-setup' },
      el('h2', { class: 'card-title', text: 'Waiting for approval' }),
      el('p', { class: 'card-line', text: byPhone
        ? 'Open Instar on your iPhone. Compare the browser keys. If they match, confirm with Face ID. You can leave the code blank.'
        : approvalWords(a.approval, this.status && this.status.approvalChat, a.telegramBackup) }),
      el('p', { class: 'card-line' }, el('span', { text: 'This browser\'s key: ' }), el('strong', { class: 'chat-fingerprint', text: a.fingerprint || (this.device.record && this.device.record.fingerprint) || '' })),
      byPhone ? null : el('p', { class: 'card-line chat-muted', text: 'Approve only if the key shown in the approval message matches this one.' }),
      el('label', { class: 'chat-label' }, el('span', { text: byPhone && a.telegramBackup !== false ? 'Code from Telegram, as a backup' : 'Code' }), code), confirm, left, err));
    const expires = Date.parse(a.expiresAt || (this.device.record && this.device.record.expiresAt) || '');
    const tick = () => {
      if (!this.live || !left.isConnected) return;
      if (Number.isFinite(expires)) {
        const s = Math.max(0, Math.round((expires - this.device.clock.now()) / 1000));
        left.textContent = s > 0 ? `The approval window closes in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.` : 'The approval window has closed.';
      }
      this.later(tick, 1000);
    };
    tick();
    const poll = async () => {
      if (!this.live || !confirm.isConnected) return;
      if (document.visibilityState === 'visible') {
        const r = await this.device.call('GET', '/mobile/device');
        if (!this.live || !confirm.isConnected) return;
        const s = r.ok && r.data ? r.data.status : null;
        if (s === 'active') { await this.device.setStatus('active'); this.openApp(); return; }
        if (s === 'declined' || s === 'expired') {
          await this.device.forget();
          this.paintSetup(s === 'declined' ? DELETED_REASON.declined : DELETED_REASON.expired);
          return;
        }
        if (r.status === 401) { await this.handle401(); return; }
      }
      this.later(poll, 5000);
    };
    this.later(poll, 5000);
  }

  // ── a refused signed call (§4.6) ──
  async handle401(signal) {
    const owner = this.pageEl;
    const current = () => this.live && !signal?.aborted && this.pageEl === owner;
    const d = await this.device.checkAfter401({ signal });
    if (!current() || d.show === 'cancelled') return 'gone';
    if (this.view?.attachmentSheet) closeSheet();
    if (d.deleted) { this.clearUnfinished(); this.teardownApp(); this.paintSetup(DELETED_REASON[d.show] || DELETED_REASON.removed); return 'gone'; }
    if (d.show === 'elsewhere') {
      const old = d.machineId ? await readRecord(d.machineId).catch(() => null) : null;
      if (!current()) return 'gone';
      this.teardownApp();
      const replace = old && old.status === 'active' && old.keyPair ? { record: old } : null;
      const nick = this.status && this.status.nickname ? this.status.nickname : 'this machine';
      this.paintSetup(`This browser was set up on ${d.nickname || 'another machine'}; this address is now served by ${nick}.`, { replace });
      return 'gone';
    }
    if (d.show === 'refused') {
      if (this.retries401 < 5) { this.retries401++; return 'retry'; }
      this.teardownApp();
      this.paintRetry(refusalWords(d.reason, this.device.clock.skewMinutes()), () => { this.retries401 = 0; this.start(); });
      return 'gone';
    }
    if (d.show === 'off') { this.teardownApp(); this.paintNote(OFF_TEXT); return 'gone'; }
    this.teardownApp();
    this.paintRetry('Couldn\'t check this browser right now.', () => { this.retries401 = 0; this.start(); });
    return 'gone';
  }

  /** A signed JSON call with the 401 rule and the 5-retry backoff for a transient refusal. */
  async call(method, path, opts = {}, isCurrent = () => true) {
    for (;;) {
      if (!this.live || method === 'GET' && opts.signal?.aborted) return { ok: false, gone: true };
      if (!isCurrent()) return { ok: false, status: 0, gone: true };
      const r = await this.device.call(method, path, opts);
      if (this.view && r.status === 401) this.showWorking(this.view);
      if (method === 'GET' && opts.signal?.aborted) return { ...r, gone: true };
      if (r.status !== 401) { if (r.ok) this.retries401 = 0; return r; }
      this.saved?.end(true);
      const what = await this.handle401(method === 'GET' ? opts.signal : undefined);
      if (what !== 'retry') return { ...r, gone: true };
      await new Promise((res) => this.later(res, 500 * 2 ** this.retries401));
      if (!this.live) return { ...r, gone: true };
    }
  }

  // ── the app: list + conversation ──
  openApp() {
    if (!this.live) return;
    this.saved?.releasePictures();
    this.savedAnchor = savedPosition(this.main.querySelector('.saved-chats .chat-messages'));
    this.savedPageVisible = false;
    if (!this.saved || this.saved.disposed()) {
      this.saved?.dispose();
      this.saved = savedChats(lock => this.hideSaved(lock));
    }
    const record = this.device.record;
    this.ownIds = loadOwn(record && record.deviceId);
    const skew = this.device.clock.skewMinutes();
    this.listEl = el('div', { class: 'chat-rows', role: 'list', tabindex: '-1' });
    this.moreBtn = el('button', { class: 'btn-quiet chat-more', type: 'button', text: 'Show more', hidden: true });
    this.moreBtn.addEventListener('click', () => this.loadList(true));
    this.listStatusEl = el('p', { class: 'card-line chat-muted chat-list-status', role: 'status', hidden: true });
    this.listRetryEl = el('button', { class: 'btn-quiet chat-list-retry', type: 'button', text: 'Try again', hidden: true });
    this.listRetryEl.addEventListener('click', () => { if (this.listError) void this.loadList(this.listError.more); });
    this.failedEl = el('p', { class: 'card-line chat-muted', hidden: true });
    this.listPinNoteEl = el('p', { class: 'unlock-error chat-list-pin-note', role: 'alert', hidden: true });
    // Inbox shares the existing request strip. Grouped still requires a hierarchy.
    this.viewChips = { inbox: el('button', { class: 'chip', type: 'button', text: 'Inbox' }), grouped: el('button', { class: 'chip', type: 'button', text: 'Grouped' }), all: el('button', { class: 'chip', type: 'button', text: 'All' }) };
    for (const [view, chip] of Object.entries(this.viewChips)) chip.addEventListener('click', () => this.setListView(view));
    this.viewToggleEl = el('div', { class: 'chat-view-toggle', role: 'group', 'aria-label': 'Show conversations', hidden: true }, this.viewChips.inbox, this.viewChips.grouped, this.viewChips.all);
    const choice = (label, options) => el('label', {}, label, el('select', {
      'aria-label': label, onchange: () => this.paintList(),
    }, options.map(([value, text]) => el('option', { value, text }))));
    const sort = choice('Sort', [['recent', 'Newest first'], ['name', 'Name'], ['source', 'Source']]);
    const source = choice('Source', [['', 'All sources'], ['telegram', 'Telegram'], ['slack', 'Slack'], ['app', 'Instar']]);
    this.sortSelect = sort.querySelector('select');
    this.sourceSelect = source.querySelector('select');
    this.listFilters = el('div', { class: 'chat-filter-options', hidden: true }, sort, source);
    this.search = new ChatSearch(this, shortTime);
    this.searchAll = el('button', { class: 'btn-quiet chat-search-all', type: 'button', hidden: true,
      text: 'Search all conversations', onclick: () => {
        location.hash = '#/work/chats';
        this.onQuery('');
        this.search.input.focus();
      } });
    this.stopChatLinks?.();
    this.requestHost = document.getElementById('needsStrip');
    const updateLinks = () => { if (this.live) this.paintList(true); };
    this.requestHost?.addEventListener('chat-requests', updateLinks);
    setInboxMode(this.requestHost, this.listView === 'inbox');
    this.stopChatLinks = () => {
      this.requestHost?.removeEventListener('chat-requests', updateLinks);
      setInboxMode(this.requestHost, false);
    };
    this.pendingEl = el('section', { class: 'chat-pending', 'aria-label': 'Saved messages', hidden: true });
    const newBtn = el('button', { class: 'btn-primary chat-new', type: 'button', text: 'New conversation' });
    this.newBtn = newBtn;
    newBtn.addEventListener('click', () => { if (!this.listFeatureOff) this.newConversation(); });
    const forget = el('button', { class: 'btn-quiet chat-forget', type: 'button', text: 'Forget this browser' });
    forget.addEventListener('click', () => this.forgetBrowser());
    this.viewEl = el('div', { class: 'chat-view' }, el('p', { class: 'chat-pick', text: 'Pick a conversation.' }));
    // A damaged link opens no conversation; without this line the plain list says nothing about it.
    this.linkNoteEl = el('p', { class: 'card-note chat-link-note', role: 'alert', hidden: true, text: 'This conversation link is incomplete or damaged, so no conversation was opened. Look for it in the list, or ask whoever sent the link for a new one.' });
    this.pageEl = el('div', { class: 'chats-page' },
      el('div', { class: 'chat-list' },
        this.linkNoteEl,
        this.needCard(),
        el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: 'Work · Conversations' }), el('h1', { class: 'page-title', text: 'Conversations' })),
        skew ? el('p', { class: 'card-line chat-note', text: `Your computer's clock is ${Math.abs(skew)} minutes off.` }) : null,
        this.searchAll,
        this.search.el,
        this.viewToggleEl, this.listFilters,
        el('div', { class: 'chat-list-actions' }, newBtn),
        this.pendingEl, this.listPinNoteEl, this.listStatusEl, this.listRetryEl, this.failedEl, this.listEl, this.moreBtn, el('div', { class: 'chat-browser-settings' }, replyAlerts(this.device, record, this.ctx.signOut), forget)),
      this.viewEl);
    setKids(this.main, this.pageEl);
    this.startPolling();
    void this.showSavedList(this.listEl);
    this.loadList(false);
    this.onQuery(this.ctxQuery());
    void this.ensureOutbox().catch((error) => { this.outboxError = error; this.paintPendingSends(); });
  }
  teardownApp() {
    this.search?.close(); this.search = null;
    this.firstGrouping = null;
    this.listRequest?.controller?.abort();
    this.releaseLeadership();
    if (this.view) this.closeView();
    this.stopChatLinks?.();
    this.requestHost?.querySelectorAll('.chat-request-path').forEach(n => n.remove());
    this.chiefRow = null;
    this.pageEl = null;
    this.inboxProjects = null;
    this.activitySample = null;
    this.inboxOpen.clear();
    this.settleNotice = null;
    this.rows = [];
    this.listPins = null;
    this.pinnedKey = null;
    this.attention = null;
    this.peerNames = {};
    this.peerNamesAt = -Infinity;
    this.meta = { nextCursor: null, failed: [] };
    this.listDepth = LIST_PAGE_SIZE;
    this.settledQuery = '';
    this.agentWorkQuery = '';
    this.agentWorkOpen = false;
    this.listRequest = null;
    this.listError = null;
    this.listHasLoaded = false;
    this.listFeatureOff = false;
  }
  ctxQuery() { const h = location.hash; const i = h.indexOf('?'); return i < 0 ? '' : h.slice(i + 1); }

  listReadable(data) {
    return Array.isArray(data?.conversations) && listRows(data).length === data.conversations.length
      && (data.nextCursor == null || typeof data.nextCursor === 'string' && data.nextCursor.length > 0);
  }
  listLimit() {
    return this.listDepth > LIST_WINDOW_LIMIT ? LIST_PAGE_SIZE : this.listDepth;
  }
  listPath(more = false, limit = more ? LIST_PAGE_SIZE : this.listLimit()) {
    return `/mobile/conversations?scope=pool&limit=${limit}&waiting=1${more ? `&cursor=${encodeURIComponent(this.meta.nextCursor)}` : ''}`;
  }
  paintListReadState() {
    if (!this.listStatusEl) return;
    const request = this.listRequest;
    const error = this.listError;
    const hasRows = this.rows.length > 0 || (this.listPins?.length || 0) > 0;
    let text = '';
    if (error) text = error.partial ? 'The list could only be checked in part. Your last loaded list is still shown.' : error.off ? OFF_TEXT + (hasRows ? ' The last loaded list is still shown.' : '') : error.unreadable ? 'The conversation list could not be read. Try again.'
      : error.more ? 'More conversations could not be loaded. Try again.'
        : hasRows ? 'The list could not be refreshed. Your conversations are still shown.' : 'Conversations could not be loaded. Try again.';
    else if (request) text = this.listFeatureOff ? 'Checking whether conversations are available…' : request.waiting ? 'Taking longer than usual to load conversations. The agent may be busy.'
      : request.more ? 'Loading more conversations…' : this.listHasLoaded ? 'Refreshing conversations…' : 'Loading conversations…';
    this.listStatusEl.textContent = text;
    this.listStatusEl.hidden = !text;
    this.listRetryEl.hidden = !error && !request?.retry;
    this.listRetryEl.textContent = request?.retry ? 'Trying again…' : 'Try again';
    this.listRetryEl.disabled = Boolean(request);
    this.moreBtn.disabled = Boolean(request) || this.listFeatureOff;
    this.newBtn.disabled = this.listFeatureOff;
    if (error && !hasRows) setKids(this.listEl);
    this.moreBtn.hidden = this.listFeatureOff || !this.meta.nextCursor;
    this.listEl.setAttribute('aria-busy', String(Boolean(request)));
  }
  listDelay(result) {
    const pool = result?.data?.pool;
    if (!result?.ok || result.stale || result.gone || result.data?.listCoverageComplete !== false ||
        !Array.isArray(pool?.waiting) || !pool.waiting.some(w => w?.state === 'answering' && w.machineId) ||
        !Number.isSafeInteger(pool.readAgainMs) || pool.readAgainMs <= 0) return 0;
    return pool.readAgainMs;
  }

  loadList(more, background = false) {
    if (!this.live || !this.listEl?.isConnected) return Promise.resolve({ gone: true });
    if (more && !this.meta.nextCursor) return Promise.resolve({ gone: true });
    const owner = this.listEl;
    const limit = more ? LIST_PAGE_SIZE : this.listLimit();
    const path = this.listPath(more, limit);
    // Initial open, retry and scheduled refresh share one signed read. Different pages wait their turn.
    if (this.listRequest) return this.listRequest.path === path ? this.listRequest.promise
      : this.listRequest.promise.then(() => this.listEl === owner && owner.isConnected ? this.loadList(more, background) : { gone: true });
    const request = { path, more, owner: this.listEl, revision: this.listRevision, waiting: false, retry: Boolean(this.listError), retryFocused: document.activeElement === this.listRetryEl, promise: null };
    this.listRequest = request;
    this.listError = null;
    this.paintListReadState();
    const slow = this.later(() => {
      if (this.listRequest === request && request.owner.isConnected) { request.waiting = true; this.paintListReadState(); }
    }, 10000);
    const controller = this.abortable();
    request.controller = controller;
    let deadline;
    const timeout = new Promise(resolve => {
      deadline = this.later(() => { controller.abort(); resolve({ ok: false, status: 0, timedOut: true }); }, 20000);
    });
    request.promise = (async () => {
      let result;
      try {
        if (!background) this.spent();
        try { result = await Promise.race([this.call('GET', path, { signal: controller.signal }), timeout]); } catch { result = { ok: false, status: 0 }; }
        if (!this.live || result.gone || this.listEl !== request.owner || !request.owner.isConnected) return { ...result, gone: true };
        if (this.listRevision !== request.revision) { result = { ...result, stale: true }; return result; }
        if (result.ok && !this.listReadable(result.data)) result = { ...result, ok: false, status: 0, unreadable: true };
        if (result.ok) {
          result = { ...result, listLimit: limit };
          this.applyList(result.data, more, limit, background);
          // The scheduled path handles its own reply in finish(). Never repeat a cursor page.
          const delay = !background && !more && this.listDelay(result);
          if (delay && document.visibilityState === 'visible') {
            if (!this.leader) this.post({ type: 'repeat-list', delay });
            else if (this.scheduler.repeatList(now(), delay)) this.loop();
          }
        } else if (this.listRevision === request.revision) {
          if ([401, 403, 410].includes(result.status)) this.saved?.end(true);
          this.listError = { more, unreadable: result.unreadable, off: result.status === 503 && result.data?.error === 'native-conversations-off' };
          if (this.listError.off) this.listFeatureOff = true;
          if (this.listError.off || this.meta.workFresh) {
            this.meta.workFresh = false;
            this.paintList(background);
          }
        }
        return result;
      } finally {
        clearTimeout(slow); this.timers.delete(slow);
        clearTimeout(deadline); this.timers.delete(deadline); this.aborts.delete(controller);
        if (this.listRequest === request) {
          this.listRequest = null;
          if (this.live && request.owner.isConnected) {
            const restoreFocus = request.retryFocused && (document.activeElement === this.listRetryEl || document.activeElement === document.body);
            this.paintListReadState();
            if (restoreFocus && result?.ok && !result.stale && !this.listError) (this.listEl.querySelector('.chat-row') || this.listEl).focus();
          }
        }
      }
    })();
    return request.promise;
  }
  applyList(data, more, limit = LIST_PAGE_SIZE, background = false) {
    if (!this.listReadable(data)) { this.listError = { more, unreadable: true }; this.paintListReadState(); return; }
    const meta = listMeta(data);
    meta.workFresh = !more || this.meta.workFresh;
    meta.partial = data.listCoverageComplete === false || meta.waiting.size > 0;
    if ((meta.failed.length || meta.waiting.size) && this.ctx.get && now() - this.peerNamesAt >= 60000) {
      this.peerNamesAt = now();
      const page = this.pageEl;
      this.ctx.get('/pool').then(answer => {
        if (!this.live || this.pageEl !== page || !signInFenceMatches(this.authFence)) return;
        this.peerNames = machineNames(answer);
        this.paintList(background);
      });
    }
    if (limit > LIST_PAGE_SIZE && (data.listCoverageComplete !== true || meta.failed.length || meta.waiting.size)) {
      this.listError = { more, partial: true };
      this.meta = { ...this.meta, failed: meta.failed, partial: true };
      this.paintList(background);
      this.paintListReadState();
      return;
    }
    const alreadyShown = this.savedList || this.listEl.querySelector('a.chat-row');
    this.savedList?.remove(); this.savedList = null;
    this.catchUp = data.catchUp === true; // this server can answer "Catch me up"
    // Avoid offering flat chat links that would change under a tap as projects open.
    const firstGroup = !alreadyShown && !this.listHasLoaded && !more && this.listView === 'grouped';
    if (firstGroup) this.firstGrouping = this.listEl;
    this.listHasLoaded = true; this.listError = null; this.listFeatureOff = false; this.listRevision++;
    const rows = listRows(data).map(row => row.messageActions ? { ...row, actionsReadAt: now() } : row);
    if (!more) { this.chiefRow = listPinned(data); this.pinnedKey = this.chiefRow?.key || null; } // the first page carries the Chief of Staff pin (§1.4); a later page keeps it
    // Conversations this person pinned (conversation-list-pins): the first page carries them; null ⇒ the feature is off here.
    if (!more) { this.listPins = listPinnedRows(data); this.mutedRefs = listMutedRefs(data); this.paintMute(); }
    if (!more) this.attention = data.attention;
    if (more) this.listDepth += LIST_PAGE_SIZE;
    // For depths beyond the server's limit, keep the older rows and their cursor.
    const firstPageOnly = !more && limit < this.listDepth;
    const previousRef = this.search?.conversation();
    this.rows = more ? mergeListPages(this.rows, rows) : firstPageOnly ? mergeListPages(rows, this.rows) : mergeListPages([], rows);
    const open = this.view;
    if (open?.live && previousRef !== this.search?.conversation()) this.search?.invalidate();
    if (open?.live && open.sessionRequest?.holder && open.sessionRequest.holder !== this.slackMachine(open.ref)) {
      this.showWorking(open);
      open.sessionRequest = null;
      open.liveSession.hidden = true;
      setKids(open.liveSession);
    }
    if (this.view?.live) this.captureVisit(this.view, rows.find(r => r.key === refString(this.view.ref)));
    if (firstPageOnly) meta.workFresh = false;
    if (more || firstPageOnly) {
      meta.partial ||= this.meta.partial;
      for (const [id, at] of this.meta.waiting || []) {
        if (!meta.waiting.has(id) || meta.waiting.get(id) === null) meta.waiting.set(id, at);
      }
      meta.failed = [...new Map([...this.meta.failed, ...meta.failed].map(f => [f.machineId, f])).values()];
    }
    this.meta = firstPageOnly ? { ...meta, nextCursor: this.meta.nextCursor } : meta;
    this.paintList(background);
    this.paintListReadState();
    if (this.view?.live) this.paintBubbles(this.view);
    const hierarchy = !more && this.loadHierarchy(false, background);
    const projects = this.loadInboxProjects(background);
    if (firstGroup) {
      const owner = this.listEl;
      const show = () => {
        if (!this.live || this.firstGrouping !== owner || !signInFenceMatches(this.authFence)) return;
        this.firstGrouping = null;
        clearTimeout(deadline); this.timers.delete(deadline);
        this.paintList();
        // Retry can focus the list before the links exist. Respect any later move by the reader.
        if (document.activeElement === owner) owner.querySelector('.chat-row')?.focus();
      };
      // A stalled lookup must not keep an otherwise usable list off screen.
      const deadline = this.later(show, 600);
      void Promise.allSettled([hierarchy, projects]).then(show);
    }
  }

  /**
   * The conversation hierarchy behind the grouped list: every node (view=all), read signed by this
   * browser; with a PIN unlock already in this page, the dashboard route is tried when the signed read
   * is refused. Refused / missing / off (403, 404, 503) → no hierarchy: the list is flat, exactly as
   * before. Any other failure keeps the last answer, so a blip never reshuffles the list.
   */
  async loadHierarchy(force = false, background = false) {
    if (this.hierarchyLoading || (!force && now() - this.hierarchyAt < HIERARCHY_TTL_MS)) return;
    this.hierarchyLoading = true;
    try {
      let r = await this.readHierarchy((path) => this.call('GET', `/mobile${path}`));
      if (!this.live || r.gone) return;
      if (!r.ok && r.status === 403 && cardProofHeaders()) r = await this.readHierarchy((path) => dashboardRead(path));
      if (!this.live) return;
      this.hierarchyAt = now();
      if (!r.ok) this.workers = null;
      // Moving a chat works with the shared groups, and from the projects while those are not ready.
      this.canMove = r.ok ? r.pages[0]?.capabilities?.ownerCorrections === true
        : r.data?.code === 'conversation-graph-pending' && r.data.capabilities?.recordLocal === true;
      if (this.view?.moveLink) this.view.moveLink.hidden = !this.canMove;
      if (r.ok) {
        // Build the complete snapshot first, then publish hierarchy, membership counts, and projects together.
        // A repaint during the project read must never combine a new tree with old counts.
        const nextHierarchy = hierarchyIndex(r.pages);
        const members = nextHierarchy ? effortMembers(r.pages) : null;
        const projects = nextHierarchy ? trackedProjects(await projectsForStrip()) : null;
        if (!this.live) return;
        this.hierarchy = nextHierarchy;
        this.workers = delegatedWorkers(r.pages);
        this.groupMemberCounts = members ? new Map([...members].map(([key, rows]) => [key, rows.length])) : new Map();
        this.groupProjects = projectsForGroups(members, projects);
      } else if ([403, 404, 503].includes(r.status)) { this.hierarchy = null; this.groupProjects = new Map(); this.groupMemberCounts = new Map(); }
      this.paintList(background);
    } finally { this.hierarchyLoading = false; }
  }
  async readHierarchy(get) {
    this.spent();
    const pages = [];
    let cursor = null;
    for (let i = 0; i < HIERARCHY_MAX_PAGES; i++) {
      const r = await get(`/conversation-graph/roots?view=all${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      if (!this.live || r.gone) return { ok: false, gone: true };
      if (!r.ok) return { ok: false, status: r.status, data: r.data };
      pages.push(r.data);
      cursor = r.data && typeof r.data.nextCursor === 'string' && r.data.nextCursor ? r.data.nextCursor : null;
      if (!cursor) break;
    }
    return { ok: true, pages };
  }
  async loadInboxActivity() {
    if (this.listView !== 'inbox' || !this.live || !signInFenceMatches(this.authFence)) return;
    if (this.activitySample && now() - this.activitySample.at < PROJECTS_TTL_MS) return;
    const sample = this.activitySample = { at: now(), result: this.activitySample?.result };
    try {
      const response = await fetch('/sessions?scope=pool', {
        headers: { Authorization: `Bearer ${bearer()}`, ...cardProofHeaders() }, cache: 'no-store', signal: AbortSignal.timeout(15000),
      });
      sample.result = inboxActivity(response.ok ? await response.json() : null);
    } catch {
      sample.result = inboxActivity(null); // The Inbox reports the missing reading.
    }
    if (this.live && this.activitySample === sample && this.listView === 'inbox' && signInFenceMatches(this.authFence)) this.paintList(true);
  }
  async loadInboxProjects(background = false) {
    void this.loadInboxActivity();
    const page = this.pageEl;
    const revision = this.listRevision;
    const projects = await projectsForStrip();
    if (revision !== this.listRevision || !this.live || !page || this.pageEl !== page || !signInFenceMatches(this.authFence)) return;
    if (this.inboxProjects === projects) return;
    this.inboxProjects = projects;
    this.paintList(background);
  }
  async settle(row, item, undo) {
    if (this.settling || !this.live || !signInFenceMatches(this.authFence)) return;
    const here = () => this.live && this.listView === 'inbox' && signInFenceMatches(this.authFence);
    const throughMs = undo ? null : Date.parse(row.lastActivity);
    this.settling = true;
    try {
      const res = await sendPageAct('/work/projects/settle', { ref: item.ref, changedMs: item.changedMs, throughMs }, {
        title: undo ? 'Undo Settle' : 'Settle finished work',
        explain: 'This changes only your Inbox.', isCurrent: here, stillWanted: here,
      });
      if (!res || !here()) return;
      const saved = res.data?.settlement;
      const projects = this.inboxProjects;
      if (!res.ok || saved?.ref !== item.ref || saved.throughMs !== throughMs || !(saved.changedMs > item.changedMs) ||
          !projects?.settlements?.some(v => v.ref === item.ref && v.changedMs === item.changedMs)) {
        this.settleNotice = { text: 'Couldn’t confirm that change. Check the latest result and try again.' };
      } else {
        projectsCache = null;
        this.inboxProjects = { ...projects, settlements: projects.settlements.map(v => v.ref === item.ref ? saved : v) };
        this.settleNotice = undo ? { text: row.title + ' is back in Done.' }
          : { text: row.title + ' is in Settled.', row, saved };
        if (undo) this.inboxOpen.add('done');
      }
      this.paintList();
    } finally { this.settling = false; }
  }
  setListView(view) {
    this.settleNotice = null;
    this.listView = listViewFrom(view);
    void this.loadInboxActivity();
    setInboxMode(this.requestHost, this.listView === 'inbox');
    try { localStorage.setItem(LIST_VIEW_KEY, this.listView); } catch { /* blocked: the choice lasts for this page */ }
    this.paintList();
  }
  toggleGroup(key, expanded) {
    this.groupChoices.set(key, !expanded);
    try { localStorage.setItem('instar_chat_group_folds', JSON.stringify([...this.groupChoices])); }
    catch { /* blocked: remember the choice for this page */ }
    this.paintList();
  }
  toggleSection(section) {
    const key = section === 'projects' ? PROJECTS_OPEN_KEY : GROUPS_OPEN_KEY;
    const next = !(section === 'projects' ? this.projectsOpen : this.groupsOpen);
    if (section === 'projects') this.projectsOpen = next; else this.groupsOpen = next;
    try { localStorage.setItem(key, String(next)); } catch { /* blocked: the choice lasts for this page */ }
    this.paintList();
  }
  paintList(background = false) {
    this.view?.refreshQuestion?.();
    if (!this.listEl) return;
    if (this.firstGrouping === this.listEl && this.listView === 'grouped') {
      setKids(this.listEl, el('p', { class: 'card-line', role: 'status', text: 'Grouping conversations…' }));
      return;
    }
    const active = document.activeElement;
    if (background && this.listView === 'inbox' && !this.listFeatureOff &&
        ((this.listEl.contains(active) && active.matches?.('[data-settled-search]')) ||
          this.requestHost?.querySelector('details[open]'))) return;
    const workSearch = this.listEl.contains(active) && active.matches?.('[data-work-search]') ? active : null;
    const focusedHref = this.listEl.contains(active) && active.matches?.('.chat-row') ? active.getAttribute('href') : null;
    const focusedFold = this.listEl.contains(active) && active.dataset?.projectFold;
    const focusedSection = this.listEl.contains(active) && active.matches?.('.chat-section-toggle') ? active.dataset.section : null;
    const open = this.view ? refString(this.view.ref) : '';
    if (this.view && this.view.titleEl) {
      const row = this.rows.find((r) => r.key === open);
      if (row) {
        this.view.titleEl.textContent = row.title;
        if (row.title !== UNNAMED_TELEGRAM_CONVERSATION) this.view.titleEl = null;
      }
    }
    const inbox = this.listView === 'inbox';
    const hasProjects = Array.isArray(this.inboxProjects?.projects) && this.inboxProjects.projects.some(p => p && typeof p === 'object' && 'chatActivity' in p);
    const ready = Array.isArray(this.inboxProjects?.projects) && typeof this.inboxProjects.complete === 'boolean';
    const grouped = (ready || Boolean(this.hierarchy)) && this.listView === 'grouped';
    this.listFilters.hidden = !ready;
    if (this.viewToggleEl) {
      this.viewToggleEl.hidden = !this.hierarchy && !ready && !hasProjects && !inbox;
      this.viewChips.grouped.textContent = ready ? 'Projects' : 'Grouped';
      this.viewChips.grouped.hidden = !this.hierarchy && !ready;
      this.viewChips.inbox.hidden = !ready && !hasProjects && !inbox;
      for (const [view, chip] of Object.entries(this.viewChips)) chip.setAttribute('aria-pressed', String(view === (inbox ? 'inbox' : grouped ? 'grouped' : 'all')));
    }
    if (!this.rows.length && !this.chiefRow && !(this.listPins?.length) && !(ready && this.inboxProjects.projects.length)) {
      const text = !this.listHasLoaded || this.listFeatureOff ? '' : this.meta.nextCursor ? 'No conversations on this page. More pages are available.'
        : this.meta.failed.length || this.meta.partial ? 'No conversations found on the machines that answered.' : 'No conversations yet. Use New conversation to start one.';
      setKids(this.listEl, text ? el('p', { class: 'card-line chat-muted', text }) : null);
    }
    else {
      const pinsOn = Array.isArray(this.listPins);
      const allRows = this.chiefRow && !this.rows.some(r => r.key === this.pinnedKey) ? [this.chiefRow, ...this.rows] : this.rows;
      const split = splitPinned(allRows, pinsOn ? this.listPins : [], this.attention);
      const pinKeys = new Set(split.pinned.map(r => r.key));
      const tree = ready ? projectChatTree([...split.pinned, ...split.rest], this.inboxProjects, this.hierarchy,
        this.pinnedKey, this.sortSelect.value, this.sourceSelect.value) : null;
      const structured = tree && grouped;
      const { pinned, rest: ordinary } = !tree ? split : structured ? { pinned: [], rest: tree.visible }
        : splitPinned(tree.visible.filter(r => !r.summaryOnly), split.pinned.filter(p => tree.visible.some(r => r.key === p.key)));
      const work = !inbox && tree && this.inboxProjects.complete === true && this.meta.workFresh
        && !this.listError && chatRequestsComplete(this.requestHost)
        ? agentWorkRows(ordinary, tree, pinKeys, this.workers, chatRequestLinks(this.requestHost), open, this.pinnedKey, split.current) : [];
      const workKeys = new Set(work.map(row => row.key));
      const rest = work.length ? ordinary.filter(row => !workKeys.has(row.key)) : ordinary;
      const questions = new Map();
      this.requestHost?.querySelectorAll('.chat-request-path').forEach(n => n.remove());
      if (tree) for (const { chat, target, first } of chatRequestLinks(this.requestHost)) {
        const request = projectRequest(tree, chat, target);
        if (!request) continue;
        if (!questions.has(request.group)) questions.set(request.group, target);
        const anchor = [...this.requestHost.querySelectorAll('a.needs-row-link')].find(a => a.getAttribute('href') === target);
        const text = anchor?.querySelector('.needs-text') || (first && this.requestHost.querySelector('.needs-compact-first'));
        if (text && !text.querySelector('.chat-request-path'))
          text.prepend(el('span', { class: 'chat-request-path', text: request.path }));
      }
      const cue = g => questions.has(g.key) ? el('a', { class: 'chat-question-link', text: 'View question', href: questions.get(g.key) }) : null;
      const chatRow = (r, isPinned, project = null) => {
        const link = el('a', { class: `row chat-row${project ? ' chat-project-chat chat-depth-1' : ''}${r.key === open ? ' open' : ''}${r.key === this.pinnedKey ? ' chat-pinned' : ''} chat-depth-${isPinned ? 0 : Math.min(r.depth || 0, 3)}`, href: hashFor(r.ref), role: 'listitem', ...(this.listFeatureOff ? { 'aria-disabled': 'true', tabindex: '-1' } : {}), onclick: event => { if (this.listFeatureOff) event.preventDefault(); } },
          el('span', { class: 'chat-row-main' },
            el('span', { class: 'chat-row-top' }, el('span', { class: 'chat-row-title', text: r.title }), project ? null : el('span', { class: `chat-kind chat-kind-${r.kind}`, text: r.kindLabel }), project && project.status ? el('span', { class: `chat-project-status tone-${project.status.tone}`, text: project.status.label }) : null),
            el('span', { class: 'chat-row-preview', text: r.preview || ' ' }),
            r.remembered ? el('span', { class: 'chat-muted chat-row-saved',
              text: rememberedLabel(this.peerNames[r.machine], r.rowsAt, r.wasUnread && r.key !== open) }) : null),
          el('span', { class: 'chat-row-side' },
            r.lastActivity ? el('span', { class: 'chat-row-time', text: shortTime(r.lastActivity) }) : null,
            // The conversation on screen is being read (and reported read, which clears the count on the phone too): no badge for it.
            r.unread > 0 && (project || r.foldedBranch || r.key !== open) ? el('span', { class: 'chat-unread', text: String(r.unread), 'aria-label': `${r.unread} unread` }) : null));
        if (!pinsOn || r.summaryOnly || !listPinRefOf(r)) return link;
        const btn = el('button', { class: `btn-quiet chat-list-pin${isPinned ? ' chat-list-unpin' : ''}`, type: 'button', disabled: this.listFeatureOff, text: isPinned ? 'Unpin' : 'Pin', 'aria-label': `${isPinned ? 'Unpin' : 'Pin'} ${r.title}` });
        btn.addEventListener('click', () => this.setListPin(r, !isPinned, btn));
        return el('div', { class: 'chat-row-wrap' }, link, btn);
      };
      const rowEl = (r, isPinned, project = null) => {
        if (r.key !== split.current) return chatRow(r, isPinned, project);
        const current = chatRow({ ...r, kindLabel: 'Current notices' }, isPinned, project);
        if (!split.history.length) return current;
        const unread = split.history.reduce((n, h) => n + (h.key === open ? 0 : h.row?.unread || 0), 0);
        const question = chatRequestLinks(this.requestHost).find(({ chat }) => {
          if (!chat.startsWith('#/work/chats?')) return false;
          const key = refString(refFromQuery(chat.slice(chat.indexOf('?'))));
          return split.history.some(h => h.key === key);
        });
        const details = el('details', { class: 'chat-earlier' },
          el('summary', { class: 'btn-quiet' }, 'Earlier notices',
            unread > 0 ? [' ', el('span', { class: 'chat-unread', text: String(unread), 'aria-label': `${unread} unread` })] : null),
          ...split.history.map(({ row, ref, pinned: pin }, i) => chatRow({
            title: 'Earlier notices ' + (i + 1), kind: 'telegram', kindLabel: 'Telegram',
            ref, key: refString(ref), summaryOnly: true, ...row, depth: 1,
          }, pin)));
        details.open = this.listEl.querySelector('.chat-earlier')?.open ?? split.history.some(h => h.key === open);
        return el('div', {}, current, details,
          question ? el('a', { class: 'chat-question-link', text: 'View question', href: question.target }) : null);
      };
      const kids = [];
      if (inbox) {
        const lead = allRows.find(r => r.key === this.pinnedKey) || pinned.find(r => r.key === this.pinnedKey);
        if (lead) kids.push(rowEl(lead, pinned.some(r => r.key === lead.key)));
      }
      if (!inbox && tree && !grouped && this.pinnedKey) {
        const lead = tree.byKey.get(this.pinnedKey);
        if (lead) kids.push(rowEl(lead, pinKeys.has(lead.key)));
      }
      if (!inbox && pinned.some(r => !tree || r.key !== this.pinnedKey)) {
        kids.push(el('div', { class: 'chat-group-label chat-pinned-group', text: 'Pinned' }));
        for (const r of pinned) if (!tree || r.key !== this.pinnedKey) kids.push(rowEl(r, true));
        if (!grouped) kids.push(el('div', { class: 'chat-group-label', text: 'All conversations' }));
      }
      if (inbox) {
        const sample = this.activitySample?.result;
        const sections = inboxSections([...pinned, ...rest].filter(r => r.key !== this.pinnedKey), this.inboxProjects, this.pinnedKey, tree, sample?.times, questions);
        const known = this.inboxProjects?.complete === true && Array.isArray(this.inboxProjects.projects);
        if (!known) kids.push(el('p', { class: 'card-line chat-muted', text: 'Project updates are incomplete. Loaded chats are in Recent.' }));
        if (known) {
          const note = !sample ? 'Checking activity…' : !sample.unchecked ? 'Activity not checked.'
            : sample.unchecked.length ? 'Activity not checked on ' + sample.unchecked.join(', ') + '.' : '';
          kids.push(el('p', { class: 'card-line chat-muted chat-activity-note', text: 'Working · Last 5 minutes' + (note ? ' · ' + note : '') }));
        }
        const buttons = [];
        const expandedRows = [];
        const choices = new Map();
        sections.done = [];
        sections.settled = [];
        if (known && Array.isArray(this.inboxProjects.settlements)) {
          for (const item of this.inboxProjects.settlements) {
            const key = item.key?.includes(':') ? item.key : 'app:' + item.key;
            if (!item.ref || !item.closedAt || questions.has(key) || choices.has(key)) { choices.set(key, null); continue; }
            choices.set(key, item);
          }
          sections.other = sections.other.filter(row => {
            const item = choices.get(row.key);
            const at = Date.parse(row.lastActivity);
            if (chatRequestLinks(this.requestHost).some(link => link.chat === hashFor(row.ref))) return true;
            if (row.remembered || !item || !Number.isFinite(at) || !(at <= Date.parse(item.closedAt)) || row.unread > 0 || row.summaryOnly) return true;
            (item.throughMs === at ? sections.settled : sections.done).push(row);
            return false;
          });
        }
        const notice = this.settleNotice;
        if (notice) kids.push(el('div', { class: 'card-line sort-row', role: 'status' },
          el('span', { text: notice.text }), notice.saved && el('button', { type: 'button', class: 'btn-quiet', text: 'Undo',
            onclick: () => this.settle(notice.row, notice.saved, true) })));
        for (const [key, name] of [['working', 'Working'], ['waiting', 'Waiting'], ['done', 'Done'], ['settled', 'Settled'], ['other', 'Recent']]) {
          if ((key === 'done' || key === 'settled') && !sections[key].length) continue;
          if (!known && key !== 'other') continue;
          if (key === 'working' && !sample?.unchecked) continue;
          const rows = sections[key];
          if (rows.some(r => r.key === open || hashFor(r.ref) === focusedHref)) this.inboxOpen.add(key);
          const unread = rows.reduce((n, row) => n + (row.unread || 0), 0);
          const expanded = rows.length > 0 && this.inboxOpen.has(key);
          buttons.push(el('button', {
            class: 'chat-section-toggle chat-inbox-toggle', type: 'button', 'data-section': key,
            'aria-expanded': String(expanded), 'aria-disabled': String(!rows.length),
            onclick: () => {
              if (!rows.length) return;
              if (expanded) this.inboxOpen.delete(key); else this.inboxOpen.add(key);
              this.paintList();
            },
          }, el('span', { text: name }), el('span', { text: String(rows.length) }),
          !expanded && unread > 0 ? el('span', { class: 'chat-unread', text: String(unread), 'aria-label': `${unread} unread` }) : null,
          el('span', { 'aria-hidden': 'true', text: expanded ? '⌄' : '›' })));
          if (expanded && rows.length) {
            expandedRows.push(el('div', { class: 'chat-group-label', text: name }));
            const settled = key === 'settled';
            if (key === 'done' || settled) {
              const results = el('div', {});
              const fill = () => {
                const query = settled ? (this.settledQuery || '').trim().toLocaleLowerCase() : '';
                const entries = rows.filter(r => !query || (r.title + ' ' + r.preview).toLocaleLowerCase().includes(query));
                setKids(results, entries.length ? entries.map(r => el('div', { class: 'chat-row-wrap' },
                  rowEl(r, pinKeys.has(r.key)), el('button', { type: 'button', class: 'btn-quiet', text: settled ? 'Undo' : 'Settle',
                    'aria-label': (settled ? 'Undo Settle for ' : 'Settle ') + r.title,
                    onclick: () => this.settle(r, choices.get(r.key), settled) }))) : el('p', { text: 'No matching chats in the loaded results.' }));
              };
              if (settled) expandedRows.push(el('input', { type: 'search', class: 'reason-input search-input', 'data-settled-search': 'true', 'aria-label': 'Search Settled', placeholder: 'Search Settled',
                value: this.settledQuery || '', oninput: e => { this.settledQuery = e.target.value; fill(); } }));
              fill();
              expandedRows.push(results);
            } else for (const r of orderWithTree(rows)) expandedRows.push(rowEl(r, pinKeys.has(r.key)));
          }
        }
        kids.push(el('div', { class: 'chat-inbox-sections' }, buttons), ...expandedRows);
      } else if (grouped) {
        const { lead, groups, ungrouped } = groupRows(rest, tree?.index || this.hierarchy, this.pinnedKey);
        if (tree && this.inboxProjects.complete === false) {
          const unmatched = rest.some(r => r.projectConversationKey && !tree.index.has(r.key));
          kids.push(el('p', { class: 'card-line chat-muted', text: unmatched
            ? 'Some chats could not be matched to a project.' : 'Some projects could not be checked.' }));
        }
        if (lead) kids.push(rowEl(lead, pinKeys.has(lead.key)));
        // Two sections, as on the iPhone: "Projects" (groups linked to a tracked project) and "Groups" (plain groups).
        // A group with no conversations is never shown; an empty section has no header.
        const sections = groupSections(groups, tree?.links || this.groupProjects);
        for (const g of sections.projects) {
          const key = g.project.mainKey;
          const reader = this.inboxProjects?.viewer?.role;
          const summary = tree?.byKey.get(key);
          g.canLinkMain = !!this.hierarchy?.has(key) || (reader === 'owner' && key.startsWith('telegram:'));
          if (!tree) continue;
          g.displayTitle = summary?.summaryOnly && !g.canLinkMain ? g.project.title || 'Project' : g.title;
          g.mainFiltered = !!this.sourceSelect.value && tree.byKey.get(g.project.mainKey)?.kind !== this.sourceSelect.value;
        }
        const singleton = (g) => tree ? g.count === 1 && (this.groupMemberCounts.get(g.key) || 1) === 1 : this.groupMemberCounts.has(g.key) && this.groupMemberCounts.get(g.key) === 1;
        const groupEl = (g) => {
          const expanded = groupExpanded(this.groupChoices, g.key, false, g.rows.some((r) => r.key === open));
          const label = [`Group ${g.displayTitle}`, groupCountWords(g.count), g.unread > 0 ? `${g.unread} unread` : null].filter(Boolean).join(', ');
          const head = el('button', { class: `chat-effort-row${expanded ? ' expanded' : ''}`, type: 'button', 'aria-expanded': String(expanded), 'aria-label': label },
            el('span', { class: 'chat-group-icon', icon: 'folder' }),
            el('span', { class: 'chat-row-main' },
              el('span', { class: 'chat-row-top' }, el('span', { class: 'chat-row-title', text: g.displayTitle })),
              el('span', { class: 'chat-row-preview', text: groupCountWords(g.count) })),
            el('span', { class: 'chat-row-side' }, g.lastActivity ? el('span', { class: 'chat-row-time', text: shortTime(g.lastActivity) }) : null, g.unread > 0 ? el('span', { class: 'chat-unread', text: String(g.unread), 'aria-label': `${g.unread} unread` }) : null),
            el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' }));
          head.addEventListener('click', () => this.toggleGroup(g.key, expanded));
          kids.push(head);
          if (questions.has(g.key)) kids.push(cue(g));
          if (expanded) {
            const renderMember = node => {
              if (node.row) return rowEl(node.row, pinKeys.has(node.row.key));
              const key = JSON.stringify([g.key, node.key]);
              const shown = groupExpanded(this.groupChoices, key, false, !!node.current);
              const button = el('button', { class: 'chat-effort-row chat-nested' + (shown ? ' expanded' : ''), type: 'button', 'aria-expanded': String(shown),
                onclick: () => this.toggleGroup(key, shown) },
                el('span', { class: 'chat-row-main' },
                  el('span', { class: 'chat-row-title', text: node.title }),
                  el('span', { class: 'chat-row-preview', text: groupCountWords(node.count) })),
                node.unread ? el('span', { class: 'chat-unread', text: String(node.unread), 'aria-label': node.unread + ' unread' }) : null,
                el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' }));
              return el('div', { class: 'chat-subgroup' }, button, ...(shown ? node.children.map(renderMember) : []));
            };
            const members = nestedMembers(tree ? orderWithTree(g.rows) : g.rows, this.hierarchy, open).map(renderMember);
            if (tree) kids.push(el('div', { class: 'chat-group-children' }, ...members));
            else kids.push(...members);
          }
        };
        const sectionWarning = (groups) => {
          const warnings = groups.flatMap((g) => g.project?.status?.tone === 'bad' || g.project?.status?.tone === 'attn' ? [g.project.status] : []);
          return warnings.sort((a, b) => (a.tone === 'bad' ? -1 : 1) - (b.tone === 'bad' ? -1 : 1))[0] || null;
        };
        const sectionHead = (section, title, unread, expanded, warning) => {
          const label = [title, !expanded && warning ? warning.label : null, unread > 0 ? `${unread} unread` : null].filter(Boolean).join(', ');
          const head = el('button', { class: `chat-effort-row chat-section-toggle${expanded ? ' expanded' : ''}`, type: 'button', 'data-section': section, 'aria-expanded': expanded ? 'true' : 'false', 'aria-label': label },
            el('span', { class: 'chat-row-main' }, el('span', { class: 'chat-row-title', text: title })),
            !expanded && warning ? el('span', { class: `chat-project-status tone-${warning.tone}`, text: warning.label }) : null,
            !expanded && unread > 0 ? el('span', { class: 'chat-unread', text: String(unread), 'aria-label': `${unread} unread` }) : null,
            el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' }));
          head.addEventListener('click', () => this.toggleSection(section));
          return head;
        };
        // A project may have no conversation yet. Only show projects supplied by this reader's
        // project list, never a guessed destination inferred from a matching title.
        if (tree && !this.sourceSelect.value) {
          const represented = new Set([...tree.links.values()].map(project => project.key));
          for (const item of this.inboxProjects.projects) {
            if (!item?.key || !item.title || item.conversationKey || represented.has(item.key) || item.key === this.pinnedKey) continue;
            represented.add(item.key);
            sections.projects.push({ key: 'project/' + item.key, displayTitle: item.title,
              rows: [], project: { key: item.key, href: projectHref(item.key) } });
          }
        }
        if (sections.projects.length) {
          const visible = this.projectsOpen ? sections.projects : sections.projects.filter(g =>
            questions.has(g.key) || (open && (g.project.mainKey === open || g.rows.some(r => r.key === open))));
          const projectUnread = this.projectsOpen ? 0 : sections.projects.reduce((n, g) => n + projectListRow(g, open).unread, 0);
          kids.push(sectionHead('projects', 'Projects', projectUnread, this.projectsOpen, sectionWarning(sections.projects)));
          const withMain = new Set((this.inboxProjects?.projects || []).filter(p => p?.conversationKey).map(p => p.key || p.conversationKey));
          for (const g of visible) {
            const project = g.project;
            const { main, others, latest, unread, previous } = projectListRow(g, open);
            if (main && !main.summaryOnly) g.displayTitle = main.title;
            const foldKey = JSON.stringify(['project', this.status?.machineId, project.key]);
            const expanded = this.groupChoices.get(foldKey) === true;
            const toggle = () => this.toggleGroup(foldKey, expanded);
            const count = others.length === 1 ? '1 more chat' : others.length + ' more chats';
            const status = project.status;
            const warning = status?.tone === 'bad' || (status?.tone === 'attn' && !questions.has(g.key)) ? status : null;
            const projectRow = el('div', { class: 'chat-project-row' });
            const line = el('div', { class: 'chat-project-line' });
            const parent = main?.parent && tree?.links.has('project/' + main.parent) ? tree.byKey.get(main.parent) : null;
            if (main) {
              // Append extras outside the link. Opening a chat, pinning and unfolding are distinct actions.
              const saved = !expanded && !unread && previous ? previous : latest?.remembered ? latest : null;
              const row = rowEl({ ...main, remembered: false, title: g.displayTitle, preview: latest?.preview || '',
                lastActivity: latest?.lastActivity, unread }, pinKeys.has(main.key), { status: warning });
              const body = row.querySelector('.chat-row-main');
              if (saved) body.append(el('span', { class: 'chat-muted chat-row-saved',
                text: rememberedLabel(this.peerNames[saved.machine], saved.rowsAt, !expanded && !unread && saved.wasUnread && saved.key !== open) }));
              if (parent && parent.key !== main.key) body.prepend(el('span', { class: 'chat-project-parent', text: 'In ' + parent.title }));
              if (others.length) body.append(el('span', { class: 'chat-project-count', text: count }));
              line.append(row);
              if (others.length) line.append(el('button', { class: 'chat-project-toggle', type: 'button',
                'data-project-fold': foldKey, 'aria-expanded': String(expanded),
                'aria-label': (expanded ? 'Hide other chats in ' : 'Show other chats in ') + g.displayTitle, onclick: toggle },
                el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' })));
            } else if (!others.length) {
              line.append(el('a', { class: 'chat-row', href: project.href },
                el('span', { class: 'chat-row-main' },
                  el('span', { class: 'chat-row-title', text: g.displayTitle }),
                  el('span', { class: 'chat-row-preview', text: withMain.has(project.key) ? 'Open project' : 'No main chat yet' }))));
            } else {
              line.append(el('button', { class: 'chat-project-toggle chat-project-missing', type: 'button',
                'data-project-fold': foldKey, 'aria-expanded': String(expanded), onclick: toggle },
                el('span', { class: 'chat-row-main' },
                  el('span', { class: 'chat-row-title', text: g.displayTitle }),
                  el('span', { class: 'chat-row-preview', text: g.mainFiltered ? 'Main chat filtered out' : withMain.has(project.key) ? (expanded ? 'Hide chats' : 'Show chats') : 'No main chat yet' }),
                  el('span', { class: 'chat-project-count', text: count })),
                unread ? el('span', { class: 'chat-unread', text: String(unread), 'aria-label': unread + ' unread' }) : null,
                el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' })));
            }
            projectRow.append(line);
            if (!main && previous && !unread && !expanded) projectRow.append(el('span', { class: 'chat-muted chat-row-saved',
              text: rememberedLabel(this.peerNames[previous.machine], previous.rowsAt, true) }));
            if (questions.has(g.key)) projectRow.append(cue(g));
            kids.push(projectRow);
            if (expanded && others.length) {
              const children = el('div', { class: 'chat-project-children' });
              const pending = projectBranches(others).reverse().map(node => ({ node, depth: 1 }));
              while (pending.length) {
                const { node, depth } = pending.pop();
                const row = node.row;
                const key = JSON.stringify(['branch', this.status?.machineId, project.key, row.key]);
                const shown = this.groupChoices.get(key) === true;
                // Walk only hidden descendants. Each chat contributes to one visible branch.
                const foldedBranch = !shown && node.children.length > 0;
                let count = row.key === open ? 0 : row.unread || 0;
                let saved = row.wasUnread && row.key !== open ? row : null;
                if (foldedBranch) {
                  const hidden = node.children.slice();
                  while (hidden.length) {
                    const child = hidden.pop();
                    if (child.row.key !== open) {
                      count += child.row.unread || 0;
                      if (!saved && child.row.wasUnread) saved = child.row;
                    }
                    for (const next of child.children) hidden.push(next);
                  }
                }
                const hint = !count && saved && saved !== row ? saved : null;
                const link = rowEl({ ...row, depth: 0, foldedBranch, unread: count,
                  remembered: !hint && row.remembered, wasUnread: !count && row.wasUnread }, pinKeys.has(row.key));
                if (hint) link.querySelector('.chat-row-main')?.append(el('span', { class: 'chat-muted chat-row-saved',
                  text: rememberedLabel(this.peerNames[hint.machine], hint.rowsAt, true) }));
                const line = el('div', { class: 'chat-project-line' }, link);
                line.style.paddingInlineStart = Math.min(depth - 1, 3) * 14 + 'px';
                if (node.children.length) {
                  line.append(el('button', { class: 'chat-project-toggle', type: 'button',
                    'data-project-fold': key, 'aria-expanded': String(shown),
                    'aria-label': (shown ? 'Hide chats under ' : 'Show chats under ') + row.title,
                    onclick: () => this.toggleGroup(key, shown) },
                    el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' })));
                  if (shown) for (let i = node.children.length - 1; i >= 0; i--)
                    pending.push({ node: node.children[i], depth: depth + 1 });
                }
                children.append(line);
              }
              kids.push(children);
            }
          }
        }
        if (sections.groups.length) {
          const groupUnread = sections.groups.reduce((n, g) => n + g.unread, 0);
          const groupsExpanded = this.groupsOpen;
          kids.push(sectionHead('groups', 'Groups', groupUnread, groupsExpanded, sectionWarning(sections.groups)));
          const visible = groupsExpanded ? sections.groups : sections.groups.filter(g => g.rows.some(r => r.key === open));
          for (const g of visible) {
            if (singleton(g)) for (const r of g.rows) { const row = rowEl(r, pinKeys.has(r.key)); row.classList.add('chat-singleton-chat'); kids.push(row); }
            else groupEl(g);
          }
        }
        if (ungrouped.length) {
          kids.push(el('div', { class: 'chat-group-label chat-ungrouped-label' },
            el('span', { text: tree ? 'Other chats' : 'Not in a group yet' }),
            el('a', { class: 'chat-review-suggestions', href: '#/work/conversations?view=suggestions', text: 'Review suggestions' })));
          for (const r of ungrouped) kids.push(rowEl(r, pinKeys.has(r.key)));
        }
      } else for (const r of tree ? rest.filter(r => r.key !== this.pinnedKey) : orderWithTree(rest, this.pinnedKey)) kids.push(rowEl(r, false));
      if (tree && this.sourceSelect.value && !tree.visible.some(r => r.key !== this.pinnedKey))
        kids.push(el('p', { class: 'card-line', text: 'No other loaded chats match this source.' }));
      if (work.length) {
        const unread = work.reduce((sum, row) => sum + (row.unread || 0), 0);
        kids.push(el('button', { class: 'chat-effort-row chat-section-toggle' + (this.agentWorkOpen ? ' expanded' : ''),
          type: 'button', 'data-section': 'agent-work', 'aria-expanded': String(this.agentWorkOpen),
          onclick: () => { this.agentWorkOpen = !this.agentWorkOpen; this.agentWorkQuery = ''; this.paintList(); } },
          el('span', { class: 'chat-row-main' }, el('span', { class: 'chat-row-title', text: 'Agent work' }),
            el('span', { class: 'chat-row-preview', text: groupCountWords(work.length) })),
          unread && !this.agentWorkOpen ? el('span', { class: 'chat-unread', text: String(unread), 'aria-label': unread + ' unread' }) : null,
          el('span', { class: 'chat-effort-chev', 'aria-hidden': 'true', text: '›' })));
        if (this.agentWorkOpen) {
          const results = el('div', { class: 'chat-group-children' });
          const fill = () => {
            const query = (this.agentWorkQuery || '').trim().toLocaleLowerCase();
            const matches = work.filter(row => row.title.toLocaleLowerCase().includes(query));
            setKids(results, matches.length ? matches.map(row => rowEl(row, false))
              : el('p', { role: 'status', text: 'No matching chats in the loaded results.' }));
          };
          kids.push(el('input', { type: 'search', class: 'reason-input search-input', 'data-work-search': 'true',
            'aria-label': 'Search loaded agent chats', placeholder: 'Search loaded agent chats',
            value: this.agentWorkQuery || '', oninput: e => { this.agentWorkQuery = e.target.value; fill(); } }), results);
          fill();
        }
      } else {
        this.agentWorkQuery = '';
      }
      setKids(this.listEl, kids);
    }
    this.moreBtn.hidden = this.listFeatureOff || !this.meta.nextCursor;
    const failed = this.meta.failed || [];
    this.failedEl.hidden = !failed.length && !this.meta.partial;
    const names = failed.map(f => this.peerNames[f.machineId]).filter(n => typeof n === 'string');
    const missing = failed.length - names.length;
    if (missing) names.push(missing === 1 ? (names.length ? 'one other machine' : 'one machine') : missing + ' machines');
    this.failedEl.textContent = this.failedEl.hidden ? '' : names.length
      ? `Some chats may be missing. Could not check ${names.join(', ')}.`
      : 'Some chats may be missing. The list could not be checked in full.';
    if (this.meta.waiting?.size) {
      const waiting = this.meta.waiting;
      const id = [...waiting.keys()].find(key => typeof this.peerNames[key] === 'string');
      const count = waiting.size;
      const extra = count === 2 ? ' and one more' : count > 2 ? ' and ' + (count - 1) + ' more' : '';
      const who = id ? this.peerNames[id] + extra
        : count === 1 ? 'one computer' : count + ' computers';
      this.failedEl.textContent = 'Some chats may be missing. No current list from ' + who + '.';
    }
    if (workSearch) {
      const search = this.listEl.querySelector('[data-work-search]');
      search?.focus({ preventScroll: true });
      search?.setSelectionRange(workSearch.selectionStart, workSearch.selectionEnd);
    }
    if (focusedFold) {
      const arrow = [...this.listEl.querySelectorAll('[data-project-fold]')].find(n => n.dataset.projectFold === focusedFold);
      if (arrow) { arrow.focus({ preventScroll: true }); return; }
    }
    if (focusedSection) {
      const section = this.listEl.querySelector(`.chat-section-toggle[data-section=\"${focusedSection}\"]`);
      if (section) { section.focus({ preventScroll: true }); return; }
    }
    if (focusedHref) {
      const target = [...this.listEl.querySelectorAll('.chat-row')].find(row => row.getAttribute('href') === focusedHref && row.getAttribute('aria-disabled') !== 'true');
      (target || this.listEl).focus({ preventScroll: true });
    }
  }

  /** Pin or unpin a whole conversation for this person (conversation-list-pins), then refresh the first page. */
  async setListPin(row, pinned, btn) {
    const ref = listPinRefOf(row);
    if (!ref) return;
    if (btn) btn.disabled = true;
    this.listPinNoteEl.hidden = true;
    const r = await this.call('POST', '/mobile/conversations/pins', { json: { ref, pinned } });
    if (btn) btn.disabled = false;
    if (!this.live || r.gone) return;
    const words = listPinOutcomeWords(r);
    if (words) { this.listPinNoteEl.textContent = words; this.listPinNoteEl.hidden = false; return; }
    await this.loadList(false);
  }

  /** "Mute" in the open conversation: shown once the first page said what is muted, never on a guess. */
  paintMute() {
    const btn = this.view?.mute;
    if (!btn) return;
    const muted = this.mutedRefs?.has(listPinRefOf(this.view));
    btn.hidden = !this.mutedRefs;
    btn.textContent = muted ? 'Unmute' : 'Mute';
    btn.title = muted ? 'Replies here send no notice, except a question or a request with "please" or "I need your …".' : 'No notices for replies here, except a question or a request with "please" or "I need your …".';
  }
  async setMuted(v) {
    const ref = listPinRefOf(v);
    const muted = !this.mutedRefs?.has(ref);
    v.mute.disabled = true;
    const r = await this.call('POST', '/mobile/conversations/pins', { json: { ref, muted } });
    v.mute.disabled = false;
    if (!this.live || !v.live || r.gone) return;
    const words = listPinOutcomeWords(r);
    if (words) { v.statusLine.textContent = words; return; }
    v.statusLine.textContent = muted ? 'Muted. You still get a notice for a question, or when I write "please" or "I need your …".' : 'Notices are on again here.';
    await this.loadList(false);
  }

  async newConversation() {
    const input = el('input', { class: 'chat-input', type: 'text', maxlength: '80', 'aria-label': 'Title' });
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    const go = el('button', { class: 'btn-primary', type: 'submit', text: 'Start' });
    const form = el('form', { class: 'pin-form' }, el('p', { class: 'confirm-text', text: 'A title for the new conversation (1–80 characters).' }), input, go, err);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const title = validTitle(input.value);
      if (!title) { err.textContent = 'Type a title of 1 to 80 characters.'; return; }
      go.disabled = true;
      const r = await this.call('POST', '/mobile/conversations', { json: { title, requestId: newRequestId(this.device.clock.now()) } });
      go.disabled = false;
      if (!this.live || r.gone) { closeSheet(); return; }
      if (!r.ok || !r.data || !r.data.conversationKey) { err.textContent = (r.data && (r.data.detail || r.data.error)) || 'That did not work.'; return; }
      closeSheet();
      this.loadList(false);
      location.hash = hashFor({ kind: 'app', id: r.data.conversationKey });
    });
    sheet({ title: 'New conversation' }, form);
    setTimeout(() => input.focus(), 50);
  }

  async forgetBrowser() {
    const go = el('button', { class: 'btn-primary', type: 'button', text: 'Forget this browser' });
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    go.addEventListener('click', async () => {
      go.disabled = true;
      let r;
      try { r = await this.device.revokeSelf(); }
      catch { r = { ok: false }; } // @silent-fallback-ok — show that removal is unconfirmed below
      if (!this.live) return;
      if (!r.ok) { go.disabled = false; err.textContent = 'Removal was not confirmed. Alerts may continue. Try again or close this window and sign out.'; return; }
      closeSheet();
      this.clearUnfinished();
      this.teardownApp();
      this.paintSetup('This browser was removed.');
    });
    sheet({ title: 'Forget this browser' }, el('div', { class: 'pin-form' },
      el('p', { class: 'confirm-text', text: 'This removes this browser\'s key. New alerts stop, and this browser can no longer read or send here until it is set up again.' }), go, err));
  }

  // ── the open conversation ──
  onQuery(query) {
    if (this.promiseQuestion && this.promiseDestination !== location.hash) this.promiseQuestion = null;
    if (!this.pageEl) {
      if (this.saved && this.startOutcome !== 'definite') {
        if (this.savedPageVisible) { this.saved.releasePictures(); this.paintLoading(); }
        void this.showSavedPage(query);
      }
      return;
    }
    if (new URLSearchParams(query).get('checkIn') === '1') this.refreshNeedCard();
    if (this.deliveredTo === location.hash) {
      this.deliveredTo = null;
      const note = el('p', { class: 'card-line', role: 'status', text: 'Reply delivered.' });
      queueMicrotask(() => {
        (this.view?.statusLine || this.listStatusEl)?.after(note);
        setTimeout(() => note.remove(), 4000);
      });
    }
    const ref = refFromQuery(query);
    const cur = this.view ? refString(this.view.ref) : '';
    const target = messageFromQuery(query);
    this.linkNoteEl.hidden = !damagedConversationLink(query);
    if (ref && refString(ref) === cur) {
      if (this.view.sourceTarget !== target) {
        this.view.sourceTarget = target;
        this.view.refreshQuestion?.();
        this.view.sourceGeneration++;
        if (this.view.historyReady) this.findSource(this.view);
      }
      return;
    }
    if (this.view) this.closeView();
    this.pageEl.classList.toggle('has-open', Boolean(ref));
    if (!ref) { setKids(this.viewEl, el('p', { class: 'chat-pick', text: 'Pick a conversation.' })); this.paintList(); this.announce(); return; }
    this.openView(ref, target);
  }

  closeView() {
    const v = this.view;
    this.view = null;
    if (!v) return;
    this.search?.scope(null);
    v.live = false;
    this.saved?.releasePictures();
    v.reader?.dispose();
    this.showWorking(v);
    if (v.attachmentSheet) closeSheet();
    if (v.historyWaitTimer) { clearTimeout(v.historyWaitTimer); this.timers.delete(v.historyWaitTimer); }
    if (v.abort) { try { v.abort.abort(); } catch { /* done */ } }
    this.revokeBlobs();
    if (this.observer) { try { this.observer.disconnect(); } catch { /* gone */ } this.observer = null; }
  }

  openView(ref, sourceTarget = null) {
    const row = this.rows.find((r) => r.key === refString(ref));
    const v = { ref, sourceTarget, sourceGeneration: 0, historyReady: false, earlierLoadSeq: 0, live: true, list: [], nextBefore: null, oldestTs: null, media: new Map(), mediaQueue: [], mediaInFlight: 0, slackKey: null, abort: this.abortable(), sending: 0, pins: [], pinIndex: 0 };
    this.view = v;
    // Bridging a late reply and finding the unread divider share one allowance per visit.
    v.automaticPagesLeft = 5;
    v.savedAnchor = this.savedAnchor;
    this.savedAnchor = null;
    const title = el('h2', { class: 'chat-title', text: row ? row.title : 'Conversation' });
    // Fill in a verified name when a later list read resolves this conversation.
    v.titleEl = !row || row.title === UNNAMED_TELEGRAM_CONVERSATION ? title : null;
    const back = el('a', { class: 'btn-quiet chat-back', href: '#/work/chats', 'aria-label': 'Back to conversations', text: '‹' });
    const menu = el('div', { class: 'chat-menu' });
    if (ref.kind === 'app') {
      const rename = el('button', { class: 'btn-quiet', type: 'button', text: 'Rename' });
      rename.addEventListener('click', () => this.rename(v, title));
      const del = el('button', { class: 'btn-quiet chat-delete', type: 'button', text: 'Delete' });
      del.addEventListener('click', () => this.remove(v));
      if (this.status?.attachmentBrowse === true) {
        const attachments = el('button', { class: 'btn-quiet', type: 'button', text: 'Attachments' });
        attachments.addEventListener('click', () => this.openAttachmentSheet(v));
        menu.append(attachments);
      }
      menu.append(rename, del);
      v.mute = el('button', { class: 'btn-quiet chat-mute', type: 'button', hidden: true });
      v.mute.addEventListener('click', () => this.setMuted(v));
      // On a phone the title needs the room: the other buttons open under it.
      menu.classList.add('chat-menu-folded');
      v.more = el('button', { class: 'btn-quiet chat-menu-more', type: 'button', text: '⋯', 'aria-label': 'More for this conversation', 'aria-expanded': 'false' });
      v.more.addEventListener('click', () => { v.more.setAttribute('aria-expanded', String(!menu.classList.toggle('chat-menu-folded'))); });
    }
    if (ref.kind === 'app' || ref.kind === 'telegram') {
      v.moveLink = el('a', { class: 'btn-quiet', href: `#/work/conversations?node=${encodeURIComponent(refString(ref))}`, text: 'Move', 'aria-label': 'Move this conversation', hidden: !this.canMove });
      menu.append(v.moveLink);
    }
    v.msgs = el('div', { class: 'chat-messages', role: 'log', 'aria-live': 'polite', tabindex: '0', 'aria-label': 'Messages' });
    v.newMessages = el('button', { class: 'btn-quiet chat-new-messages', type: 'button', text: 'New messages', hidden: true });
    v.newMessages.addEventListener('click', () => { v.reachedEnd = true; this.scrollToEnd(v); });
    v.msgs.addEventListener('scroll', () => {
      const up = v.msgs.scrollTop < v.previousTop;
      v.previousTop = v.msgs.scrollTop;
      if (up && v.msgs.scrollTop <= 64 && !v.earlier.hidden && !v.earlier.disabled && !v.opening && !v.findingSource) {
        void this.loadEarlier(v);
      }
      if (!this.atChatEnd(v)) { v.wasAbove = true; return; }
      if (v.wasAbove && !v.opening) v.reachedEnd = true;
      v.newCount = 0;
      v.newMessages.hidden = true;
      if (v.readHeld) this.maybeMarkRead(v);
    }, { passive: true });
    v.historyWords = el('p', { class: 'card-line chat-muted' });
    v.historyRetry = el('button', { class: 'btn-quiet chat-history-retry', type: 'button', text: 'Try again', hidden: true });
    v.historyRetry.addEventListener('click', () => this.loadFirst(v));
    v.historyNotice = el('div', { class: 'chat-history-state', role: 'status' }, v.historyWords, v.historyRetry);
    v.msgs.append(v.historyNotice);
    v.working = el('p', { class: 'card-line chat-muted chat-working', hidden: true, text: 'Working…' });
    v.msgs.append(v.working);
    v.workingStart = performance.timeOrigin + performance.now();
    v.earlier = el('button', { class: 'btn-quiet chat-earlier', type: 'button', text: 'Earlier messages', hidden: true });
    v.earlier.addEventListener('click', () => { this.pauseSource(v); this.loadEarlier(v); });
    v.paused = el('p', { class: 'card-line chat-muted chat-paused', hidden: true, text: 'Live updates paused here — this conversation refreshes when you click into this window.' });
    v.statusLine = el('p', { class: 'card-line chat-muted', role: 'status' });
    v.since = el('div', { class: 'chat-since card-line', hidden: true });
    this.captureVisit(v, row);
    v.sourceText = el('span', { text: 'Opening the original conversation…' });
    v.sourceMore = el('button', { class: 'btn-quiet', type: 'button', text: 'Keep looking', hidden: true });
    v.sourceMore.addEventListener('click', () => this.findSource(v));
    v.sourceNotice = el('div', { class: 'card-line chat-source-target', role: 'status', hidden: !sourceTarget }, v.sourceText, v.sourceMore);
    v.nodes = new Map();
    v.reader = localReader(v, () => this.paintBubbles(v));
    v.replyPreviews = new Map();
    v.pinBar = this.pinBar(v);
    v.appStrip = el('div', { class: 'chat-appstrip', hidden: true });
    v.cardSlot = el('div', { hidden: true });
    v.projectOpen = el('a', { class: 'btn-quiet btn-inline chat-open-project-in-chat', href: '#', text: 'Open project', hidden: true, 'aria-label': 'Open project' });
    v.liveSession = el('p', { class: 'card-line chat-muted chat-live-session', role: 'status', hidden: true });
    setKids(this.viewEl, el('div', { class: 'chat-open' },
      el('div', { class: 'chat-bar' }, back, el('div', { class: 'chat-titles' }, title, el('p', { class: 'chat-sub', text: row ? row.kindLabel : ({ app: 'App', telegram: 'Telegram', slack: 'Slack' })[ref.kind] }), v.projectOpen), v.mute, v.more, menu),
      this.search?.scope(v), v.cardSlot,
      v.appStrip, v.liveSession, v.pinBar, v.paused, v.sourceNotice, v.since, v.earlier, v.msgs, v.newMessages, this.composer(v), v.statusLine));
    this.pageEl.classList.add('has-open');
    this.paintMute();
    const insert = this.promiseQuestion;
    this.promiseQuestion = null;
    if (insert && v.textInput) {
      void this.ensureOutbox().then(async outbox => {
        // Wait for saved retries without asking the outbox to send anything.
        if (outbox.running) await outbox.running;
        if (this.live && this.view === v && signInFenceMatches(this.authFence) &&
            outbox.active && outbox.confirmed && sameDeviceIdentity(outbox.confirmed, this.device.record) &&
            !this.pendingSnapshot?.error && this.pendingSnapshot?.entries &&
            !this.restorePendingText && !v.draftTouched) insert(v, this.pendingSnapshot.entries);
      }).catch(() => {
        if (v.live) v.statusLine.textContent = 'Could not check saved messages. Your draft is unchanged.';
      });
    }
    this.paintList();
    void this.showSnapshot(v);
    this.loadFirst(v, { recoverUnfinished: true });
    this.loadAppStrip(v);
    if (v.ref.kind !== 'slack') this.loadLiveSession(v, refString(v.ref));
    this.announce();
  }

  /** Slack history supplies the registry key. Its numeric list id is local to one machine. */
  loadLiveSession(v, key, holder = null) {
    const request = { key, holder };
    v.sessionRequest = request;
    v.liveSession.hidden = true;
    fetch('/sessions?scope=pool', { headers: { Authorization: `Bearer ${bearer()}` }, cache: 'no-store', signal: v.abort.signal })
      .then(async (r) => ({ ok: r.ok, data: r.ok ? await r.json() : null }))
      .catch(() => ({ ok: false }))
      .then((res) => {
        if (!v.live || this.view !== v || v.sessionRequest !== request) return;
        if (holder && this.slackMachine(v.ref) !== holder) return;
        const m = conversationSession(res, key, Date.now(), holder);
        if (!m) return;
        setKids(v.liveSession, m.href ? el('a', { class: 'btn-quiet btn-inline', href: m.href, text: m.label }) : null, el('span', { text: m.href ? ` ${m.words}` : m.words }));
        // The line takes height from the messages: a reader at the end stays there. One who moved up, or came
        // for one message, keeps their place.
        const follow = !v.sourceTarget && this.atChatEnd(v);
        v.liveSession.hidden = false;
        if (follow) this.scrollToEnd(v);
      });
  }

  /** The project's app strip (headline + Open), drawn when the projects read lands; never awaited. */
  loadAppStrip(v) {
    projectsForStrip().then((data) => {
      if (!v.live || this.view !== v) return;
      const projects = trackedProjects(data);
      const tracked = projects && projects.get(refString(v.ref));
      if (tracked) { v.projectOpen.href = projectHref(tracked.key); v.projectOpen.hidden = false; }
      const s = appStripFor(data, refString(v.ref));
      if (!s) { v.appStrip.hidden = true; return; }
      // A stopped or unapproved app has nothing to open: the strip says so with no Open button.
      const link = (app) => {
        if (!app.href) return null;
        const open = el('a', { class: 'btn-quiet btn-inline chat-appstrip-open', href: app.href, text: app.label, 'aria-label': `Open ${app.title}` });
        open.addEventListener('click', (ev) => {
          ev.preventDefault();
          fetch(appPath(app.projectKey, app.appRef, 'opened'), { method: 'POST', headers: { Authorization: `Bearer ${bearer()}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1' }, body: '{}', keepalive: true }).catch(() => {});
          const nav = appNavigation(app.href);
          if (nav && nav.kind === 'hash') location.hash = nav.href; else if (nav) location.assign(nav.href);
        });
        return open;
      };
      setKids(v.appStrip,
        el('div', { class: 'chat-appstrip-text' },
          el('span', { class: 'chat-appstrip-title', text: s.title }),
          el('span', { class: `chat-appstrip-line app-${s.line.state}`, text: s.line.text })),
        link(s), s.metrics ? link(s.metrics) : null);
      v.appStrip.hidden = false;
    }).catch(() => {});
  }

  historyPath(v, { pool, before, knownRows } = {}) {
    const { kind, id } = v.ref;
    if (kind === 'app') return `/mobile/chat/app/${encodeURIComponent(id)}/messages?limit=50${pool ? '&scope=pool' : ''}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
    // Hashes describe rows we actually hold, not a time boundary that could skip late messages.
    const since = knownRows !== undefined && !before ? `&knownRows=${encodeURIComponent(knownRows)}` : '';
    if (kind === 'telegram') return `/telegram/topics/${encodeURIComponent(id)}/messages?limit=50&includeOrigin=1${pool ? '&scope=pool' : ''}${before ? `&before=${encodeURIComponent(before)}` : ''}${since}`;
    return `/mobile/chat/slack/${encodeURIComponent(id)}/messages?limit=50&machine=${encodeURIComponent(this.slackMachine(v.ref) || '')}${before ? `&before=${encodeURIComponent(before)}` : ''}${since}`;
  }
  /** Keep full quick pages for every tab; a leader change never inherits hashes without rows. */
  rememberQuickPage(ref, cache) {
    this.quickPages.delete(ref);
    if (cache) this.quickPages.set(ref, cache);
    // Bounded recent-page memory. An evicted reference simply requests a full page next time.
    while (this.quickPages.size > 16) this.quickPages.delete(this.quickPages.keys().next().value);
  }
  /**
   * The machine a Slack conversation was listed from (a Slack id is local to it; the routes require it).
   * The list shows only this machine's own Slack rows, so before the list arrives it is this machine.
   */
  slackMachine(ref) {
    const row = this.rows.find((r) => r.key === refString(ref));
    return (row && row.machine) || (this.status && this.status.machineId) || null;
  }
  ownCheck() {
    const rec = this.device.record;
    return (row) => Boolean(row && ((rec && row.originDeviceId && row.originDeviceId === rec.deviceId) || (row.messageId && this.ownIds.has(String(row.messageId)))));
  }

  async loadFirst(v, { recoverUnfinished = false } = {}) {
    if (!this.live || !v.live || this.view !== v || v.historyPending) return;
    v.historyPending = true;
    v.historyError = null;
    v.historyWaiting = false;
    this.paintHistoryState(v);
    v.historyWaitTimer = this.later(() => {
      if (!v.live || this.view !== v || !v.historyPending) return;
      v.historyWaiting = true;
      this.paintHistoryState(v);
    }, 10_000);
    this.spent();
    let whole = false;
    try {
      // The server answers soon and names a computer that is late (Telegram only). This page then reads again by itself.
      const path = this.historyPath(v, { pool: true }) + (v.ref.kind === 'telegram' ? '&waiting=1' : '');
      void this.showOwnFirst(v);
      let r = await this.readHistory(v, path);
      // Nothing at all yet: the messages may lie on the late computer, so this is still loading and no empty chat.
      for (let n = 0; n < LATE_READS && lateIn(r) && !r.data.messages?.length; n++) {
        await this.pause(lateIn(r));
        if (!this.live || !v.live || this.view !== v) return;
        this.spent();
        r = await this.readHistory(v, path);
      }
      if (!this.live || !v.live || this.view !== v || r.gone) return;
      if (!r.ok) {
        v.sourceNotice.hidden = true;
        v.historyError = r.status === 404 ? 'This conversation is not here any more.' : 'Couldn\'t load this conversation right now.';
        return;
      }
      if (!completeHistory(r.data) && !r.data?.messages?.length) {
        v.historyError = 'Couldn’t check the whole conversation. Try again.';
        return;
      }
      v.waitForHistory = Boolean(lateIn(r));
      v.opening = true;
      // The button for earlier messages takes height from the list: ask before it shows whether the reader is at the end.
      const stay = !v.ownFirst || this.atChatEnd(v);
      this.applyHistory(v, r.data, { replace: true });
      whole = true;
      // Preserve the existing open-time recovery; a history retry never resumes a send.
      if (recoverUnfinished) this.resumeUnfinished(v);
      if (!v.keptPosition && stay) this.scrollToEnd(v);
      void this.openAtUnread(v);
      this.readLate(v, path, lateIn(r));
      this.findSource(v);
    } catch {
      v.opening = false;
      // A failed history read changes only its explanation, never messages or a draft.
      if (this.live && v.live && this.view === v) v.historyError = 'Couldn\'t load this conversation right now.';
    } finally {
      v.historyPending = false;
      if (v.ownFirst) {
        v.ownFirst = false;
        // Without the whole answer the rows on the screen can have gaps: the next complete read repairs them.
        if (whole) this.maybeMarkRead(v);
        else v.visitGap = true;
      }
      const jump = v.since.querySelector('.chat-first-new');
      if (jump && v.historyReady) jump.disabled = false;

      clearTimeout(v.historyWaitTimer); this.timers.delete(v.historyWaitTimer);
      v.historyWaitTimer = null;
      if (this.live && v.live && this.view === v) this.paintHistoryState(v);
    }
  }

  /**
   * A chat with nothing on the screen yet shows the rows of the agent's own computer while the others are still asked.
   * They can have gaps: they give no unread line and no earlier page, and nothing counts as read before the whole answer.
   */
  async showOwnFirst(v) {
    if (v.ref.kind === 'slack' || v.sourceTarget || v.list.length || v.snapshot) return;
    const r = await this.call('GET', this.historyPath(v)).catch(() => null);
    if (!this.live || !v.live || this.view !== v || !v.historyPending || v.historyReady || v.snapshot || v.list.length) return;
    if (!r?.ok || r.gone || !r.data?.messages?.length) return;
    v.ownFirst = true;
    this.applyHistory(v, r.data);
    if (!v.keptPosition) this.scrollToEnd(v);
  }

  async openAtUnread(v) {
    // The list and the opening page can arrive in either order. Only use a verified divider.
    const current = () => v.live && !v.sourceTarget && !v.keptPosition && !v.reachedEnd && this.atChatEnd(v);
    try {
      if (!v.visit && this.listRequest) await this.listRequest.promise;
      if (!current() || !v.visit?.readUpTo) return;
      if (v.waitForHistory) return;
      while (v.automaticPagesLeft > 0 && v.visitPage && !v.earlier.hidden && !v.earlier.disabled) {
        v.automaticPagesLeft--;
        if (await this.loadEarlier(v, current) !== 'loaded' || !current()) return;
      }
      if (!v.firstUnread || !v.divider?.isConnected) return;
      v.msgs.scrollTop += v.divider.getBoundingClientRect().top - v.msgs.getBoundingClientRect().top;
      v.previousTop = v.msgs.scrollTop;
      if (!this.atChatEnd(v)) {
        this.showNewCount(v, v.visit.unread || v.list.length - v.list.findIndex(b => b.id === v.firstUnread), v.visit.unreadMore);
      }
    } finally {
      v.opening = false;
      this.maybeMarkRead(v);
    }
  }

  showNewCount(v, count, more = false) {
    v.newCount = count;
    v.newMore = more;
    v.newMessages.textContent = `New messages (${count}${more ? '+' : ''})`;
    v.newMessages.hidden = false;
  }

  pause(ms) { return new Promise(resolve => this.later(resolve, ms)); }

  /** Messages of a computer that was late at the opening join the open chat when they are there. */
  readLate(v, path, ms, left = LATE_READS) {
    v.late = Boolean(ms && left);
    if (!v.late) { v.waitForHistory = false; if (v.sourceAgain) this.findSource(v); return; }
    this.later(async () => {
      if (!this.live || !v.live || this.view !== v) return;
      this.spent();
      const r = await this.readHistory(v, path).catch(() => null);
      if (!this.live || !v.live || this.view !== v) return;
      if (r?.ok) {
        await this.joinLate(v, r.data);
        if (v.waitForHistory && !lateIn(r) && v.live) {
          v.waitForHistory = false;
          v.opening = true;
          void this.openAtUnread(v);
        }
      }
      if (!this.live || !v.live || this.view !== v) return;
      // No access or no such chat any more: do not ask again.
      const over = r && [401, 403, 404, 410].includes(r.status);
      this.readLate(v, path, r?.ok ? lateIn(r) : over ? 0 : ms, left - 1);
    }, ms);
  }

  /** With the late computer's rows the newest page can reach less far back than it did at the opening: what lies between is read too. */
  async joinLate(v, data) {
    this.applyHistory(v, data, { late: true });
    const from = v.pageTop;
    const topOf = rows => Date.parse(rows?.[0]?.timestamp);
    let rows = data.messages, before = topOf(rows);
    if (!from || !before) return;
    while (v.automaticPagesLeft > 0 && rows.length >= 50 && before > from) {
      v.automaticPagesLeft--;
      this.spent();
      const r = await this.call('GET', this.historyPath(v, { pool: true, before: String(before) })).catch(() => null);
      if (!this.live || !v.live || this.view !== v) return;
      if (!r?.ok || !(topOf(r.data?.messages) < before)) break;
      this.applyHistory(v, r.data, { bridge: true, before });
      rows = r.data.messages; before = topOf(rows);
    }
    // More is there than the opening knew, or the part between is not complete: "Load earlier" goes on from here.
    if (rows.length >= 50 && (before > from || (v.earlier.hidden && v.oldestTs === from))) { v.oldestTs = before; v.earlier.hidden = false; }
  }

  // Only a fresh local history request can start this lookup. Saved and peer snapshots cannot.
  async updateCardLink(v, history) {
    const generation = v.cardGeneration = (v.cardGeneration || 0) + 1;
    if (history?.conversationKey !== v.ref.id || !Array.isArray(history.messages) || !this.ctx.get) {
      v.cardSlot.hidden = true;
      v.cardSlot.replaceChildren();
      return;
    }
    const record = this.device.record;
    const result = await this.ctx.get('/work-board?forConversation=' + encodeURIComponent(v.ref.id)).catch(() => null);
    if (!this.live || !v.live || this.view !== v || v.cardGeneration !== generation || this.device.record !== record) return;
    // Keep a previously verified link through a temporary outage, never through a refusal.
    if (!result?.ok && ![401, 403, 404, 410].includes(result?.status) && result?.reason !== 'not signed in') return;
    const card = result?.ok && result.data;
    if (card?.conversationKey !== v.ref.id || typeof card.cardId !== 'string' || !/^wc_[0-9a-f]{16}$/.test(card.cardId)) {
      v.cardSlot.hidden = true;
      v.cardSlot.replaceChildren();
      return;
    }
    if (v.cardSlot.firstChild?.getAttribute('href') === '#/work/board?card=' + card.cardId) return;
    v.cardSlot.hidden = false;
    v.cardSlot.replaceChildren(el('a', { class: 'btn-quiet btn-inline chat-open-card',
      href: '#/work/board?card=' + card.cardId, text: 'Open card' }));
  }

  /** Initial, retry, focus and scheduled reads of one view/path share one signed request. */
  readHistory(v, path) {
    if (!v.historyReads) v.historyReads = new Map();
    const current = v.historyReads.get(path);
    if (current) return current;
    const pending = this.historyRequest(v, path, () => this.call('GET', path)).finally(() => {
      if (v.historyReads.get(path) === pending) v.historyReads.delete(path);
    });
    v.historyReads.set(path, pending);
    return pending;
  }

  showWorking(v, started, field) {
    if (!v.working || (started != null && started < v.workingStart)) return;
    v.workingStart = started ?? performance.timeOrigin + performance.now();
    clearTimeout(v.workingTimer);
    const ms = field?.freshForMs;
    const left = field?.v === 1 && Number.isInteger(ms) && ms > 0 && ms <= 10000
      ? started + ms - (performance.timeOrigin + performance.now()) : 0;
    if (v.working.hidden && !(left > 0)) return;
    const follow = v.working.hidden && this.atChatEnd(v);
    v.working.hidden = !(left > 0);
    if (!v.working.hidden) {
      if (follow) v.msgs.scrollTop = v.msgs.scrollHeight;
      v.workingTimer = setTimeout(() => { v.working.hidden = true; }, left);
    }
  }

  async historyRequest(v, path, send) {
    const ref = refString(v.ref);
    const events = path.includes('/events?');
    const baseline = path.includes('knownRows=') ? this.quickPages.get(ref) : null;
    const ticket = !events && !this.saved?.disposed() && this.saved?.begin(this.device.record, ref);
    const historyVersion = v.historyVersion || 0;
    const started = performance.timeOrigin + performance.now();
    const r = { ...await send(), workingStart: started };
    if (!this.live || !v.live || this.view !== v || r.gone) return { ...r, gone: true, ok: false };
    if (!path.includes('before=')) {
      if (!signInFenceMatches(this.authFence)) this.showWorking(v);
      else this.showWorking(v, started, r.ok ? r.data?.working : null);
    }
    if (v.ref.kind === 'slack' && r.ok && !path.includes('before=')) {
      const holder = new URLSearchParams(path.split('?')[1]).get('machine');
      const key = r.data?.conversationKey;
      if (holder && holder === this.slackMachine(v.ref) && typeof key === 'string' && key.startsWith('slack:')
          && (v.sessionRequest?.key !== key || v.sessionRequest?.holder !== holder)) {
        this.loadLiveSession(v, key, holder);
      }
    }
    if (v.ref.kind === 'app' && ([401, 403, 404, 410].includes(r.status) || (r.ok && !events && !path.includes('before=')))) {
      void this.updateCardLink(v, r.ok ? r.data : null);
    }
    // A missing events endpoint can mean an older server. Only a current history miss ends access.
    const sameHolder = v.ref.kind !== 'slack' ||
      new URLSearchParams(path.split('?')[1]).get('machine') === this.slackMachine(v.ref);
    if (sameHolder && ([401, 403, 410].includes(r.status) ||
        (r.status === 404 && !events && (!ticket || ticket.latest())))) this.search?.invalidate();
    if ([401, 403, 410].includes(r.status)) {
      this.saved.end(true);
      return r;
    }
    if (r.status === 404 && ticket?.latest()) {
      v.historyMissing = true;
      this.dropSnapshot(v);
      this.saveSnapshot(v, ticket, []);
      this.savedList?.querySelectorAll('a').forEach(a => { if (a.hash === hashFor(v.ref)) a.remove(); });
      return r;
    }
    // Messages that arrived during the first read are in v.list but in no saved copy yet: save both together.
    const overtaken = historyVersion !== (v.historyVersion || 0);
    if (!ticket || !r.ok || (overtaken && v.historyReady && !v.ownFirst)) return r;
    // This page's own quick read of one computer starts with the opening read and answers first. The opening read still
    // counts: it alone knows the other computers' messages, and which computer is late. Only the saved copy is not its.
    if (!ticket.latest()) return path.includes('&waiting=1') ? r : { ...r, stale: true, gone: true, ok: false };
    if (completeHistory(r.data)) {
      const data = path.includes('knownRows=') ? rebuildQuickPage(baseline, r.data).data : r.data;
      if (Array.isArray(data?.messages)) {
        const read = bubbles(v.ref.kind, data.messages, { own: this.ownCheck() });
        const rows = overtaken ? mergeBubbles(v.list, read) : read;
        if (rows.length || !data.messages.length) this.saveSnapshot(v, ticket, rows);
      }
    }
    return r;
  }

  saveSnapshot(v, ticket, rows) {
    const title = this.rows.find(r => r.key === refString(v.ref))?.title || v.snapshot?.title || 'Conversation';
    v.savedWrite = ticket.save(title, rows).catch(() => {
      // @silent-fallback-ok: the signed history read succeeds independently of storage.
      return null;
    });
    for (const save of v.earlyPictures?.values() || []) save();
    v.earlyPictures = null;
  }

  paintHistoryState(v) {
    if (!v.historyNotice) return;
    if (v.snapshot) {
      v.historyNotice.hidden = true;
      v.snapshot.line.textContent = savedWords(v.snapshot.at, !!v.historyError, navigator.onLine === false);
      v.snapshot.button.hidden = !v.historyError || v.historyPending;
      return;
    }
    const hasMessages = v.list.length > 0;
    v.historyNotice.hidden = hasMessages && !v.historyError && !v.ownFirst;
    v.historyRetry.hidden = v.historyPending || (!v.historyError && hasMessages);
    v.historyRetry.disabled = Boolean(v.historyPending);
    if (v.historyError) v.historyWords.textContent = hasMessages
      ? 'Couldn\'t refresh this conversation. Messages already loaded are still shown.' : v.historyError;
    else if (v.historyPending) v.historyWords.textContent = v.historyWaiting
      ? 'Waiting for the agent to return this conversation\'s messages. Your draft is unchanged.' : 'Loading messages…';
    else v.historyWords.textContent = 'No messages were returned for this conversation. Try again to check its history.';
  }

  applyHistory(v, data, { replace = false, earlier = false, late = false, bridge = false, before = v.oldestTs } = {}) {
    if (!data) return;
    v.historyError = null;
    if (v.ref.kind === 'slack' && typeof data.conversationKey === 'string') v.slackKey = data.conversationKey;
    const pins = pinsFrom(data);
    if (pins) this.setPins(v, pins);
    const rows = Array.isArray(data.messages) ? data.messages : [];
    const next = bubbles(v.ref.kind, rows, { own: this.ownCheck() });
    // A pool refresh can be the first successful read after the opening request failed.
    if (!earlier && rows.length && !v.historyReady) {
      v.historyReady = true;
      const jump = v.since.querySelector('.chat-first-new');
      if (jump) jump.disabled = false;
    }
    if (earlier || replace) {
      v.nextBefore = typeof data.nextBefore === 'string' ? data.nextBefore : null;
      if (v.ref.kind === 'telegram') { const t = rows.length ? Date.parse(rows[0].timestamp) : NaN; v.oldestTs = Number.isFinite(t) ? t : null; }
      v.earlier.hidden = v.ref.kind === 'telegram' ? !(rows.length >= 50) : !v.nextBefore;
      if (replace) v.pageTop = v.oldestTs;
    }
    if (!earlier && !rows.length && !completeHistory(data)) {
      if ((replace || late || bridge) && !v.cursorReached) v.visitGap = true;
      v.historyError = 'Couldn’t check the whole conversation. Try again.';
      this.paintHistoryState(v);
      return;
    }
    // Only opening history and its earlier pages can establish the boundary.
    // A quick poll, saved copy or one machine answering early can leave gaps.
    const extending = earlier || bridge;
    if ((replace || late || extending) && !v.cursorReached && (!v.visit || v.visit.readUpTo)) {
      const complete = completeHistory(data) && !data.pool?.readAgainMs;
      const hasMore = v.ref.kind === 'telegram' ? rows.length >= 50 : Boolean(data.nextBefore);
      // Earlier may have run before (or during) a late computer's reply.
      // Its request cursor must touch or overlap the verified range. An
      // older cursor could skip an entire page even when this response is full.
      const connected = !extending || (v.visitPage && (v.ref.kind !== 'telegram' ||
        (Number(before) > 0 && Number(before) >= v.visitPage.oldest)));
      // A missing continuation on a partial page is not proof that we reached the start.
      v.visitGap = !complete || !connected;
      if (v.visitGap) v.visitPage = null;
      else {
        const positions = next.map(({ id, pos }) => ({ id, pos }));
        const oldest = Date.parse(rows[0]?.timestamp);
        v.visitPage = {
          rows: extending ? positions.concat(v.visitPage.rows) : positions,
          oldest: extending ? Math.min(oldest, v.visitPage.oldest) : oldest,
          atStart: !hasMore,
        };
        this.resolveUnread(v);
      }
    }
    const anchor = !earlier && this.dropSnapshot(v);
    if (!earlier) v.historyReady = true;
    // Saved nodes are gone even for a confirmed empty response. Keep live events
    // from other tabs that arrived after the history request began.
    v.restoringPosition = !!anchor;
    this.setBubbles(v, mergeBubbles(v.list, next), { announceNew: (!replace || v.ownFirst) && !earlier });
    if (anchor) {
      restorePosition(v.msgs, anchor, v.nodes.get(anchor.id));
      v.keptPosition = true;
      v.restoringPosition = false;
      v.newMessages.hidden = this.atChatEnd(v);
      this.maybeMarkRead(v);
    }
  }

  setBubbles(v, list, { announceNew = false } = {}) {
    const last = announceNew ? v.list.findLast(bubble => !bubble.id.startsWith('local:')) : null;
    const known = last ? new Set(v.list.map(bubble => bubble.id)) : null;
    // A server row replaces this page's own placeholder for the same message.
    const real = new Set(list.filter((b) => !b.id.startsWith('local:') && b.messageId).map((b) => b.messageId));
    const realTexts = list.filter((b) => !b.id.startsWith('local:') && b.side === 'right').map((b) => `${b.text}|${b.at}`);
    // A row this browser signed, with the placeholder's text, from no earlier than a minute before it:
    // the server already holds the message, even while the send's own answer is on its way (a Telegram
    // send answers only after dispatch, so the polled row can arrive first).
    const ownRows = list.filter((b) => !b.id.startsWith('local:') && b.side === 'right' && b.own);
    v.list = list.filter((b) => {
      if (!b.id.startsWith('local:')) return true;
      if (b.messageId && real.has(b.messageId)) return false;
      // An app copy knows the server's exact id for its send (appMessageIdFor), kept to this rule alone: the row
      // with that id replaces it, and a row with the same text but another id is another send (another request,
      // or another browser), never this copy. Its messageId stays null, so delivery events and the other readers
      // of messageId treat it as before.
      if (b.appCopyMessageId) return !real.has(b.appCopyMessageId);
      if (ownRows.some((o) => o.text === b.text && Date.parse(o.at || '') >= Date.parse(b.at || '') - 60_000)) return false;
      if (b.final && v.ref.kind !== 'app' && realTexts.some((k) => k.startsWith(`${b.text}|`))) return false;
      return true;
    });
    const lastIndex = last ? v.list.findIndex(bubble => bubble.id === last.id) : -1;
    const appended = lastIndex < 0 ? 0 : v.list.slice(lastIndex + 1).filter(
      bubble => !bubble.id.startsWith('local:') && !bubble.own && !known.has(bubble.id)).length;
    this.paintBubbles(v, appended);
    v.refreshQuestion?.();
    void this.refreshReplyPreviews(v);
    this.maybeMarkRead(v);
  }

  /**
   * Reading here clears the count everywhere (dashboard-read-markers, like Telegram Web and the phone):
   * the focused, visible tab reports the newest message shown as read, through the same per-person
   * marker the phone uses. Only when something newer than the last report is shown; one at a time.
   * An arrival still out of sight (the "New messages" button shows and the end is not on the screen) is not
   * read yet: the report is held, and asked for again when the end is reached or a running report is done.
   */
  async maybeMarkRead(v) {
    if (!v || v.opening || v.ownFirst || v.restoringPosition || !v.live || document.visibilityState !== 'visible' || !(document.hasFocus && document.hasFocus())) return;
    v.readHeld = Boolean(v.markInFlight) || (!v.newMessages.hidden && !this.atChatEnd(v));
    if (v.readHeld) return;
    if (!v.visit && this.listRequest) {
      await this.listRequest.promise;
      if (v.markInFlight || !v.live || this.view !== v) return;
    }
    if (v.opening || v.ownFirst || (v.historyPending && !v.historyReady)) return;
    // Going to the end deliberately can skip older pages, but never a missing computer's reply.
    const skippedOlder = v.reachedEnd && !!v.visitPage;
    if (v.visit?.readUpTo && (v.visitGap || v.waitForHistory || (!v.cursorReached && !v.earlier.hidden && !skippedOlder))) {
      v.readHeld = true;
      return;
    }
    if (!v.lastMark && !v.reachedEnd && v.sourceTarget && v.msgs.scrollHeight > v.msgs.clientHeight) {
      v.readHeld = true;
      return;
    }
    if ((!v.newMessages.hidden || v.visit?.readUpTo) && !this.atChatEnd(v)) { v.readHeld = true; return; }
    const row = this.rows.find((r) => r.key === refString(v.ref));
    const mark = readMarkFor(v.ref, v.list, row ? row.machine : null, v.lastMark || null);
    if (!mark) return;
    v.visit ??= true; // A later list page cannot describe the start of this visit.
    v.markInFlight = true;
    try {
      const r = await this.call('POST', '/mobile/conversations/read', { json: { marks: [mark] } });
      if (r.gone) return;
      const res = r.ok && r.data && Array.isArray(r.data.results) ? r.data.results[0] : null;
      // A refused or unknown mark is not retried for this position; a pending one is retried when newer messages arrive.
      if (r.ok && (!res || res.ok || res.error === 'unknown-conversation')) v.lastMark = { atMs: mark.atMs, id: mark.id };
      if (r.ok && res && res.ok && v.live) this.loadList(false);
    } catch { /* @silent-fallback-ok — a read report is best-effort; the next new message reports again */ } finally {
      v.markInFlight = false;
      if (v.readHeld) this.maybeMarkRead(v);
    }
  }

  async refreshReplyPreviews(v) {
    if (!v.live || v.ref.kind !== 'app' || v.replyPreviewBusy) return;
    const ids = v.list.filter(b => b.reply && exactId(b.eventId)).slice(-50).map(b => b.eventId);
    if (!ids.length || (v.replyPreviewAt && now() - v.replyPreviewAt < 30_000)) return;
    v.replyPreviewBusy = true;
    v.replyPreviewAt = now();
    v.replyPreviews.clear();
    this.paintBubbles(v);
    const query = new URLSearchParams(ids.map(id => ['eventId', id]));
    const record = this.device.record;
    const current = () => v.live && record && this.sameActionDevice(record, this.device.record);
    try {
      this.spent();
      const response = await this.call('GET', this.sendPath(v.ref) + '/reply-previews?' + query, {}, current);
      if (!current() || !response.ok || response.data?.conversationKey !== v.ref.id || !Array.isArray(response.data.messages)) return;
      const requested = new Set(ids);
      for (const row of response.data.messages) {
        if (!requested.has(row?.eventId)) continue;
        const preview = replyPreview(row.reply);
        if (preview?.state === 'available') v.replyPreviews.set(row.eventId, preview);
      }
      this.paintBubbles(v);
    } finally {
      v.replyPreviewBusy = false;
    }
  }

  atChatEnd(v) {
    // scrollTop can be fractional while the element's two heights are rounded.
    return v.msgs.scrollHeight - v.msgs.clientHeight - v.msgs.scrollTop <= 2;
  }

  resolveUnread(v) {
    if (!v.visitPage || !v.visit) return;
    const { rows, atStart } = v.visitPage;
    const cursor = v.visit.readUpTo;
    // A complete range can reach the read mark without containing a newer message.
    v.cursorReached = !cursor || atStart || rows.some(({ id, pos }) => pos && !id.startsWith('local:') &&
      (pos.atMs < cursor.atMs || (pos.atMs === cursor.atMs && pos.id <= cursor.id)));
    if (!v.cursorReached) return;
    v.firstUnread = firstUnreadId(cursor, rows, atStart);
    v.visitPage = null;
  }

  paintBubbles(v, appended = false) {
    const atEnd = this.atChatEnd(v);
    const want = new Set(v.list.map((b) => b.id));
    for (const [id, n] of v.nodes) if (!want.has(id)) {
      v.reader?.removed(id);
      n.remove();
      v.nodes.delete(id);
    }
    if (!want.has(v.firstUnread)) v.divider?.remove();
    let prev = null;
    for (const b of v.list) {
      if (b.id === v.firstUnread) {
        const line = v.divider ??= el('div', { class: 'chat-unread-divider', role: 'separator',
          'aria-label': 'Unread messages', text: 'Unread messages' });
        if (prev ? prev.nextSibling !== line : v.msgs.firstChild !== line) {
          if (prev) prev.after(line); else v.msgs.prepend(line);
        }
        prev = line;
      }
      const sig = JSON.stringify([v.reader?.available, b.text, b.delivery && b.delivery.label, b.mark && b.mark.label, b.originLine, b.attachments.length, b.who, b.reply, v.replyPreviews.get(b.eventId), b.reaction, b.forwarded, this.isPinned(v, b), this.actionsFor(v, b)]);
      let n = v.nodes.get(b.id);
      if (!n || n.dataset.sig !== sig) {
        const fresh = this.bubbleNode(v, b);
        fresh.dataset.sig = sig;
        if (n) n.replaceWith(fresh); else if (prev) prev.after(fresh); else v.msgs.prepend(fresh);
        v.nodes.set(b.id, fresh);
        n = fresh;
      } else if (prev ? prev.nextSibling !== n : v.msgs.firstChild !== n) {
        if (prev) prev.after(n); else v.msgs.prepend(n);
      }
      prev = n;
    }
    this.paintHistoryState(v);
    if (atEnd) this.scrollToEnd(v);
    else if (appended) this.showNewCount(v, (v.newCount || 0) + appended, v.newCount && v.newMore);
  }
  scrollToEnd(v) {
    const focusPill = v.newMessages === document.activeElement;
    v.newMessages.hidden = true;
    v.newCount = 0;
    v.msgs.scrollTop = v.msgs.scrollHeight;
    v.previousTop = v.msgs.scrollTop;
    if (focusPill) v.msgs.focus({ preventScroll: true });
    if (v.readHeld) this.maybeMarkRead(v);
  }

  bubbleNode(v, b) {
    const meta = [];
    if (b.at) meta.push(el('span', { class: 'chat-time', text: messageTime(b.at) }));
    if (b.delivery) meta.push(el('span', { class: `chat-delivery tone-${b.delivery.tone}`, text: b.delivery.label }));
    if (b.mark) meta.push(el('span', { class: `chat-mark tone-${b.mark.tone}`, text: b.mark.label }));
    const pinId = this.canPin(v) ? pinIdOf(v.ref.kind, b) : null;
    if (this.isPinned(v, b)) meta.push(el('span', { class: 'chat-pinned-mark', text: 'Pinned' }));
    const actions = this.actionsFor(v, b);
    const preview = b.reply && v.replyPreviews.get(b.eventId);
    if (actions?.emoji.length && b.reaction?.emoji) meta.push(el('span', { text: b.reaction.emoji, 'aria-label': `Your reaction: ${b.reaction.emoji}` }));
    if (v.reader?.canRead(b) || pinId || actions?.reply || actions?.emoji.length || this.forwardChoices(v, b, actions).length) {
      const more = el('button', { class: 'btn-quiet chat-msg-menu', type: 'button', text: '⋯', 'aria-label': 'Message options' });
      more.addEventListener('click', () => this.messageMenu(v, pinId, b));
      meta.push(more);
    }
    const stopReading = v.reader?.stopButton(b.id);
    if (stopReading) meta.push(stopReading);
    return el('div', { class: `chat-bubble chat-${b.side}`, 'data-id': b.id, ...(b.messageId ? { 'data-message-id': b.messageId } : {}) },
      b.who ? el('div', { class: 'chat-who', text: b.who }) : null,
      b.forwarded ? el('p', { class: 'chat-muted', text: 'Forwarded message' }) : null,
      preview ? el('blockquote', { class: 'chat-reply-preview', text: [preview.senderName, preview.preview].filter(Boolean).join(' · ') })
        : b.reply ? el('p', { class: 'chat-muted', text: 'Original message unavailable' }) : null,
      b.text ? messageTextNode(b.text) : null,
      b.attachments.length ? el('div', {
        class: b.attachments.filter(a => a.display === 'image').length > 1 ? 'chat-files chat-picture-grid' : 'chat-files',
      }, b.attachments.map((a) => this.attachmentNode(v, { ...a, savedId: b.id }))) : null,
      b.originLine ? el('div', { class: 'chat-origin-line', text: b.originLine }) : null,
      el('div', { class: 'chat-meta' }, meta));
  }

  // ── pinned messages (docs/specs/conversation-pinned-messages.md) ──
  /** The bar under the title: the pin it shows (tap to jump, then the next), and the list of all pins. */
  pinBar(v) {
    const jump = el('button', { class: 'chat-pin-jump', type: 'button', 'aria-label': 'Go to pinned message' });
    const all = el('button', { class: 'btn-quiet chat-pin-all', type: 'button', text: 'All pins' });
    jump.addEventListener('click', () => this.onPinBar(v));
    all.addEventListener('click', () => this.pinList(v));
    const bar = el('div', { class: 'chat-pinbar', hidden: true }, jump, all);
    v.pinJump = jump;
    return bar;
  }
  setPins(v, pins) {
    const before = JSON.stringify(v.pins.map((p) => p.messageId));
    v.pins = pins;
    if (v.pinIndex >= pins.length) v.pinIndex = 0;
    const t = pinBarText(pins, v.pinIndex);
    v.pinBar.hidden = !t;
    if (t) {
      setKids(v.pinJump, el('span', { class: 'chat-pin-label', text: t.count ? `${t.label} · ${t.count}` : t.label }), el('span', { class: 'chat-pin-preview', text: t.preview }));
    }
    // A bubble's "Pinned" mark follows the list.
    if (before !== JSON.stringify(pins.map((p) => p.messageId))) this.paintBubbles(v);
  }
  isPinned(v, b) {
    return Boolean(b && b.messageId && v.pins && v.pins.some((p) => p.messageId === b.messageId));
  }
  /** Pins change only where a message can be sent (a read-only Telegram view shows them but cannot change them). */
  canPin(v) {
    return !(v.ref.kind === 'telegram' && this.status && this.status.telegramSend === false);
  }
  pinsPath(v) {
    const base = pinsPathOf(v.ref);
    if (!base) return null;
    return v.ref.kind === 'slack' ? `${base}?machine=${encodeURIComponent(this.slackMachine(v.ref) || '')}` : base;
  }
  async loadPins(v) {
    const path = this.pinsPath(v);
    if (!path || !v.live) return;
    const r = await this.call('GET', path);
    if (!v.live || r.gone || !r.ok) return;
    const pins = pinsFrom(r.data);
    if (pins) this.setPins(v, pins);
  }
  async onPinBar(v) {
    const t = pinBarText(v.pins, v.pinIndex);
    if (!t) return;
    const found = await this.jumpTo(v, t.messageId);
    if (!found) v.statusLine.textContent = 'That message is further back than the dashboard has loaded.';
    v.pinIndex = nextPinIndex(v.pinIndex, v.pins.length);
    this.setPins(v, v.pins);
  }
  /** Scroll to a message and flash it, loading up to 5 earlier pages to find it. */
  async jumpTo(v, messageId) {
    this.pauseSource(v);
    for (let i = 0; i <= 5 && v.live; i++) {
      const b = bubbleOf(v.list, messageId);
      const n = b ? v.nodes.get(b.id) : null;
      if (n) {
        if (typeof n.scrollIntoView === 'function') n.scrollIntoView({ block: 'center', behavior: 'smooth' });
        n.classList.add('chat-flash');
        this.later(() => n.classList.remove('chat-flash'), 1600);
        return true;
      }
      if (v.earlier.hidden || i === 5) return false;
      await this.loadEarlier(v);
    }
    return false;
  }
  actionsFor(v, bubble) {
    if (v.ref.kind !== 'app' || !bubble || !exactId(bubble.eventId) || bubble.id.startsWith('local:')) return null;
    return this.activeMessageActions(refString(v.ref));
  }

  activeMessageActions(key) {
    const row = this.rows.find(row => row.key === key);
    return row?.actionsReadAt && now() - row.actionsReadAt < 45_000 ? row.messageActions : null;
  }

  messageMenu(v, messageId, bubble) {
    const actions = this.actionsFor(v, bubble);
    const options = [];
    if (actions?.reply) {
      const reply = el('button', { class: 'btn-primary', type: 'button', text: 'Reply' });
      reply.addEventListener('click', () => { closeSheet(); v.selectReply?.(bubble); });
      options.push(reply);
    }
    if (actions?.emoji.length) {
      const react = el('button', { class: 'btn-quiet', type: 'button', text: 'React' });
      react.addEventListener('click', () => this.reactionSheet(v, bubble));
      options.push(react);
    }
    const forward = this.forwardChoices(v, bubble, actions);
    if (forward.length) {
      const button = el('button', { class: 'btn-quiet', type: 'button', text: 'Forward' });
      button.addEventListener('click', () => this.forwardSheet(v, bubble));
      options.push(button);
    }
    if (v.reader?.canRead(bubble)) {
      const read = el('button', { class: 'btn-quiet', type: 'button', text: 'Read aloud' });
      read.addEventListener('click', () => { closeSheet(); v.reader.read(bubble); });
      options.push(read);
    }
    const pinned = v.pins.some((p) => p.messageId === messageId);
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    const go = el('button', { class: 'btn-primary', type: 'button', text: pinned ? 'Unpin' : 'Pin' });
    go.addEventListener('click', async () => {
      go.disabled = true;
      const words = await this.setPinned(v, messageId, !pinned);
      go.disabled = false;
      if (words === null) { closeSheet(); return; }
      if (words.error) { err.textContent = words.text; return; }
      closeSheet();
      if (words.text) v.statusLine.textContent = words.text;
    });
    sheet({ title: 'Message' }, el('div', { class: 'pin-form' }, options, messageId ? go : null, err));
  }
  forwardChoices(v, bubble, actions = this.actionsFor(v, bubble)) {
    if (!bubble.text.trim() || bubble.attachments.length) return [];
    return forwardDestinations(this.rows, refString(v.ref), actions?.custodian).filter(row => this.activeMessageActions(row.key));
  }

  // Retain ambiguous writes while the page is open, tied to the signing browser and intent.
  messageAttempt(v, key, method, path, fields) {
    const previous = this.messageAttempts.get(key);
    const device = this.device.record;
    if (!device) return null;
    if (previous) return this.sameActionDevice(previous, device) ? previous : null;
    if (this.messageAttempts.size >= 100) return null;
    const next = { deviceId: device.deviceId, machineId: device.machineId, method, path, json: { ...fields, requestId: newRequestId(this.device.clock.now()) }, busy: false };
    this.messageAttempts.set(key, next);
    return next;
  }

  sameActionDevice(attempt, device) {
    return device && attempt.deviceId === device.deviceId && attempt.machineId === device.machineId;
  }

  async submitMessageAttempt(v, key, attempt, allowed) {
    if (!v.live || !attempt || !this.sameActionDevice(attempt, this.device.record) || attempt.busy) return null;
    attempt.busy = true;
    try {
      const response = await this.call(attempt.method, attempt.path, { json: attempt.json },
        () => v.live && this.sameActionDevice(attempt, this.device.record) && allowed());
      const known = (response.ok && response.status !== 202) || [400, 403, 404].includes(response.status)
        || (response.status === 409 && response.data?.error !== 'outcome-unknown');
      if (known) this.messageAttempts.delete(key);
      return response;
    } finally {
      attempt.busy = false;
    }
  }

  async reactionSheet(v, bubble) {
    const path = this.sendPath(v.ref) + '/reactions';
    const key = `reaction:${refString(v.ref)}:${bubble.eventId}`;
    const err = el('p', { role: 'status', text: 'Reading your reaction…' });
    const list = el('div', { class: 'pin-form' }, err);
    sheet({ title: 'React to message' }, list);
    const pending = this.messageAttempts.get(key);
    const choices = this.actionsFor(v, bubble)?.emoji || [];
    if (pending && !this.sameActionDevice(pending, this.device.record)) { err.textContent = 'The signing browser changed.'; return; }
    if (!v.live || !choices.length) { err.textContent = 'Reactions are unavailable.'; return; }
    const result = pending ? null : await this.call('GET', path + '?eventId=' + encodeURIComponent(bubble.eventId));
    if (!list.isConnected || !v.live) return;
    let own = result?.ok ? reactionState(result.data, bubble.eventId) : null;
    const paint = () => {
      setKids(list, err);
      const queued = this.messageAttempts.get(key);
      if (!own && !queued) { err.textContent = 'Could not read your reaction.'; return; }
      const values = queued ? [queued.json.emoji] : [...choices, ...(own.emoji !== null ? [null] : [])];
      for (const emoji of values) {
        const label = emoji === null ? 'Clear reaction' : `React ${emoji}`;
        const button = el('button', { class: 'btn-quiet', type: 'button', text: queued ? `Retry: ${label}` : label,
          ...(!queued && emoji !== null ? { 'aria-pressed': String(own.emoji === emoji) } : {}) });
        button.addEventListener('click', async () => {
          const currentChoices = this.actionsFor(v, bubble)?.emoji;
          if (!v.live || !currentChoices?.length || (emoji !== null && !currentChoices.includes(emoji))) {
            err.textContent = 'Reactions are unavailable.'; return;
          }
          const attempt = this.messageAttempts.get(key) || this.messageAttempt(v, key, 'PUT', path,
            { eventId: bubble.eventId, emoji, expectedRevision: own.revision });
          for (const control of list.querySelectorAll('button')) control.disabled = true;
          const result = await this.submitMessageAttempt(v, key, attempt, () => {
            const current = this.actionsFor(v, bubble)?.emoji;
            return current?.length && (emoji === null || current.includes(emoji));
          });
          if (!list.isConnected || !v.live) return;
          const latest = reactionState(result?.data, bubble.eventId);
          if (latest && (!own || latest.revision >= own.revision)) own = latest;
          if (result?.ok && latest) {
            v.list = v.list.map(row => row.eventId === bubble.eventId && (row.reaction?.revision ?? -1) <= latest.revision
              ? { ...row, reaction: latest } : row);
            this.paintBubbles(v);
            v.statusLine.textContent = latest.emoji === null ? 'Reaction cleared.' : `Reaction set to ${latest.emoji}.`;
            closeSheet();
          } else {
            err.textContent = latest ? 'Your reaction changed. Choose again.'
              : this.messageAttempts.has(key) ? 'Could not confirm the reaction. Retry the same change.'
                : 'Could not change your reaction. Open the menu to check it.';
            if (!latest && !this.messageAttempts.has(key)) own = null;
            if (own || this.messageAttempts.has(key)) paint();
          }
        });
        list.append(button);
      }
    };
    err.textContent = pending ? 'Retry the same reaction change.' : own?.emoji ? `Your reaction: ${own.emoji}` : '';
    paint();
  }

  forwardSheet(v, bubble) {
    const err = el('p', { role: 'status' });
    const key = `forward:${refString(v.ref)}:${bubble.eventId}`;
    const list = el('div', { class: 'pin-form' }, err);
    sheet({ title: 'Forward message' }, el('p', { text: 'Choose a conversation to copy this message to.' }), list);
    const paint = () => {
      const actions = this.actionsFor(v, bubble);
      const queued = this.messageAttempts.get(key);
      if (queued && !this.sameActionDevice(queued, this.device.record)) { setKids(list, err); err.textContent = 'The signing browser changed.'; return; }
      const destinations = this.forwardChoices(v, bubble, actions).filter(row =>
        !queued || queued.path === this.sendPath(row.ref) + '/forward');
      setKids(list, err);
      if (!destinations.length) { err.textContent = 'No forwarding destination is available.'; return; }
      for (const destination of destinations) {
        const button = el('button', { class: 'btn-quiet', type: 'button', text: queued ? `Retry: ${destination.title}` : destination.title });
        button.addEventListener('click', async () => {
          const current = this.actionsFor(v, bubble);
          if (!v.live || !this.forwardChoices(v, bubble, current).some(row => row.key === destination.key)) {
            err.textContent = 'That destination is unavailable.'; return;
          }
          const attempt = this.messageAttempt(v, key, 'POST', this.sendPath(destination.ref) + '/forward', {
            sourceConversationKey: v.ref.id, sourceEventId: bubble.eventId, custodianMachineId: current.custodian,
          });
          for (const control of list.querySelectorAll('button')) control.disabled = true;
          const response = await this.submitMessageAttempt(v, key, attempt, () =>
            this.forwardChoices(v, bubble).some(row => row.key === destination.key));
          if (!list.isConnected || !v.live) return;
          if (response?.ok && response.status !== 202 && exactId(response.data?.eventId)) {
            closeSheet();
            v.statusLine.textContent = `Forwarded to ${destination.title}.`;
            return;
          }
          err.textContent = this.messageAttempts.has(key)
            ? 'Could not confirm forwarding. Retry to the same conversation.'
            : 'Could not forward this message.';
          paint();
        });
        list.append(button);
      }
    };
    paint();
  }

  /** Pin or unpin; answers null when the browser is gone, else the words to show (an error, or a platform refusal). */
  async setPinned(v, messageId, pinned) {
    const path = pinsPathOf(v.ref);
    if (!path) return { error: true, text: 'That did not work. Try again.' };
    const json = { messageId, pinned, requestId: newRequestId(this.device.clock.now()), ...(v.ref.kind === 'slack' ? { machine: this.slackMachine(v.ref) || '' } : {}) };
    const r = await this.call('POST', path, { json });
    if (r.gone) return null;
    if (r.ok) { const pins = pinsFrom(r.data); if (pins && v.live) this.setPins(v, pins); }
    return { error: !r.ok, text: pinOutcomeWords(r) };
  }
  pinList(v) {
    const rows = v.pins.map((p) => {
      const open = el('button', { class: 'chat-pin-row-open', type: 'button' }, el('span', { class: 'chat-pin-preview', text: p.preview || 'Pinned message' }),
        el('span', { class: 'chat-pin-by', text: [p.who ? `Pinned by ${p.who}` : 'Pinned', p.fromTelegram ? 'in Telegram' : '', p.pinnedAt ? messageTime(p.pinnedAt) : ''].filter(Boolean).join(' · ') }));
      open.addEventListener('click', async () => { closeSheet(); const ok = await this.jumpTo(v, p.messageId); if (!ok) v.statusLine.textContent = 'That message is further back than the dashboard has loaded.'; });
      const kids = [open];
      if (this.canPin(v)) {
        const un = el('button', { class: 'btn-quiet chat-pin-unpin', type: 'button', text: 'Unpin' });
        un.addEventListener('click', async () => {
          un.disabled = true;
          const words = await this.setPinned(v, p.messageId, false);
          if (words === null) { closeSheet(); return; }
          if (words.error) { un.disabled = false; v.statusLine.textContent = words.text; return; }
          closeSheet();
          if (words.text) v.statusLine.textContent = words.text;
          if (v.pins.length) this.pinList(v);
        });
        kids.push(un);
      }
      return el('li', { class: 'chat-pin-row' }, kids);
    });
    sheet({ title: v.pins.length === 1 ? '1 pinned message' : `${v.pins.length} pinned messages` },
      rows.length ? el('ul', { class: 'chat-pin-list' }, rows) : el('p', { class: 'confirm-text', text: 'Nothing is pinned here.' }));
  }

  // Freeze the list snapshot before this view reports the newest message as read.
  captureVisit(v, row) {
    if (!row || row.remembered || v.visit) return;
    v.visit = row;
    // A deep link can receive history before the conversation list.
    this.resolveUnread(v);
    if (v.firstUnread) this.paintBubbles(v);
    if (!row.readUpTo || (!row.unread && !row.unreadMore && row.unread !== null)) return;
    const count = !row.unread ? 'New messages' : (row.unreadMore ? 'At least ' : '') + row.unread + ' new';
    const jump = el('button', { class: 'btn-quiet chat-first-new', type: 'button', text: 'Jump to first new message' });
    const info = el('span', { role: 'status' });
    const cursor = row.readUpTo;
    const after = p => p.atMs > cursor.atMs || (p.atMs === cursor.atMs && p.id > cursor.id);
    jump.addEventListener('click', async () => {
      if (!v.historyReady) { info.textContent = 'Wait for the messages to load, then try again.'; return; }
      this.pauseSource(v);
      jump.disabled = true;
      const current = () => this.live && v.live && this.view === v && signInFenceMatches(this.authFence);
      try {
        for (let page = 0; current(); page++) {
          const rows = v.list.filter(b => b.pos && !b.id.startsWith('local:'))
            .sort((a, b) => a.pos.atMs - b.pos.atMs || (a.pos.id < b.pos.id ? -1 : a.pos.id > b.pos.id ? 1 : 0));
          if (v.earlier.hidden || rows.some(b => !after(b.pos))) {
            const first = rows.find(b => after(b.pos));
            const node = first && v.nodes.get(first.id);
            if (!node) { info.textContent = 'The first new message is unavailable.'; return; }
            info.textContent = '';
            node.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            node.classList.add('chat-flash');
            this.later(() => node.classList.remove('chat-flash'), 1600);
            return;
          }
          if (page === 5) { info.textContent = 'Tap again to keep looking farther back.'; return; }
          info.textContent = 'Finding the first new message…';
          if (await this.loadEarlier(v, current) !== 'loaded') { info.textContent = 'Couldn’t load earlier messages. Try again.'; return; }
        }
      } catch { info.textContent = 'Couldn’t load earlier messages. Try again.'; }
      finally { jump.disabled = false; }
    });
    const countLabel = el('span', { text: count + ' since your last visit' });
    const actions = el('div', { class: 'chat-list-actions' }, countLabel, jump);
    v.since.append(actions, info);
    const end = Date.parse(row.lastActivity);
    if (this.catchUp && row.unread > 0 && row.unread <= 50 && !row.unreadMore && Number.isFinite(end)) {
      v.since.prepend(countLabel);
      const toggle = el('button', { type: 'button', class: 'btn-quiet chat-catch-up', text: 'Catch me up' });
      const summary = el('p', { class: 'card-line chat-summary', role: 'status', hidden: true });
      actions.append(toggle);
      v.since.append(summary);
      const device = this.device.record;
      const current = () => this.live && v.live && this.view === v && device === this.device.record && signInFenceMatches(this.authFence);
      let ready = false;
      toggle.addEventListener('click', async () => {
        if (toggle.disabled || !current()) return;
        if (ready) {
          summary.hidden = !summary.hidden;
          toggle.textContent = summary.hidden ? 'Catch me up' : 'Hide summary';
          return;
        }
        summary.hidden = false;
        summary.textContent = 'The summary is unavailable. You can still jump to the first new message.';
        if (!v.historyReady || !device?.deviceId) return;
        const messages = v.list.filter(b => b.pos && !b.id.startsWith('local:') && after(b.pos) && b.pos.atMs <= end)
          .sort((a, b) => a.pos.atMs - b.pos.atMs || (a.pos.id < b.pos.id ? -1 : a.pos.id > b.pos.id ? 1 : 0));
        if (messages.length !== row.unread || messages.at(-1)?.pos.atMs !== end ||
            messages.some(b => !b.text.trim() || b.attachments?.length || b.own)) return;
        toggle.disabled = true;
        summary.textContent = 'Summarizing new messages…';
        const r = await this.ctx.post('/inbox/summary', {
          viewer: device.deviceId, machine: row.machine, ref: row.key, start: cursor, end, count: row.unread,
          rows: messages.map(b => ({ ...b.pos, text: b.text })),
        });
        if (!current()) return;
        toggle.disabled = false;
        ready = r.ok && typeof r.data?.summary === 'string' && !!r.data.summary.trim();
        summary.textContent = ready ? r.data.summary : 'The summary is unavailable. You can still jump to the first new message.';
        if (ready) toggle.textContent = 'Hide summary';
      });
    }
    jump.disabled = !v.historyReady;
    v.since.hidden = false;
  }

  async loadEarlier(v, current = () => v.live) {
    const seq = ++v.earlierLoadSeq;
    v.earlier.disabled = true;
    const before = v.ref.kind === 'telegram' ? (v.oldestTs ? String(v.oldestTs) : null) : v.nextBefore;
    this.spent();
    const r = await this.call('GET', this.historyPath(v, { pool: v.ref.kind !== 'slack', before })).catch(() => ({ ok: false }));
    if (seq === v.earlierLoadSeq) v.earlier.disabled = false;
    if (!v.live || !current() || seq !== v.earlierLoadSeq) return 'stale';
    if (r.gone || !r.ok) return 'failed';
    const keep = v.msgs.scrollHeight - v.msgs.scrollTop;
    const top = (n) => n.getBoundingClientRect().top;
    const bubbles = [...v.msgs.children].filter(n => n.dataset.id);
    const start = top(v.msgs);
    const held = bubbles.filter(n => top(n) <= start).at(-1) ?? bubbles[0];
    const place = held && top(held);
    this.applyHistory(v, r.data, { earlier: true, before });
    v.msgs.scrollTop = v.msgs.scrollHeight - keep;
    // The last page hides the button above the messages, and the list moves up: keep the message where it was seen.
    if (held?.isConnected) v.msgs.scrollTop += top(held) - place;
    v.previousTop = v.msgs.scrollTop;
    const after = v.ref.kind === 'telegram' ? (v.oldestTs ? String(v.oldestTs) : null) : v.nextBefore;
    return !v.earlier.hidden && after === before ? 'stalled' : 'loaded';
  }

  pauseSource(v) {
    if (!v.sourceTarget) return;
    v.sourceGeneration++;
    v.sourceAgain = false;
    const day = v.sourceTarget.day;
    v.sourceText.textContent = day ? 'Date navigation paused. ' : 'Original message navigation paused. ';
    v.sourceMore.textContent = day ? 'Return to date' : 'Return to original message';
    v.sourceMore.hidden = false;
  }

  /** Same five-page search batch as pin navigation; further history stays explicitly reachable. */
  async findSource(v) {
    v.findingSource = true;
    try { await this.locateSource(v); }
    finally { v.findingSource = false; }
  }
  async locateSource(v) {
    const target = v.sourceTarget;
    const generation = ++v.sourceGeneration;
    v.sourceAgain = false;
    const current = () => v.live && v.sourceGeneration === generation;
    v.sourceNotice.hidden = !target;
    v.sourceMore.hidden = true;
    if (!target) return;
    const day = target.day;
    const match = () => day
      ? v.list.find(b => b.at && !b.id.startsWith('local:') && new Date(b.at).toDateString() === day)
      : bubbleOf(v.list, target) || v.list.find(b => b.id === target);
    v.sourceText.textContent = day ? 'Looking for messages on ' + day + '…' : 'Looking for the original message…';
    for (let page = 0; page <= 5 && current(); page++) {
      const row = match();
      const node = row ? v.nodes.get(row.id) : null;
      if (node) {
        node.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        node.classList.add('chat-flash');
        this.later(() => node.classList.remove('chat-flash'), 1600);
        v.sourceText.textContent = day || 'Original message';
        return;
      }
      // It can still come with a computer that is late: look again when that is known.
      if (v.earlier.hidden && v.late) { v.sourceAgain = true; return; }
      if (v.earlier.hidden) {
        v.sourceText.textContent = day ? 'No messages for ' + day + ' in the available history.' : 'The original message is not in the available history.';
        return;
      }
      if (page === 5) {
        v.sourceText.textContent = day ? 'No messages for ' + day + ' yet. More history is available. ' : 'The original message has not been found. More history is available. ';
        v.sourceMore.textContent = 'Keep looking'; v.sourceMore.hidden = false;
        return;
      }
      const result = await this.loadEarlier(v, current);
      if (!current()) return;
      // A response can contain the target even when its continuation cursor is stuck.
      if (result === 'stalled' && match()) continue;
      if (result === 'stale') {
        v.sourceText.textContent = day ? 'The date has not been located yet. ' : 'The original message has not been located yet. ';
        v.sourceMore.textContent = 'Keep looking'; v.sourceMore.hidden = false;
        return;
      }
      if (result !== 'loaded') {
        v.sourceText.textContent = 'Could not read earlier messages. ';
        v.sourceMore.textContent = 'Try again'; v.sourceMore.hidden = false;
        return;
      }
    }
  }

  async rename(v, titleEl) {
    const input = el('input', { class: 'chat-input', type: 'text', maxlength: '80', value: titleEl.textContent, 'aria-label': 'Title' });
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    const go = el('button', { class: 'btn-primary', type: 'submit', text: 'Rename' });
    const form = el('form', { class: 'pin-form' }, input, go, err);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const title = validTitle(input.value);
      if (!title) { err.textContent = 'Type a title of 1 to 80 characters.'; return; }
      go.disabled = true;
      const r = await this.call('PATCH', `/mobile/conversations/${encodeURIComponent(v.ref.id)}`, { json: { title, requestId: newRequestId(this.device.clock.now()) } });
      go.disabled = false;
      if (r.gone) { closeSheet(); return; }
      if (!r.ok) { err.textContent = (r.data && (r.data.detail || r.data.error)) || 'That did not work.'; return; }
      closeSheet();
      titleEl.textContent = (r.data && r.data.title) || title;
      this.loadList(false);
    });
    sheet({ title: 'Rename conversation' }, form);
  }

  async remove(v) {
    const go = el('button', { class: 'btn-primary', type: 'button', text: 'Delete' });
    const err = el('p', { class: 'unlock-error', role: 'alert' });
    go.addEventListener('click', async () => {
      go.disabled = true;
      const r = await this.call('DELETE', `/mobile/conversations/${encodeURIComponent(v.ref.id)}`, { json: { requestId: newRequestId(this.device.clock.now()) } });
      if (r.gone) { closeSheet(); return; }
      if (!r.ok) { go.disabled = false; err.textContent = (r.data && (r.data.detail || r.data.error)) || 'That did not work.'; return; }
      closeSheet();
      const ticket = this.saved?.begin(this.device.record, refString(v.ref));
      if (ticket) this.saveSnapshot(v, ticket, []);
      this.rows = this.rows.filter((x) => x.key !== refString(v.ref));
      location.hash = '#/work/chats';
      this.loadList(false);
    });
    sheet({ title: 'Delete this conversation?' }, el('div', { class: 'pin-form' },
      el('p', { class: 'confirm-text', text: 'It is removed from every machine of this agent. This cannot be undone.' }), go, err));
  }

  // ── composer (§4.8) ──
  // Only an unambiguous chat link identifies an open question. A card action is never invoked.
  questions() {
    const links = chatRequestLinks(this.requestHost).flatMap(({ chat, target, requestKey }) => {
      if (!chat.startsWith('#/work/chats?')) return [];
      const query = chat.slice(chat.indexOf('?'));
      const ref = refFromQuery(query);
      const message = messageFromQuery(query);
      if (!ref || (new URLSearchParams(query).has('m') && !message)) return [];
      return [{ chat, ref: refString(ref), message, key: JSON.stringify([target, chat, requestKey]) }];
    });
    return links.filter(q => !links.some(other => other !== q && other.ref === q.ref && other.message === q.message));
  }

  questionPlan(v) {
    if (this.listView !== 'inbox') return null;
    const all = this.questions();
    const index = all.findIndex(q => q.ref === refString(v.ref) && q.message === v.sourceTarget);
    return index < 0 ? null : { after: all.slice(index + 1), hash: location.hash };
  }

  composer(v) {
    const canSend = !(v.ref.kind === 'telegram' && this.status && this.status.telegramSend === false);
    if (!canSend) return el('p', { class: 'card-line chat-readonly', text: telegramReadOnlyNote(this.status) });
    const text = el('textarea', { class: 'chat-compose', rows: '2', placeholder: 'Message', 'aria-label': 'Message' });
    const send = el('button', { class: 'btn-primary chat-send', type: 'button', text: 'Send', disabled: true });
    const pick = el('input', { type: 'file', multiple: true, hidden: true, 'aria-label': 'Attach files' });
    const attach = el('button', { class: 'btn-quiet chat-attach', type: 'button', text: 'Attach' });
    const chosen = el('div', { class: 'chat-chosen' });
    const progress = el('progress', { class: 'chat-progress', max: '100', value: '0', hidden: true });
    v.files = [];
    const quote = el('div', { class: 'chat-reply-preview', hidden: true });
    const quoteText = el('span', {});
    const clearQuote = el('button', { class: 'btn-quiet', type: 'button', text: 'Remove quote' });
    quote.append(quoteText, clearQuote);
    v.selectReply = (bubble) => {
      v.replyTo = bubble;
      quote.hidden = !bubble;
      quoteText.textContent = bubble ? `Replying to: ${bubble.text.slice(0, 180) || 'Message'}` : '';
      if (bubble) text.focus();
    };
    clearQuote.addEventListener('click', () => v.selectReply(null));
    v.textInput = text;
    if (this.restorePendingText?.ref === refString(v.ref)) { text.value = this.restorePendingText.text; this.restorePendingText = null; }
    const advance = el('button', { class: 'btn-primary chat-advance', type: 'button' });
    const label = el('span', { class: 'card-line chat-next-label', role: 'status' });
    const actions = el('div', { class: 'chat-question-actions', hidden: true }, el('div', { class: 'chat-list-actions' }, label, advance));
    let waiting = null;
    let retry = false;
    const refresh = () => {
      const plan = waiting?.plan || this.questionPlan(v);
      const next = plan?.after[0];
      const title = next && (this.rows.find(row => row.key === next.ref)?.title || chatRequestLinks(this.requestHost).find(link => link.chat === next.chat)?.question);
      actions.hidden = !plan;
      send.className = plan ? 'btn-quiet chat-send' : 'btn-primary chat-send';
      const busy = Boolean(v.admitting || waiting);
      send.disabled = busy || !(text.value.trim() || v.files.length);
      advance.disabled = waiting?.held ? v.admitting || waiting.original !== text.value ||
        waiting.files.length !== v.files.length || waiting.files.some((file, i) => v.files[i] !== file) : send.disabled;
      advance.textContent = retry || waiting?.held ? (next ? 'Retry and go to next' : 'Retry and return') : (next ? 'Send and next' : 'Send and return');
      label.textContent = waiting ? waiting.note : (retry ? 'Couldn’t send. Your draft is here. ' : '') +
        (next ? 'Next up after delivery · ' + (title || 'Next question') : 'Last question for now');
    };
    v.refreshQuestion = () => {
      if (!waiting) { refresh(); return; }
      const { id, plan, original, files } = waiting;
      const accepted = this.pendingSnapshot?.accepted;
      if (id && accepted?.entry.requestId === id && accepted.entry.ref === refString(v.ref)) waiting.data = accepted.data;
      const saved = this.pendingSnapshot?.entries.find(e => e.requestId === id);
      const data = waiting.data;
      const bubble = data?.messageId && v.list.find(b => b.side === 'right' && (b.messageId === String(data.messageId) || (data.eventId && b.id === data.eventId)));
      const state = bubble?.deliveryState || data?.deliveryState || data?.outcome;
      const handled = ['intercepted', 'sentinel-pause', 'sentinel-kill', 'deduped', 'a2a-handled'].includes(state);
      waiting.held = saved?.phase === 'held' && saved.holdCode === 'refused' ? saved : null;
      if (state === 'refused' || state === 'failed') {
        waiting = null;
        retry = true;
      } else if (state === 'delivered' || handled) {
        waiting = null;
        retry = false;
        const unchanged = original === text.value && files.length === v.files.length && files.every((file, i) => v.files[i] === file);
        if (unchanged) { text.value = ''; v.files = []; addFiles([]); }
        if (handled) { refresh(); return; }
        v.statusLine.textContent = 'Reply delivered.';
        if (unchanged && this.live && v.live && this.view === v && this.listView === 'inbox' &&
            location.hash === plan.hash && signInFenceMatches(this.authFence)) {
          const open = this.questions();
          const next = plan.after.find(q => open.some(item => item.key === q.key));
          const destination = next?.chat || '#/work/chats';
          this.deliveredTo = destination;
          location.hash = destination;
        }
      } else if (saved?.phase === 'held') {
        waiting.note = saved.holdCode === 'refused' ? 'Couldn’t send. Your draft is here. Retry the saved reply or review Saved messages.' :
          'Delivery is unconfirmed. Check Saved messages before retrying.';
      } else if (data) waiting.note = ['forwarded', 'waiting', 'pending', 'queued', 'sending'].includes(state)
        ? 'Sending…' : 'Delivery is unconfirmed. Check this conversation before retrying.';
      refresh();
    };
    text.addEventListener('input', () => {
      v.draftTouched = true;
      // An edited draft must never be cleared or sent as the saved request.
      if (waiting && text.value !== waiting.original) waiting = null;
      retry = false;
      refresh();
    });
    text.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); if (!send.disabled) send.click(); }
    });
    attach.addEventListener('click', () => pick.click());
    // One way in for every file: the Attach picker, a paste and a drop (Telegram parity M6/M7).
    const addFiles = (files) => {
      const all = [...v.files, ...files];
      const ok = checkFiles(all, this.status && this.status.limits);
      if (!ok.ok) { v.statusLine.textContent = ok.reason; return; }
      v.files = all;
      setKids(chosen, v.files.map((f, i) => {
        const x = el('button', { class: 'btn-quiet chat-unpick', type: 'button', text: '×', 'aria-label': `Remove ${f.name}` });
        x.addEventListener('click', () => { v.files.splice(i, 1); addFiles([]); });
        return el('span', { class: 'chat-file-chip' }, el('span', { text: `${f.name} · ${humanSize(f.size)}` }), x);
      }));
      refresh();
    };
    pick.addEventListener('change', () => {
      const files = Array.from(pick.files || []);
      pick.value = '';
      addFiles(files);
    });
    // A pasted screenshot or copied file joins the tray; pasted text stays ordinary text.
    text.addEventListener('paste', (ev) => {
      const pasted = pastedFiles(ev.clipboardData);
      if (!pasted.length) return;
      ev.preventDefault();
      addFiles(pasted);
      text.focus();
    });
    const submit = async (plan) => {
      if (v.admitting || waiting) return;
      const originalText = text.value;
      const body = originalText.trim();
      const files = v.files.slice();
      if (!body && !files.length) return;
      // Quoted sends are not carried by the durable outbox yet (decision A, PR 3881): the Reply
      // action stays dormant behind its capability, and a quote that is somehow selected keeps the draft.
      if (v.replyTo) {
        v.statusLine.textContent = 'Quoted reply is unavailable. You can keep your draft or remove the quote.';
        return;
      }
      v.admitting = true; refresh();
      try {
        if (body && detectCredentialShape(body).detected) {
          const choice = await credentialChoice();
          if (choice === 'drop') { location.hash = '#/people/secrets'; return; }
          if (choice !== 'send') return;
        }
        const saved = await this.send(v, body, files, progress, box);
        if (!saved) return;
        if (plan) {
          waiting = { plan, original: originalText, files, id: saved.entry?.requestId, data: saved.direct,
            note: 'Waiting for delivery. Your draft is here.' };
          v.refreshQuestion();
          return;
        }
        retry = false;
        // A newer draft or attachment selection belongs to the person still typing.
        if (text.value === originalText) text.value = '';
        const queued = new Map();
        for (const file of files) queued.set(file, (queued.get(file) || 0) + 1);
        v.files = v.files.filter((file) => { const count = queued.get(file) || 0; if (!count) return true; queued.set(file, count - 1); return false; });
        addFiles([]);
      } catch (error) {
        if (v.live) v.statusLine.textContent = String(error?.code || '').startsWith('live-stop-') ? error.message : 'This message could not be saved. Your draft and selected files are still here.';
      } finally { v.admitting = false; refresh(); }
    };
    send.addEventListener('click', () => submit(null));
    advance.addEventListener('click', async () => {
      if (waiting?.held && !v.admitting) {
        v.admitting = true;
        refresh();
        try { await this.outbox.resume(waiting.held); }
        catch { v.statusLine.textContent = 'Couldn’t retry. Your draft is here.'; }
        finally { v.admitting = false; refresh(); }
        return;
      }
      const plan = this.questionPlan(v);
      if (plan) void submit(plan);
    });
    const box = el('div', { class: 'chat-composer' }, quote, chosen, progress, actions, el('div', { class: 'chat-compose-row' }, attach, pick, text, send));
    // Files dropped anywhere on the open conversation (its messages or the composer) join the tray.
    let depth = 0;
    const over = (on) => box.classList.toggle('dropping', on);
    for (const t of [box, v.msgs].filter(Boolean)) {
      t.addEventListener('dragenter', (ev) => { if (!carriesFiles(ev.dataTransfer)) return; ev.preventDefault(); depth++; over(true); });
      t.addEventListener('dragover', (ev) => { if (!carriesFiles(ev.dataTransfer)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; over(true); });
      t.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) over(false); });
      t.addEventListener('drop', (ev) => {
        if (!carriesFiles(ev.dataTransfer)) return;
        ev.preventDefault(); depth = 0; over(false);
        const files = Array.from(ev.dataTransfer.files || []);
        if (files.length) { addFiles(files); text.focus(); }
      });
    }
    refresh();
    return box;
  }

  async ensureOutbox() {
    if (this.outbox?.active) return this.outbox;
    if (this.outboxStart) return this.outboxStart;
    this.outboxStart = (async () => {
      const running = getConsoleOutbox();
      const controller = running || await beginConsoleOutbox({ bearer });
      if (!this.live) return controller;
      // It started with the page, before this browser was set up: let it find the new key now.
      if (running && !running.record) void running.reconnect();
      this.outbox = controller;
      this.outboxError = null;
      this.outboxUnsubscribe?.();
      this.outboxUnsubscribe = controller.subscribe((snapshot) => {
        if (!this.live) return;
        this.pendingSnapshot = snapshot;
        this.paintPendingSends();
        this.syncPending();
      });
      return controller;
    })();
    try { return await this.outboxStart; }
    finally { this.outboxStart = null; }
  }
  async send(v, text, files, progress, box) {
    const record = this.device.record;
    let outbox;
    try { outbox = await this.ensureOutbox(); }
    catch (error) {
      if (isOutboxStorageFailure(error) && !files.length && signInFenceMatches(this.authFence)) {
        const ref = v.ref;
        const path = ref.kind === 'app' ? `/mobile/chat/app/${encodeURIComponent(ref.id)}` : ref.kind === 'telegram' ? `/mobile/chat/${encodeURIComponent(ref.id)}` : `/mobile/chat/slack/${encodeURIComponent(ref.id)}`;
        const accepted = await tryLiveStop({ device: this.device, record, path, text, requestId: newRequestId(this.device.clock.now()),
          slackHolder: ref.kind === 'slack' ? this.slackMachine(ref) : null, isCurrent: () => this.live && v.live && signInFenceMatches(this.authFence) });
        if (accepted) { rememberOwn(this.ownIds, record.deviceId, String(accepted.messageId)); this.refreshOpen(v); return { direct: accepted }; }
      }
      throw error;
    }
    const result = await outbox.submit({ record, status: this.status, ref: refString(v.ref), text, files,
      requestTime: this.device.clock.now(), slackHolder: v.ref.kind === 'slack' ? this.slackMachine(v.ref) : null,
      mediaRef: mediaRefFor(v.ref, v.slackKey), isCurrent: () => this.live && v.live && outbox.active && signInFenceMatches(this.authFence) });
    if (result.entry) {
      this.syncPending();
      this.scrollToEnd(v);
    } else if (result.direct) {
      rememberOwn(this.ownIds, record.deviceId, String(result.direct.messageId));
      this.refreshOpen(v);
    }
    return result;
  }
  /** The conversation's chat route: message actions (reply previews, reactions, forward) build on it. */
  sendPath(ref) {
    if (ref.kind === 'app') return `/mobile/chat/app/${encodeURIComponent(ref.id)}`;
    if (ref.kind === 'telegram') return `/mobile/chat/${encodeURIComponent(ref.id)}`;
    return `/mobile/chat/slack/${encodeURIComponent(ref.id)}`;
  }
  syncPending() {
    const v = this.view;
    const snapshot = this.pendingSnapshot;
    if (!v?.live || !snapshot) return;
    const entries = snapshot.entries.filter((e) => e.ref === refString(v.ref));
    const ids = new Set(entries.map((e) => `local:${e.requestId}`));
    const accepted = snapshot.accepted;
    let list = v.list.filter((b) => !b.outboxPending || ids.has(b.id));
    if (accepted && accepted.entry.ref === refString(v.ref) && this.lastOutboxAcceptance !== accepted.entry.requestId) {
      this.lastOutboxAcceptance = accepted.entry.requestId;
      rememberOwn(this.ownIds, accepted.entry.actor.deviceId, String(accepted.data.messageId));
      this.refreshOpen(v);
    }
    for (const e of entries) {
      // An app send's server id, from the signing device and the request id: known before the first paint.
      const deviceId = e.actor?.deviceId;
      const exact = v.ref.kind === 'app' && typeof deviceId === 'string' && deviceId && typeof e.requestId === 'string' && e.requestId
        ? appMessageIdFor(deviceId, e.requestId) : null;
      list = mergeBubbles(list, [{ id: `local:${e.requestId}`, messageId: null, appCopyMessageId: exact, side: 'right', who: null, text: e.text,
        at: new Date(e.firstSentAt).toISOString(), attachments: (e.files || []).map((f) => ({ sha256: '', filename: f.filename, size: f.size, blobType: 'application/octet-stream', display: 'file' })),
        // warning-exempt: the bubble has no control of its own; a held send is acted on with the Resume and Use text buttons in this page's saved-messages panel
        delivery: { label: e.phase === 'held' ? e.reason || 'Saved here — needs review' : 'Saved here — waiting for acceptance', tone: e.phase === 'held' ? 'attn' : 'plain' },
        mark: null, outboxPending: true, final: false }]);
    }
    this.setBubbles(v, list);
  }
  paintPendingSends() {
    if (!this.pendingEl) return;
    const snapshot = this.pendingSnapshot;
    if (this.outboxError || snapshot?.error) {
      this.pendingEl.hidden = false;
      setKids(this.pendingEl, el('p', { class: 'card-line', text: 'Saved-message storage could not be read. New drafts stay in place if they cannot be saved.' }));
      return;
    }
    const rows = snapshot?.entries || [];
    this.pendingEl.hidden = !rows.length;
    if (!rows.length) { setKids(this.pendingEl); return; }
    const heading = el('p', { class: 'card-line', text: `${rows.length} saved ${rows.length === 1 ? 'message' : 'messages'} for this browser identity` });
    const noLock = !this.outbox?.locks?.request;
    const limit = noLock ? el('p', { class: 'card-line', text: 'Automatic recovery needs a browser update. To send a saved message now, use its Resume original request button.' }) : null;
    const visible = this.pendingVisible || 25; // Presentation window only; all saved rows remain in the store.
    const cards = rows.slice(0, visible).map((entry) => {
      const ref = parseConversationRef(entry.ref);
      const open = el('a', { class: 'btn-quiet', href: hashFor(ref), text: 'Check conversation' });
      const actions = el('div', { class: 'chat-list-actions' }, open);
      const unsafe = ['stop', 'legacy', 'identity', 'expired', 'conflict', 'unknown', 'storage'].includes(entry.holdCode);
      if (!unsafe) {
        const resume = el('button', { class: 'btn-quiet', type: 'button', text: 'Resume original request' });
        resume.addEventListener('click', async () => { resume.disabled = true; try { await this.outbox.resume(entry); } finally { if (this.live) resume.disabled = false; } });
        actions.append(resume);
      }
      const predecessor = rows.find((e) => e.requestId === entry.predecessorId);
      if (entry.holdCode === 'ordering' && predecessor?.phase === 'held') {
        const first = el('button', { class: 'btn-quiet', type: 'button', text: 'Send before this held message' });
        first.addEventListener('click', () => { void this.outbox.resume(entry, { bypassPredecessorIds: [predecessor.requestId] }); });
        actions.append(first);
      }
      if (unsafe) {
        const use = el('button', { class: 'btn-quiet', type: 'button', text: 'Use text in composer' });
        use.addEventListener('click', () => {
          const apply = () => {
            if (!this.live) return;
            if (this.view?.live && refString(this.view.ref) === entry.ref) { this.view.textInput.value = entry.text; this.view.textInput.dispatchEvent(new window.Event('input')); this.view.textInput.focus(); }
            else { this.restorePendingText = { ref: entry.ref, text: entry.text }; location.hash = hashFor(ref); }
          };
          const view = this.view;
          const same = view?.live && refString(view.ref) === entry.ref;
          const draft = view?.textInput?.value || '';
          if ((draft.trim() && (!same || draft !== entry.text)) || (!same && view?.files?.length)) {
            const keep = el('button', { class: 'btn-primary', type: 'button', text: 'Keep current draft' });
            const replace = el('button', { class: 'btn-quiet', type: 'button', text: 'Use saved text' });
            keep.addEventListener('click', closeSheet);
            replace.addEventListener('click', () => { closeSheet(); apply(); });
            sheet({ title: 'Replace your current draft?' }, el('p', { text: same
              ? 'The saved text will replace your current unsent text. Your selected files stay in place.'
              : 'Opening the saved text will leave this conversation and discard its unsent draft and selected files.' }), keep, replace);
          } else apply();
        });
        actions.append(use);
      }
      if (entry.files?.length) {
        const recover = el('button', { class: 'btn-quiet', type: 'button', text: 'Save file copies' });
        recover.addEventListener('click', () => { void this.savePendingFiles(entry); });
        actions.append(recover);
      }
      const remove = el('button', { class: 'btn-quiet', type: 'button', text: 'Remove saved copy' });
      remove.addEventListener('click', () => {
        const confirm = el('button', { class: 'btn-primary', type: 'button', text: 'Remove this saved copy' });
        const result = el('p', { class: 'card-line', role: 'status' });
        confirm.addEventListener('click', async () => {
          confirm.disabled = true;
          try {
            if (await this.outbox.remove(entry)) closeSheet();
            else result.textContent = 'The saved message changed while it was being removed. Retry removal.';
          } catch { result.textContent = 'Removal could not be confirmed. Your saved copy may remain. Retry removal.'; }
          finally { confirm.disabled = false; }
        });
        sheet({ title: 'Remove saved copy?' }, el('p', { text: 'This removes saved text and files from this browser. It does not recall a message already accepted by the agent.' }), confirm, result);
      });
      actions.append(remove);
      return el('div', { class: 'chat-pending-entry' }, el('p', { class: 'card-line', text: entry.text || `${entry.files?.length || 0} selected files` }),
        el('p', { class: 'card-line chat-muted', text: entry.reason || 'Saved here. It has not yet been accepted by the agent.' }), actions);
    });
    const m = snapshot.metrics;
    const metrics = m && !m.unknown ? el('p', { class: 'card-line chat-muted', text: `${m.admitted} saved; ${m.accepted} accepted during this sign-in.` }) : null;
    const more = rows.length > visible ? el('button', { class: 'btn-quiet', type: 'button', text: 'Show more saved messages' }) : null;
    if (more) more.addEventListener('click', () => { this.pendingVisible = visible + 25; this.paintPendingSends(); });
    setKids(this.pendingEl, heading, limit, ...cards, more, metrics);
  }
  async savePendingFiles(entry) {
    const status = el('p', { class: 'card-line', role: 'status', text: 'Preparing your saved files…' });
    const links = el('div', { class: 'chat-list-actions' });
    const urls = [];
    let open = true;
    const cleanup = () => {
      open = false;
      for (const url of urls) { URL.revokeObjectURL(url); this.blobUrls.delete(url); }
    };
    const fileSheet = sheet({ title: 'Save file copies', onClose: cleanup }, status, links);
    fileSheet.classList.add('chat-file-recovery-sheet');
    try {
      for (let i = 0; i < entry.files.length; i++) {
        const file = await this.outbox.recoverFile(entry, i);
        if (!open || !this.live || !file) return;
        const url = URL.createObjectURL(file.blob);
        urls.push(url); this.blobUrls.add(url);
        links.append(el('a', { class: 'btn-quiet', href: url, download: file.filename, text: `Save ${file.filename}` }));
      }
      if (open && this.live) status.textContent = 'These are your local file copies. Saving them does not send or remove the original message.';
    } catch {
      if (open && this.live) status.textContent = 'The saved files could not be opened. Check whether the original message was accepted, or retry opening the local copies.';
    }
  }
  refreshOpen(v) { if (v.live) this.pollNow(v); }
  resumeUnfinished(v) { this.syncPending(); }
  clearUnfinished() { try { sessionStorage.removeItem(UNFINISHED_KEY); } catch { /* durable legacy retirement still applies */ } }

  async catchupRead(path) {
    const controller = this.abortable();
    const timer = globalThis.setTimeout(() => controller.abort(), 20_000);
    try { return await this.call('GET', path, { signal: controller.signal }); }
    catch { return { ok: false, status: 0, data: null }; }
    finally { globalThis.clearTimeout(timer); this.aborts.delete(controller); }
  }
  catchupFinishedWith(r, view) {
    const definite = (r.status > 0 && r.status < 500) || (r.status === 503 && ['native-conversations-off', 'browser-devices-off', 'slack-owner-unset', 'chat-unavailable'].includes(r.data?.error));
    if (definite && !r.ok) {
      if ([401, 403, 410].includes(r.status)) this.saved?.end(true);
      const text = r.data?.detail || (r.status === 404 ? 'This conversation is not available here.' : 'Conversations are not available with this sign-in right now.');
      if (view?.live) view.statusLine.textContent = text;
      else if (this.failedEl) { this.failedEl.textContent = text; this.failedEl.hidden = false; }
    }
    return definite;
  }
  async reconnectPage() {
    if (!this.live) return false;
    if (!this.pageEl) {
      await this.start();
      if (!this.pageEl) return this.startOutcome !== 'network';
    }
    const view = this.view;
    const list = await this.catchupRead(this.listPath(false, LIST_PAGE_SIZE));
    if (!this.live) return false;
    if (!list.ok) return this.catchupFinishedWith(list, view);
    this.applyList(list.data, false, LIST_PAGE_SIZE, true);
    if (view?.live) {
      const path = this.historyPath(view, { pool: view.ref.kind !== 'slack' });
      const history = await this.historyRequest(view, path, () => this.catchupRead(path));
      if (!this.live || this.view !== view || !view.live) return false;
      if (history.gone) return false;
      if (!history.ok) return this.catchupFinishedWith(history, view);
      this.applyHistory(view, history.data);
      if (view.ref.kind === 'app') {
        const ref = refString(view.ref);
        let cursor = this.cursors.get(ref) || '';
        for (;;) {
          const events = await this.catchupRead(`/mobile/chat/app/${encodeURIComponent(view.ref.id)}/events?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
          if (!this.live || this.view !== view) return false;
          if (events.status === 404) break; // Older servers use the actual history read above.
          if (!events.ok) return this.catchupFinishedWith(events, view);
          this.applyResult({ mode: 'events', ref, data: events.data });
          const next = events.data?.cursor;
          if (typeof next === 'string') this.cursors.set(ref, next);
          if ((events.data?.events || []).length < 100) break;
          if (!next || next === cursor) return false;
          cursor = next;
        }
      }
    }
    void this.outbox?.reconnect(); // Upload duration is separate from received-history catch-up.
    return true;
  }

  openAttachmentSheet(v) {
    const path = `/mobile/chat/app/${encodeURIComponent(v.ref.id)}/attachments`;
    const record = this.device.record;
    const authorization = bearer();
    let current = true;
    let request = null;
    let open = null;
    let openButton = null;
    let playback = null;
    let kind = null;
    let incomplete = false;
    let incoming = null;
    const controls = el('div', { class: 'chat-attachment-types', role: 'group', 'aria-label': 'Attachment type' });
    const status = el('p', { role: 'status' });
    const results = el('div', { class: 'chat-attachment-results' });
    const preview = el('div', { class: 'chat-attachment-preview' });
    const alive = () => current && v.live && this.view === v && this.device.record === record && bearer() === authorization;
    const clearOpen = () => {
      open?.abort();
      open = null;
      if (openButton) openButton.disabled = false;
      openButton = null;
      setKids(preview);
      if (playback) URL.revokeObjectURL(playback);
      playback = null;
    };
    const clear = () => {
      request?.abort();
      request = null;
      clearOpen();
      setKids(results);
    };
    const retry = (label, action) => el('button', { class: 'btn-quiet', type: 'button', text: label, onclick: action });

    const openFile = async (page, file, button) => {
      clearOpen();
      const attempt = new AbortController();
      open = attempt;
      openButton = button;
      const query = new URLSearchParams({ replicaBinding: page.replicaBinding, openToken: file.openToken });
      button.disabled = true;
      try {
        const response = await this.device.signedFetch('GET', `${path}/${file.attachmentId}/content?${query}`, { signal: attempt.signal });
        if (!alive() || open !== attempt) return;
        if (response.status === 401 || response.status === 403) { closeSheet(); return; }
        if (response.status === 409) {
          clear();
          status.textContent = 'The connected computer changed.';
          setKids(results, retry('Refresh', () => load(null, true)));
          return;
        }
        if (!response.ok) {
          const failure = await response.json().catch(() => null);
          if (!alive() || open !== attempt) return;
          if (failure?.error === 'unknown-conversation' || failure?.error === 'attachment-browse-off' || failure?.error === 'media-off') {
            closeSheet();
            return;
          }
          const unavailable = failure?.error === 'attachment-unavailable';
          button.textContent = unavailable ? 'File unavailable' : 'Retry';
          button.setAttribute('aria-label', unavailable ? `File unavailable: ${file.filename}` : `Retry opening ${file.filename}`);
          button.disabled = unavailable;
          openButton = null;
          return;
        }
        if (Number(response.headers.get('content-length')) !== file.size) throw new Error('Unexpected attachment length');
        const bytes = await response.arrayBuffer();
        if (!alive() || open !== attempt) return;
        if (bytes.byteLength !== file.size) throw new Error('Incomplete attachment');
        const media = attachmentView(file);
        playback = URL.createObjectURL(new Blob([bytes], { type: media.blobType }));
        const holder = el('span');
        setKids(preview, holder);
        this.showMedia(media, preview, holder, playback, { autoSave: false });
        button.disabled = false;
        openButton = null;
      } catch {
        if (alive() && open === attempt) {
          button.textContent = 'Retry';
          button.setAttribute('aria-label', `Retry opening ${file.filename}`);
          button.disabled = false;
        }
      }
    };

    const load = async (cursor, reset = false) => {
      clear();
      if (reset) incomplete = false;
      incoming = cursor;
      const attempt = new AbortController();
      request = attempt;
      const requestedKind = kind;
      status.textContent = 'Loading attachments…';
      let page;
      for (let read = 0; read < 3; read++) {
        if (document.visibilityState !== 'visible') { pauseWalk(); return; }
        const query = new URLSearchParams({ kind: requestedKind });
        if (incoming) query.set('cursor', incoming);
        let response;
        try {
          this.spent();
          response = await this.device.call('GET', `${path}?${query}`, { signal: attempt.signal });
        } catch {
          response = null;
        }
        if (!alive() || request !== attempt) return;
        if (response?.status === 401 || response?.status === 403 || ['unknown-conversation', 'media-off', 'attachment-browse-off'].includes(response?.data?.error)) {
          closeSheet();
          return;
        }
        page = response?.ok ? readAttachmentBrowsePage(response.data, requestedKind) : null;
        if (!page) {
          request = null;
          status.textContent = response?.status === 429 ? 'Attachments are busy. Try again shortly.' : 'Attachments are unavailable right now.';
          const retryCursor = incoming;
          setKids(results, retry('Retry', () => load(retryCursor)));
          return;
        }
        if (v.attachmentSheet.context !== page.attachmentContext) {
          v.attachmentSheet.context = page.attachmentContext;
          v.attachmentSheet.contextAt = now();
        }
        incomplete ||= page.coverage === 'incomplete';
        incoming = page.nextCursor;
        if (page.rows.length || !incoming) break;
      }
      request = null;
      const entries = page.rows.flatMap(row => row.attachments.map(file => {
        const button = retry('Open', () => openFile(page, file, button));
        button.setAttribute('aria-label', `Open ${file.filename}`);
        const box = el('div', { class: 'chat-file chat-attachment-entry' },
          el('span', { class: 'chat-file-name', text: file.filename }),
          el('time', { datetime: row.at, text: messageTime(row.at) }), button);
        return box;
      }));
      status.textContent = incomplete ? 'Some records could not be checked.'
        : entries.length ? '' : page.nextCursor ? 'No matching attachments found on this page.' : 'No matching attachments found during this browse.';
      setKids(results, entries, page.nextCursor
        ? retry('Older', () => load(page.nextCursor))
        : retry('Refresh', () => load(null, true)));
    };

    const pauseWalk = () => {
      if (!request) return;
      request.abort();
      request = null;
      const retryCursor = incoming;
      status.textContent = 'Attachment browsing paused.';
      setKids(results, retry('Continue', () => load(retryCursor)));
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') pauseWalk();
    };

    const kinds = [['photo', 'Photos'], ['video', 'Videos'], ['voice', 'Voice'], ['file', 'Files']];
    const kindButtons = kinds.map(([value, label]) => retry(label, () => {
      kind = value;
      for (const [index, button] of kindButtons.entries()) button.setAttribute('aria-pressed', String(kinds[index][0] === kind));
      void load(null, true);
    }));
    for (const button of kindButtons) button.setAttribute('aria-pressed', 'false');
    controls.append(...kindButtons);
    const onStorage = event => {
      if ((event.key === TOKEN_KEY || event.key === null) && bearer() !== authorization) closeSheet();
    };
    sheet({ title: 'Attachments', onClose: () => {
      current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
      clear();
      v.attachmentSheet = false;
    } }, controls, status, results, preview);
    v.attachmentSheet = { record, authorization, openedAt: now() };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
  }

  // ── media display (§4.8) ──
  attachmentNode(v, a) {
    const label = `${a.filename}${a.size ? ` · ${humanSize(a.size)}` : ''}`;
    const box = el('div', { class: `chat-file chat-file-${a.display}` });
    if (!a.sha256) { box.append(el('span', { class: 'chat-file-name', text: label })); return box; }
    const btn = el('button', { class: 'btn-quiet chat-file-load', type: 'button', text: a.display === 'image' ? 'Loading image…' : a.display === 'file' ? `Download ${label}` : `Play ${label}` });
    box.append(btn);
    const load = () => this.queueMedia(v, a, box, btn);
    btn.addEventListener('click', load);
    if (a.display === 'image') {
      if (typeof IntersectionObserver === 'function') {
        if (!this.observer) this.observer = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { this.observer.unobserve(e.target); const f = e.target.__chatLoad; if (f) f(); } });
        box.__chatLoad = load;
        this.observer.observe(box);
      } else load();
    }
    return box;
  }

  /** `whole`: the picture itself; a list of messages asks for a small copy of it. */
  queueMedia(v, a, box, btn, whole = false) {
    if (box.__loading) return;
    box.__loading = true;
    // A tapped picture goes before the small ones that are still to come.
    v.mediaQueue[whole ? 'unshift' : 'push']({ a, box, btn, whole, started: now() });
    this.pumpMedia(v);
  }
  async pumpMedia(v) {
    while (v.live && v.mediaInFlight < 3 && v.mediaQueue.length) {
      const job = v.mediaQueue.shift();
      v.mediaInFlight++;
      this.fetchMedia(v, job).finally(() => { v.mediaInFlight--; if (v.live) this.pumpMedia(v); });
    }
  }
  async fetchMedia(v, job) {
    const { a, box, btn, whole } = job;
    const open = () => this.openPicture(v, a);
    const cached = v.media.get(a.sha256) || (whole ? undefined : v.media.get(`small:${a.sha256}`));
    if (cached) { this.showMedia(a, box, btn, cached, { open: whole ? null : open }); return; }
    const ask = a.display === 'image' && !whole ? '&preview=1' : '';
    const ref = mediaRefFor(v.ref, v.slackKey);
    if (!ref) { btn.textContent = 'Not available here'; return; }
    let r;
    const save = a.display === 'image' && this.saved?.media(this.device.record, refString(v.ref), a.sha256, a.savedId);
    try { r = await this.device.signedFetch('GET', `/mobile/media/${encodeURIComponent(a.sha256)}?ref=${encodeURIComponent(ref)}${ask}`, { signal: v.abort.signal }); } catch { box.__loading = false; btn.textContent = 'Retry'; return; }
    const remember = bytes => {
      const saved = v.savedWrite;
      // Serialize background saves to avoid buffering several encrypted histories at once.
      v.pictureWrite = Promise.resolve(v.pictureWrite).then(() => save(bytes, saved)).catch(() => {
        // @silent-fallback-ok: a missing optional copy never changes live media.
      });
    };
    if (save && (r.status === 403 || r.status === 410)) {
      v.earlyPictures?.delete(a.sha256);
      remember(null);
    } else if (save && r.status === 404) {
      // A temporarily unreachable holder also returns 404. Leave the live
      // retry button independent of reading the reason for the failure.
      v.pictureWrite = Promise.resolve(v.pictureWrite).then(async () => {
        if ((await r.json())?.error !== 'not-found') return;
        await save(null);
      }).catch(() => {
        // @silent-fallback-ok: an unreadable answer does not establish removal.
      });
    }
    if (!v.live) return;
    if (r.status === 202) {
      const d = await r.json().catch(() => ({}));
      if (now() - job.started > 60_000) { box.__loading = false; btn.textContent = 'Still copying from another machine — Retry'; return; }
      btn.textContent = 'Copying from another machine…';
      this.later(() => { v.mediaQueue.push(job); this.pumpMedia(v); }, Number(d.retryAfterMs) || 2000);
      return;
    }
    if (r.status === 429) { const ra = Number(r.headers.get('Retry-After')); this.later(() => { v.mediaQueue.push(job); this.pumpMedia(v); }, Number.isFinite(ra) ? ra * 1000 : 2000); return; }
    if (r.status === 401) { box.__loading = false; await this.handle401(); return; }
    if (!r.ok) { box.__loading = false; btn.textContent = 'Not available — Retry'; return; }
    // Only the allowlisted types become viewable; the blob's type comes from that list, never the response.
    const variant = ask ? r.headers.get('X-Instar-Media-Variant') : null;
    const small = variant === 'preview';
    const bytes = await r.arrayBuffer();
    const blob = new Blob([bytes], { type: small ? 'image/jpeg' : blobTypeFor(a.blobType) });
    if (!v.live) return;
    const url = URL.createObjectURL(blob);
    this.blobUrls.add(url);
    if (save && ask && (small || (variant == null && bytes.byteLength <= 200_000))) {
      // A quick local read can paint before the first complete history arrives.
      if (v.savedWrite) remember(bytes);
      else (v.earlyPictures ||= new Map()).set(a.sha256, () => remember(blob));
    }
    v.media.set(small ? `small:${a.sha256}` : a.sha256, url);
    this.showMedia(a, box, btn, url, { open: whole ? null : open });
  }
  /** The picture itself, in a sheet over the conversation. */
  openPicture(v, a) {
    const box = el('div', { class: 'chat-picture' });
    const btn = el('button', { class: 'btn-quiet chat-file-load', type: 'button', text: 'Loading image…' });
    const load = () => this.queueMedia(v, a, box, btn, true);
    btn.addEventListener('click', load);
    box.append(btn);
    pictureSheet(a.filename, box);
    load();
  }
  showMedia(a, box, btn, url, { autoSave = true, open = null } = {}) {
    let node;
    if (a.display === 'image') {
      node = el('img', { class: 'chat-img', src: url, alt: a.filename });
      if (open) node = el('button', { class: 'chat-img-open', type: 'button', 'aria-label': `Open ${a.filename}`, onclick: open }, node);
    }
    else if (a.display === 'video') node = el('video', { class: 'chat-video', src: url, controls: true });
    else if (a.display === 'audio') node = el('audio', { class: 'chat-audio', src: url, controls: true });
    else node = el('a', { class: 'btn-quiet chat-download', href: url, download: a.filename, text: `Save ${a.filename}` });
    if (a.display === 'image' && this.view?.msgs?.contains(box)) { void this.showPictureInChat(this.view, btn, node); return; }
    btn.replaceWith(node);
    if (a.display === 'file' && autoSave) node.click();
  }

  /** A picture takes its whole height at once, and a reader at the end stays there. */
  async showPictureInChat(v, btn, node) {
    const img = node.querySelector('img') || node;
    await img.decode?.().catch(() => { /* A broken picture is shown as the browser shows it. */ });
    if (!v.live || !btn.isConnected) return;
    const atEnd = this.atChatEnd(v);
    btn.replaceWith(node);
    if (atEnd) this.scrollToEnd(v);
  }

  // ── one poller per browser (§4.8) ──
  post(msg) { if (this.channel) { try { this.channel.postMessage(msg); } catch { /* closed */ } } }
  spent() { if (this.leader) this.scheduler.spend(now()); else this.post({ type: 'spent', at: now() }); }

  startPolling() {
    if (this.channel || this.announceTimer) return;
    if (typeof BroadcastChannel === 'function') {
      this.channel = new BroadcastChannel(CHANNEL);
      this.channel.onmessage = (ev) => this.onMessage(ev.data || {});
    }
    this.onVisibility = () => {
      if (document.visibilityState === 'visible') { this.announce(); this.seekLeadership(); }
      else { this.post({ type: 'withdraw', tab: this.tabId }); this.releaseLeadership(); }
    };
    this.onFocus = () => { this.focusedAt = now(); this.announce(); if (this.view) { this.pollNow(this.view); this.maybeMarkRead(this.view); } };
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('focus', this.onFocus);
    this.announceTimer = setInterval(() => { if (this.live && document.visibilityState === 'visible') this.announce(); }, ANNOUNCE_EVERY_MS);
    this.announce();
    if (document.visibilityState === 'visible') this.seekLeadership();
  }

  myAnnouncement() {
    return { type: 'announce', tab: this.tabId, ref: this.view ? refString(this.view.ref) : null, at: now(), focusedAt: this.focusedAt, focused: Boolean(document.hasFocus && document.hasFocus()) };
  }
  announce() {
    if (!this.live || document.visibilityState !== 'visible') return;
    const a = this.myAnnouncement();
    this.announcements.set(this.tabId, a);
    this.post(a);
    if (this.leader) this.replan();
  }

  onMessage(m) {
    if (!this.live) return;
    if (m.type === 'announce' && m.tab) { this.announcements.set(m.tab, m); if (this.leader) this.replan(); }
    else if (m.type === 'withdraw' && m.tab) { this.announcements.delete(m.tab); if (this.leader) this.replan(); }
    else if (m.type === 'who') this.announce();
    else if (m.type === 'spent' && this.leader) this.scheduler.spend(Number(m.at) || now());
    else if (m.type === 'repeat-list' && this.leader && document.visibilityState === 'visible' &&
        this.scheduler.repeatList(now(), m.delay)) this.loop();
    else if (m.type === 'attachment-access-unverified' || m.type === 'attachment-context-observed') this.clearUnverifiedAttachmentSheet(m);
    else if (m.type === 'result') this.applyResult(m);
  }

  clearUnverifiedAttachmentSheet(message) {
    const v = this.view;
    const sheet = v?.attachmentSheet;
    if (sheet && this.device.record === sheet.record && bearer() === sheet.authorization
      && message.ref === refString(v.ref) && message.machineId === sheet.record?.machineId
      && message.deviceId === sheet.record?.deviceId && message.keyHash === sheet.record?.keyHash
      && Number.isFinite(message.startedAt) && message.startedAt >= sheet.openedAt
      && (message.type === 'attachment-access-unverified'
        || (sheet.context && message.startedAt >= sheet.contextAt && message.context !== sheet.context))) closeSheet();
  }

  seekLeadership() {
    if (this.leader || this.lockAbort || !this.live || !this.pageEl) return;
    const locks = globalThis.navigator && globalThis.navigator.locks;
    if (!locks || typeof locks.request !== 'function') { this.becomeLeader(null); return; }
    this.lockAbort = new AbortController();
    locks.request(POLL_LOCK, { signal: this.lockAbort.signal }, () => new Promise((release) => {
      if (!this.live || document.visibilityState !== 'visible') { release(); return; }
      this.becomeLeader(release);
    })).catch(() => { /* aborted: this tab went hidden or left */ }).finally(() => { this.lockAbort = null; });
  }
  becomeLeader(release) {
    this.leader = true;
    this.releaseLock = release;
    this.scheduler = createScheduler();
    if (this.lastBackoff) this.scheduler.restore(this.lastBackoff);
    this.post({ type: 'who' });
    this.replan();
    this.loop();
  }
  releaseLeadership() {
    if (this.lockAbort) { try { this.lockAbort.abort(); } catch { /* done */ } this.lockAbort = null; }
    if (this.loopTimer) { clearTimeout(this.loopTimer); this.loopTimer = null; }
    this.leader = false;
    if (this.releaseLock) { const r = this.releaseLock; this.releaseLock = null; r(); }
  }

  replan() {
    const t = now();
    const anns = [...this.announcements.values()].filter((a) => a.ref);
    const refs = pollUnion(anns, t);
    this.union = refs;
    const items = refs.map((r) => { const p = parseConversationRef(r); return p ? { ref: r, kind: p.kind, fallback: this.fallbacks && this.fallbacks.has(r) } : null; }).filter(Boolean);
    this.scheduler.setConversations(items, t);
    this.post({ type: 'result', union: refs });
    this.markPaused();
  }
  markPaused() {
    if (!this.view) return;
    const mine = refString(this.view.ref);
    this.view.paused.hidden = !this.union.length || this.union.includes(mine);
    if (this.view.attachmentSheet && !this.view.paused.hidden) closeSheet();
  }

  loop() {
    if (!this.leader || !this.live) return;
    if (this.loopTimer) { clearTimeout(this.loopTimer); this.loopTimer = null; }
    const n = this.scheduler.next(now(), { visible: document.visibilityState === 'visible' });
    if (n.task) { this.runTask(n.task); return; }
    if (n.waitMs != null) this.loopTimer = setTimeout(() => { this.loopTimer = null; this.loop(); }, Math.max(50, n.waitMs));
  }

  taskPath(task) {
    if (task.mode === 'list') return this.listPath();
    const ref = parseConversationRef(task.ref);
    if (task.mode === 'events') { const c = this.cursors.get(task.ref); return `/mobile/chat/app/${encodeURIComponent(ref.id)}/events?limit=100${c ? `&cursor=${encodeURIComponent(c)}` : ''}`; }
    const v = { ref };
    if (task.mode === 'fallback') return this.historyPath(v, { pool: true });
    if (task.mode === 'pool') return this.historyPath(v, { pool: ref.kind === 'telegram' });
    // Quick reads send the hashes of a complete cached page. Pool reads above stay full.
    return this.historyPath(v, { pool: false, ...(task.mode === 'newest' ? { knownRows: (this.quickPages.get(task.ref)?.hashes || []).join(',') } : {}) });
  }

  async runTask(task) {
    const started = performance.timeOrigin + performance.now();
    const listOwner = task.mode === 'list' ? this.listEl : null;
    const t0 = now();
    const sharedListRead = task.mode === 'list' && this.listRequest?.path === this.taskPath(task);
    this.scheduler.start(task, t0, { spend: !sharedListRead });
    // Snapshot the exact baseline sent: another tab's result may arrive while this read waits.
    const previous = task.mode === 'newest' ? this.quickPages.get(task.ref) || null : null;
    const attachmentView = this.view;
    const attachmentSheet = attachmentView?.attachmentSheet;
    const attachmentReader = this.device.record;
    let r;
    try {
      const path = this.taskPath(task);
      const v = this.view;
      r = task.mode === 'list' ? await this.loadList(false, true)
        : v?.live && task.ref === refString(v.ref) ? await this.readHistory(v, path) : await this.call('GET', path);
    } catch { r = { ok: false, status: 0 }; }
    if (!this.live || task.mode === 'list' && this.listEl !== listOwner) return;
    this.scheduler.finish(task, now(), { status: r.status, retryAfterMs: r.retryAfterMs,
      listDelay: task.mode === 'list' ? this.listDelay(r) : 0 });
    const contextUnverified = !r.ok || task.mode === 'fallback';
    if (attachmentSheet && this.view === attachmentView && attachmentView.attachmentSheet === attachmentSheet
      && task.ref === refString(attachmentView.ref)
      && (this.device.record !== attachmentSheet.record || bearer() !== attachmentSheet.authorization
        || (contextUnverified && t0 >= attachmentSheet.openedAt)
        || (task.mode === 'events' && attachmentSheet.context && t0 >= attachmentSheet.contextAt
          && r.data?.attachmentContext !== attachmentSheet.context))) closeSheet();
    // A peer observation can clear a mismatched sheet. It never authorizes one.
    if ((contextUnverified || task.mode === 'events') && task.ref && parseConversationRef(task.ref)?.kind === 'app' && attachmentReader?.keyHash) {
      this.post({
        type: contextUnverified ? 'attachment-access-unverified' : 'attachment-context-observed',
        ref: task.ref, startedAt: t0, context: contextUnverified ? undefined : r.data?.attachmentContext,
        machineId: attachmentReader.machineId, deviceId: attachmentReader.deviceId, keyHash: attachmentReader.keyHash,
      });
    }
    if (r.gone) return;
    if (r.stale) { this.post({ type: 'result', backoff: this.scheduler.snapshot(), union: this.union }); this.loop(); return; }
    if (task.mode === 'events' && r.status === 404) {
      (this.fallbacks || (this.fallbacks = new Set())).add(task.ref);
      this.scheduler.fallBack(task.ref, now());
    } else if (task.mode === 'fallback' && r.ok && this.fallbacks && this.fallbacks.has(task.ref) && Math.random() < 0.25) {
      // Every few pool reads, try the events route again: it answers once the conversation is stored here.
      this.fallbacks.delete(task.ref);
      this.scheduler.recover(task.ref, now());
    }
    if (r.ok) {
      const msg = { type: 'result', mode: task.mode, ref: task.ref, workingStart: r.workingStart ?? started, working: r.data?.working, workingDevice: attachmentReader?.deviceId, data: r.data, backoff: this.scheduler.snapshot(), union: this.union };
      if (task.mode === 'list' && r.listLimit > LIST_PAGE_SIZE) {
        // Tabs opened before this update treat every "list" result as a first page.
        msg.mode = 'list-window';
        msg.listLimit = r.listLimit;
      }
      if (task.mode === 'newest') {
        const page = rebuildQuickPage(previous, r.data);
        this.rememberQuickPage(task.ref, page.cache);
        msg.data = page.data;
        msg.quickFullPage = Boolean(page.data);
        msg.resetQuickPage = !page.data;
      }
      if (task.mode === 'events' && r.data && typeof r.data.cursor === 'string') {
        this.cursors.set(task.ref, r.data.cursor);
        msg.cursor = r.data.cursor;
        // Behind by a full page: read the next one at once (still inside the budget).
        if (Array.isArray(r.data.events) && r.data.events.length >= 100) this.scheduler.bump(task.ref, now());
      }
      this.post(msg);
      if (task.mode !== 'list') this.applyResult(msg);
    } else this.post({ type: 'result', backoff: this.scheduler.snapshot(), union: this.union });
    this.loop();
  }

  applyResult(m) {
    if (Array.isArray(m.backoff)) this.lastBackoff = m.backoff;
    if (Array.isArray(m.union)) { this.union = m.union; this.markPaused(); }
    if (m.cursor && m.ref) this.cursors.set(m.ref, m.cursor);
    if (m.resetQuickPage && m.ref) this.rememberQuickPage(m.ref, null);
    if (!m.mode || !m.data) return;
    if (m.mode === 'list' || m.mode === 'list-window') {
      if (!this.listEl?.isConnected || this.listRequest?.more) return;
      const limit = m.mode === 'list' ? LIST_PAGE_SIZE : m.listLimit;
      if (limit === this.listLimit()) this.applyList(m.data, false, limit, true);
      else if (!this.listRequest && document.visibilityState === 'visible' && now() - this.followerListRefreshAt >= FOLLOWER_LIST_REFRESH_MS) {
        this.followerListRefreshAt = now();
        void this.loadList(false, true);
      }
      return;
    }
    // Broadcasts carry full reconstructed pages. Even an unfocused tab/new leader learns rows
    // and hashes together, never an unseen hash that would suppress a missing message.
    if (m.mode === 'newest' && m.ref && m.quickFullPage) {
      const page = rebuildQuickPage(null, m.data);
      this.rememberQuickPage(m.ref, page.cache);
      if (!page.data) return;
    }
    const v = this.view;
    if (!v || refString(v.ref) !== m.ref || !v.live) return;
    if (Number.isFinite(m.workingStart) && m.workingDevice === this.device.record?.deviceId && signInFenceMatches(this.authFence)) {
      this.showWorking(v, m.workingStart, m.working);
    }
    if (m.mode === 'events') {
      if (m.data.events?.length) v.historyVersion = (v.historyVersion || 0) + 1;
      const since = v.list.find((b) => !b.id.startsWith('local:'))?.at || null;
      const updated = applyEvents(v.list, m.data.events, { own: this.ownCheck(), since });
      this.setBubbles(v, updated, { announceNew: true });
      if (v.historyReady && !v.ownFirst && m.data.events?.length && this.saved && !this.saved.disposed()) {
        this.saveSnapshot(v, this.saved.begin(this.device.record, m.ref), updated);
      }
      if (Array.isArray(m.data.events) && m.data.events.some((e) => e && e.kind === 'pin')) this.loadPins(v);
    }
    else this.applyHistory(v, m.data);
  }

  /** The focused tab's conversation: read now (an operator-caused read, counted in the budget). */
  async pollNow(v) {
    if (!v || !v.live || v.historyPending) return;
    void this.refreshReplyPreviews(v);
    const ref = refString(v.ref);
    if (!v.visitGap && !v.attachmentSheet && this.leader && this.scheduler.tasks().some((t) => t.ref === ref && t.mode !== 'pool')) { this.scheduler.bump(ref, now()); this.loop(); return; }
    this.spent();
    const attachmentSheet = v.attachmentSheet;
    const context = attachmentSheet?.context;
    // An open attachment sheet needs a read that starts now, so it never shares an in-flight
    // history read begun before the sheet opened or its context changed (readHistory dedupes by path).
    const historyPath = this.historyPath(v, { pool: !attachmentSheet && v.ref.kind !== 'slack' });
    const r = attachmentSheet ? await this.call('GET', historyPath) : await this.readHistory(v, historyPath);
    if (attachmentSheet && v.attachmentSheet === attachmentSheet && this.view === v
      && (!r.ok || this.device.record !== attachmentSheet.record || bearer() !== attachmentSheet.authorization
        || (context && context === attachmentSheet.context && r.data?.attachmentContext !== context))) closeSheet();
    if (r.ok && !r.gone && v.live) {
      // A fresh full pool reply can repair the opening gap. Quick reads and broadcasts cannot.
      if (v.visitGap && !v.waitForHistory && !attachmentSheet && completeHistory(r.data) && !r.data.pool?.readAgainMs) {
        v.opening = true;
        this.applyHistory(v, r.data, { replace: true });
        void this.openAtUnread(v);
      } else this.applyHistory(v, r.data);
    }
  }
}

// ── small helpers ──
/** A hierarchy read on the dashboard route with this page's sign-in (never asks for one). */
async function dashboardRead(path) {
  const proof = cardProofHeaders();
  if (!proof) return { ok: false, status: 403 };
  try {
    const r = await fetch(path, { headers: { Authorization: `Bearer ${bearer()}`, ...proof }, cache: 'no-store' });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { ok: false, status: 0 }; }
}
function rememberedLabel(name, at, wasUnread) {
  const unread = wasUnread ? ' · Unread then' : '';
  const source = typeof name === 'string' && name ? name : 'One computer';
  if (at == null) return source + ' · Update time unknown' + unread;
  return source + ' · Last checked ' + new Date(at).toLocaleString([], {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }) + unread;
}

function shortTime(isoText) {
  const t = Date.parse(isoText);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const same = new Date().toDateString() === d.toDateString();
  return same ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function credentialChoice() {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); closeSheet(); } };
    const drop = el('button', { class: 'btn-primary', type: 'button', text: 'Use a Secret Drop link' });
    const send = el('button', { class: 'btn-quiet', type: 'button', text: 'Send as written' });
    drop.addEventListener('click', () => finish('drop'));
    send.addEventListener('click', () => finish('send'));
    sheet({ title: 'This looks like a password or key', onClose: () => { if (!done) { done = true; resolve('cancel'); } } },
      el('div', { class: 'pin-form' }, el('p', { class: 'confirm-text', text: CREDENTIAL_QUESTION }), el('div', { class: 'confirm-row' }, drop, send)));
  });
}

/** True while a drag carries files (not a text or link drag, which the browser handles as usual). */
export function carriesFiles(dt) {
  return !!dt && Array.from(dt.types || []).includes('Files');
}

/**
 * The files on a paste, or []. A copied screenshot arrives as a nameless "image.png", so it gets a
 * name that tells two pastes apart ("Pasted image 14.32.07.png").
 */
export function pastedFiles(cd, at = new Date()) {
  if (!cd) return [];
  let files = Array.from(cd.files || []);
  if (!files.length && cd.items) files = Array.from(cd.items).filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter(Boolean);
  const stamp = [at.getHours(), at.getMinutes(), at.getSeconds()].map((n) => String(n).padStart(2, '0')).join('.');
  return files.map((f, i) => {
    if (f.name && f.name !== 'image.png') return f;
    const ext = (String(f.type || '').split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '');
    const name = `Pasted image ${stamp}${files.length > 1 ? `-${i + 1}` : ''}.${ext || 'png'}`;
    try { return new File([f], name, { type: f.type, lastModified: f.lastModified }); } catch { return f; } // @silent-fallback-ok: no File constructor keeps the original name
  });
}

function loadOwn(deviceId) {
  if (!deviceId) return new Set();
  try { const v = JSON.parse(localStorage.getItem(OWN_KEY + deviceId) || '[]'); return new Set(Array.isArray(v) ? v.map(String) : []); } catch { return new Set(); }
}
function rememberOwn(set, deviceId, messageId) {
  set.add(messageId);
  try { localStorage.setItem(OWN_KEY + deviceId, JSON.stringify([...set].slice(-500))); } catch { /* blocked: the mark falls back to "signed from a browser" */ }
}

function replyAlerts(device, expectedRecord, signOut) {
  if (!globalThis.isSecureContext || !navigator.serviceWorker || !globalThis.PushManager || !globalThis.Notification) return null;
  const button = el('button', { class: 'btn-quiet', type: 'button', text: 'Check reply alerts' });
  const status = el('span', { role: 'status' });
  const call = async json => {
    const result = await device.call('POST', '/mobile/device/reply-alerts', {
      expectedRecord, json, isCurrent: () => button.isConnected,
    });
    if (!result.ok) throw new Error(result.data?.error || 'Unavailable');
    return result.data;
  };
  let choice;
  function show(state) {
    choice = state;
    button.textContent = state.enabled ? 'Turn off reply alerts here' : 'Turn on reply alerts here';
    status.textContent = state.enabled
      ? 'Alerts are on here. Your other devices keep their settings.'
      : 'Alerts are off here. Your other devices keep their settings.';
  }
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      if (!choice) { show(await call({ action: 'status' })); return; }
      const { version, enabled } = choice;
      if (enabled) {
        show(await call({ action: 'off', version }));
        return;
      }
      if (await Notification.requestPermission() !== 'granted') {
        status.textContent = 'Allow notifications in your browser settings to receive alerts here.';
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration('/dashboard/console/');
      if (!registration?.active || registration.scope !== location.origin + '/dashboard/console/') throw new Error('Worker unavailable');
      const { publicKey } = await call({ action: 'prepare', version });
      const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(publicKey) });
      const { endpoint, keys } = sub.toJSON();
      show(await call({ action: 'on', version, publicKey, subscription: { endpoint, auth: keys.auth, p256dh: keys.p256dh } }));
    } catch (err) {
      choice = null;
      button.textContent = 'Check reply alerts';
      status.textContent = err.message === 'invalid-destination' || err.message === 'reply-alerts-unavailable'
        ? 'Reply alerts are unavailable in this browser.'
        : 'I could not confirm your alert settings. Alerts may continue. Check again or sign out.';
    } finally { button.disabled = false; }
  });
  const leave = el('button', { class: 'btn-quiet chat-sign-out', type: 'button', text: 'Sign out of this dashboard' });
  leave.addEventListener('click', () => signOut(button.disabled || choice?.enabled !== false));
  const warning = el('p', { class: 'card-line',
    text: 'If you turn on reply alerts, they continue here after sign-out. You can turn them off or forget this browser before signing out.' });
  return el('div', {}, button, status, warning, signOut ? leave : null);
}
