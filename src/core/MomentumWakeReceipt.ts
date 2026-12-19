/**
 * Project Momentum S10: the wake receipt matcher (docs/specs/project-momentum-s10-continuation.md §1, §2).
 *
 * Provenance: adapted from `src/core/ManagedCodexStopReceipt.ts` of PR 3817 (commit f1fcab80bb, branch
 * salvage/managed-codex-stop-receipt), which matched a marker in the `HookPrompt` item PR 3817's managed Codex Stop
 * hook produced. That hook is not carried (CMT-2423), so the record looked for changes: wakes arrive through the session
 * intake as ordinary user messages, so this matches user-role prompt records (Codex `response_item` user messages inside
 * the turn's `task_started` / `task_complete` envelope; Claude prompt records and `queued_command` attachments).
 *
 * The salvaged discipline is kept:
 * - only a bounded suffix that starts on a saved record boundary is read, and an incomplete last line is never read;
 * - only records bound to the expected session and turn match;
 * - a marker matches only as an exact token, never a substring;
 * - a malformed complete line, or the same delivery id twice in one turn, is not a receipt (the turn reads `unknown`).
 *
 * The result has three values: `received` (backed delivery ids landed in the turn), `none` (a complete, clean scan found
 * no backed marker) and `unknown`. `unknown` is never `none`, and it can never make a nudge go out sooner (§4).
 *
 * Signal only: this module decides nothing. The reservation ledger (MomentumDeliveryReservation) acts on its result.
 */
// RULE 3: EXEMPT — reads Codex's documented rollout JSONL envelope records and Claude Code's transcript records, the
// same records CodexDeliveryObserver and foldCleanStop consume; no screen-scraping or heuristic state detection.
import crypto from 'node:crypto';

/** One marker found in a text. `wake` and `cos` carry delivery ids; `episode` is evidence only (§1). */
export interface WakeMarker { kind: 'wake' | 'cos' | 'episode'; id: string }

const WAKE_RE = /\[momentum-wake ([0-9a-f]{8,64})\]/g;
const COS_RE = /\[chief-of-staff automated — not operator words; key ([A-Za-z0-9_.:@-]{8,300})\]/g;
const EPISODE_RE = /\[momentum-episode ([^\]\s]{1,200})\]/g;

/** Every marker in a text, in order of appearance (a global match; `wakeMarkers` in the ledger returns only the first). */
export function allWakeMarkers(text: string): WakeMarker[] {
  if (typeof text !== 'string' || !text) return [];
  const hits: Array<WakeMarker & { at: number }> = [];
  for (const [re, kind] of [[WAKE_RE, 'wake'], [COS_RE, 'cos'], [EPISODE_RE, 'episode']] as const) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) hits.push({ kind, id: m[1], at: m.index });
  }
  return hits.sort((a, b) => a.at - b.at).map(({ kind, id }) => ({ kind, id }));
}

/**
 * The exact marker tokens a text carries, joined in order of appearance (wake ids, the Chief of Staff key prefix and
 * episode keys). A long message the intake saves to a file is typed as a one-line reference; that reference carries
 * these, so a nudge over the file threshold still lands its markers in the turn (reviewer blocker 1).
 */
export function markerCarry(text: string): string {
  if (typeof text !== 'string' || !text) return '';
  const out: Array<{ at: number; s: string }> = [];
  for (const re of [WAKE_RE, COS_RE, EPISODE_RE]) { re.lastIndex = 0; for (let m = re.exec(text); m; m = re.exec(text)) out.push({ at: m.index, s: m[0] }); }
  return out.sort((a, b) => a.at - b.at).map((x) => x.s).join(' ');
}

/** The salvaged exact-token match: `marker` appears in `text` bounded by whitespace or the text's ends. */
export function hasExactToken(text: string, marker: string): boolean {
  if (!/^[A-Za-z0-9_-]+$/.test(marker)) return false;
  return new RegExp('(?:^|\\s)' + marker + '(?=\\s|$)').test(text);
}

/** A line worth parsing (C12): it carries a marker prefix or an envelope token. Every other line is skipped unparsed. */
export function lineMayMatter(line: string): boolean {
  return line.includes('[momentum-') || line.includes('[chief-of-staff automated')
    || line.includes('task_started') || line.includes('task_complete') || line.includes('turn_aborted') || line.includes('"promptId"');
}

