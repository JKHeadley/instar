// A read-only snapshot never enters the live bubble list, read markers, or send queue.
import { getChatOutbox, HISTORY_FENCE, recoverHistory, retireHistory } from './chat-outbox.js';
import { readAllRecords, readRecord, sameDeviceIdentity } from './browser-device.js';
import { LINKED_KEY, TOKEN_KEY } from './linked-dashboard.js';
import { hashFor, messageTime, parseConversationRef } from './chats-model.js';
import { el, setKids } from './ui.js';

const LOGOUT = 'instar_console_logout_fence';
const currentLogin = () => [localStorage.getItem(TOKEN_KEY), localStorage.getItem(LOGOUT), localStorage.getItem(HISTORY_FENCE)];
const sameLogin = (a, b) => a.every((v, i) => v === b[i]);
const ignoreStorageFailure = () => null; // The live signed path always runs without the optional copy.

export function savedRows(bubbles) {
  return bubbles.filter(b => !b.id.startsWith('local:') && typeof b.text === 'string' && b.text)
    .slice(-50).map(({ id, who, side, at, text }) => ({ id, who, side, at, text }));
}

export function savedWords(at, failed, offline) {
  const when = messageTime(at);
  if (offline) return 'Offline · Showing messages saved at ' + when;
  if (failed) return 'Couldn’t refresh · Showing messages saved at ' + when;
  return 'Saved at ' + when + ' · Checking for new messages…';
}

function expiry(token) {
  const linked = JSON.parse(localStorage.getItem(LINKED_KEY) || 'null');
  if (!linked || linked.token !== token) {
    const deadline = localStorage.getItem('instar_chat_session_end');
    return deadline ? Date.parse(deadline) || 0 : Infinity;
  }
  return Date.parse(linked.expiresAt) || 0;
}

