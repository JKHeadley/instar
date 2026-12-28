// Instar Documents — the document page's pure logic (spec §3.6, §3.8; app contract items 2 and 7).
//
// No DOM, no fetch, no storage: everything here is a plain function of its inputs, so it runs in
// node under vitest exactly as it runs in the page. Hashing is passed in (`sha256Hex`, async),
// because WebCrypto is async in the browser and the tests use node's crypto.

// ── signing: instar-docpage-v1 (mirrors src/documents/docpageAuth.ts exactly) ──────────────────

export const DOCPAGE_DOMAIN = 'instar-docpage-v1';

/** The fields each operation's signed payload must carry, exactly (docpageAuth.ts PAYLOAD_FIELDS). */
export const PAYLOAD_FIELDS = Object.freeze({
  comment: ['docId', 'commentId', 'onVersion', 'start', 'end', 'bodyHash'],
  reply: ['docId', 'commentKey', 'replyId', 'bodyHash'],
  resolve: ['docId', 'commentKey'],
  reopen: ['docId', 'commentKey'],
  edit: ['docId', 'commentKey', 'bodyHash'],
  reanchor: ['docId', 'commentKey', 'onVersion', 'start', 'end'],
  send: ['docId', 'batchId', 'commentKeysHash', 'primaryRow', 'messageRequestId'],
  open: ['docId'],
  'decide-on-phone': ['docId', 'askId', 'verdict'],
});

/** JSON with keys sorted and no whitespace; undefined members dropped (src/documents/chain.ts canonicalJson). */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

/** The payload for one op, holding exactly its fields; throws on a missing or extra field. */
export function buildPayload(op, fields) {
  const want = PAYLOAD_FIELDS[op];
  if (!want) throw new Error(`unknown op ${op}`);
  const out = {};
  for (const k of want) {
    if (fields[k] === undefined || fields[k] === null) throw new Error(`missing ${k} for ${op}`);
    out[k] = fields[k];
  }
  return out;
}

/** The string the device signs, given the payload's sha256 hex. */
export function docpageStringFromHash({ deviceId, host, docId, op, requestId, timeMs }, payloadHashHex) {
  return `${DOCPAGE_DOMAIN}\n${deviceId}\n${String(host).toLowerCase()}\n${docId}\n${op}\n${requestId}\n${timeMs}\n${payloadHashHex}`;
}

/** The string the device signs. `sha256Hex(string) → Promise<hex>` over UTF-8. */
export async function docpageString(parts, payload, sha256Hex) {
  return docpageStringFromHash(parts, await sha256Hex(canonicalJson(payload)));
}

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const REQUEST_ID = /^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isUuid4 = (s) => typeof s === 'string' && UUID4.test(s);

/** `<13-digit ms>-<uuid v4>`: the docpage requestId, the chat requestId and the send batchId share it. */
export function requestIdOf(nowMs, uuid) {
  return `${String(Math.floor(nowMs)).padStart(13, '0').slice(-13)}-${uuid}`;
}

/**
 * The chat message's requestId for a Send batch. The chat routes accept only `<13 ms>-<uuid4>`
 * (MobileChatRequests.ts REQUEST_ID_PATTERN), so the batch id itself is used: it is derived from
 * the batch (§3.8), unique per Send, and a retry of the same batch re-sends the same id.
 */
export const messageRequestIdFor = (batchId) => batchId;

/**
 * The input hashed into `commentKeysHash` (service.ts commentKeysHashOf): canonical JSON of the
 * keys of MY open comments, sorted ascending. sha256hex of this string is the signed value.
 */
export const commentKeysJson = (keys) => canonicalJson([...keys].sort());
/** The comment keys a Send covers: all of mine that are open (sent or not). */
export const myOpenKeys = (page) => (page && page.comments ? page.comments.filter((c) => c.mine && !c.resolved).map((c) => c.key) : []);

/** A salted blob's hash input: sha256hex(salt + "\0" + text) (src/documents/blobs.ts blobHash). */
export const blobHashInput = (salt, text) => `${salt}\u0000${text}`;

/** 16 random bytes as hex. `bytes` is a Uint8Array(16). */
export const saltHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

// ── comment bodies ──────────────────────────────────────────────────────────────────────────────

export const MAX_BODY_CHARS = 40_000;
const BLOB_BYTES = 48 * 1024; // src/documents/rows.ts FORMAT.blobBytes, measured on the serialized blob