/** The HMAC an input-box reader compares against (the same normalisation CodexComposerAdapter applies). */
export function composerHmac(text: string, key: string): string {
  return crypto.createHmac('sha256', key).update(text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\n$/, '')).digest('hex');
}

/** One marker as it landed in a turn: its record's own time (`markerAt`, §2) and the record kind. */
export interface MarkerHit { kind: 'wake' | 'cos' | 'episode'; id: string; markerAt: number; recordKind: 'new-turn' | 'queued-mid-turn' }

/** A turn's scan, as the tailer closes it. */
export interface TurnScan {
  turnId: string;
  turnSeq: number;
  turnOpenedAt: number | null;
  turnEndAt: number;
  markers: MarkerHit[];
  scan: 'complete' | 'unknown';
  unknownReason?: string;
  /** Owner-opened (§5 owner-turn hold): the opening record's text, scrubbed of nothing; matched against intake rows by the caller. */
  openingText?: string | null;
  /** A task-notification turn (§5 background hold release). */
  taskNotification?: boolean;
  /** The opening of every user prompt or queued record in the turn (at most 16), for the respawn re-queue reconcile. */
  userHeads?: string[];
}

/** The scanner's carried state: what a durable cursor saves at a record boundary. */
export interface ScanState { activeTurnId: string | null; openedAt: number | null; markers: MarkerHit[]; turnSeq: number; unknownReason: string | null; openingText?: string | null; taskNotification?: boolean; userHeads?: string[]; /** The last turn this cursor closed (the freshest-record rule compares it with a delivery's triggering turn). */ lastTurnId?: string | null }

export function emptyScanState(turnSeq = 0): ScanState {
  return { activeTurnId: null, openedAt: null, markers: [], turnSeq, unknownReason: null, openingText: null, taskNotification: false, userHeads: [] };
}

const MAX_MARKERS_PER_TURN = 16;

function pushMarkers(st: ScanState, text: string, at: number, recordKind: MarkerHit['recordKind']): void {
  if ((st.userHeads ?? []).length < 16) st.userHeads = [...(st.userHeads ?? []), text.slice(0, 200)];
  for (const m of allWakeMarkers(text)) {
    if (st.markers.length >= MAX_MARKERS_PER_TURN) { st.unknownReason = st.unknownReason ?? 'too-many-markers'; return; }
    st.markers.push({ ...m, markerAt: at, recordKind });
  }
}

