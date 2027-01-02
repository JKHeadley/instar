import { projectStatusOf } from './projects-model.js';
export { projectStatusOf };
import { chatMessageActions, exactId, ownReaction, replyPreview } from './chat-message-actions.js';

// Conversations page view models (docs/specs/dashboard-conversations-browser-device.md §4.8, §4.10).
// Pure: no DOM, no fetch, no timers. chats.js renders these; tests/unit/console-chats-model.test.ts
// checks them.

import { listModel, encodeNodeRef } from './conversations-model.js';
import { verifiedDisplayName } from './display-identity.js';

export const UNNAMED_TELEGRAM_CONVERSATION = 'Unnamed conversation';

// ── conversations and their address in the hash (#/work/chats?c=<kind>:<id>) ──
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `app:<uuid>`, `telegram:<topicId>`, `slack:<conversationId>` → { kind, id } or null. */
export function parseConversationRef(value) {
  const m = /^(app|telegram|slack):(.+)$/.exec(String(value || ''));
  if (!m) return null;
  const [, kind, id] = m;
  if (kind === 'app') return UUID.test(id) ? { kind, id } : null;
  if (kind === 'telegram') return /^[1-9][0-9]{0,15}$/.test(id) ? { kind, id } : null;
  return /^-?[0-9]{1,20}$/.test(id) ? { kind, id } : null;
}
export function refString(ref) { return ref ? `${ref.kind}:${ref.id}` : ''; }
export function refFromQuery(query) {
  try { return parseConversationRef(new URLSearchParams(String(query || '').replace(/^\?/, '')).get('c')); } catch { return null; }
}
/** True when a link names a conversation but the reference is not a whole one (cut off, or with a character too many). */
export function damagedConversationLink(query) {
  return new URLSearchParams(String(query || '').replace(/^\?/, '')).has('c') && !refFromQuery(query);
}
/** Opaque stored message/event identity, bounded by the card-source schema, never a URL. */
export function messageTarget(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\u0000-\u001f\u007f]/.test(value) ? value : null;
}
export function messageFromQuery(query) {
  return messageTarget(new URLSearchParams(String(query || '').replace(/^\?/, '')).get('m'));
}
export function hashFor(ref) { return ref ? `#/work/chats?c=${encodeURIComponent(refString(ref))}` : '#/work/chats'; }

export const KIND_LABEL = { app: 'App', telegram: 'Telegram', slack: 'Slack' };

/** The list rows from GET /mobile/conversations?scope=pool. */
// The server scopes remembered pages to the signed-in reader. Never cache them here.
function waitingMachines(body) {
  const waiting = new Map();
  for (const item of Array.isArray(body?.pool?.waiting) ? body.pool.waiting : []) {
    if (typeof item?.machineId !== 'string' || !item.machineId) continue;
    const at = typeof item.rowsAt === 'string' ? Date.parse(item.rowsAt) : NaN;
    waiting.set(item.machineId, Number.isFinite(at) && new Date(at).toISOString() === item.rowsAt ? at : null);
  }
  return waiting;
}

export function listRows(body) {
  const waiting = waitingMachines(body);
  const rows = Array.isArray(body && body.conversations) ? body.conversations : [];
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const kind = r.platform === 'telegram' || r.platform === 'slack' ? r.platform : r.platform === 'app' ? 'app' : null;
    if (!kind) continue;
    const ref = parseConversationRef(`${kind}:${r.id}`);
    if (!ref) continue;
    const remembered = waiting.has(r.machine);
    // A reviewed Telegram import can stand alone. App imports also need current
    // evidence that nobody has written there. Never infer either from a title.
    const reviewed = ['helper', 'handoff', 'test', 'old'].includes(r.importKind)
      && (kind === 'telegram' || (kind === 'app' && r.agentWorkOnly === true));
    // This owner-only display hint is separate from proof of agent-only history.
    // An unread quiet chat stays visible even if an older marker is also present.
    const quiet = kind === 'telegram' && r.quietAgentChat === true;
    const eligible = !quiet && !r.projectConversationKey && !r.ownerPerson && !r.agentWorkHuman && kind !== 'slack'
      && (r.hasUnread !== true || r.unreadCount > 0) && !r.unreadMore
      && !remembered && (!r.creationSource || r.creationSource.kind === 'session');
    out.push({
      ref, key: refString(ref), kind, kindLabel: KIND_LABEL[kind],
      title: kind === 'telegram'
        ? verifiedDisplayName(r.title, r.id) || UNNAMED_TELEGRAM_CONVERSATION
        : typeof r.title === 'string' && r.title.trim() ? r.title : 'Untitled',
      lastActivity: typeof r.lastActivity === 'string' ? r.lastActivity : null,
      preview: typeof r.lastPreview === 'string' ? r.lastPreview : '',
      machine: typeof r.machine === 'string' ? r.machine : null,
      ...(remembered ? { remembered: true, rowsAt: waiting.get(r.machine) } : {}),
      ...(remembered && (r.hasUnread === true || r.unreadCount > 0) ? { wasUnread: true } : {}),
      ...(!remembered && kind === 'app' && r.messageActions ? { messageActions: chatMessageActions(r.messageActions) } : {}),
      // The unread hook (§4.10): built separately; a badge only when the server sends a count.
      unread: !remembered && Number.isInteger(r.unreadCount) && r.unreadCount >= 0 ? r.unreadCount : null,
      ...(!remembered && (r.hasUnread === true || r.unreadCount > 0) ? {
        unreadMore: r.unreadMore === true,
        readUpTo: Number.isSafeInteger(r.readUpTo?.atMs) && typeof r.readUpTo.id === 'string' ? r.readUpTo : null,
      } : {}),
      // Chief of Staff tree (chief-of-staff-topic.md §1.4): the parent conversation key, owner-only; absent ⇒ Unfiled.
      parent: typeof r.parentConversationKey === 'string' ? r.parentConversationKey : null,
      ...(typeof r.projectConversationKey === 'string' && r.projectConversationKey
        ? { projectConversationKey: r.projectConversationKey } : {}),
      ...(quiet && !r.projectConversationKey && !r.ownerPerson && !r.agentWorkHuman
        && !r.hasUnread && !r.unreadMore && (r.unreadCount == null || r.unreadCount === 0)
        ? { quietAgentChat: true } : {}),
      ...(eligible && reviewed ? { importKind: r.importKind } : {}),
      ...(eligible && r.agentWorkOnly === true ? { agentWorkOnly: true } : {}),
      ...(r.hierarchyState === 'unplaced' || r.hierarchyState === 'unknown'
        || (r.agentWorkOnly === true && r.parentConversationKey === undefined) ? { parentUnknown: true } : {}),
    });
  }
  return out;
}
/** The Chief of Staff row the first page pins (chief-of-staff-topic.md §1.4), or null when the feature is off / not the first page. */
export function listPinned(body) {
  const p = body && body.pinned;
  if (!p || typeof p !== 'object') return null;
  const rows = listRows({ conversations: [p], pool: body.pool });
  return rows.length ? rows[0] : null;
}
/**
 * Pinned-first, then the tree: the Chief of Staff row (when known) leads; conversations with a parent
 * are drawn under that parent, depth-first, each level keeping the list's own order; everything with no
 * parent (or an unknown one) keeps its place as "Unfiled". Each row gains `depth` (0 = top level).
 */