export function savedChats(onEnd) {
  let login, ended = false, timer, active, opening, serial = 0;
  const latest = new Map();
  function current() {
    try { return !ended && !!login && sameLogin(login, currentLogin()) && Date.now() < expiry(login[0]); }
    catch { return false; }
  }
  function dispose() {
    ended = true;
    clearTimeout(timer);
    window.removeEventListener('instar-history-ended', check);
    window.removeEventListener('storage', check);
    window.removeEventListener('pageshow', check);
    window.removeEventListener('focus', check);
    document.removeEventListener('visibilitychange', check);
  }
  function end(clear = false, lock = false) {
    if (ended) return;
    dispose();
    onEnd(lock);
    if (clear) {
      try {
        if (!login || sameLogin(login, currentLogin())) void retireHistory().catch(ignoreStorageFailure);
      } catch { /* No readable login, so no saved display. */ }
    }
  }
  function check() {
    if (!login || ended) return;
    // Device cleanup also retires history. Leave the live 401 handler in
    // charge of explaining removal unless the sign-in itself has ended.
    try {
      const now = currentLogin();
      if (now[0] !== login[0] || now[1] !== login[1] || !(Date.now() < expiry(login[0]))) {
        end(true, true);
        return;
      }
      if (now[2] !== login[2]) { end(true, false); return; }
    } catch { end(true, true); return; }
    clearTimeout(timer);
    const ms = expiry(login[0]) - Date.now();
    if (Number.isFinite(ms)) timer = setTimeout(check, Math.min(2_000_000_000, Math.max(1, ms)));
  }
  async function init() {
    if (!globalThis.indexedDB || !globalThis.crypto?.subtle) return null;
    const before = currentLogin();
    if (!before[0] || ended) return null;
    await recoverHistory();
    login = currentLogin();
    if (ended || before[0] !== login[0] || before[1] !== login[1]
      || (before[2] !== login[2] && before[2] !== 'erase:' + login[2])) { login = null; return null; }
    window.addEventListener('instar-history-ended', check);
    window.addEventListener('storage', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    check();
    if (!current()) return null;
    return getChatOutbox().bindSession();
  }
  const session = init().catch(ignoreStorageFailure);
  async function open(record) {
    const bound = await session;
    if (!bound || !current()) return null;
    if (!record) {
      const candidates = (await readAllRecords()).filter(r => r.status === 'active' && r.keyPair
        && r.host?.toLowerCase() === location.host.toLowerCase());
      if (candidates.length !== 1) return null;
      record = candidates[0];
    }
    if (record.host?.toLowerCase() !== location.host.toLowerCase()) return null;
    if (record.status !== 'active' || !record.keyPair || !current()) return null;
    if (active && !sameDeviceIdentity(active, record)) return null;
    active = record;
    opening ||= getChatOutbox().history(bound, record, login, current);
    return opening;
  }
  async function verified() {
    if (!active) return false;
    const record = await readRecord(active.machineId);
    return current() && record?.status === 'active' && sameDeviceIdentity(record, active);
  }
  async function read(record, ref) {
    const store = await open(record);
    if (!store) return undefined;
    const value = await store.read(ref);
    return await verified() && (!value || value.ref === ref) ? value : undefined;
  }
  async function list() {
    const store = await open();
    if (!store) return [];
    const titles = await store.list();
    return await verified() ? titles : [];
  }
  // Reserve in request order, before a signed read may settle. Storage never delays the network.
  function begin(record, ref) {
    const id = ++serial;
    latest.set(ref, id);
    const pending = open(record).then(async store => {
      if (!store || latest.get(ref) !== id) return null;
      return { store, ticket: await store.begin(ref) };
    }).catch(ignoreStorageFailure);
    return {
      latest: () => latest.get(ref) === id,
      async save(title, bubbles) {
        const at = new Date().toISOString();
        const state = await pending;
        if (!state || !await verified() || !this.latest()) return;
        const rows = savedRows(bubbles);
        await state.store.commit(state.ticket, rows.length ? { ref, title, at, rows } : null);
      },
    };
  }
  return { current, disposed: () => ended, dispose, end, begin, read, list, matches: record => !active || sameDeviceIdentity(active, record) };
}

export function savedThread(snapshot, failed, retry) {
  const line = el('p', { class: 'card-line chat-muted saved-when', role: 'status',
    text: savedWords(snapshot.at, failed, navigator.onLine === false) });
  const button = el('button', { class: 'btn-quiet', type: 'button', text: 'Try again', onclick: retry, hidden: !failed });
  const messages = snapshot.rows.map(b => el('div', { class: 'chat-bubble chat-' + b.side, 'data-saved-id': b.id },
    el('div', { class: 'chat-who', text: b.who || (b.side === 'right' ? 'You' : 'Agent') }),
    el('div', { class: 'chat-text', text: b.text }),
    el('div', { class: 'chat-meta' }, el('span', { class: 'chat-time', text: messageTime(b.at) }))));
  return { line, button, messages };
}

// Preserve a reader's place across a failed status check and the switch to a live thread.
export function savedPosition(log) {
  if (!log || log.scrollHeight - log.scrollTop - log.clientHeight <= 2) return null;
  const top = log.getBoundingClientRect().top;
  const first = [...log.querySelectorAll('[data-saved-id]')].find(n => n.getBoundingClientRect().bottom > top);
  return first ? { id: first.dataset.savedId, delta: first.getBoundingClientRect().top - top, scroll: log.scrollTop } : null;
}

export function restorePosition(log, anchor, node) {
  if (!anchor) log.scrollTop = log.scrollHeight;
  else log.scrollTop = node ? log.scrollTop + node.getBoundingClientRect().top - log.getBoundingClientRect().top - anchor.delta : anchor.scroll;
}

export function savedPage(main, titles, ref, snapshot, failed, retry) {
  const anchor = savedPosition(main.querySelector('.saved-chats .chat-messages'));
  const back = el('a', { class: 'btn-quiet chat-back', href: hashFor(null), text: 'Back to saved chats' });
  const links = titles.map(({ ref, title, at }) => el('a', { class: 'chat-row', href: hashFor(parseConversationRef(ref)) },
    el('span', { class: 'chat-row-title', text: title }), el('span', { class: 'chat-row-time', text: messageTime(at) })));
  const list = el('div', { class: 'chat-list' }, el('h1', { class: 'page-title', text: 'Chats saved in this browser' }),
    el('p', { class: 'chat-muted', text: navigator.onLine === false ? 'Offline' : failed ? 'Couldn’t refresh' : 'Checking for new messages…' }),
    links, el('button', { class: 'btn-quiet', text: 'Try again', onclick: retry }));
  const view = el('div', { class: 'chat-view' });
  if (ref && snapshot) {
    const { line, button, messages } = savedThread(snapshot, failed, retry);
    const log = el('div', { class: 'chat-messages', role: 'log', tabindex: '0' }, messages);
    view.append(el('div', { class: 'chat-open' }, back, el('h2', { class: 'chat-title', text: snapshot.title }), line, button, log));
  } else if (ref) {
    view.append(back, el('p', { text: 'This chat hasn’t been saved in this browser.' }), el('button', { class: 'btn-quiet', text: 'Try again', onclick: retry }));
  }
  setKids(main, el('div', { class: 'chats-page saved-chats' + (ref ? ' has-open' : '') }, list, view));
  const log = view.querySelector('.chat-messages');
  if (log) restorePosition(log, anchor, [...log.children].find(n => n.dataset.savedId === anchor?.id));
}