function parseTime(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

/**
 * Codex: feed one complete rollout line. Returns a closed turn when this line is its `task_complete`, a `turn_aborted`
 * or a new `task_started` that closed an open turn (the latter two close it as `unknown`).
 *
 * The turn binding is the envelope (§2): `task_started` T opens, `task_complete` T closes. A legacy
 * `internal_chat_message_metadata_passthrough.turn_id` on a user message must agree with T. A marker counts only inside a
 * `response_item` `message` with `role: "user"` inside T's envelope.
 */
export function feedCodexLine(st: ScanState, line: string, parse: (s: string) => unknown = JSON.parse): TurnScan | null {
  if (!line || !lineMayMatter(line)) return null;
  let ev: { type?: unknown; timestamp?: unknown; payload?: Record<string, unknown> };
  try { ev = parse(line) as typeof ev; } catch {
    // A malformed complete line inside an open turn makes that turn's scan unknown (C03); outside a turn it carries nothing.
    if (st.activeTurnId) st.unknownReason = st.unknownReason ?? 'malformed-line';
    return null; // @silent-fallback-ok: recorded as the turn's unknown reason, never as none
  }
  const at = parseTime(ev.timestamp);
  const p = ev.payload;
  if (!p || typeof p !== 'object') return null;
  const close = (turnEndAt: number, reason: string | null): TurnScan => {
    const out: TurnScan = {
      turnId: st.activeTurnId ?? 'unknown', turnSeq: st.turnSeq + 1, turnOpenedAt: st.openedAt, turnEndAt, markers: st.markers,
      scan: reason || st.unknownReason ? 'unknown' : 'complete', ...(reason || st.unknownReason ? { unknownReason: (reason ?? st.unknownReason)! } : {}),
      openingText: st.openingText ?? null, taskNotification: st.taskNotification === true, userHeads: st.userHeads ?? [],
    };
    const next = emptyScanState(st.turnSeq + 1);
    Object.assign(st, next, { lastTurnId: out.turnId });
    return out;
  };
  if (ev.type === 'event_msg') {
    if (p.type === 'task_started') {
      const id = typeof p.turn_id === 'string' && p.turn_id ? p.turn_id : null;
      if (st.activeTurnId) {
        // A new task_started before the open turn's task_complete closes the open turn as unknown (C15).
        const closed = close(at ?? Date.now(), 'task-started-before-complete');
        st.activeTurnId = id; st.openedAt = at;
        if (!id) st.unknownReason = 'task-started-without-id';
        return closed;
      }
      // close() already cleared the previous turn; anything still here was carried from a turn that closed without a
      // task_complete (a turn_aborted), so the next turn end reads unknown and keeps those markers (R84).
      st.activeTurnId = id; st.openedAt = at; if (!id) st.unknownReason = st.unknownReason ?? 'task-started-without-id';
      return null;
    }
    if (p.type === 'task_complete') {
      const id = typeof p.turn_id === 'string' ? p.turn_id : null;
      if (!st.activeTurnId) {
        // A completion with no open envelope (the cursor started mid-turn): the turn is unknown.
        st.activeTurnId = id ?? 'unknown';
        return close(at ?? Date.now(), 'no-open-envelope');
      }
      return close(at ?? Date.now(), id !== st.activeTurnId ? 'task-complete-mismatch' : null);
    }
    if (p.type === 'turn_aborted') {
      if (!st.activeTurnId) return null;
      return close(at ?? Date.now(), 'turn-aborted');
    }
    return null;
  }
  if (ev.type === 'response_item' && p.type === 'message') {
    if (p.role !== 'user') return null; // assistant, developer and tool records never count (C10)
    const legacy = (p as Record<string, unknown>).internal_chat_message_metadata_passthrough as Record<string, unknown> | undefined;
    if (!st.activeTurnId) return null; // a user message outside any envelope binds to no turn
    if (legacy !== undefined && (!legacy || typeof legacy !== 'object' || (typeof legacy.turn_id === 'string' && legacy.turn_id !== st.activeTurnId))) {
      st.unknownReason = st.unknownReason ?? 'legacy-turn-mismatch';
      return null;
    }
    const content = Array.isArray(p.content) ? p.content : [];
    const text = content.map((c) => (c && typeof c === 'object' && (c as Record<string, unknown>).type === 'input_text' && typeof (c as Record<string, unknown>).text === 'string' ? String((c as Record<string, unknown>).text) : '')).join('');
    if (st.openingText === null || st.openingText === undefined) st.openingText = text.slice(0, 4000);
    pushMarkers(st, text, at ?? st.openedAt ?? 0, 'new-turn');
  }
  return null;
}

/** Claude record shapes this matcher reads (a subset of the transcript line). */
interface ClaudeRecord {
  type?: unknown; sessionId?: unknown; promptId?: unknown; timestamp?: unknown; isMeta?: unknown; isCompactSummary?: unknown;
  isVisibleInTranscriptOnly?: unknown; isSidechain?: unknown; origin?: unknown;
  message?: { role?: unknown; content?: unknown };
  attachment?: { type?: unknown; prompt?: unknown };
}

function excludedClaude(r: ClaudeRecord): boolean {
  if (r.isCompactSummary === true || r.isVisibleInTranscriptOnly === true || r.isSidechain === true) return true;
  if (r.origin !== undefined) {
    const kind = r.origin && typeof r.origin === 'object' ? (r.origin as Record<string, unknown>).kind : undefined;
    if (kind !== 'human') return true; // task-notification and every other non-human origin
  }
  return false;
}

function claudePromptText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return null;
  const parts: string[] = [];
  for (const b of content) {
    if (!b || typeof b !== 'object') return null;
    const blk = b as Record<string, unknown>;
    if (blk.type === 'tool_result') return null; // a tool result is never a prompt (C08)
    if (blk.type === 'text' && typeof blk.text === 'string') parts.push(blk.text);
  }
  return parts.join('');
}