export function orderWithTree(rows, pinnedKey) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const children = new Map();
  const roots = [];
  for (const r of rows) {
    const parentKnown = r.parent && byKey.has(r.parent) && r.parent !== r.key;
    if (parentKnown) { if (!children.has(r.parent)) children.set(r.parent, []); children.get(r.parent).push(r); } else roots.push(r);
  }
  if (pinnedKey && byKey.has(pinnedKey)) { const i = roots.findIndex((r) => r.key === pinnedKey); if (i > 0) roots.unshift(...roots.splice(i, 1)); }
  const out = [];
  const seen = new Set();
  const walk = (r, depth) => {
    if (seen.has(r.key)) return; // a cycle in the records never loops the view
    seen.add(r.key);
    out.push({ ...r, depth });
    for (const c of children.get(r.key) || []) walk(c, depth + 1);
  };
  for (const r of roots) walk(r, 0);
  for (const r of rows) if (!seen.has(r.key)) walk(r, 0); // rows reachable only through a cycle still show
  return out;
}
// ── conversations pinned to the top of the list (docs/specs/conversation-list-pins.md) ──
/** The first page's pinned rows, in pin order; null when the server sent no pin fields (feature off, later page). */
export function listPinnedRows(body) {
  if (!body || !Array.isArray(body.pinnedRows)) return null;
  return listRows({ conversations: body.pinnedRows, pool: body.pool });
}
/** The conversations this person muted, from the first page; null when the server cannot mute (older, or switched off). */
export function listMutedRefs(body) { return body && Array.isArray(body.mutedRefs) ? new Set(body.mutedRefs) : null; }
/** The ref the pin route takes for a list row: `app:<uuid>`, `telegram:<topic>`, `slack:<machine>:<id>`. */
export function listPinRefOf(row) { return row ? readRefOf(row.ref, row.machine) : null; }
/** Splits the list: the pinned rows first (pin order), then every other row in the list's own order. */
export function splitPinned(rows, pinnedRows, attention = null) {
  const pins = Array.isArray(pinnedRows) ? pinnedRows : [];
  const keys = new Set(pins.map((r) => r.key));
  // The list's own copy of a pinned row is newer (it refreshes with every page), so it is shown when there is one.
  const byKey = new Map((rows || []).map((r) => [r.key, r]));
  const pinned = pins.map((p) => byKey.get(p.key) || p);
  const rest = (rows || []).filter((r) => !keys.has(r.key));
  // Never tuck a chat under a row that has not arrived. The server names only
  // authorized history, so even older pages can be reached from the first one.
  const current = attention?.current;
  if (parseConversationRef(current)?.kind !== 'telegram' || (!keys.has(current) && !byKey.has(current))) return { pinned, rest };
  const older = new Set(Array.isArray(attention.earlier) ? attention.earlier : []);
  const history = [];
  for (const key of older) {
    const ref = parseConversationRef(key);
    if (ref?.kind !== 'telegram' || key === current) { older.delete(key); continue; }
    history.push({ ref, key, row: byKey.get(key) || pinned.find(p => p.key === key), pinned: keys.has(key) });
  }
  const separate = r => !older.has(r.key);
  return { pinned: pinned.filter(separate), rest: rest.filter(separate), current, history };
}
/** Plain words for a refused pin. */
export function listPinOutcomeWords(r) {
  if (r && r.ok) return null;
  const d = (r && r.data) || {};
  if (d.error === 'pin-limit') return d.detail || 'You already have 50 pinned conversations. Unpin one first.';
  if (d.error === 'list-pins-off') return 'Pinning conversations is turned off on this agent.';
  return d.detail || 'That did not work. Try again.';
}
export function listMeta(body) {
  const failed = Array.isArray(body && body.pool && body.pool.failed) ? body.pool.failed.filter((f) => f && typeof f.machineId === 'string') : [];
  const waiting = waitingMachines(body);
  return { waiting, nextCursor: typeof (body && body.nextCursor) === 'string' && body.nextCursor ? body.nextCursor : null, failed, slackOwnerUnset: Boolean(body && body.slackOwnerUnset) };
}
/** Appends a later page, keeping the first copy of each conversation. */
export function mergeListPages(prev, next) {
  const merged = new Map();
  for (const row of [...prev, ...next]) {
    const first = merged.get(row.key);
    if (!first) merged.set(row.key, row);
    else if ((first.agentWorkOnly || first.importKind || first.quietAgentChat)
      && (first.lastActivity !== row.lastActivity || first.quietAgentChat !== row.quietAgentChat
      || first.importKind !== row.importKind || (first.agentWorkOnly && !row.agentWorkOnly)))
      merged.set(row.key, { ...first, agentWorkOnly: false, importKind: undefined, quietAgentChat: undefined });
  }
  return [...merged.values()];
}
export function validTitle(t) {
  const s = String(t || '').trim();
  return s.length >= 1 && s.length <= 80 ? s : null;
}

// ── history rows → bubbles ─────────────────────────────────────────────────
/**
 * The origin mark for an operator bubble, for all five verdicts (§4.8). `own` is true when this
 * browser's own key signed it. Browser-signed comes from authenticated data: `originClient`.
 */
export function originMark(row, own) {
  const v = row && row.originVerified;
  if (v === 'verified') {
    const parts = [own ? 'signed (this browser)' : row.originClient === 'browser' ? 'signed from a browser' : 'signed'];
    if (row.originApprovedVia === 'dashboard-pin') parts.push('approved on dashboard');
    return { label: parts.join(' · '), tone: 'ok' };
  }
  if (v === 'redacted') return { label: 'signed — an invite or desktop code was removed', tone: 'ok' };
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (v === 'failed') return { label: '⚠ signature does not check out', tone: 'bad' };
  if (v === 'unknown') return { label: 'couldn\'t be checked', tone: 'muted' };
  return null;
}

export function deliveryLabel(state, detail) {
  if (state === 'delivered' || state === 'intercepted') return { label: 'delivered', tone: 'ok' };
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (state === 'refused') return { label: detail ? `not delivered — ${detail}` : 'not delivered', tone: 'bad' };
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (state === 'unknown') return { label: 'unknown — check the conversation', tone: 'attn' };
  if (state === 'pending' || state === 'sending' || state === 'waiting' || state === 'forwarded') return { label: 'sending', tone: 'muted' };
  return null;
}

const iso = (v) => {
  if (typeof v === 'string' && !Number.isNaN(Date.parse(v))) return v;
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString();
  return null;
};

/**
 * One bubble from a history row of any kind. `opts.own(row)` says whether this browser signed it.
 * side: 'right' for the operator, 'left' for the agent and other participants.
 */
export function bubble(kind, row, opts = {}) {
  if (!row || typeof row !== 'object') return null;
  let side; let who = null;
  if (kind === 'telegram') {
    side = row.fromUser ? 'right' : 'left';
    if (!row.fromUser) who = null;
  } else if (kind === 'slack') {
    side = row.role === 'operator' ? 'right' : 'left';
    if (row.role === 'participant') who = typeof row.senderName === 'string' ? row.senderName : 'Someone';
  } else {
    side = row.role === 'operator' ? 'right' : 'left';
  }
  const id = String(row.eventId || row.messageId || '');
  if (!id) return null;
  const own = side === 'right' && typeof opts.own === 'function' ? Boolean(opts.own(row)) : false;
  const agent = isAgentRow(kind, row);
  return {
    id,
    pos: positionOf(kind, row),
    ...(kind === 'app' && exactId(row.eventId) ? { eventId: row.eventId } : {}),
    ...(kind === 'app' && row.reply ? { reply: replyPreview(row.reply) } : {}),
    ...(kind === 'app' && row.reaction ? { reaction: ownReaction(row.reaction.own) } : {}),
    ...(kind === 'app' && row.forwarded === true ? { forwarded: true } : {}),
    messageId: row.messageId != null ? String(row.messageId) : null,
    // Photos sent together are one message: the numbers of the others, so a pin or a link to one finds it.
    ...(kind === 'telegram' && Array.isArray(row.joinedMessageIds) ? { joined: row.joinedMessageIds.map(String) } : {}),
    side, who,
    text: typeof row.text === 'string' ? row.text : '',
    at: iso(row.at) || iso(row.timestamp),
    attachments: Array.isArray(row.attachments) ? row.attachments.filter((a) => a && typeof a.sha256 === 'string').map(attachmentView) : [],
    ...(row.deliveryState ? { deliveryState: row.deliveryState } : {}),
    delivery: side === 'right' && kind !== 'telegram' ? deliveryLabel(row.deliveryState, row.deliveryDetail) : side === 'right' && row.deliveryState ? deliveryLabel(row.deliveryState, row.deliveryDetail) : null,
    mark: side === 'right' ? originMark(row, own) : null,
    originLine: agent && row.origin?.recorded === true && row.origin.display?.enabled === true && originDisplayKey(row) !== 'off' ? originLineOf(row) : null,
    originKeep: agent && !originIsDefinite(row),
    originDisplay: agent ? originDisplayKey(row) : null,
    originBlock: agent && Boolean(row.origin && typeof row.origin === 'object'),
    own,
  };
}

/** An agent message, by the same explicit checks the server uses before it attaches `origin`. */
export function isAgentRow(kind, row) {
  if (!row || typeof row !== 'object') return false;
  return kind === 'telegram' ? row.fromUser === false : row.role === 'agent';
}

/**
 * The display switches a reading was built under, as a comparable key: 'off' when it shows nothing (display
 * off, or every part off), null when the row carries no switches. A kept line is only reused under the same key,
 * and a page built under a new key clears lines kept under another one, including older loaded messages.
 */
export function originDisplayKey(row) {
  const o = row && row.origin && typeof row.origin === 'object' ? row.origin : null;
  const d = o && typeof o.line === 'string' ? o.display : null;
  if (!d || typeof d !== 'object') return null;
  if (d.enabled !== true) return 'off';
  const parts = ['machine', 'harness', 'model'].map((k) => d[k] === true);
  return parts.some(Boolean) ? parts.map((on) => (on ? '1' : '0')).join('') : 'off';
}

/**
 * True when this reading settles the line: the origin was recorded here, or display is switched off.
 * Otherwise (no origin row, or a machine that did not record the message) the reading has no evidence,
 * and mergeBubbles keeps a line an earlier pool reading got from the machine that did record it.
 */
export function originIsDefinite(row) {
  const o = row && row.origin;
  // A block without a `line` string comes from a server older than the line: it settles nothing here.
  if (!o || typeof o !== 'object' || typeof o.line !== 'string') return false;
  // `false` is a claim (the writer holds no record) and `ambiguous` means two records match: neither may keep an
  // older attribution. Other null reasons (another machine, not found, not retained, a lookup failure) are misses.
  if (o.recorded === true || o.recorded === false || o.reason === 'ambiguous') return true;
  return Boolean(o.display && typeof o.display === 'object' && o.display.enabled === false);
}

/**
 * The ready-made origin line of an agent message (docs/specs/message-origin-all-platforms.md §4), shown as is,
 * the same text Telegram puts under the message. Null when the row has none, the line is empty (display off,
 * nothing recorded), or it is not one printable line: the server builds it, but a peer or an old build
 * may send anything, so the browser shows only a plain single line.
 */
export function originLineOf(row) {
  const o = row && row.origin;
  const line = o && typeof o === 'object' && typeof o.line === 'string' ? o.line.trim() : '';
  if (!line || line.length > 600) return null; // four parts of at most 128 characters each, plus separators
  // C0/C1 controls, line and paragraph separators, direction marks and overrides.
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(line)) return null;
  return line;
}