function utf8Length(s) {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

/** A plain sentence when a body can't be posted, else null. */
export function bodyProblem(text) {
  const t = String(text ?? '');
  if (!t.trim()) return 'Write something first.';
  if (t.length > MAX_BODY_CHARS || utf8Length(JSON.stringify({ salt: '0'.repeat(32), text: t })) > BLOB_BYTES) {
    return 'This comment is too long to post in one piece. Split it into two.';
  }
  return null;
}

// ── projection text and offsets ─────────────────────────────────────────────────────────────────

export const blockText = (block) => block.runs.map((r) => r.text).join('');
/** Keep absolute offsets for visible blocks, including when the page omits leading settings. */
export const projectionOf = (blocks) => ' '.repeat(blocks[0]?.start ?? 0) + blocks.map(blockText).join('\n');

/**
 * A point inside a block → projection offset. `runLengths` are the block's run text lengths in
 * order; `runIndex` the run holding the point, `charOffset` the offset inside that run's text.
 */
export function pointOffset(blockStart, runLengths, runIndex, charOffset) {
  let o = blockStart;
  const i = Math.max(0, Math.min(runIndex, runLengths.length));
  for (let k = 0; k < i; k++) o += runLengths[k];
  const len = i < runLengths.length ? runLengths[i] : 0;
  return o + Math.max(0, Math.min(charOffset, len));
}

const isHigh = (c) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c) => c >= 0xdc00 && c <= 0xdfff;

/**
 * Two selection endpoints (projection offsets, either order) → `{start, end}` snapped to whole
 * characters (never splitting a surrogate pair) and trimmed of surrounding whitespace, or null
 * when nothing remains.
 */
export function normalizeSelection(a, b, text) {
  let start = Math.max(0, Math.min(a, b, text.length));
  let end = Math.min(text.length, Math.max(a, b, 0));
  if (start > 0 && start < text.length && isLow(text.charCodeAt(start)) && isHigh(text.charCodeAt(start - 1))) start -= 1;
  if (end > 0 && end < text.length && isLow(text.charCodeAt(end)) && isHigh(text.charCodeAt(end - 1))) end += 1;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return end > start ? { start, end } : null;
}

/**
 * One block's runs split into pieces at comment-range boundaries. Each piece: `{runIndex, text,
 * start (absolute), keys (comment keys covering it)}`. Concatenating piece texts per run gives
 * the run text back; the page creates one text node per piece and records `start` for it.
 */
export function segmentBlock(block, ranges) {
  const out = [];
  let pos = block.start;
  block.runs.forEach((run, runIndex) => {
    const rs = pos; const re = pos + run.text.length;
    const cuts = new Set([rs, re]);
    for (const r of ranges) {
      if (r.start > rs && r.start < re) cuts.add(r.start);
      if (r.end > rs && r.end < re) cuts.add(r.end);
    }
    const points = [...cuts].sort((x, y) => x - y);
    for (let i = 0; i + 1 < points.length; i++) {
      const s = points[i]; const e = points[i + 1];
      if (e <= s) continue;
      const keys = ranges.filter((r) => r.start < e && r.end > s).map((r) => r.key);
      out.push({ runIndex, text: run.text.slice(s - rs, e - rs), start: s, keys });
    }
    pos = re;
  });
  return out;
}

/**
 * Comment ranges to highlight on the version being read: open comments the server placed on it.
 * A comment sits where it was made on its own version; on another version the server places it
 * only where the same passage clearly still is.
 */
export function highlightRanges(page) {
  if (!page || !page.version) return [];
  return (page.comments || [])
    .filter((c) => !c.resolved && c.anchorState !== 'orphaned' && Number.isInteger(c.start) && Number.isInteger(c.end) && c.end > c.start)
    .map((c) => ({ key: c.key, start: c.start, end: c.end }));
}

/** For ordered list items: the number each shows, counting runs of items at the same level. */
export function itemNumbers(blocks) {
  const counters = [];
  return blocks.map((b) => {
    if (b.kind !== 'item') { counters.length = 0; return null; }
    const level = b.level || 1;
    counters.length = Math.min(counters.length, level);
    while (counters.length < level) counters.push(0);
    counters[level - 1] += 1;
    return b.ordered ? counters[level - 1] : null;
  });
}

// ── links ───────────────────────────────────────────────────────────────────────────────────────

/** An href the page may link to (http, https, mailto), or null to show plain text. */
export function safeHref(href) {
  if (typeof href !== 'string' || !href) return null;
  let u;
  try { u = new URL(href); } catch { return null; }
  return u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'mailto:' ? u.href : null;
}

// ── opening in the Instar app (phone) ───────────────────────────────────────────────────────────

/**
 * The universal link that opens this document in the Instar phone app:
 * `https://instar.sh/doc#v=1&o=<urlencoded https origin>&d=<doc id>[&c=<comment key>]`.
 * instar.sh's apple-app-site-association names only the Instar app for `/doc`, so iOS hands the
 * tap to the app; everything is in the fragment, so instar.sh never sees it. null when the page's
 * origin is not https (the app only talks to https agents) or the id is not a document id.
 */
export function appDocLink(origin, docId, commentKey) {
  let o;
  try { o = new URL(String(origin || '')); } catch { return null; }
  if (o.protocol !== 'https:' || !o.hostname) return null;
  if (!/^[0-9a-f-]{36}$/.test(String(docId || ''))) return null;
  const parts = [`v=1`, `o=${encodeURIComponent(o.origin)}`, `d=${docId}`];
  if (typeof commentKey === 'string' && commentKey && commentKey.length <= 200) parts.push(`c=${encodeURIComponent(commentKey)}`);
  return `https://instar.sh/doc#${parts.join('&')}`;
}

