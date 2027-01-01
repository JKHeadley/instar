/**
 * pool-route-get: a pool read of another machine's own GET route over the signed mesh.
 *
 * Each machine has its own API token (they are not synced), so a pool fan-out that sent the asking
 * machine's token by bearer was refused by every other machine (15 Dec 2026: every pool view blind,
 * 403 in all six machine pairs). The asking machine now sends a signed `pool-route-get` naming one
 * path; the answering machine checks the path against this exact allowlist, reads its own route with
 * its own token on 127.0.0.1 (as the other signed reads' ownRead does) and answers the redacted body.
 * No token travels.
 *
 * The allowlist is exact: read-only GET routes, each with the query SHAPES its pool callers send, required
 * keys included, and nothing more. A bare /playwright-profiles (the full listing, which can seed the
 * registry) or a bare /maturation/board (the whole board) is not a caller shape and is refused. Both
 * sides check it.
 *
 * Three outcomes, kept distinct: `allowed`; `managed-refused` (a managed route with a query no caller
 * sends: refused, and never sent by bearer instead); `unmanaged` (a route this verb does not cover: the
 * caller's old read is unchanged).
 *
 * No bearer fallback: a mesh answer is not signed, so "I cannot serve this" can be forged to make the
 * asker send its token (SEC-114). Once the signed transport is wired, managed reads go signed only.
 */

import { createHash } from 'node:crypto';
import { APP_CONVERSATION_KEY_PATTERN } from './appConversationText.js';
import { canonicalConversationRef, isReaderKey } from './ConversationReadMarkers.js';
import crypto from 'node:crypto';

type ValueRule = Pick<RegExp, 'test'>;
type Shape = { required: Record<string, ValueRule>; optional?: Record<string, ValueRule> };

interface RouteRule {
  path: RegExp;
  /** For a route with an id segment: the route whatever the id, so an invalid id is refused, not unrelated. */
  family?: RegExp;
  /** The query shapes callers send; `[{ required: {} }]` = no query at all. */
  shapes: readonly Shape[];
}

const INT = /^\d{1,9}$/;
const HOURS = /^\d{1,6}(?:\.\d{1,17})?$/; // a fraction of an hour is a caller shape too
const MS = /^-?\d{1,15}(?:\.\d{1,17})?$/; // milliseconds, as a caller's Number prints them
const NONE: readonly Shape[] = [{ required: {} }];
const TYPED = /^[^\u0000-\u001f]{0,200}$/; // a filter passed on as the user typed it, empty included
const LOCAL = /^local$/;
const LONG = /^[^\u0000-\u001f]{0,500}$/; // a claim or a search as it was typed
const UTC_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/;
const WINDOW_DAYS = /^(?:[7-9]|[1-8]\d|90)$/; // 7..90, as the board route accepts