/**
 * A message's read position `{ atMs, id }` (docs/specs/mobile-unread-messages.md §3.1): app and Slack →
 * `eventId`; Telegram → `eventId` when present, else `in:<messageId>` for the user's row and
 * `out:<messageId>` otherwise. Null when the row cannot name one.
 */
export function positionOf(kind, row) {
  const atMs = Date.parse(iso(row.at) || iso(row.timestamp) || '');
  if (!Number.isSafeInteger(atMs) || atMs < 0) return null;
  let id = null;
  if (kind === 'telegram') id = row.eventId ? String(row.eventId) : row.messageId != null ? `${row.fromUser ? 'in' : 'out'}:${row.messageId}` : null;
  else id = row.eventId ? String(row.eventId) : null;
  // Photos sent together: the greatest of their positions, compared as the server does, so a read mark covers them all.
  if (kind === 'telegram' && id && Array.isArray(row.joinedMessageIds)) id = row.joinedMessageIds.map((n) => `in:${n}`).reduce((a, b) => (b > a ? b : a), id);
  return id ? { atMs, id } : null;
}

/** The canonical read-marker ref of an open conversation (§3.1); Slack names its machine. */
export function readRefOf(ref, machine) {
  if (!ref) return null;
  if (ref.kind === 'app') return `app:${String(ref.id).toLowerCase()}`;
  if (ref.kind === 'telegram') return `telegram:${Number(ref.id)}`;
  if (ref.kind === 'slack') return machine ? `slack:${machine}:${ref.id}` : null;
  return null;
}

/**
 * The read mark for the newest message shown (dashboard-read-markers): `{ ref, id, atMs, machine? }`,
 * or null when nothing newer than `lastSent` is shown. Placeholders (`local:`) never count.
 */
export function readMarkFor(ref, list, machine, lastSent) {
  const r = readRefOf(ref, machine);
  if (!r) return null;
  let newest = null;
  for (const b of Array.isArray(list) ? list : []) {
    if (!b || String(b.id).startsWith('local:') || !b.pos) continue;
    if (!newest || b.pos.atMs > newest.atMs || (b.pos.atMs === newest.atMs && b.pos.id > newest.id)) newest = b.pos;
  }
  if (!newest) return null;
  if (lastSent && (lastSent.atMs > newest.atMs || (lastSent.atMs === newest.atMs && lastSent.id >= newest.id))) return null;
  return { ref: r, id: newest.id, atMs: newest.atMs, ...(machine ? { machine } : {}) };
}

/** Resolve the opening read position only once history reaches it. A baseline
 * (empty id) can predate the whole conversation. Never infer it from a count. */
export function firstUnreadId(cursor, rows, atStart) {
  if (!cursor) return null;
  let reached = atStart;
  let first = null;
  for (const { id, pos } of rows) {
    if (!pos || id.startsWith('local:')) continue;
    if (pos.atMs < cursor.atMs || (pos.atMs === cursor.atMs && pos.id <= cursor.id)) {
      reached = true;
    } else if (!first || pos.atMs < first.pos.atMs || (pos.atMs === first.pos.atMs && pos.id < first.pos.id)) {
      first = { id, pos };
    }
  }
  return reached && first ? first.id : null;
}

/** Bubbles from one history page, oldest first, de-duplicated by id. */
export function bubbles(kind, rows, opts = {}) {
  const out = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const b = bubble(kind, r, opts);
    if (b) out.set(b.id, b);
  }
  return sortBubbles([...out.values()]);
}
export function sortBubbles(list) {
  return list.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')) || a.id.localeCompare(b.id));
}
/**
 * Rebuild a full newest page from its server-issued row hashes and changed rows. The cache
 * contains the actual rows represented by the hashes sent on THAT request. Never keep hashes
 * alone: a new tab/leader must be able to receive the complete reconstructed page.
 * Returns no data on an incomplete answer, so the next read can request a fresh full page.
 */
export function rebuildQuickPage(previous, data) {
  if (!data || !Array.isArray(data.messages)) return { data: null, cache: null };
  if (data.changeFeed === undefined) return { data, cache: null }; // older agents return a full page
  const hashes = data.changeFeed && data.changeFeed.rowHashes;
  if (!Array.isArray(hashes) || hashes.length > 100 || hashes.some((h) => typeof h !== 'string' || !/^[a-f0-9]{64}$/.test(h))) return { data: null, cache: null };
  const rows = new Map();
  const full = [];
  let i = 0;
  for (const h of hashes) {
    const row = previous && previous.rows instanceof Map && previous.rows.has(h) ? previous.rows.get(h) : data.messages[i++];
    if (!row || typeof row !== 'object' || Array.isArray(row)) return { data: null, cache: null };
    rows.set(h, row);
    full.push(row);
  }
  if (i !== data.messages.length) return { data: null, cache: null };
  return { data: { ...data, messages: full }, cache: { hashes: [...hashes], rows } };
}

/** Merges new bubbles over the ones shown (a newer reading of the same id wins). */
export function mergeBubbles(prev, next) {
  // The switches of this reading are the server's current ones (§4: display is always rebuilt locally). Lines
  // built under other switches, on messages this page does not return (older loaded ones), are cleared.
  const nowKey = next.reduce((k, b) => (b.originDisplay ? b.originDisplay : k), null);
  const m = new Map(prev.map((b) => [b.id, nowKey && b.originLine && b.originDisplay !== nowKey ? { ...b, originLine: null, originDisplay: nowKey } : b]));
  for (const b of next) {
    const was = m.get(b.id);
    // Reuse an earlier line only when this reading has no evidence and was built under the same display
    // switches; a row without an origin block (an event, an older server) carries no switches to compare.
    const sameSwitches = !b.originBlock || b.originDisplay === null || (b.originDisplay !== null && b.originDisplay !== 'off' && b.originDisplay === was?.originDisplay);
    const merged = b.originKeep && !b.originLine && was && was.originLine && sameSwitches ? { ...b, originLine: was.originLine, originDisplay: was.originDisplay } : b;
    // An older reading never overwrites a newer reaction revision.
    m.set(b.id, was?.reaction && (merged.reaction?.revision ?? -1) < was.reaction.revision
      ? { ...merged, reaction: was.reaction } : merged);
    for (const id of b.joined || []) m.delete(id); // shown on its own until now
  }
  return sortBubbles([...m.values()]);
}

/** The bubble that shows this message, also when it is one of several photos sent together. */
export function bubbleOf(list, messageId) {
  return list.find((b) => b.messageId === messageId) || list.find((b) => b.joined?.includes(messageId));
}

/** Applies an app `events` page: message events become bubbles, delivery events update states. */
export function applyEvents(prev, events, opts = {}) {
  let list = prev.slice();
  const msgs = [];
  const deliveries = [];
  // Events start at the beginning of the conversation; only the part from the oldest shown message on
  // is added, so catching up never pours the whole history in ("Earlier messages" pages backwards).
  const since = opts.since || null;
  for (const e of Array.isArray(events) ? events : []) {
    if (!e || typeof e !== 'object') continue;
    if (e.kind === 'message' || e.kind === 'media-message') { if (!since || String(e.at || '') >= since) msgs.push(e); }
    else if (e.kind === 'delivery') deliveries.push(e);
  }
  if (msgs.length) list = mergeBubbles(list, bubbles('app', msgs, opts));
  for (const d of deliveries) {
    list = list.map((b) => (b.messageId && b.messageId === String(d.messageId) && b.side === 'right' ? { ...b, deliveryState: d.state, delivery: deliveryLabel(d.state, d.detail) } : b));
  }
  return list;
}

// ── media (§4.8) ───────────────────────────────────────────────────────────
const ATTACHMENT_BROWSE_KINDS = new Set(['photo', 'video', 'voice', 'file']);
const ATTACHMENT_TOKEN = /^[A-Za-z0-9_-]{80}$/;
const ATTACHMENT_CURSOR = /^[A-Za-z0-9_-]{1,1627}$/;

function hasAttachmentFields(value, keys) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function attachmentField(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

/** Accept the signed browse response as one page, including every row and its exact-open token. */
export function readAttachmentBrowsePage(body, requestedKind) {
  if (!ATTACHMENT_BROWSE_KINDS.has(requestedKind)
    || !hasAttachmentFields(body, ['v', 'kind', 'scope', 'coverage', 'rows', 'nextCursor', 'replicaBinding', 'attachmentContext'])
    || body.v !== 1 || body.kind !== requestedKind || body.scope !== 'local'
    || (body.coverage !== 'local' && body.coverage !== 'incomplete')
    || typeof body.attachmentContext !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.attachmentContext)
    || typeof body.replicaBinding !== 'string' || !ATTACHMENT_TOKEN.test(body.replicaBinding)
    || (body.nextCursor !== null && (typeof body.nextCursor !== 'string' || !ATTACHMENT_CURSOR.test(body.nextCursor)))
    || !Array.isArray(body.rows) || body.rows.length > 15) return null;

  const messages = new Set();
  for (const row of body.rows) {
    if (!hasAttachmentFields(row, ['eventId', 'messageId', 'at', 'attachments'])
      || !attachmentField(row.eventId, 128) || !attachmentField(row.messageId, 128)
      || !attachmentField(row.at, 64) || !Number.isFinite(Date.parse(row.at))
      || messages.has(row.messageId) || !Array.isArray(row.attachments)
      || row.attachments.length < 1 || row.attachments.length > 10) return null;
    messages.add(row.messageId);
    let lastIndex = -1;
    for (const item of row.attachments) {
      if (!hasAttachmentFields(item, ['attachmentId', 'index', 'kind', 'filename', 'size', 'mediaType', 'openToken'])
        || typeof item.attachmentId !== 'string' || !/^[0-9a-f]{64}$/.test(item.attachmentId)
        || typeof item.openToken !== 'string' || !ATTACHMENT_TOKEN.test(item.openToken)
        || item.kind !== requestedKind || !attachmentField(item.filename, 255) || !attachmentField(item.mediaType, 128)
        || !Number.isInteger(item.index) || item.index <= lastIndex || item.index >= 10
        || !Number.isSafeInteger(item.size) || item.size < 1 || item.size > 50 * 1024 * 1024) return null;
      lastIndex = item.index;
    }
  }
  return body;
}