/**
 * A phone or tablet browser with no linked key: offer the app first, since the QR code that links
 * a computer would have to be scanned by this same phone. Touch-first means a coarse pointer and
 * no hover; a laptop with a touch screen still has a fine pointer and keeps the computer path.
 */
export function prefersAppOpen({ inApp, coarsePointer, canHover }) {
  return !inApp && Boolean(coarsePointer) && !canHover;
}

// ── location ────────────────────────────────────────────────────────────────────────────────────

/** `#code=…&comment=…` → `{code, comment}` (either null). */
export function parseFragment(hash) {
  const h = String(hash || '').replace(/^#/, '');
  const p = new URLSearchParams(h);
  const code = p.get('code');
  const comment = p.get('comment');
  return { code: code || null, comment: comment || null };
}

/** The document id: the last path segment of `/docs/<id>`. */
export function docIdFromPath(pathname) {
  const parts = String(pathname || '').split('/').filter(Boolean);
  return parts.length ? decodeURIComponent(parts[parts.length - 1]) : '';
}

// ── words ───────────────────────────────────────────────────────────────────────────────────────

/** "Version 3 of 3" — position in the version list, which is in order. */
export function versionWords(page) {
  if (!page || !page.version) return 'No version yet';
  const list = page.versions || [];
  const i = list.findIndex((v) => v.id === page.version.id);
  return i >= 0 ? `Version ${i + 1} of ${list.length}` : `Version ${page.version.label}`;
}

/** The note under a comment's quote, for the version being read (`c` is the comment). */
export function anchorNote(state, c, page) {
  const label = c && c.onVersionLabel != null ? c.onVersionLabel : null;
  const other = !!(c && page && page.version && c.onVersion && c.onVersion !== page.version.id);
  const made = other && label !== null ? `Made on version ${label}. ` : '';
  if (state === 'edited') return `${made}The passage changed since this comment`;
  if (state === 'orphaned') return other ? `${made}This passage isn't in the version you're reading` : 'The passage this comment was on was removed';
  if (other && label !== null) return `Made on version ${label}`;
  return null;
}

/** Comments a Send would cover: mine, open, not yet sent. */
export const unsentMine = (page) => (page && page.comments ? page.comments.filter((c) => c.mine && !c.resolved && !c.sent) : []);
/** Read the saved request receipt for this exact comment snapshot. */
export function commentSendRetry(raw, keys) {
  if (raw === null) return { batch: null, unreadable: false };
  let saved;
  try { saved = JSON.parse(raw); }
  catch { return { batch: null, unreadable: true }; }
  const valid = saved && typeof saved.keys === 'string' && typeof saved.messageSent === 'boolean'
    && typeof saved.batchId === 'string' && /^\d{13}-[a-f0-9-]{36}$/.test(saved.batchId);
  return { batch: valid && saved.keys === keys ? saved : null, unreadable: !valid };
}

/** Only unsent comments count in the send bar. Sent threads remain open for discussion. */
export function commentSendStatus(page) {
  const count = unsentMine(page).length;
  const sent = count === 0 && Boolean(page?.comments?.some(comment => comment.mine && comment.sent));
  return { count, sent, words: count === 1 ? '1 new comment' : `${count} new comments` };
}
export const openCount = (page) => (page && page.comments ? page.comments.filter((c) => !c.resolved).length : 0);
export const openWords = (n) => (n === 1 ? '1 open comment' : `${n} open comments`);

/** The Send template (§3.8), exactly. */
export function sendMessage({ count, title, label, origin, id }) {
  return `I left ${count} ${count === 1 ? 'comment' : 'comments'} on "${title}" (version ${label}): ${origin}/docs/${id}`;
}

/** The document's conversation was removed (§3.7): the page says so and Send is off with that reason. */
export const primaryRemoved = (page) => Boolean(page && (!page.primary || page.primary.removed === true || page.primary.ref === null));

/**
 * Where a comment or reply was written from, in words (§3.6a: computer writes are always labelled
 * "from Mara's computer"). Null for phone writes and rows that don't record their device.
 */
export function originLabel(item, mine) {
  if (!item || item.originClient !== 'browser') return null;
  if (mine) return 'from your computer';
  return item.authorName && item.authorName !== 'You' ? `from ${item.authorName}’s computer` : 'from their computer';
}

/** Send is possible: allowed, a conversation to send into, and something unsent of mine. */
export function canSend(page) {
  return Boolean(page && page.me && page.me.canSend && !primaryRemoved(page) && page.primary.sendPath && page.primary.primaryRow && page.version && unsentMine(page).length > 0);
}

/** Plain words for a failed request. Never the raw code. */
export function errorWords(status, body, ctx = {}) {
  const code = body && typeof body.error === 'string' ? body.error : '';
  const agent = ctx.agentName || 'the agent';
  const conv = ctx.conversation ? ` in ${ctx.conversation}` : '';
  switch (code) {
    case 'document-moved': return `This document moved while sending. Send again to tell ${agent}${conv}.`;
    case 'quote-not-in-document': return 'That passage could not be found in this version. Select it again.';
    case 'comment-too-long': return 'This comment is too long to post in one piece. Split it into two.';
    case 'body-required': return 'Write something first.';
    case 'comments-changed': return 'Your comments changed while sending. Send again.';
    case 'not-allowed': return 'You can\'t do that on this document.';
    case 'unknown-comment': return 'That comment is no longer here. The page has been refreshed.';
    case 'unknown-version': return 'That version is no longer available.';
    case 'unknown-document': return 'This document isn\'t available to you.';
    case 'version-text-unavailable': return 'This version\'s text was removed or is still arriving.';
    case 'access-being-checked': return 'Your access is still being checked. Try again in a moment.';
    case 'document-changed': return 'The document changed while you were writing. Try again.';
    case 'document-not-here-yet': return 'This document hasn\'t reached this machine yet. Try again in a moment.';
    case 'signature-refused': return 'This browser\'s request was refused. Check that your computer\'s clock is right, then try again.';
    case 'doc-session-expired': return ctx.inApp ? 'This page timed out. Open the document again from the app.' : 'This page timed out. Reload it to continue.';
    case 'documents-off': return 'Documents are turned off on this agent.';
    case 'not-serving': case 'owner-unavailable': return 'Messages aren\'t being received right now. Try again shortly.';
    case 'too-many-requests': return 'Too many messages right now. Try again in a minute.';
    case 'outcome-unknown': return 'The message may or may not have reached the agent. Check the conversation before sending again.';
    default: break;
  }
  if (body && typeof body.detail === 'string' && body.detail && !/^[a-z0-9-]+$/.test(body.detail)) return body.detail;
  if (status === 0) return 'The agent couldn\'t be reached. Check your connection and try again.';
  if (status === 401) return ctx.inApp ? 'This page timed out. Open the document again from the app.' : 'This page timed out. Reload it to continue.';
  if (status === 403) return 'You can\'t do that on this document.';
  if (status === 429) return 'Too many requests right now. Try again in a minute.';
  if (status >= 500) return 'Something went wrong on the agent. Try again in a moment.';
  return 'That didn\'t work. Try again.';
}

// ── drafts ──────────────────────────────────────────────────────────────────────────────────────

/** Every comment draft's localStorage key starts with this (Forget this computer clears them all). */
export const DRAFT_PREFIX = 'instar-doc-draft:';
export const draftKey = (docId, kind, a, b) => `instar-doc-draft:${docId}:${kind}:${a}${b === undefined ? '' : `-${b}`}`;

/** A stored draft, or null for anything unreadable. Shape: {text, id, salt?}. */
export function parseDraft(raw) {
  if (typeof raw !== 'string') return null;
  try {
    const d = JSON.parse(raw);
    if (!d || typeof d.text !== 'string' || !isUuid4(d.id)) return null;
    return { text: d.text, id: d.id, ...(typeof d.salt === 'string' && /^[0-9a-f]{32}$/.test(d.salt) ? { salt: d.salt } : {}) };
  } catch { return null; }
}

// ── margin layout (computer) ────────────────────────────────────────────────────────────────────

/**
 * Threads beside their passages. `items`: `[{key, top, height}]` (anchor top, card height), any
 * order. Cards keep their order by anchor, pushed down to avoid overlapping. When any card would
 * be pushed further than `maxShift` from its passage, the margin collapses into a list.
 * → `{mode: 'margin', tops: {key: top}}` or `{mode: 'list'}`.
 */
export function marginLayout(items, { gap = 8, maxShift = 160 } = {}) {
  const sorted = [...items].sort((a, b) => a.top - b.top || String(a.key).localeCompare(String(b.key)));
  const tops = {};
  let next = -Infinity;
  for (const it of sorted) {
    const top = Math.max(it.top, next);
    if (top - it.top > maxShift) return { mode: 'list' };
    tops[it.key] = top;
    next = top + it.height + gap;
  }
  return { mode: 'margin', tops };
}

// ── compare ─────────────────────────────────────────────────────────────────────────────────────

/** Diff ops → pieces with a class (merging neighbours of the same kind). */
export function diffPieces(ops) {
  const out = [];
  for (const o of ops || []) {
    if (!o || typeof o.text !== 'string' || !o.text) continue;
    const kind = o.op === 'ins' ? 'ins' : o.op === 'del' ? 'del' : 'eq';
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += o.text; else out.push({ kind, text: o.text });
  }
  return out;
}

// ── bridge (app) ────────────────────────────────────────────────────────────────────────────────

/** The `fields` of an in-app write: the signed payload's fields minus hashes (the app adds them). */
export function bridgeFields(op, { docId, commentKey, replyId }) {
  switch (op) {
    case 'reply': return { docId, commentKey, replyId };
    case 'resolve': case 'reopen': case 'edit': return { docId, commentKey };
    default: throw new Error(`not a page bridge op: ${op}`);
  }
}

/** A message from the app (CustomEvent detail) if it has a known shape, else null. */
export function parseAppEvent(detail) {
  if (!detail || typeof detail !== 'object') return null;
  if (detail.type === 'write-result' && typeof detail.id === 'string') return { type: 'write-result', id: detail.id, status: Number(detail.status) || 0, body: detail.body && typeof detail.body === 'object' ? detail.body : null };
  if (detail.type === 'refresh') return { type: 'refresh' };
  // The app says what it can do on load (document-decisions §3.3): an older app never sends it.
  if (detail.type === 'hello') return { type: 'hello', ops: Array.isArray(detail.ops) ? detail.ops.filter((o) => typeof o === 'string').slice(0, 32) : [] };
  if (detail.type === 'focus-comment' && typeof detail.commentKey === 'string') return { type: 'focus-comment', commentKey: detail.commentKey };
  return null;
}

// ── linking this computer (§3.6a) ───────────────────────────────────────────────────────────────

export const LINK_PREFIX = 'instar-link:1:';
/** Marks a record the document page made (kept in its own IndexedDB database, 'instar-docs'). */
export const LINK_PURPOSE = 'documents';
export const LINK_POLL_MS = 2000;

/** base64url (no padding) of a string's UTF-8 bytes. */
export function b64urlText(text) {
  const u8 = new TextEncoder().encode(String(text));
  let s = '';
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * The text the QR code carries: `instar-link:1:` + base64url(JSON {k, n, m, h}).
 * k = the browser's public key (base64url raw P-256 point), n = nonce, m = machine id, h = host.
 * Throws on a missing part, so a half-made code is never shown.
 */
export function linkPayload({ browserPublicKey, nonce, machineId, host }) {
  const parts = { k: browserPublicKey, n: nonce, m: machineId, h: typeof host === 'string' ? host.toLowerCase() : host };
  for (const [k, v] of Object.entries(parts)) if (typeof v !== 'string' || !v) throw new Error(`link-payload-missing-${k}`);
  return LINK_PREFIX + b64urlText(JSON.stringify(parts));
}

/** Milliseconds since epoch from a number (ms) or an ISO string; null when unreadable. */
export function timeMsOf(v) {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  if (typeof v === 'string' && v) { const t = /^\d+$/.test(v) ? Number(v) : Date.parse(v); return Number.isFinite(t) && t > 0 ? t : null; }
  return null;
}

/**
 * When the code stops working, in this computer's clock: the server's expiry corrected by the
 * server's Date header (when there is one), so a computer clock that is off doesn't cut it short
 * or keep a dead code on screen. Falls back to 10 minutes from now.
 */
export function linkDeadline({ expiresAt, serverDate, receivedAt }) {
  const exp = timeMsOf(expiresAt);
  const srv = typeof serverDate === 'string' ? Date.parse(serverDate) : NaN;
  if (exp === null) return receivedAt + 10 * 60_000;
  return Number.isFinite(srv) ? receivedAt + (exp - srv) : exp;
}

/**
 * What to do with one status answer. `httpStatus` 0 = network error.
 * → {next: 'linked', deviceId} | {next: 'wait'} | {next: 'retry'} | {next: 'expired'}
 * 'retry' keeps polling (a busy or unreachable server is not an answer); past the deadline every
 * answer but 'linked' is 'expired'.
 */
export function linkPollDecision({ httpStatus, answer, nowMs, deadlineMs }) {
  const st = answer && typeof answer.state === 'string' ? answer.state : null;
  if (httpStatus === 200 && st === 'linked' && typeof answer.deviceId === 'string' && answer.deviceId) return { next: 'linked', deviceId: answer.deviceId, ...(answer.chatDeviceId ? { chatDeviceId: answer.chatDeviceId } : {}) };
  if (httpStatus === 200 && st === 'expired') return { next: 'expired' };
  if (httpStatus === 404 || httpStatus === 410) return { next: 'expired' }; // the nonce is unknown here (used, or the machine restarted)
  if (Number.isFinite(deadlineMs) && nowMs >= deadlineMs) return { next: 'expired' };
  if (httpStatus === 200 && st === 'waiting') return { next: 'wait', ...(answer.looked === true ? { looked: true } : {}), ...(answer.consent === 2 ? { both: true } : {}) };
  return { next: 'retry' };
}

/**
 * Keeps what a finished link gave: the computer's key first, the conversations key only behind it. Another tab that
 * linked meanwhile has a conversations key of its own, and writing here would retire it. A code replaced before the
 * first write leaves everything as it is; the next code finds the pair and finishes it.
 */
export async function settleLink({ current, keepLink, keepChat }) {
  if (!current()) return 'over';
  if (!(await keepLink())) return current() ? 'other' : 'over';
  await keepChat();
  return current() ? 'done' : 'over';
}

/**
 * May the next code carry the keys of the earlier one? Only while that code still lives or its fate cannot be told.
 * Once it is over its keys may be linked or taken back already, and the agent would refuse them for good.
 */
export function linkKeepsKeys(decision) {
  return decision.next === 'wait' || decision.next === 'retry';
}

/**
 * Should the page go on with the earlier code instead of asking for another? Yes when a phone has asked about it, or
 * when the agent cannot tell: a yes may be on its way to exactly that code, and a reload must not miss it.
 */
export function linkResumes(decision) {
  return decision.both === true || decision.next === 'retry';
}

/**
 * What the page finds in this machine's slot of its 'instar-docs' store.
 * → 'free' (nothing there), 'reuse' (an unfinished link: keep its key), 'replace' (an earlier
 * link, refused now) or 'taken' (a record the page didn't make; replaced with a fresh link).
 */
export function linkSlot(rec) {
  if (!rec) return 'free';
  if (rec.linkedFor !== LINK_PURPOSE) return 'taken';
  if (rec.status === 'linking' && rec.keyPair && rec.publicKey) return 'reuse';
  return 'replace';
}

/** The record once the phone linked it: the shape an active console record has. */
export function linkedRecord(rec, { deviceId, host }) {
  const { linkNonce, linkDeadline: _d, chat: _c, linkHost: _h, ...rest } = rec;
  return { ...rest, deviceId, host: String(host).toLowerCase(), status: 'active', linkedAt: new Date().toISOString() };
}

/**
 * One yes for documents, dashboard and chats (§3.6c). What each of this browser's two keys signs, and
 * what the key shown on both screens is made of (its first 16 hex characters, in groups of four).
 */
export const linkKeysText = ({ host, machineId, nonce, computerKeyHash, chatKeyHash }) => ['instar-link-keys-v2', host, machineId, nonce, computerKeyHash, chatKeyHash].join('\n');
export const linkCompareText = (computerKeyHash, chatKeyHash) => ['instar-link-compare-v2', computerKeyHash, chatKeyHash].join('\n');

// ── Document decisions (docs/specs/document-decisions.md §3.3) ──────────────────────────────────

const shortTime = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? new Date(t).toLocaleString([], { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }) : ''; };

/**
 * What the decision panel shows. Pure: the page draws it. Decisions are made on the owner's phone,
 * never by this page; in the app the buttons hand off to the app's own sheet.
 *   controls: 'app-buttons' (in the app, it can decide) | 'update-app' (in an older app, no hello) |
 *             'other-device' (an app that said hello and cannot decide, e.g. a Mac without Touch ID) |
 *             'phone-buttons' (a browser or the Mac app: Approve/Decline here, confirmed on the phone) |
 *             'open-in-app' (a browser that can't ask the phone: open it in the app) | 'open-latest' | 'none'
 */
export function decisionPanel(page, { inApp = false, appOps = null } = {}) {
  const d = page && page.decision;
  if (!d || (!d.ask && !d.decision)) return null;
  const owner = d.ownerName || 'the owner';
  const isOwner = Boolean(page.me && page.me.isOwner);
  const who = isOwner ? 'You' : owner;
  const dec = d.decision;
  const lines = [];
  let headline;
  let tone = 'attn';
  if (dec && dec.verdict === 'approve') {
    tone = 'ok';
    headline = `Approved by ${isOwner ? 'you' : owner}${dec.at ? ` · ${shortTime(dec.at)}` : ''} · version ${dec.versionLabel ?? '?'}`;
    if (!dec.latest && page.versions && page.versions.length) lines.push(`Version ${page.versions[page.versions.length - 1].label} is not approved (approved: version ${dec.versionLabel ?? '?'}).`);
    if (dec.proof === 'pin') lines.push('Decided on a phone paired with the dashboard PIN.');
  } else if (dec && dec.verdict === 'decline') {
    tone = dec.latest ? 'bad' : 'attn';
    headline = `Declined by ${isOwner ? 'you' : owner}${dec.at ? ` · ${shortTime(dec.at)}` : ''} · version ${dec.versionLabel ?? '?'}`;
    if (dec.note) lines.push(`Note: ${dec.note}`);
  } else {
    headline = isOwner ? `${page.agentName || 'The agent'} asks for your decision` : `Waiting for ${owner}'s decision`;
    // Advisory only (SEC-088 interim): a held answer can come from a device record any machine may
    // write, so it never hides the owner's buttons. It says so and leaves the choice with the owner.
    if (d.confirmingElsewhere) lines.push(`An unconfirmed answer is waiting for confirmation by the machine ${isOwner ? 'your' : `${owner}'s`} phone is paired with. It shows here once that machine confirms it.${isOwner ? ' You can still answer here.' : ''}`);
  }
  if (dec && dec.verdict === 'decline' && !dec.latest && d.waitingOnOwner) lines.push(`${who} declined version ${dec.versionLabel ?? '?'}. This version has changes — decide on it.`);
  if (dec) lines.push(dec.delivered ? `Sent to ${page.primary && page.primary.name ? page.primary.name : 'the conversation'}.` : 'Not sent to the conversation yet.');
  if (d.crossed) lines.push('Two answers crossed. One is shown; confirm again.');
  if (d.concurrentVersionLabel) lines.push(`Version ${d.concurrentVersionLabel} was written at the same time as this answer.`);
  if (d.concurrentEdits) lines.push('Two edits are being merged. Decide once they are.');
  if (d.writesBlockedBy) lines.push(`${d.writesBlockedBy} needs the update before a decision can be recorded.`);
  let controls = 'none';
  const latestShown = !page.version || page.version.latest;
  const canAct = isOwner && d.ask && !d.concurrentEdits && !d.writesBlockedBy;
  if (canAct) {
    if (!latestShown) controls = 'open-latest';
    else if (inApp) controls = !appOps ? 'update-app' : appOps.includes('decide') ? 'app-buttons' : 'other-device';
    else controls = page.me && page.me.canAskPhone ? 'phone-buttons' : 'open-in-app';
  }
  return { headline, question: d.ask ? d.ask.question : null, lines, tone, controls, waiting: Boolean(d.waitingOnOwner), changeAnswer: Boolean(dec && dec.latest) };
}

/** Words for what the push answered when the page asked the phone (§3.3). */
export function phoneAskWords(outcome, verdict = 'approve') {
  const what = verdict === 'decline' ? 'decline' : 'approval';
  if (outcome === 'sent') return `Confirm on your phone: your ${what} is waiting there for Face ID. This page updates when you confirm.`;
  if (outcome === 'deduped') return 'Confirm on your phone: it was sent a moment ago. Check your notifications.';
  if (outcome === 'no-phone') return 'No phone can confirm decisions yet. Pair your phone with this agent from Telegram (the Instar app, Add agent), then tap again.';
  return 'Your phone could not be reached right now. Open this document in the Instar app on your phone to decide, or tap again in a moment.';
}

/** The re-read schedule after asking the phone: 5 s doubling to 60 s, for 10 minutes. */
export function decisionPollDelays(totalMs = 10 * 60_000) {
  const out = [];
  let d = 5000; let sum = 0;
  while (sum + d <= totalMs) { out.push(d); sum += d; d = Math.min(d * 2, 60_000); }
  return out;
}

// ── Joining a computer from a team invite (docs/specs/member-browser-any-computer.md) ──────────

/** The join page's fragment `#v=1&c=<code>[&d=<docId>]`: the code and the document the member came for. */
export function parseJoinFragment(hash) {
  const q = new Map();
  for (const kv of String(hash || '').replace(/^#/, '').split('&')) {
    const i = kv.indexOf('=');
    if (i > 0 && !q.has(kv.slice(0, i))) { try { q.set(kv.slice(0, i), decodeURIComponent(kv.slice(i + 1))); } catch { return null; } }
  }
  if (q.get('v') !== '1') return null;
  const code = q.get('c') || '';
  if (!/^[A-Za-z0-9_-]{22}$/.test(code)) return null;
  const d = q.get('d') || '';
  return { code, docId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(d) ? d : null };
}

/** What a joining computer signs to confirm (server: documentJoinRoutes.joinConfirmString). */
export const joinConfirmString = ({ deviceId, host, timeMs, code }) => `instar-join-v1\nconfirm\n${deviceId}\n${String(host).toLowerCase()}\n${timeMs}\n${code}`;
/** What a computer signs to forget itself (server: documentJoinRoutes.joinForgetString). */
export const joinForgetString = ({ deviceId, host, timeMs }) => `instar-join-v1\nforget\n${deviceId}\n${String(host).toLowerCase()}\n${timeMs}`;

/** A typed code: digits only, spaces allowed (`123 456`). */
export function cleanJoinCode(text) {
  const c = String(text || '').replace(/\s+/g, '');
  return /^\d{6}$/.test(c) ? c : null;
}

/** The plain line a page shows near a joined computer's end (§3.1 step 8): only in the last 7 days. */
export function computerEndLine(endsAtIso, ownerName, nowMs = Date.now()) {
  const t = Date.parse(endsAtIso || '');
  if (!Number.isFinite(t)) return null;
  if (t - nowMs > 7 * 86_400_000) return null;
  const day = new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return `This computer can open documents until ${day}. After that, ask ${ownerName || 'the owner'} for a new link.`;
}

/** The words for a join refusal (never a raw error code). */
export function joinErrorWords(status, data, ownerName) {
  const owner = ownerName || 'the owner';
  const detail = data && typeof data.detail === 'string' ? data.detail : null;
  if (detail) return detail;
  if (data && data.error === 'wrong-code') return `That code isn't right. ${data.attemptsLeft === 1 ? 'One try left.' : `${data.attemptsLeft ?? 2} tries left.`}`;
  if (status === 403) return `This link has expired or was already used. Ask ${owner} for a new link.`;
  if (status === 503) return 'Computers can\'t open documents on this agent right now. Try again later.';
  if (status === 0) return 'The agent couldn\'t be reached. Check your connection and try again.';
  return 'Something went wrong. Try again in a moment.';
}

// ── the "Link this computer" page's words (Justin 2026-11-18: more explicit, easier to follow) ────
// The button and screen words are the iPhone app's own (apps/instar-ios ComputerLinkEntry and
// ComputerLinkSheet): Conversations → the computer icon ("Link a computer"), then the codes and Face ID. No code stands
// here before the scan: a phone says that it scanned, and then its codes appear. An app up to build 150 does not say it;
// its owner opens the code by hand (`older`).
// 30 days is the server's own cap (src/server/documentLinkRoutes.ts LINK_MAX_DAYS).
export const LINK_WORDS = Object.freeze({
  title: 'Link this computer to your phone',
  lead: 'Linking lets this computer open your documents, read them and comment, for 30 days, without signing in again.',
  limits: 'It only sees documents you can see. You can remove it from your phone at any time, under Agent → People → Linked computers.',
  stepsTitle: 'On your iPhone',
  steps: Object.freeze([
    Object.freeze({ text: 'Open Instar on your iPhone. If you see a list of agents, choose the one for this document.' }),
    Object.freeze({ text: 'Tap ', button: 'Conversations', after: ', then the computer icon at the top right.' }),
    Object.freeze({ text: 'Scan the code on this screen.' }),
    Object.freeze({ text: 'If the codes match, approve with Face ID. If you see “The keys match.”, turn it on and tap “Link documents only”.' }),
  ]),
  fallback: 'No computer icon? Tap “Agent”, then “People”, then “Link a computer”. Or open any document in the app and tap “Open on a computer”.',
  older: 'Show code for older apps',
  codeHint: 'Approve only if this code matches the one on your iPhone.',
  bothLead: 'Your iPhone shows when access ends. If the codes under the same heading match, tap “Codes match — approve with Face ID”. On older versions, turn on “The heading and key match on both screens.” and tap “Approve with Face ID”.',
  bothLimits: '“Documents only” lets it open, read and comment on your documents. “Documents, dashboard and chats” also lets it use your dashboard and your chats. You can remove it from your phone at any time, under Agent → People → Linked computers.',
  bothLabel: 'Documents, dashboard and chats',
  onlyLabel: 'Documents only',
  twoCodesHint: 'Check this code under the same heading on your iPhone.',
  qrLabel: 'Code to scan with the Instar app',
  waiting: 'Waiting for your phone…',
});

/** The same page without a document: the way into the dashboard for a computer that is not linked. */
export const COMPUTER_PATH = '/docs/_computer';
export const LINK_NOTE = 'instar_link'; // this tab's note from the dashboard (dashboard/console/linked-dashboard.js)
export const COMPUTER_WORDS = Object.freeze({
  title: 'Open the dashboard with your phone',
  lead: 'Scan this with your iPhone, then compare the codes on both screens.',
  limits: 'You can remove this computer from your phone at any time, under Agent → People → Linked computers.',
  first: 'Open Instar on your iPhone. If you see a list of agents, choose the one for this dashboard.',
  ended: 'This computer is no longer linked. Link it again with your phone.',
  removed: 'This computer was removed. Link it again to continue.',
  linked: 'Linked. Opening the dashboard…',
  pin: 'Use your PIN instead',
});

/**
 * Does this browser hold a linked key for the address that must not be replaced? It looks at the very key the
 * dashboard signs with, the newest one (linked-dashboard.js linkedComputer), so the two pages always agree. `refused`
 * is the one key whose link the agent has just called over; a key linked since then, in another tab, is held again.
 */
export function heldLink(records, host, refused) {
  const newest = (records || []).filter((r) => r && r.deviceId && r.status === 'active' && String(r.host || '').toLowerCase() === host && r.keyPair && r.keyPair.privateKey)
    .sort((a, b) => String(b.linkedAt || b.createdAt || '').localeCompare(String(a.linkedAt || a.createdAt || '')))[0];
  return Boolean(newest) && newest.deviceId !== refused;
}

/**
 * Puts `rec` into its place in the key store unless a working key stands there by now: another tab may have linked
 * this computer while this one waited for the agent. Reads and writes in the caller's one transaction, so nothing
 * comes in between. `done(false)`: the other key stays. A place that cannot be read ends the transaction unwritten.
 */
export function putUnlessHeld(store, rec, refused, done) {
  const q = store.get(rec.machineId);
  q.onsuccess = () => {
    const there = q.result;
    const free = !(there && there.deviceId && there.status === 'active' && there.deviceId !== refused && there.deviceId !== rec.deviceId);
    if (free) store.put(rec);
    done(free);
  };
}

/** Where the page goes back to: an address of this agent's own dashboard, or the dashboard itself. */
export function dashboardReturn(back, origin) {
  try {
    const u = new URL(typeof back === 'string' ? back : '', origin);
    if (u.origin === origin && (u.pathname === '/dashboard' || u.pathname.startsWith('/dashboard/'))) return u.pathname + u.search + u.hash;
  } catch { /* not an address */ }
  return '/dashboard';
}

/** One step as plain text (for a screen reader label and tests): the button words in quotes. */
export function linkStepText(step) {
  if (!step || typeof step.text !== 'string') return '';
  return step.button ? `${step.text}“${step.button}”${step.after || ''}` : step.text;
}