const INSTANT = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z`;
const LIST_CURSOR = new RegExp(`^(?:${INSTANT})?[|](?:app:${APP_CONVERSATION_KEY_PATTERN}|telegram:[1-9][0-9]{0,15}|slack:-[1-9][0-9]{0,15})$`);
const MESSAGE_CURSOR = new RegExp(`^${INSTANT},[a-zA-Z0-9_.:-]{1,80}$`);

// Display queries serialize numbers with String(), including finite fractions.
function displayRange(max: number): ValueRule {
  return { test: v => Number(v) >= 1 && Number(v) <= max && String(Number(v)) === v };
}

const ROUTES: readonly RouteRule[] = [
  { path: /^\/(?:guards|self-action-governor|benchmark-divergence)$/, shapes: NONE },
  { path: /^\/jobs\/cost$/, shapes: [{ required: { sinceDays: /^(?:[1-9]|[1-8]\d|90)$/, scope: LOCAL } }] },
  { path: /^\/jobs\/triage$/, shapes: [{ required: { sinceHours: displayRange(336), limit: displayRange(500) } }] },
  { path: /^\/blocker-lifecycle\/summary$/, shapes: [{
    required: { sinceHours: displayRange(168), scope: LOCAL },
    optional: { feature: /^[a-z0-9][a-z0-9-]{0,62}$/ },
  }] },
  { path: /^\/blocker-lifecycle\/trend$/, shapes: [{ required: { windowDays: WINDOW_DAYS, scope: LOCAL } }] },
  // A local page only. No recursive scope or acknowledgement travels on the signed read.
  { path: /^\/notifications\/quiet$/, shapes: [{
    required: { limit: /^(?:[1-9]|[1-9]\d|1\d\d|200)$/ },
    optional: {
      unread: /^(?:true|false)$/,
      category: /^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/,
      topicId: /^-?[1-9]\d{0,15}$/,
      before: new RegExp(`^${INSTANT}(?:[|][a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})?$`),
    },
  }] },
  { path: /^\/jobs$/, shapes: NONE },
  // The job list a machine keeps of each other machine for a takeover: names, times, on/off and limits, less than /jobs.
  // Its signature covers every field, so a redaction inside it makes the asker refuse it; it never goes in altered.
  { path: /^\/jobs\/coverage-snapshot$/, shapes: [{ required: { nonce: /^[a-f0-9]{64}$/ } }] },
  // The usage page a machine pulls from each other one, a minute after its start and every few minutes: hours, models and counts.
  { path: /^\/usage\/rollup$/, shapes: [{ required: { after: /^\d{1,16}$/ } }] },
  { path: /^\/provenance$/, shapes: NONE },
  { path: /^\/mobile\/devices$/, shapes: NONE },
  { path: /^\/playwright-profiles$/, shapes: [{ required: { view: /^accounts$/ } }] },
  {
    path: /^\/maturation\/board$/,
    shapes: [
      { required: { part: /^measurement$/, subject: /^[a-z0-9][a-z0-9-]{0,62}$/, windowDays: WINDOW_DAYS } },
      { required: { part: /^coverage$/ } },
      { required: { scope: /^local$/, part: /^owners$/ } },
      { required: { scope: /^local$/, part: /^review$/ } },
    ],
  },
  // The open cases the failure-callout investigator claims, and one case; its writes go as `correction-write`.
  {
    path: /^\/corrections$/,
    shapes: [{ required: { limit: INT }, optional: { before: TYPED, since: TYPED, severity: TYPED, unresolved: TYPED, kind: TYPED, status: TYPED, investigable: TYPED } }],
  },
  { path: /^\/corrections\/CORR-[A-Za-z0-9._-]{1,150}$/, shapes: NONE },
  { path: /^\/corrections\/CORR-[A-Za-z0-9._-]{1,150}\/failure-episodes$/, shapes: [{ required: { limit: INT }, optional: { beforeVersion: INT } }] },
  { path: /^\/telegram\/topics$/, shapes: NONE },
  {
    path: /^\/telegram\/topics\/-?\d{1,20}\/messages$/,
    family: /^\/telegram\/topics\/[^/]+\/messages$/,
    shapes: [{ required: { limit: INT }, optional: { before: /^\d{1,16}$/, beforeMessageId: INT, includeOrigin: /^1$/ } }],
  },
  // GET /attention normalizes its filter to the canonical uppercase status (OPEN, IN_PROGRESS, ...)
  // before attentionPoolMerge builds the peer path, so the pool caller sends uppercase.
  { path: /^\/attention$/, shapes: [{ required: {}, optional: { status: /^[A-Za-z][A-Za-z_-]{0,31}$/ } }] },
  // An account sign-in on another machine: the waiting link and whether it finished. Its steps go signed
  // too (src/core/followMeAction.ts); the link must never be readable where the pasted code is refused.
  { path: /^\/subscription-pool\/pending-logins$/, shapes: NONE },
  { path: /^\/subscription-pool\/follow-me\/enroll\/[^/]{1,200}\/completion$/, shapes: NONE },
  { path: /^\/repos$/, shapes: NONE },
  // Its due post is acknowledged over the signed `disk-steward-ack`: a read without that would post it again every tick.
  { path: /^\/disk-steward$/, shapes: NONE },
  { path: /^\/spec\/constitution-checks$/, shapes: NONE },
  {
    path: /^\/subscription-relogin$/,
    shapes: [{ required: {}, optional: { state: /^[a-z][a-z_-]{0,39}$/, accountId: /^[A-Za-z0-9._@+:-]{1,200}$/, limit: INT } }],
  },
  { path: /^\/subscription-relogin\/[A-Za-z0-9._:-]{1,128}\/events$/, family: /^\/subscription-relogin\/[^/]+\/events$/, shapes: NONE },
  { path: /^\/evolution\/archive$/, shapes: [{ required: { offset: INT, limit: /^50$/ } }] },
  // Views only. A pool list whose rows are then acted on over the bearer route
  // must not be added alone: the row would show and the action still be refused.
  { path: /^\/decision-quality$/, shapes: [{ required: {}, optional: { sinceHours: HOURS } }] },
  { path: /^\/judgment-provenance$/, shapes: [{ required: { limit: INT }, optional: { sinceHours: HOURS } }] },
  { path: /^\/threadline\/pairing$/, shapes: NONE },
  // Also read by the check that keeps two machines from muzzling each other's copy of one conversation.
  // Nothing acts on another machine's row: its release is local and needs the owner's PIN.
  { path: /^\/standdown$/, shapes: NONE },
  // Longer work on the machine that holds a conversation, asked before the conversation is moved away.
  { path: /^\/autonomous\/sessions$/, shapes: NONE },
  { path: /^\/completion-claim\/audit$/, shapes: [{ required: { limit: INT, projection: /^pool$/ } }] },
  // Why a session was ended, or was kept.
  { path: /^\/sessions\/reaper$/, shapes: NONE },
  { path: /^\/sessions\/(?:reap-log|reaper\/audit)$/, shapes: [{ required: { limit: INT, includePage: /^1$/ } }] },
  // Which account a machine uses, and its record of its identity. Not /team/people: that read also feeds a
  // notice to the owner and takes over a stored hold.
  { path: /^\/subscription-pool\/internal-login$/, shapes: NONE },
  { path: /^\/agent-identity\/audit$/, shapes: [{ required: { limit: INT }, optional: { since: TYPED } }] },
  // Restart care, peer delivery health and project history.
  { path: /^\/machine-maintenance(?:\/lock-state)?$/, shapes: NONE },
  { path: /^\/threadline\/peers\/health$/, shapes: [{ required: {}, optional: { staleAfterMs: MS } }] },
  { path: /^\/threadline\/peers\/[0-9a-fA-F]{6,64}\/health$/, family: /^\/threadline\/peers\/[^/]+\/health$/, shapes: [{ required: {}, optional: { staleAfterMs: MS } }] },
  { path: /^\/a2a\/inbound-ids$/, shapes: [{ required: { id: /^[\x20-\x7e]{1,128}$/ }, optional: { sender: /^[\x20-\x7e]{1,200}$/ } }] },
  { path: /^\/projects\/roster-inventory(?:\/history)?$/, shapes: [{ required: { scope: /^local$/ } }] },
  { path: /^\/evolution\/retention$/, shapes: [{ required: { scope: /^local$/ } }] },
  // Has a message handed to a session there been typed in? Only how far it came (`part=delivery`), never its text.
  { path: /^\/messages\/[a-f0-9-]{36}$/, shapes: [{ required: { part: /^delivery$/ } }] },
  // Who said this: each machine looks in its own records only (scope=local never asks further).
  { path: /^\/attribution\/resolve$/, shapes: [{ required: { scope: LOCAL, channel: TYPED, conversation: TYPED, message: TYPED, date: TYPED } }] },
  { path: /^\/attribution\/find$/, shapes: [{ required: { scope: LOCAL, person: TYPED, claim: LONG }, optional: { date: TYPED, topicId: /^-?\d{1,20}$/, before: UTC_TIME, automatic: /^1$/,
    phrase0: TYPED, phrase1: TYPED, phrase2: TYPED, phrase3: TYPED, phrase4: TYPED } }] },
  {
    path: /^\/attribution\/trace$/,
    shapes: [{ required: { scope: LOCAL }, optional: { claim: LONG, q: LONG, channel: TYPED, conversation: TYPED, message: TYPED, date: TYPED, archives: /^1$/ } }],
  },
  // The orders a machine holds, one page at a time (at most 2,000 of them), and what it already reminded of.
  // One order (/orders/ID) and every change of one are not here: a change goes as `order-write`.
  { path: /^\/orders$/, shapes: [{ required: { scope: LOCAL, after: /^(?:ord_[0-9a-f]{20})?$/ }, optional: { ref: LONG } }] },
  { path: /^\/follow-through\/sent$/, shapes: [{ required: { scope: LOCAL } }] },
  { path: /^\/quota-pacing$/, shapes: [{ required: { scope: LOCAL } }] },
  {
    path: /^\/quota-pacing\/account-choice$/,
    shapes: [{ required: { scope: /^local-summary$/ } }, { required: { scope: LOCAL }, optional: { since: TYPED, until: TYPED, limit: TYPED, cursor: TYPED } }],
  },
  { path: /^\/subscription-pool$/, shapes: NONE },
  // The route refuses a machine that is no longer paired: it is told the verified sender (SENDER_ROUTES below).
  { path: /^\/passkeys\/pool-state$/, shapes: NONE },
  // The app's own pages: each machine's short summary, and the read marks a machine catches up on.
  { path: /^\/mobile\/(?:resources|messages|insights|proposals|inside|permissions\/slips|permissions\/features|health-issues\/choices)$/, shapes: [{ required: { scope: LOCAL } }] },
  // These reads always ask for the peer's own page. Never forward scope=pool.
  {
    path: /^\/mobile\/conversations\/search$/,
    shapes: [{
      required: {
        mode: /^(?:keyword|meaning)$/, limit: /^(?:[1-9]|[1-4]\d|50)$/,
        q: { test: (v) => v === v.trim() && /^[^\u0000-\u001f\u007f-\u009f]{1,200}$/.test(v) },
      },
      optional: {
        ref: { test: (v) => canonicalConversationRef(v) === v },
        kind: /^(?:app|telegram|slack)$/, sender: /^(?:user|agent)$/,
        media: /^(?:photo|video|voice|file)$/,
        startAt: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, before: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
        from: /^\d{4}-\d\d-\d\d$/, through: /^\d{4}-\d\d-\d\d$/,
      },
    }],
  },
  {
    path: /^\/mobile\/conversations$/,
    shapes: [{
      required: { limit: /^(?:[1-9]\d?|1\d\d|200)$/ },
      optional: { cursor: LIST_CURSOR, reader: { test: isReaderKey } },
    }],
  },
  {
    path: new RegExp(`^/mobile/chat/app/${APP_CONVERSATION_KEY_PATTERN}/messages$`),
    family: /^\/mobile\/chat\/app\/[^/]+\/messages$/,
    shapes: [{
      required: { limit: /^(?:[1-9]\d?|100)$/ },
      optional: { before: MESSAGE_CURSOR },
    }],
  },
  { path: /^\/mobile\/conversations\/read-markers$/, shapes: [{ required: { limit: INT }, optional: { cursor: /^[0-9a-f]{64}$/ } }] },
];

/** Routes that decide by the asking machine. They get the sender the mesh verified, never a name out of the request. */
const SENDER_ROUTES: ReadonlySet<string> = new Set(['/passkeys/pool-state']);

/**
 * Says to a route of this same process that a paired machine asked over the signed mesh, not somebody with the agent's
 * token. Made new at every start, never stored, sent only to this machine's own address.
 */
const PEER_READ_PROOF = crypto.randomBytes(32).toString('hex');
const PEER_READ_HEADER = 'x-instar-peer-read';
export function isSignedPeerRead(req: { headers: Record<string, unknown> }): boolean {
  const given = req.headers[PEER_READ_HEADER];
  return typeof given === 'string' && Buffer.byteLength(given) === PEER_READ_PROOF.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(PEER_READ_PROOF));
}

/** The most a pool-route-get answer may carry: the incoming body and the final encoded body, in UTF-8 bytes. */
export const POOL_ROUTE_GET_MAX_BYTES = 4 * 1024 * 1024;

export type PoolRouteGetClass = 'allowed' | 'managed-refused' | 'unmanaged';

function parseQuery(queryPart: string): Map<string, string> | null {
  const out = new Map<string, string>();
  for (const pair of queryPart.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) return null;
    const key = pair.slice(0, eq);
    if (out.has(key)) return null;
    try { out.set(key, decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '))); } catch { return null; } // @silent-fallback-ok: malformed encoding is refused
  }
  return out;
}

function fitsShape(q: Map<string, string>, shape: Shape): boolean {
  for (const [key, re] of Object.entries(shape.required)) {
    const v = q.get(key);
    if (v === undefined || !re.test(v)) return false;
  }
  for (const [key, v] of q) {
    if (Object.prototype.hasOwnProperty.call(shape.required, key)) continue;
    const re = shape.optional && Object.prototype.hasOwnProperty.call(shape.optional, key) ? shape.optional[key] : undefined;
    if (!re || !re.test(v)) return false;
  }
  return true;
}

/**
/** The daily opening counts of the old dashboard, asked of one machine: read signed or not at all, never with a token. */
export const LEGACY_DAYS_READ = '/pool?legacyDays=1';

/** Whether a path is already in the form URL normalization leaves unchanged. */
function isCanonicalPath(pathPart: string): boolean {
  return pathPart.slice(1).split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..' && !/%2e|%2f|%5c/i.test(seg));
}

/**
 * Which of the three outcomes `target` (a path with an optional query, as a pool caller builds it) has.
 * A path that is not canonical is refused; a path that matches a managed route exactly is managed; then the whole target must be plain (no
 * fragment or backslash, at most 2048 characters) and its query must fit one caller shape exactly.
 */
export function classifyPoolRouteGet(target: unknown): PoolRouteGetClass {
  if (typeof target !== 'string' || !target.startsWith('/')) return 'unmanaged';
  const q = target.indexOf('?');
  const pathPart = q === -1 ? target : target.slice(0, q);
  // A path that URL normalization would rewrite (a '.' or '..' segment, an encoded dot, slash or
  // backslash, an empty segment) could select a local handler outside this list: refused before any
  // dispatch, on both sides, and never sent by bearer instead.
  if (!isCanonicalPath(pathPart)) return 'managed-refused';
  // The daily opening counts of the old dashboard: this one question exactly. A bare /pool, the general view, is not
  // covered and stays as it was; /pool with any other query is refused.
  if (pathPart === '/pool' && q !== -1) return target === LEGACY_DAYS_READ ? 'allowed' : 'managed-refused';
  // The scheduler's cooldown check is a separate, direct read.
  if (target === '/jobs/triage') return 'unmanaged';
  const rule = ROUTES.find((r) => r.path.test(pathPart));
  // The same route with an id outside its shape (an operator-typed episode id, say) is refused, never bearer.
  if (!rule) return ROUTES.some((r) => r.family?.test(pathPart)) ? 'managed-refused' : 'unmanaged';
  if (target.length > 2048 || target.includes('#') || target.includes('\\')) return 'managed-refused';
  const query = q === -1 ? new Map<string, string>() : parseQuery(target.slice(q + 1));
  if (!query) return 'managed-refused';
  if (pathPart === '/notifications/quiet') {
    const topic = query.get('topicId');
    if (topic !== undefined && !Number.isSafeInteger(Number(topic))) return 'managed-refused';
    const before = query.get('before')?.split('|')[0];
    if (before && (!Number.isFinite(Date.parse(before)) || new Date(before).toISOString() !== before)) return 'managed-refused';
  }
  return rule.shapes.some((s) => fitsShape(query, s)) ? 'allowed' : 'managed-refused';
}

/** Whether `target` is one of the allowed reads exactly. */
export function poolRouteGetAllowed(target: unknown): boolean {
  return classifyPoolRouteGet(target) === 'allowed';
}

/** Redact every decoded string (keys too) of a parsed JSON value; numbers, booleans and null are kept. */
function cleanJson(v: unknown, clean: (s: string) => string): unknown {
  if (typeof v === 'string') return clean(v);
  if (Array.isArray(v)) return v.map((x) => cleanJson(x, clean));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[clean(k)] = cleanJson(x, clean);
    return out;
  }
  return v;
}

/**
 * Redact a route's body for a peer: a JSON body is parsed, its decoded strings (error text included)
 * cleaned, and serialized again, so a secret written with JSON escapes is still found and a short PIN
 * inside a number cannot break the JSON. A body that is not JSON is cleaned as text.
 */
export function redactPoolRouteBody(text: string, clean: (s: string) => string): string {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return clean(text); } // @silent-fallback-ok: a non-JSON body is cleaned as plain text
  return JSON.stringify(cleanJson(parsed, clean));
}

/** Read a body to text, stopping as soon as it passes `maxBytes`; null when it is too large. */
export async function readBounded(r: Response, maxBytes: number): Promise<string | null> {
  if (!r.body) return '';
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => { /* @silent-fallback-ok: the read is already refused as too large */ });
      return null;
    }
    chunks.push(next.value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString('utf8');
}

/**
 * What the answering machine returns for one pool-route-get. `same` = the body the asker named by its mark is
 * still exactly this route's answer, so it is not sent again.
 */
export type PoolRouteGetAnswer =
  | { ok: true; status: number; body: string }
  | { ok: true; status: 200; same: string }
  | { ok: false; reason: string };

/**
 * The mark of a body: the SHA-256 of exactly the redacted text that was sent for one path. It is made over
 * nothing else, so it says no more than the body itself, and a change the asker may not see never shows in it.
 */
export function poolRouteMark(body: string): string {
  return createHash('sha256').update(body, 'utf8').digest('hex');
}

/**
 * Whether an asker may keep this route's answer to compare it next time. Not a route that decides by the asking
 * machine, and not a read with a one-time value, whose answer is never asked for twice.
 */
export function poolRouteMayKeep(target: string): boolean {
  return !SENDER_ROUTES.has(target.split('?')[0]) && !/[?&]nonce=/.test(target);
}

/**
 * The answering side: reads one allowed route of THIS machine with its own token at `baseUrl`
 * (127.0.0.1), as a GET that never follows a redirect; the body is bounded while it streams in,
 * redacted on its parsed JSON, and bounded again as encoded. `have` is the mark of the body the asker
 * holds for this path: when this answer is that body, only the mark goes back. Nothing is kept here.
 */
export function createPoolRouteGetHandler(o: {
  baseUrl: string;
  token: string;
  clean: (text: string) => string;
  fetchImpl?: typeof fetch;
  maxBytes?: number;
}): (target: unknown, sender?: string, have?: unknown) => Promise<PoolRouteGetAnswer> {
  const doFetch = o.fetchImpl ?? fetch;
  const maxBytes = o.maxBytes ?? POOL_ROUTE_GET_MAX_BYTES;
  return async (target, sender, have) => {
    if (typeof target !== 'string' || !poolRouteGetAllowed(target)) return { ok: false, reason: 'path-not-allowed' };
    const headers: Record<string, string> = { Authorization: `Bearer ${o.token}` };
    if (SENDER_ROUTES.has(target)) {
      if (!sender) return { ok: false, reason: 'sender-unknown' };
      headers['X-Instar-Machine-Id'] = sender;
    }
    if (/^\/mobile\/conversations\?/.test(target) && sender) headers[PEER_READ_HEADER] = PEER_READ_PROOF;
    try {
      const r = await doFetch(`${o.baseUrl}${target}`, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(8_000) });
      const text = await readBounded(r, maxBytes);
      if (text === null) return { ok: false, reason: 'too-large' };
      const body = redactPoolRouteBody(text, o.clean);
      if (Buffer.byteLength(body, 'utf8') > maxBytes) return { ok: false, reason: 'too-large' };
      if (typeof have === 'string' && r.status === 200 && poolRouteMayKeep(target) && poolRouteMark(body) === have) {
        return { ok: true, status: 200, same: have };
      }
      return { ok: true, status: r.status, body };
    } catch {
      return { ok: false, reason: 'local-read-failed' }; // @silent-fallback-ok: reported to the asker as this machine's failure
    }
  };
}