/** Only these types become a viewable blob:; everything else is a download. */
export const VIEWABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/quicktime', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav']);
export function blobTypeFor(mediaType) {
  const t = String(mediaType || '').toLowerCase().split(';')[0].trim();
  return VIEWABLE_TYPES.has(t) ? t : 'application/octet-stream';
}
export function attachmentView(a) {
  const type = blobTypeFor(a.mediaType);
  const display = type === 'application/octet-stream' ? 'file' : type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : 'audio';
  return {
    sha256: a.sha256, filename: typeof a.filename === 'string' && a.filename ? a.filename : 'file',
    size: Number.isFinite(a.size) ? a.size : null, blobType: type, display,
    ...(typeof a.kind === 'string' ? { kind: a.kind } : {}),
    ...(Number.isFinite(a.width) && a.width > 0 ? { width: a.width } : {}),
    ...(Number.isFinite(a.height) && a.height > 0 ? { height: a.height } : {}),
  };
}
/** The declared kind the upload route expects for a picked file. */
export function declaredKindFor(type) {
  const t = String(type || '').toLowerCase();
  if (t.startsWith('image/')) return 'photo';
  if (t.startsWith('video/')) return 'video';
  return 'file';
}
/** The `ref` a download names: app:<uuid>, telegram:<topicId>, or the Slack conversationKey. */
export function mediaRefFor(ref, slackConversationKey) {
  if (!ref) return null;
  if (ref.kind === 'app') return `app:${ref.id}`;
  if (ref.kind === 'telegram') return `telegram:${ref.id}`;
  return typeof slackConversationKey === 'string' ? slackConversationKey : null;
}
/**
 * The time shown on a message bubble and a pin line. Today → the time only; any other day → day,
 * month, year and time ("Nov 16, 2026, 9:01 PM"), matching the iPhone and Android apps
 * (InstarApp/MessageTime.swift). The conversation list row keeps its compact form.
 */