/**
 * Claude: feed one complete transcript line. The turn is the prompt's `promptId`; Claude's turn end is the Stop hook,
 * so a turn closes through `closeClaudeTurn`. `expectedSessionId` is the server-derived id (§2, F10): a record with
 * another `sessionId` makes the scan unknown.
 */
export function feedClaudeLine(st: ScanState, line: string, expectedSessionId: string, parse: (s: string) => unknown = JSON.parse, opts: { historyScan?: boolean } = {}): void {
  if (!line) return;
  // A queued message carries no promptId; it is read too, so the respawn re-queue can tell a consumed owner message (R113).
  const matters = lineMayMatter(line) || line.includes('"type":"user"') || line.includes('"type": "user"') || line.includes('queued_command');
  if (!matters) return;
  let r: ClaudeRecord;
  try { r = parse(line) as ClaudeRecord; } catch {
    if (st.activeTurnId) st.unknownReason = st.unknownReason ?? 'malformed-line';
    return; // @silent-fallback-ok: recorded as the turn's unknown reason, never as none
  }
  if (!r || typeof r !== 'object') return;
  const at = parseTime(r.timestamp) ?? 0;
  const promptId = typeof r.promptId === 'string' && r.promptId ? r.promptId : null;
  if (r.type === 'user' && !excludedClaude(r) && r.isMeta !== true) {
    const role = r.message?.role;
    const text = role === 'user' ? claudePromptText(r.message?.content) : null;
    if (text !== null) {
      if (typeof r.sessionId === 'string' && r.sessionId !== expectedSessionId) { st.unknownReason = st.unknownReason ?? 'session-mismatch'; return; }
      if (!promptId) { if (allWakeMarkers(text).length) st.unknownReason = st.unknownReason ?? 'unbound-record'; return; }
      if (st.activeTurnId !== promptId) {
        // A Claude turn ends only at its Stop. A prompt with a new id while a turn is open means an earlier Stop was not
        // captured: the earlier turn's markers are kept and the scan reads unknown, so a lost Stop never reads as none.
        // On a first look (no cursor: the history before the session was seen), each new prompt simply replaces the
        // earlier one: only the turn the Stop closes is scanned.
        if (st.activeTurnId && opts.historyScan) { Object.assign(st, emptyScanState(st.turnSeq)); }
        if (st.activeTurnId) st.unknownReason = st.unknownReason ?? 'missed-stop';
        else { st.markers = []; st.openingText = text.slice(0, 4000); st.taskNotification = false; st.userHeads = []; st.openedAt = null; }
        st.activeTurnId = promptId; st.openedAt = st.openedAt ?? at;
      }
      pushMarkers(st, text, at, 'new-turn');
      return;
    }
  }
  if (r.type === 'user' && r.origin && typeof r.origin === 'object' && (r.origin as Record<string, unknown>).kind === 'task-notification') {
    if (promptId && !st.activeTurnId) { st.activeTurnId = promptId; st.openedAt = at; st.markers = []; st.openingText = null; st.taskNotification = true; }
    return;
  }
  if (r.type === 'attachment' && r.attachment && r.attachment.type === 'queued_command' && typeof r.attachment.prompt === 'string' && !excludedClaude(r)) {
    if (typeof r.sessionId === 'string' && r.sessionId !== expectedSessionId) { st.unknownReason = st.unknownReason ?? 'session-mismatch'; return; }
    if (!st.activeTurnId) { if (allWakeMarkers(r.attachment.prompt).length) st.unknownReason = st.unknownReason ?? 'unbound-record'; return; }
    // Bound to the turn open at that point; markerAt is the attachment's own time (§2, GPT r2-3).
    pushMarkers(st, r.attachment.prompt, at, 'queued-mid-turn');
  }
}

/** Claude: close the open turn at its Stop. No open turn reads unknown (a Stop with no prompt seen since the cursor). */
export function closeClaudeTurn(st: ScanState, stopAt: number): TurnScan {
  const out: TurnScan = {
    turnId: st.activeTurnId ?? 'unknown', turnSeq: st.turnSeq + 1, turnOpenedAt: st.openedAt, turnEndAt: stopAt, markers: st.markers,
    scan: !st.activeTurnId || st.unknownReason ? 'unknown' : 'complete',
    ...(!st.activeTurnId ? { unknownReason: 'no-open-turn' } : st.unknownReason ? { unknownReason: st.unknownReason } : {}),
    openingText: st.openingText ?? null, taskNotification: st.taskNotification === true, userHeads: st.userHeads ?? [],
  };
  Object.assign(st, emptyScanState(st.turnSeq + 1), { lastTurnId: out.turnId });
  return out;
}