export function messageTime(isoText, nowMs = Date.now(), locale = []) {
  const t = Date.parse(isoText);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  if (new Date(nowMs).toDateString() === d.toDateString()) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleString(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function humanSize(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
/** Checks picked files against the limits from the status answer. → { ok } or { ok:false, reason } */
export function checkFiles(files, limits) {
  const l = limits || {};
  const maxFiles = Number(l.maxFiles) || 10;
  const maxFile = Number(l.maxFileBytes) || 50 * 1024 * 1024;
  const maxMsg = Number(l.maxMessageBytes) || 64 * 1024 * 1024;
  if (files.length > maxFiles) return { ok: false, reason: `At most ${maxFiles} files in one message.` };
  let total = 0;
  for (const f of files) {
    if (f.size > maxFile) return { ok: false, reason: `${f.name} is larger than ${humanSize(maxFile)}.` };
    total += f.size;
  }
  if (total > maxMsg) return { ok: false, reason: `These files are larger than ${humanSize(maxMsg)} together.` };
  return { ok: true };
}

// ── unfinished sends (§4.8 Composer) ────────────────────────────────────────
export const UNFINISHED_KEY = 'instar_chat_unfinished';
export const MAX_SEND_AGE_MS = 23 * 60 * 60 * 1000;

/**
 * What to do with an unfinished send found in sessionStorage. It is retried only under the same
 * device and machine, and only while its requestId is under 23 hours old (server-corrected).
 */
export function unfinishedAction(entry, { deviceId, machineId, nowMs }) {
  if (!entry || typeof entry !== 'object') return 'drop';
  const t = Number(/^(\d{13})-/.exec(String(entry.requestId || ''))?.[1]);
  if (!Number.isFinite(t)) return 'drop';
  if (entry.deviceId !== deviceId || entry.machineId !== machineId) return 'unknown';
  if (nowMs - t > MAX_SEND_AGE_MS) return 'unknown';
  return 'retry';
}

/** A send's answer → { final, state, label }. Not final: retry later with the same requestId. */
/**
 * Why a Telegram topic is read-only here (`telegramSend: false` in the status answer): with an owner
 * (the approval path is Telegram) it is the serving machine; without one there is no owner to speak as.
 */
export function telegramReadOnlyNote(status) {
  return status && status.approvalPath === 'telegram'
    ? 'Sending to Telegram works from the machine serving Telegram.'
    : 'Sending to Telegram from here needs a Telegram owner on this agent; you can read the topic.';
}

export function sendOutcome(status, data) {
  const d = data || {};
  if (status === 200 || status === 201) {
    // App sends answer `deliveryState`; Telegram and Slack sends answer `outcome` ('delivered' / 'refused').
    const state = typeof d.deliveryState === 'string' ? d.deliveryState
      : d.outcome === 'delivered' ? 'delivered' : d.outcome === 'refused' ? 'refused' : 'pending';
    return { final: state !== 'pending' && state !== 'forwarded' && state !== 'waiting', state, label: deliveryLabel(state, d.detail || d.deliveryDetail) };
  }
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (status === 404 && d.error === 'unknown-conversation') return { final: true, state: 'gone', label: { label: 'the conversation is gone', tone: 'bad' } };
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (status === 403) return { final: true, state: 'refused', label: { label: d.detail ? `not delivered — ${d.detail}` : 'not delivered', tone: 'bad' } };
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (status === 409) return { final: true, state: 'unknown', label: { label: d.error === 'not-serving' ? 'Sending to Telegram works from the machine serving Telegram' : 'unknown — check the conversation', tone: 'attn' } };
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (status === 400 || status === 413) return { final: true, state: 'refused', label: { label: d.detail || 'not delivered', tone: 'bad' } };
  // A 503 that names why sending is off here (no Telegram owner, the switch, media) is final: retrying
  // cannot help. A bare 503 (a server still starting) is retried.
  // warning-exempt: a delivery or signature state on the operator's own message, shown inside the open conversation where it is read and answered
  if (status === 503 && ['chat-unavailable', 'browser-devices-off', 'media-off', 'slack-owner-unset'].includes(d.error)) return { final: true, state: 'refused', label: { label: d.detail ? `not delivered — ${d.detail}` : 'not delivered', tone: 'bad' } };
  return { final: false, state: 'sending', label: deliveryLabel('sending') };
}

// ── one poller per browser (§4.8) ───────────────────────────────────────────
export const POLL_BUDGET_PER_MIN = 60;
export const MAX_POLLED = 8;
export const ANNOUNCE_EVERY_MS = 10_000;
export const ANNOUNCE_STALE_MS = 25_000;
export const INTERVAL = { events: 4000, newest: 5000, fallback: 15000, pool: 30000, list: 30000 };
export const MAX_BACKOFF_MS = 30_000;

/**
 * The union of announced conversations the leader polls: announcements older than 25 s dropped,
 * at most 8, the focused tab's conversation always included (displacing the least recently focused).
 * `announcements`: [{ tab, ref, at, focusedAt, focused }]
 */
export function pollUnion(announcements, nowMs, max = MAX_POLLED) {
  const live = (announcements || []).filter((a) => a && a.ref && nowMs - a.at <= ANNOUNCE_STALE_MS);
  const byRef = new Map();
  for (const a of live) {
    const prev = byRef.get(a.ref);
    if (!prev || (a.focusedAt || 0) > (prev.focusedAt || 0) || (a.focused && !prev.focused)) byRef.set(a.ref, { ref: a.ref, focusedAt: a.focusedAt || 0, focused: Boolean(a.focused) || Boolean(prev && prev.focused) });
    else if (a.focused) prev.focused = true;
  }
  const all = [...byRef.values()].sort((x, y) => (y.focused - x.focused) || (y.focusedAt - x.focusedAt));
  return all.slice(0, max).map((x) => x.ref);
}

/**
 * The read scheduler: every signed read the page makes passes through it. At most `budget` reads a
 * minute, never two at once, intervals stretched to fit the budget, a 429 doubling the interval
 * (honouring Retry-After) up to 30 s and a success halving it back. Pure: the caller supplies time.
 */
export function createScheduler({ budget = POLL_BUDGET_PER_MIN } = {}) {
  const tasks = new Map(); // id → task
  const window = [];       // times of reads started in the last minute
  let inFlight = null;

  function taskId(t) { return t.ref ? `${t.mode}|${t.ref}` : t.mode; }

  /** Replace the polled set. `refs`: [{ ref, kind }] (the union). The list task is kept. */
  function setConversations(refs, nowMs) {
    const want = new Map();
    want.set('list', { mode: 'list', ref: null });
    for (const r of refs) {
      if (!r || !r.ref) continue;
      if (r.kind === 'app') {
        const mode = r.fallback ? 'fallback' : 'events';
        want.set(`${mode}|${r.ref}`, { mode, ref: r.ref, kind: r.kind });
      } else {
        want.set(`newest|${r.ref}`, { mode: 'newest', ref: r.ref, kind: r.kind });
        want.set(`pool|${r.ref}`, { mode: 'pool', ref: r.ref, kind: r.kind });
      }
    }
    for (const id of [...tasks.keys()]) if (!want.has(id)) tasks.delete(id);
    for (const [id, t] of want) {
      if (!tasks.has(id)) tasks.set(id, { ...t, id, mult: 1, nextAt: t.mode === 'pool' || t.mode === 'list' ? nowMs + INTERVAL[t.mode] : nowMs, notBefore: 0 });
    }
  }

  /** How much to stretch every interval so the demand fits the budget. */
  function stretch() {
    let demand = 0;
    for (const t of tasks.values()) demand += 60_000 / Math.min(INTERVAL[t.mode] * t.mult, capOf(t));
    return demand > budget ? demand / budget : 1;
  }
  /** A task's own interval (backoff capped at 30 s, or its base when that is longer), stretched to the budget. */
  function capOf(t) { return Math.max(MAX_BACKOFF_MS, INTERVAL[t.mode]); }
  function intervalOf(t) { return Math.min(INTERVAL[t.mode] * t.mult, capOf(t)) * stretch(); }

  function prune(nowMs) { while (window.length && nowMs - window[0] >= 60_000) window.shift(); }

  /** The next task to run now, or { waitMs }. `visible`: false → nothing runs. */
  function next(nowMs, { visible = true } = {}) {
    if (!visible) return { waitMs: null };
    if (inFlight) return { waitMs: null };
    prune(nowMs);
    if (window.length >= budget) return { waitMs: Math.max(1, window[0] + 60_000 - nowMs) };
    let best = null;
    for (const t of tasks.values()) {
      const at = Math.max(t.nextAt, t.notBefore);
      if (!best || at < Math.max(best.nextAt, best.notBefore)) best = t;
    }
    if (!best) return { waitMs: null };
    const at = Math.max(best.nextAt, best.notBefore);
    if (at > nowMs) return { waitMs: at - nowMs };
    return { task: best };
  }

  /** Counts a read the operator caused (opening, Earlier messages): it spends budget but has no task. */
  function spend(nowMs) { prune(nowMs); window.push(nowMs); }
  function canSpend(nowMs) { prune(nowMs); return window.length < budget; }

  function start(task, nowMs, { spend: countRead = true } = {}) { inFlight = task.id; if (countRead) window.push(nowMs); }

  // Advance the ordinary list task, so visibility, cooldowns and the shared read budget still apply.
  function repeatList(nowMs, delay) {
    const t = tasks.get('list');
    if (!t || inFlight === 'list' || t.repeating || !Number.isSafeInteger(delay) || delay <= 0 ||
        nowMs + delay >= t.nextAt) return false;
    t.nextAt = nowMs + delay;
    t.repeating = true;
    return true;
  }

  /** outcome: { status, retryAfterMs? } */
  function finish(task, nowMs, outcome = {}) {
    if (inFlight === task.id) inFlight = null;
    const t = tasks.get(task.id);
    if (!t) return;
    const status = outcome.status;
    if (status === 429) {
      t.mult = Math.min(t.mult * 2, capOf(t) / INTERVAL[t.mode]);
      if (Number.isFinite(outcome.retryAfterMs) && outcome.retryAfterMs > 0) t.notBefore = nowMs + Math.min(outcome.retryAfterMs, 5 * 60_000);
    } else if (status >= 200 && status < 300) {
      t.mult = Math.max(1, t.mult / 2);
    } else if (status === 0 || status >= 500) {
      t.mult = Math.min(t.mult * 2, capOf(t) / INTERVAL[t.mode]);
    }
    t.nextAt = nowMs + intervalOf(t);
    if (t.mode === 'list') {
      const repeated = t.repeating;
      delete t.repeating;
      if (!repeated && status === 200) repeatList(nowMs, outcome.listDelay);
    }
  }

  /** An app conversation not stored here yet (events 404): newest pool page every 15 s instead. */
  function fallBack(ref, nowMs) {
    const id = `events|${ref}`;
    const t = tasks.get(id);
    if (!t) return;
    tasks.delete(id);
    tasks.set(`fallback|${ref}`, { mode: 'fallback', ref, kind: 'app', id: `fallback|${ref}`, mult: 1, nextAt: nowMs + INTERVAL.fallback, notBefore: 0 });
  }
  function recover(ref, nowMs) {
    const id = `fallback|${ref}`;
    if (!tasks.has(id)) return;
    tasks.delete(id);
    tasks.set(`events|${ref}`, { mode: 'events', ref, kind: 'app', id: `events|${ref}`, mult: 1, nextAt: nowMs, notBefore: 0 });
  }

  /** Makes a conversation's own reads due now (the operator focused it, or a page came back full). */
  function bump(ref, nowMs) {
    for (const t of tasks.values()) if (t.ref === ref && t.mode !== 'pool') t.nextAt = Math.min(t.nextAt, nowMs);
  }

  /** The backoff state the leader broadcasts with each result, so a new leader carries it on. */
  function snapshot() { return [...tasks.values()].map((t) => ({ id: t.id, mult: t.mult, notBefore: t.notBefore })); }
  function restore(state) {
    for (const s of Array.isArray(state) ? state : []) {
      const t = tasks.get(s && s.id);
      if (t && Number.isFinite(s.mult) && s.mult >= 1) { t.mult = s.mult; t.notBefore = Number(s.notBefore) || 0; }
    }
  }

  return { setConversations, next, start, finish, repeatList, spend, canSpend, fallBack, recover, bump, snapshot, restore, tasks: () => [...tasks.values()].map((t) => ({ ...t })), intervalOf: (id) => { const t = tasks.get(id); return t ? intervalOf(t) : null; }, readsInLastMinute: (nowMs) => { prune(nowMs); return window.length; } };
}

// ── the setup card (§4.2, §4.6) ─────────────────────────────────────────────
/** Words for a refused setup, by the server's error code. */
export function setupRefusal(status, data) {
  const d = data || {};
  const code = d.error || '';
  const words = {
    'browser-devices-off': 'Conversations in the dashboard are switched off on this agent.',
    'pairing-paused': 'Setting up new devices is paused on this agent right now.',
    'not-secure-address': 'Open the dashboard at its secure address (or on this computer at localhost) to set up this browser.',
    'browser-proof-invalid': 'This browser\'s key could not be checked. Try again.',
    'duplicate-key': 'This browser\'s key is already in use. Try again to make a new one.',
    'operator-session-required': 'Your PIN is needed to set up this browser.',
    'setup-ended': 'This setup ended. Start it again.',
    'browser-setup-waiting': 'Another browser is already waiting for approval. Approve or decline it first.',
    'browser-setups-paused': 'A browser setup was declined in the last hour, so new browser setups are paused for now.',
    'too-many-browsers': 'The computer serving this page already has the most browsers it allows. Remove one in People > Devices first.',
    'too-many-setups': 'Too many browsers were set up in the last hour.',
    'replaces-invalid': 'The earlier key of this browser could not be checked.',
    'approval-unavailable': d.detail || 'Set up this browser from the machine serving Telegram.',
    'not-delivered': 'The approval message could not be sent.',
  };
  if (words[code]) return code === 'too-many-setups' && d.nextAllowedAt ? `${words[code]} The next one is allowed at ${new Date(d.nextAllowedAt).toLocaleTimeString()}.` : words[code];
  if (status === 0) return 'The agent could not be reached.';
  return d.detail || `Setting up this browser did not work (the server answered ${status}).`;
}

/**
 * The private Telegram chat an approval message arrives in, by the bot's own name when the server knows it
 * ("your private Telegram chat with Echo Agent (@echo_bot), not a group"), so it is not looked for in a group.
 */
export function privateChatWords(chat) {
  const name = chat && typeof chat.name === 'string' && chat.name.trim() ? chat.name.trim().slice(0, 64) : null;
  if (!name) return 'your private Telegram chat with the agent';
  const user = typeof chat.username === 'string' && /^[A-Za-z0-9_]{3,64}$/.test(chat.username) ? ` (@${chat.username})` : '';
  return `your private Telegram chat with ${name}${user}, not a group`;
}

/** Where the owner approves a pending browser, by the setup answer's approval path. */
export function approvalWords(approval, chat, telegramBackup) {
  if (approval === 'telegram' || approval === 'telegram-dm') return `Approve it in ${privateChatWords(chat)} (tap Approve, or type the code here), or on your phone.`;
  if (approval === 'owner-phone') {
    return 'Approve it on your iPhone: open the Instar app and confirm with Face ID.'
      + (telegramBackup === false ? '' : ` Or tap Approve in ${privateChatWords(chat)}, which also has a code you can type here.`);
  }
  if (approval === 'dashboard') return 'Approved with your PIN.';
  return 'Approve it where the agent asks you to.';
}

// ── pinned messages (docs/specs/conversation-pinned-messages.md) ──────────────
const PIN_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;
/** The pins of a history or pins answer, newest pin first; anything malformed is dropped. */
export function pinsFrom(data) {
  const raw = data && Array.isArray(data.pins) ? data.pins : null;
  if (!raw) return null;
  return raw.filter((p) => p && typeof p.messageId === 'string' && PIN_ID_RE.test(p.messageId)).slice(0, 100).map((p) => ({
    messageId: p.messageId,
    pinnedAt: typeof p.pinnedAt === 'string' ? p.pinnedAt : null,
    who: p.pinnedBy && typeof p.pinnedBy.name === 'string' ? p.pinnedBy.name : null,
    preview: typeof p.preview === 'string' && p.preview ? p.preview : null,
    fromTelegram: p.source === 'telegram',
  }));
}
/** What the pinned bar shows for the pin at `index`: its preview and, with more than one pin, "1 of N". */
export function pinBarText(pins, index) {
  if (!Array.isArray(pins) || !pins.length) return null;
  const i = Math.min(Math.max(0, index | 0), pins.length - 1);
  const p = pins[i];
  return { label: 'Pinned', count: pins.length > 1 ? `${i + 1} of ${pins.length}` : '', preview: p.preview || 'Pinned message', messageId: p.messageId };
}
/** The pin the bar shows after a tap (Telegram's order: the next one, back to the first after the last). */
export function nextPinIndex(index, count) {
  if (!count) return 0;
  return ((index | 0) + 1) % count;
}
/** The id a bubble is pinned by, or null when it cannot be pinned (a placeholder, or no message id). */
export function pinIdOf(kind, b) {
  if (!b || String(b.id).startsWith('local:') || !b.messageId || !PIN_ID_RE.test(b.messageId)) return null;
  if (kind === 'telegram' && !/^[1-9][0-9]{0,15}$/.test(b.messageId)) return null;
  return b.messageId;
}
/** The route a conversation's pins are read and changed on. */
export function pinsPathOf(ref, machine) {
  if (!ref) return null;
  if (ref.kind === 'app') return `/mobile/chat/app/${encodeURIComponent(ref.id)}/pins`;
  if (ref.kind === 'telegram') return `/mobile/chat/${encodeURIComponent(ref.id)}/pins`;
  if (ref.kind === 'slack') return `/mobile/chat/slack/${encodeURIComponent(ref.id)}/pins`;
  return null;
}
/** The words a pin answer leaves in the status line, or '' when there is nothing to say. */
export function pinOutcomeWords(r) {
  if (!r) return 'That did not work. Try again.';
  if (!r.ok) {
    const d = r.data || {};
    if (d.error === 'too-many-pins') return d.detail || 'This conversation already has 100 pinned messages. Unpin one first.';
    return d.detail || 'That did not work. Try again.';
  }
  return r.data && r.data.mirror === 'failed' && typeof r.data.mirrorDetail === 'string' ? r.data.mirrorDetail : '';
}

// ── the list grouped by the conversation hierarchy (docs/specs/console-chats-grouped.eli16.md) ──
// The hierarchy is read from the same records the Conversations page reads (conversations-model.js
// listModel); this module only joins it to the list rows. Placement is never guessed from a title.
export const LIST_VIEW_KEY = 'instar_chats_list_view';
/** The remembered list view: 'inbox', 'grouped' or 'all'; anything else (or nothing) → 'grouped'. */
export function listViewFrom(stored) { return stored === 'inbox' || stored === 'all' ? stored : 'grouped'; }
/** The most hierarchy pages one refresh reads (50 nodes each). */
export const HIERARCHY_MAX_PAGES = 20;
/**
 * GET …/conversation-graph/roots?view=all pages → Map(list row key → { key, title, path } of the top-level
 * effort holding that conversation, with its nested groups in order), or null when any page is malformed (the list then stays flat).
 * A conversation with no effort above it is absent from the map: it is "Not in a group yet" (owner-facing words say "group"; "project" only for a group linked to a tracked project; never "effort").
 */
export function hierarchyIndex(pages) {
  if (!Array.isArray(pages) || !pages.length) return null;
  const index = new Map();
  for (const page of pages) {
    const model = listModel(page, 'all');
    if (!model.ok) return null;
    for (const item of model.items) {
      if (item.kind !== 'conversation' || !item.source) continue;
      const ref = parseConversationRef(`${item.source.platform}:${item.source.conversationId}`);
      const top = item.primaryPath[0];
      if (!ref || !top || top.ref.kind !== 'effort') continue;
      const key = encodeNodeRef(top.ref);
      if (!key) continue;
      const path = [];
      const seen = new Set([key]);
      for (const child of item.primaryPath.slice(1)) {
        if (child.ref.kind !== 'effort') continue;
        const id = encodeNodeRef(child.ref);
        if (!id || seen.has(id)) break;
        seen.add(id);
        path.push({ key: id, title: child.title.trim() || 'Untitled group' });
      }
      index.set(refString(ref), { key, title: top.title.trim() || 'Untitled group', path });
    }
  }
  return index;
}
/**
 * The same pages → Map(top-level effort key → the list keys of every conversation under it, at any depth),
 * the effort's own front door first, then the rest in the server's order. This covers conversations whose
 * list rows are not loaded yet, so a group is recognised as a tracked project by any of its conversations.
 * Null when any page is malformed.
 */
export function effortMembers(pages) {
  if (!Array.isArray(pages) || !pages.length) return null;
  const items = [];
  for (const page of pages) {
    const model = listModel(page, 'all');
    if (!model.ok) return null;
    items.push(...model.items);
  }
  const listKeyOf = new Map(); // node key → list key, for conversations the list can address
  for (const item of items) {
    if (item.kind !== 'conversation' || !item.source) continue;
    const ref = parseConversationRef(`${item.source.platform}:${item.source.conversationId}`);
    if (ref) listKeyOf.set(item.key, refString(ref));
  }
  const members = new Map();
  const add = (effortKey, listKey, first = false) => {
    if (!listKey) return;
    let list = members.get(effortKey);
    if (!list) { list = []; members.set(effortKey, list); }
    const at = list.indexOf(listKey);
    if (at >= 0) { if (!first) return; list.splice(at, 1); }
    if (first) list.unshift(listKey); else list.push(listKey);
  };
  for (const item of items) {
    if (item.kind === 'effort' && item.primaryPath.length === 0 && item.frontDoor) add(item.key, listKeyOf.get(encodeNodeRef(item.frontDoor)), true);
    if (item.kind !== 'conversation') continue;
    const top = item.primaryPath[0];
    const topKey = top && top.ref.kind === 'effort' ? encodeNodeRef(top.ref) : null;
    if (topKey) add(topKey, listKeyOf.get(item.key));
  }
  return members;
}
/**
 * GET /work/projects (or GET /chief-of-staff, same `projects` array) → Map(list key → { key, title, status|null }) of the projects the Chief of Staff
 * tracks, by each project's conversation key (a bare app id is an app conversation). Null when unreadable.
 */
export function trackedProjects(data) {
  if (!data || !Array.isArray(data.projects)) return null;
  const out = new Map();
  for (const p of data.projects) {
    if (!p || typeof p !== 'object') continue;
    const raw = typeof p.conversationKey === 'string' && p.conversationKey ? p.conversationKey : typeof p.key === 'string' ? p.key : '';
    const ref = parseConversationRef(/^[a-z]+:/.test(raw) ? raw : `app:${raw}`);
    if (!ref) continue;
    out.set(refString(ref), { conversationName: verifiedDisplayName(p.conversationName, ref.id), key: typeof p.key === 'string' && p.key ? p.key : raw, title: typeof p.title === 'string' ? p.title : '', status: projectStatusOf(p) });
  }
  return out;
}
/** Where "Open project" goes: the project's row on the Work page, opened. */
export function projectHref(projectKey) { return `#/work/board?project=${encodeURIComponent(String(projectKey))}`; }
/**
 * Which groups are tracked projects: a group is one when any conversation under it (front door first)
 * is a tracked project's conversation. Map(effort key → project). Either input missing → empty: plain groups.
 */
export function projectsForGroups(members, tracked) {
  const out = new Map();
  if (!members || !tracked) return out;
  for (const [effortKey, keys] of members) {
    for (const k of keys) { const p = tracked.get(k); if (p) { out.set(effortKey, { ...p, mainKey: k, href: projectHref(p.key) }); break; } }
  }
  return out;
}
/**
 * Splits the (unpinned) rows by the hierarchy: the Chief of Staff row leads on its own; each
 * top-level effort becomes one group (in the order its newest conversation appears in the list);
 * everything else is "Not in a group yet", kept in the list's own tree order. Pure.
 */
export function groupRows(rows, index, leadKey) {
  const list = Array.isArray(rows) ? rows : [];
  const lead = leadKey ? list.find((r) => r.key === leadKey) || null : null;
  const groups = new Map();
  const ungrouped = [];
  for (const r of list) {
    if (lead && r.key === lead.key) continue;
    const effort = index && index.get(r.key);
    if (!effort) { ungrouped.push(r); continue; }
    let g = groups.get(effort.key);
    if (!g) { g = { key: effort.key, title: effort.title, rows: [], unread: 0, lastActivity: r.lastActivity || null }; groups.set(effort.key, g); }
    g.rows.push({ ...r, depth: 1 });
    if (r.unread > 0) g.unread += r.unread;
  }
  return { lead: lead ? { ...lead, depth: 0 } : null, groups: [...groups.values()].map((g) => ({ ...g, count: g.rows.length })), ungrouped: orderWithTree(ungrouped, null) };
}
/**
 * "Project: Instar topic management" → "Instar topic management" (also "Project – …", "Project - …", "project:").
 * Only a "Project" followed by a separator is stripped, so "Projector setup" stays whole; a title that would
 * be left empty stays as it was. Same rule as the iPhone app (EffortSummary.strippingProjectPrefix).
 */
export function stripProjectPrefix(title) {
  const t = String(title == null ? '' : title).trim();
  const m = /^project\s*[:\-\u2013\u2014]\s*/i.exec(t);
  if (!m) return t;
  const rest = t.slice(m[0].length).trim();
  return rest || t;
}
/**
 * The name a group row shows. A project group shows the tracked project's own title when it has one (and it is
 * not just the project's key), else the group's own title; either way without a leading "Project:" (the
 * Projects section and the project mark already say it). A plain group shows its title as it is.
 */
export function groupDisplayTitle(group, project) {
  const own = group && typeof group.title === 'string' ? group.title : '';
  if (!project) return own;
  const t = typeof project.title === 'string' ? project.title.trim() : '';
  if (t && t !== project.key) return stripProjectPrefix(t);
  return stripProjectPrefix(own) || own;
}
/**
 * groupRows' groups → the two sections the Grouped view shows: "Projects" (groups linked to a tracked project,
 * each carrying its project and display title) and "Groups" (plain groups). A group with no conversations
 * (counting its sub-groups) is never shown. Each section keeps the incoming order. Pure.
 */
export function groupSections(groups, projectsByGroup) {
  const projects = [], plain = [];
  for (const g of Array.isArray(groups) ? groups : []) {
    if (!g || !(g.count > 0)) continue;
    const project = (projectsByGroup && projectsByGroup.get(g.key)) || null;
    const shown = { ...g, project, displayTitle: groupDisplayTitle(g, project) };
    (project ? projects : plain).push(shown);
  }
  return { projects, groups: plain };
}
// Rows are already unique, visible and newest first. Group by actual parent keys only.
// An absent parent leaves the chat at the top. Detach one edge of any bad cycle.
export function projectBranches(rows) {
  const nodes = new Map(rows.map(row => [row.key, { row, children: [] }]));
  const finished = new Set();
  const roots = [];
  for (const node of nodes.values()) {
    const chain = new Set();
    let cursor = node;
    while (cursor && !finished.has(cursor)) {
      if (chain.has(cursor)) { cursor.detached = true; break; }
      chain.add(cursor);
      cursor = nodes.get(cursor.row.parent);
    }
    for (const seen of chain) finished.add(seen);
  }
  for (const node of nodes.values()) {
    const parent = !node.detached && nodes.get(node.row.parent);
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

// Group membership has already been filtered for this reader. Do not fill gaps from the graph.
export function projectListRow(group, open) {
  const rows = new Map(group.rows.map(row => [row.key, row]));
  const key = group.project.mainKey;
  const ref = parseConversationRef(key);
  const candidate = rows.get(key);
  // The mobile list also filters hidden app chats. A project summary cannot lift that filter.
  const main = candidate && !candidate.summaryOnly ? candidate : (ref && group.canLinkMain && !group.mainFiltered
    ? { key, ref, kind: ref.kind, title: group.displayTitle, summaryOnly: true } : null);
  rows.delete(key);
  const time = row => Date.parse(row?.lastActivity) || 0;
  const others = [...rows.values()].filter(row => !row.summaryOnly).sort((a, b) => time(b) - time(a));
  const latest = main && !main.summaryOnly && time(main) >= time(others[0]) ? main : others[0];
  const previous = [main, ...others].find(row => row?.wasUnread && row.key !== open);
  const unread = others.reduce((n, row) => n + (row.key === open ? 0 : row.unread || 0),
    main && main.key !== open ? main.unread || 0 : 0);
  return { main, others, latest, unread, previous };
}

/** "3 conversations" / "1 conversation". */
export function groupCountWords(n) { return `${n} conversation${n === 1 ? '' : 's'}`; }
// ── inline markdown in a message (docs/specs/console-chat-markdown.eli16.md) ──
const MD_LINK = /\[([^\]\n]+)\]\((\S+?)\)/y;
const isSpace = (ch) => ch != null && /\s/.test(ch);
const isWordChar = (ch) => ch != null && /[\p{L}\p{N}]/u.test(ch);
/** Only web links become links; javascript:, data: and the rest stay as the text that was typed. */
export function safeMessageUrl(url) {
  return /^https?:\/\/[^\s]+$/i.test(String(url || '')) ? url : null;
}
/** A marker opens emphasis only before a non-space, and an underscore only at a word start. */
function mdOpens(text, at, marker) {
  const next = text[at + marker.length];
  if (next == null || isSpace(next)) return false;
  if (marker[0] === '_' && isWordChar(text[at - 1])) return false;
  return true;
}
function mdClosing(text, from, marker) {
  let j = from;
  for (;;) {
    let k = text.indexOf(marker, j);
    if (k < 0) return -1;
    // In a run like "***", close on its last marker so "***both***" is bold and italic.
    if (marker.length > 1) while (text[k + marker.length] === marker[0]) k++;
    if (text.slice(from, k).includes('\n\n')) return -1;
    const before = text[k - 1];
    const after = text[k + marker.length];
    const okBefore = k > from && before != null && !isSpace(before);
    const okAfter = marker[0] !== '_' || after == null || !isWordChar(after);
    // "*" must not close on the first star of a "**".
    const single = marker.length === 1 && (after === marker[0] || before === marker[0]);
    if (okBefore && okAfter && !single) return k;
    j = k + 1;
  }
}
/**
 * A message's inline markdown split into styled pieces, so an agent's `**Build things.**` reads as bold
 * instead of showing the asterisks: bold, italic, `code`, ~~strike~~ and [text](url). Line breaks, list
 * dashes and anything unmatched stay exactly as typed; `my_file_name` is not italic. Same rules as the
 * iPhone and Android apps (MessageMarkdown). Pure: the page builds text nodes from it, never HTML.
 */
export function messagePieces(text) {
  const s = String(text ?? '');
  const out = [];
  let plain = '';
  const flush = () => { if (plain) { out.push({ text: plain, bold: false, italic: false, code: false, strike: false, url: null }); plain = ''; } };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '`') {
      const end = s.indexOf('`', i + 1);
      if (end > i + 1 && !s.slice(i + 1, end).includes('\n')) {
        flush(); out.push({ text: s.slice(i + 1, end), bold: false, italic: false, code: true, strike: false, url: null }); i = end + 1; continue;
      }
    }
    if (c === '[') {
      MD_LINK.lastIndex = i;
      const m = MD_LINK.exec(s);
      if (m) {
        const url = safeMessageUrl(m[2]);
        if (url) { flush(); out.push({ text: m[1], bold: false, italic: false, code: false, strike: false, url }); }
        else plain += m[0];
        i += m[0].length; continue;
      }
    }
    const marker = s.startsWith('**', i) ? '**' : s.startsWith('__', i) ? '__' : s.startsWith('~~', i) ? '~~'
      : (c === '*' || c === '_') ? c : null;
    if (marker && mdOpens(s, i, marker)) {
      const end = mdClosing(s, i + marker.length, marker);
      if (end > 0) {
        flush();
        const bold = marker === '**' || marker === '__';
        const italic = marker === '*' || marker === '_';
        const strike = marker === '~~';
        for (const p of messagePieces(s.slice(i + marker.length, end))) {
          out.push({ ...p, bold: p.bold || bold, italic: p.italic || italic, strike: p.strike || strike });
        }
        i = end + marker.length; continue;
      }
    }
    plain += c; i++;
  }
  flush();
  return out;
}

// Keep only the newest reading per conversation and names for incomplete coverage.
export function inboxActivity(data, now = Date.now()) {
  const times = new Map();
  const pool = data?.pool;
  if (!Array.isArray(data?.sessions) || !Array.isArray(pool?.failed)) return { times, unchecked: null };
  const machines = new Map((pool.machines || []).map(m => [m.machineId, m]));
  const missing = new Set([...pool.failed.map(f => f.machineId), ...(pool.truncated || [])]);
  for (const m of machines.values()) {
    if (!m.isSelf && !pool.via?.[m.machineId]) missing.add(m.machineId);
  }
  for (const session of data.sessions) {
    const key = session?.conversationRef;
    if (!parseConversationRef(key) || !['running', 'starting'].includes(session.status)) continue;
    const at = Date.parse(session.telemetry?.lastActivity);
    if (!Number.isFinite(at) || at > now + 120_000) missing.add(session.machineId ?? pool.selfMachineId);
    else if (at > (times.get(key) ?? 0)) times.set(key, Math.min(at, now));
  }
  const unchecked = new Set();
  for (const id of missing) {
    const machine = machines.get(id);
    const own = id === pool.selfMachineId || machine?.isSelf;
    unchecked.add(verifiedDisplayName(machine?.nickname, id)
      || (own ? 'the computer serving this dashboard' : 'another computer'));
  }
  return { times, unchecked: [...unchecked] };
}

/** Count unique project conversations, including those beyond the loaded message page. */
export function inboxSections(rows, projects, chiefKey, tree = null, times = new Map(), questions = new Map(), now = Date.now()) {
  const activity = new Map();
  if (projects?.complete === true && Array.isArray(projects.projects)) {
    for (const p of projects.projects) {
      if (typeof p?.conversationKey !== 'string') continue;
      const key = UUID.test(p.conversationKey) ? 'app:' + p.conversationKey : p.conversationKey;
      const age = now - times.get(key);
      const needsOwner = questions.has(key) || p.chatNeedsOwner || p.waitingOnYou || p.state === 'waiting-on-you'
        || p.waitFacet === 'owner' || p.cards?.some(c => c.lane === 'waiting-on-you');
      activity.set(key, activity.has(key) || needsOwner ? null
        : age >= 0 && age < 5 * 60_000 ? 'working' : p.chatActivity === 'waiting' ? 'waiting' : null);
    }
  }
  const result = { working: [], waiting: [], other: [] };
  const chats = new Map(rows.map(row => [row.key, row]));
  if (activity.size) {
    // Reuse the page's filtered project rows and its chat naming rules.
    const visible = tree?.visible ?? projectChatTree(rows, projects, null, chiefKey).visible;
    for (const row of visible) {
      if (row.summaryOnly && !chats.has(row.key)) chats.set(row.key, row);
    }
  }
  for (const row of chats.values()) {
    const state = activity.get(row.key);
    if (row.key === chiefKey || (state !== 'working' && state !== 'waiting')) {
      if (!row.summaryOnly) result.other.push(row);
    } else {
      result[state].push(row.summaryOnly ? { ...row, preview: 'Open to see messages' } : row);
    }
  }
  // Preserve the selected order for dated chats. Undated ones follow by title.
  for (const group of [result.working, result.waiting]) {
    group.sort((a, b) => a.lastActivity ? (b.lastActivity ? 0 : -1) : b.lastActivity ? 1 :
      a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
  }
  return result;
}

/** A project may precede its first loaded message page. Project membership is
 * by conversation key, then by a real parent. A Chief child with one card
 * project on a complete read takes that project before a known graph group. */
export function projectChatTree(rows, data, hierarchy, chiefKey, sort, source) {
  const projects = trackedProjects(data) || new Map();
  projects.delete(chiefKey);
  const byKey = new Map(rows.map(r => [r.key, r]));
  const index = new Map(hierarchy);
  const effortRoots = new Map();
  const links = new Map();
  const chiefChildren = new Map();
  const cards = new Map();
  for (const p of data?.projects || []) {
    const id = p?.conversationKey || p?.key;
    const root = UUID.test(id) ? 'app:' + id : id;
    if (!projects.has(root) || !Array.isArray(p.cards)) continue;
    for (const c of p.cards) {
      if (typeof c?.id !== 'string') continue;
      cards.set(c.id, cards.has(c.id) ? null : root);
      const key = UUID.test(c.conversationKey) ? 'app:' + c.conversationKey : c.conversationKey;
      const row = byKey.get(key);
      // Chief is a real parent but is never a project. Keep the parent for navigation.
      if (data.complete === true && chiefKey && row?.parent === chiefKey && key !== chiefKey && !projects.has(key)) {
        const prior = chiefChildren.get(key);
        chiefChildren.set(key, prior === undefined || prior === root ? root : null);
      }
      if (row && key !== root && !row.parent && !row.parentUnknown && !projects.has(key)) byKey.set(key, { ...row, parent: root });
    }
  }
  for (const [key, project] of projects) {
    const ref = parseConversationRef(key);
    const loaded = byKey.get(key)?.title;
    const title = (loaded === UNNAMED_TELEGRAM_CONVERSATION ? null : loaded)
      || project.conversationName || UNNAMED_TELEGRAM_CONVERSATION;
    if (loaded === UNNAMED_TELEGRAM_CONVERSATION && project.conversationName) {
      byKey.set(key, { ...byKey.get(key), title });
    }
    const group = { key: 'project/' + key, title };
    const effort = hierarchy?.get(key)?.key;
    if (effort) effortRoots.set(effort, effortRoots.has(effort) ? null : group);
    index.set(key, group);
    links.set(group.key, { ...project, mainKey: key, href: projectHref(project.key) });
    if (!byKey.has(key)) byKey.set(key, { key, ref, kind: ref.kind, kindLabel: KIND_LABEL[ref.kind],
      title, preview: 'Open conversation', unread: null, lastActivity: null, parent: null, summaryOnly: true });
  }
  for (const row of byKey.values()) {
    if (row.key === chiefKey || projects.has(row.key)) continue;
    let root = row;
    const visited = new Set();
    while (root.parent && root.parent !== chiefKey && byKey.has(root.parent) && !visited.has(root.key)) {
      visited.add(root.key);
      root = byKey.get(root.parent);
      if (projects.has(root.key)) break;
    }
    const effort = hierarchy?.get(row.key) || hierarchy?.get(root.key);
    const projectKey = projects.has(root.key) ? root.key : chiefChildren.get(root.key);
    // A child can arrive before its parent. Use only a visible registered
    // project, without inventing a parent or overriding a known placement.
    const marker = root.projectConversationKey || row.projectConversationKey;
    const fallback = projects.has(marker) ? index.get(marker) : null;
    const group = projectKey ? index.get(projectKey) : effortRoots.get(effort?.key) || effort || fallback;
    if (group) index.set(row.key, group);
    else if (root !== row && !visited.has(root.key)) {
      const family = { key: 'family/' + root.key, title: root.title };
      if (!projects.has(root.projectConversationKey)) index.set(root.key, family);
      index.set(row.key, family);
    }
  }
  const order = (a, b) => {
    if (sort === 'name') return a.title.localeCompare(b.title);
    if (sort === 'source' && a.kind !== b.kind) return a.kind.localeCompare(b.kind);
    return (Date.parse(b.lastActivity) || 0) - (Date.parse(a.lastActivity) || 0);
  };
  const visible = [...byKey.values()].filter(r => r.key === chiefKey || !source || r.kind === source).sort(order);
  return { visible, index, links, byKey, cards };
}

/** A child may have been placed by a person. Only a verified delegation
 * names an App worker. A graph node never grants access to its chat. */
export function delegatedWorkers(pages) {
  const workers = new Set();
  const seen = new Set();
  if (!pages?.length || pages.at(-1)?.nextCursor !== null) return workers;
  for (const page of pages) {
    const model = listModel(page, 'all');
    if (!model.ok || page.partial !== false) return new Set();
    for (const item of model.items) {
      if (item.source?.platform !== 'app') continue;
      const key = 'app:' + item.source.conversationId;
      if (seen.has(key)) workers.delete(key);
      else if (item.ref.platform === 'app' && item.ref.conversationKey === item.source.conversationId
        && item.role === 'worker' && item.placedBy === 'delegation' && item.visibleChildCount === 0) workers.add(key);
      seen.add(key);
    }
  }
  return workers;
}

/** Partition already visible rows only. Never pull an unseen child out of
 * a graph or count a project, person, pending question or open conversation. */
export function agentWorkRows(rows, tree, pins, workers, links, open, chief, current) {
  const keep = new Set([open, chief, current, ...pins]);
  for (const row of tree.byKey.values()) if (row.parent) keep.add(row.parent);
  for (const { chat, target } of links) {
    for (const path of [chat, target]) {
      if (!path.startsWith('#/work/chats?')) continue;
      const ref = refFromQuery(path.slice(path.indexOf('?')));
      if (!ref) return [];
      keep.add(refString(ref));
    }
  }
  return rows.filter(row => !keep.has(row.key) && !row.projectConversationKey
    && ((row.quietAgentChat && !row.unread)
      || (row.kind === 'telegram' && (row.agentWorkOnly || row.importKind))
      || (row.kind === 'app' && row.agentWorkOnly && (row.importKind || workers?.has(row.key))))
    && !tree.links.has(tree.index.get(row.key)?.key));
}

/** Only a link already offered by Needs you may reappear beside a project. */
export function projectRequest(tree, chat, target) {
  if (typeof chat !== 'string' || typeof target !== 'string' || !/^#\/work\/(chats|board)\?/.test(target)) return null;
  let key;
  if (chat.startsWith('#/work/chats?')) key = refString(refFromQuery(chat.split('?')[1]));
  if (!key && target.startsWith('#/work/board?')) {
    const params = new URLSearchParams(target.split('?')[1]);
    const id = params.get('project');
    key = params.has('card') ? tree.cards.get(params.get('card')) : UUID.test(id) ? 'app:' + id : id;
  }
  const group = tree.index.get(key);
  if (!group || !tree.links.has(group.key)) return null;
  const path = [group.title];
  let parent = tree.byKey.get(key)?.parent;
  const seen = new Set([key]);
  while (parent && tree.index.get(parent)?.key === group.key && !seen.has(parent) && tree.byKey.has(parent)) {
    seen.add(parent);
    if (group.key !== 'project/' + parent) path.splice(1, 0, tree.byKey.get(parent).title);
    parent = tree.byKey.get(parent).parent;
  }
  return { group: group.key, path: path.join(' › '), target };
}


/** Top-level membership has already been decided by the project and parent links.
 * Partition only the loaded members, preserving first appearance and unread counts. */
export function nestedMembers(rows, hierarchy, current) {
  const root = { children: [], groups: new Map() };
  const byKey = new Map(rows.map(r => [r.key, r]));
  const paths = new Map();
  // A reply without its own graph path follows its parent within this group only.
  const pathOf = row => {
    const visited = new Set();
    while (row && !visited.has(row.key)) {
      if (paths.has(row.key)) return paths.get(row.key);
      const entry = hierarchy?.get(row.key);
      if (entry) return entry.path || [];
      visited.add(row.key);
      row = byKey.get(row.parent);
    }
    return [];
  };
  for (const row of rows) {
    let parent = root;
    const path = pathOf(row);
    paths.set(row.key, path);
    for (const part of path) {
      let child = parent.groups.get(part.key);
      if (!child) {
        child = { ...part, children: [], groups: new Map(), count: 0, unread: 0 };
        parent.groups.set(part.key, child);
        parent.children.push(child);
      }
      if (row.key === current) child.current = true;
      child.count++;
      if (row.unread > 0) child.unread += row.unread;
      parent = child;
    }
    parent.children.push({ row });
  }
  return root.children;
}

export function groupExpanded(choices, key, project, current) {
  return choices.has(key) ? choices.get(key) : project || current;
}