/** The capturing machine's own delivery row for an id (§1): its reservation, its delivering time and its source. */
export interface DeliveryRowView { reservationId: string; deliveringAt: number; source: 'momentum' | 'stopgap' | 'cos' | 'dispatch' }

export interface ReceiptResult {
  result: 'received' | 'none' | 'unknown';
  /** Backed delivery ids, one per reservation (aliases resolve to the reservation's own id). */
  deliveries: Array<{ id: string; source: DeliveryRowView['source']; markerAt: number; kind: 'new-turn' | 'queued-mid-turn' }>;
  episodeKeys: string[];
  /** Delivery-id markers with no delivery row, or earlier than it: evidence only. */
  unbacked: string[];
  /** One turn resolved to two or more distinct reservations. */
  doubleNudge: boolean;
  unknownReason?: string;
}

const RECEIPT_CAP = 8;

/**
 * Resolve a closed turn's markers against the capturing machine's delivery rows (§1 "a marker counts only after its own
 * delivery row"). `rowFor` returns the row for a delivery id or alias, or null. `capturedAfterFence` replaces the time
 * test for a delivery adopted after a takeover (§4.1).
 */
export function resolveReceipt(scan: TurnScan, rowFor: (id: string) => (DeliveryRowView & { adopted?: boolean; fencedAt?: number }) | null): ReceiptResult {
  const out: ReceiptResult = { result: 'none', deliveries: [], episodeKeys: [], unbacked: [], doubleNudge: false };
  const seenIds = new Set<string>();
  const byReservation = new Map<string, ReceiptResult['deliveries'][number]>();
  let unknown = scan.scan === 'unknown' ? (scan.unknownReason ?? 'scan-unknown') : null;
  for (const m of scan.markers) {
    if (m.kind === 'episode') { if (!out.episodeKeys.includes(m.id)) out.episodeKeys.push(m.id); continue; }
    if (seenIds.has(m.id)) { unknown = unknown ?? 'duplicate-delivery-id'; continue; } // the same id twice in one turn (C03)
    seenIds.add(m.id);
    const row = rowFor(m.id);
    const backed = !!row && (row.adopted && typeof row.fencedAt === 'number' ? m.markerAt >= row.fencedAt : m.markerAt >= row.deliveringAt);
    if (!row || !backed) { out.unbacked.push(m.id); continue; }
    if (!byReservation.has(row.reservationId)) byReservation.set(row.reservationId, { id: row.reservationId, source: row.source, markerAt: m.markerAt, kind: m.recordKind });
  }
  out.deliveries = [...byReservation.values()];
  if (out.deliveries.length > RECEIPT_CAP || out.episodeKeys.length > RECEIPT_CAP) {
    unknown = unknown ?? 'too-many-markers';
    out.deliveries = out.deliveries.slice(0, RECEIPT_CAP); out.episodeKeys = out.episodeKeys.slice(0, RECEIPT_CAP);
  }
  out.doubleNudge = out.deliveries.length >= 2;
  if (unknown) { out.result = 'unknown'; out.unknownReason = unknown; }
  else out.result = out.deliveries.length > 0 ? 'received' : 'none';
  return out;
}

/** §5, F7: an S10 stop episode's key, from the binding and the triggering turn id (never the idle-start minute). */
export function s10EpisodeKey(bindingKey: string, triggeringTurnId: string): string {
  return crypto.createHash('sha256').update(`${bindingKey}\u0000${triggeringTurnId}`).digest('hex').slice(0, 32);
}

/** §6: a stopgap direct wake's delivery id, from its episode and its own logged sequence number. */
export function stopgapDeliveryId(episodeKey: string, seq: number): string {
  return crypto.createHash('sha256').update(`stopgap\u0000${episodeKey}\u0000${seq}`).digest('hex').slice(0, 32);
}
