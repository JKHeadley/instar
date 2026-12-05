/**
 * Wiring for the shadow fold runner (context-budget-layered-summaries §16
 * Phase 2; slice P2-4b): builds the runner's dependencies from the server's
 * live objects, and triggers it on a topic session's turn end (the `Stop` hook
 * event). There is deliberately no timer sweep: a clean stop is a turn end, and
 * a sweep would count idle minutes as stops (skewing the 1-in-3 sample and
 * logging a skip row per idle session per minute).
 *
 * Bounded by construction:
 *  - one shadow fold at a time on this machine (a second turn end while one
 *    runs is ignored, never queued), and one per topic;
 *  - the handoff turn's own `Stop` event is routed to the waiting runner, never
 *    re-triggers a fold (the topic is in flight);
 *  - the switch is read on every trigger (`contextBudget.fold.shadow`,
 *    dev-gated), so turning it off stops new folds at the next turn end.
 *
 * Every dependency is a narrow structural interface so the wiring is testable
 * without the server; server.ts passes the real objects.
 */
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { CLAUDE_CODE_FRAMEWORK } from '../core/frameworkFacts.js';
import { runShadowFoldOnStop, type LiveTopicSession, type ShadowRunnerDeps } from './foldShadowRunner.js';
import { foldedSpansFromArchive } from './foldWiringHelpers.js';
import { openBackgroundTasks } from './foldCleanStop.js';
import { estimateFoldBenefit, type BenefitEstimate } from './foldBenefit.js';
import type { AnswererDeps } from './foldShadowAnswerer.js';
import type { ShadowFoldRow } from './foldShadowLog.js';

/** The transcript tail the runner reads for the clean stop and the lock window (bounded). */
export const RUNNER_TRANSCRIPT_TAIL_BYTES = 4 * 1024 * 1024;
/** Re-reads after a Stop that found no finished reply: the transcript write can trail the hook by a moment. */
export const TRANSCRIPT_LAG_RETRY_MS: readonly number[] = [250, 750, 2_000, 5_000, 10_000];
/** A found reply is accepted only after a second read this much later returns the same text. */
export const STABLE_REPLY_CONFIRM_MS = 250;
/** After the lag schedule, the wait keeps polling at this interval until its bound. */
export const TRANSCRIPT_POLL_CAP_MS = 10_000;

export interface RunnerSessionLike { id: string; tmuxSession: string; telegramTopicId?: number; claudeSessionId?: string; framework?: string; model?: string }

export interface ShadowRunnerBootDeps {
  stateDir: string;
  enabled(): boolean;
  /** Running sessions on this machine. */
  sessions(): RunnerSessionLike[];
  /** The session's Claude Code transcript path, or null. */
  transcriptPath(s: RunnerSessionLike): string | null;
  /** The `Stop` hook events: subscribe; the payload carries instar_session_id and last_assistant_message. */
  onStop(cb: (payload: { instar_session_id?: string; session_id?: string; last_assistant_message?: string }) => void): () => void;
  /** Everything the runner needs that is not session- or trigger-specific. */
  base: Omit<ShadowRunnerDeps, 'enabled' | 'session' | 'transcript' | 'estimate' | 'answerer' | 'foldedSpans' | 'stateDir' | 'now'> & {
    sessionOps: {
      exists(tmux: string): boolean;
      workState(tmux: string): Promise<'working' | 'idle' | 'indeterminate'>;
      hasLiveToolShell(tmux: string): boolean;
      hasActiveSubagents(claudeSessionId: string): boolean;
      pendingInjection(tmux: string): boolean;
      inject(tmux: string, text: string): boolean;
    };
    archive: Parameters<typeof foldedSpansFromArchive>[0];
    /** Live context size, its lag, and the trailing turn rate, from the token ledger; null when there is no ledger. */
    ledger: { liveContextTokens(claudeSessionId: string): number | null; lagging(claudeSessionId: string): boolean; turnsLastHour(claudeSessionId: string): number | null } | null;
    /** Estimated packet size in tokens (the standing packet's full size is the floor of a fold packet). */
    packetTokens(topicKey: string): number;
    answerer: AnswererDeps;
  };
  now?(): number;
  onRow?(row: Omit<ShadowFoldRow, 't'>): void;
  /** A step that threw, or a fold record that could not be closed: reported (DegradationReporter in server.ts). */
  onDegraded?(e: { topicKey: string; foldId: string | null; reason: string }): void;
}

export interface ShadowRunnerHandle { stop(): void; yieldToPrompt(instarSessionId: string, claudeSessionId: string, proof: string): void; status(): { runs: number; inFlight: string | null; lastAt: number | null } }

/** Read the newest `max` bytes of a transcript (whole lines only). */
async function readTail(file: string, max: number): Promise<string | null> {
  try {
    const st = await fs.promises.stat(file);
    const fh = await fs.promises.open(file, 'r');
    try {
      const len = Math.min(st.size, max);
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, st.size - len);
      const text = buf.toString('utf-8');
      return st.size > max ? text.slice(text.indexOf('\n') + 1) : text;
    } finally { await fh.close(); }
  } catch {
    return null; // @silent-fallback-ok — an unreadable transcript is `unknown` to the clean stop (not clean)
  }
}

/** Claude Code wraps long terminal pastes in a single, paired envelope. */
function unwrapHandoffPaste(text: string): string {
  const paste = /^<pasted_content id="([A-Za-z0-9_-]+)">\r?\n([\s\S]*)\r?\n<\/pasted_content id="\1">(?![\s\S])/.exec(text.trim());
  return paste?.[2] ?? text;
}

/**
 * The request id named in a handoff request's FIRST line (see buildHandoffRequest), or null. Only the
 * generated header counts: an id quoted anywhere else (a message-index excerpt, an operator prompt) is
 * never read.
 */
export function handoffRequestId(userText: string): string | null {
  const first = unwrapHandoffPaste(userText).trimStart().split('\n', 1)[0] ?? '';
  const m = /^\[internal: context-budget handoff request, fold [^,;\s]+, request ([^,;\s]+);/.exec(first);
  return m ? m[1] : null;
}

/**
 * The reply to one injected request, read from the transcript (never from the Stop hook's
 * `last_assistant_message`, which the native reporter cuts to a redacted 200-character tail and the
 * command reporter does not send; 2026-11-21).
 *
 * With a marker (the request's own id):
 * - The request is the FIRST user entry whose first line is the generated header naming exactly that
 *   id. When `requestUuid` is given (the entry matched on an earlier read), only that same entry counts:
 *   if it is no longer in the tail, nothing does (continuity lost), even if a pasted copy of its header is.
 * - The turn continues across user entries made only of tool results; any other user entry (text, an
 *   image, anything else) ends it, and a closed turn never reopens.
 * - The reply is the text of the newest assistant message in the turn (records of one message, sharing a
 *   message id, are joined), accepted only when that message ended the turn (`stop_reason` end_turn or
 *   stop_sequence) AND Claude Code has since written a Stop-hook summary for it (a `system` record
 *   with `hookEvent: Stop`, written after the whole message is committed), with no blocking Stop-hook
 *   error among those results (a block means the turn continues).
 * Without a marker: the newest assistant text in the tail (no completion check).
 */
export function findHandoffReply(jsonl: string, marker: string | null, requestUuid?: string | null, expectedRequest?: string, expectedParent?: string): { text: string; requestUuid: string | null; endEntryId?: string } {
  type Rec = { type?: string; subtype?: string; isSidechain?: boolean; uuid?: string; parentUuid?: string | null; attachment?: { type?: string; hookEvent?: string }; message?: { id?: string; stop_reason?: string | null; content?: unknown } };
  // uuid -> what the record is, so a Stop-hook result can be followed back (through earlier result
  // records, which chain by parentUuid) to the assistant message it belongs to.
  const byUuid = new Map<string, { kind: 'assistant' | 'attachment' | 'other'; messageId?: string; parent?: string | null }>();
  const ownerMessage = (start: string | null | undefined): string | undefined => {
    let cur = start; let hops = 0;
    while (cur && hops++ < 64) {
      const r = byUuid.get(cur);
      if (!r) return undefined;
      if (r.kind === 'assistant') return r.messageId;
      if (r.kind !== 'attachment') return undefined;
      cur = r.parent;
    }
    return undefined;
  };
  const requestBranch = new Set<string>();
  let tornTail = false;
  let state: 'before' | 'in-turn' | 'closed' = marker === null ? 'in-turn' : 'before';
  let matched: string | null = null;
  let lastId: string | undefined; let lastStop: string | null | undefined; let lastText = ''; let newest = '';
  let stopComplete = false; let stopBlocked = false;
  const lines = jsonl.split('\n');
  if (expectedRequest !== undefined) lines.pop(); // A committed record ends in a newline.
  for (const raw of lines) {
    if (!raw.trim()) continue;
    let rec: Rec;
    try { rec = JSON.parse(raw) as Rec; tornTail = false; } catch { tornTail = true; continue; } // @silent-fallback-ok — a torn line; a torn LAST line keeps the read pending
    if (rec.isSidechain === true || isUnlinkedMetadata(rec)) continue;
    if (expectedRequest !== undefined && state === 'before' && rec.type !== 'user') {
      return { text: '', requestUuid: null };
    }
    if (rec.uuid) byUuid.set(rec.uuid, { kind: rec.type === 'assistant' ? 'assistant' : rec.type === 'attachment' ? 'attachment' : 'other', messageId: rec.message?.id, parent: rec.parentUuid ?? null });
    if (rec.uuid && rec.parentUuid && requestBranch.has(rec.parentUuid)) requestBranch.add(rec.uuid);
    const content = rec.message?.content;
    if (rec.type === 'user') {
      const toolResultsOnly = Array.isArray(content) && content.length > 0
        && (content as Array<Record<string, unknown>>).every((b) => b?.type === 'tool_result');
      if (toolResultsOnly && state !== 'before') continue; // same turn
      if (marker === null) continue;
      if (state === 'before') {
        const userText = typeof content === 'string' ? content
          : Array.isArray(content) ? (content as Array<Record<string, unknown>>).filter((b) => b?.type === 'text').map((b) => (typeof b.text === 'string' ? b.text : '')).join('\n') : '';
        const isRequest = rec.uuid && handoffRequestId(userText) === marker && (!requestUuid || rec.uuid === requestUuid);
        if (expectedRequest !== undefined && (!isRequest || (userText !== expectedRequest && unwrapHandoffPaste(userText) !== expectedRequest) || (expectedParent !== undefined && rec.parentUuid !== expectedParent))) {
          return { text: '', requestUuid: null };
        }
        if (isRequest && rec.uuid) { state = 'in-turn'; matched = rec.uuid; requestBranch.add(rec.uuid); }
        continue;
      }
      if (state === 'in-turn') state = 'closed';
      continue;
    }
    // After the turn closes, the selected message is frozen, but Stop results linked to it still count.
    if (rec.type === 'system' && rec.subtype === 'stop_hook_summary') {
      if (lastId !== undefined && ownerMessage(rec.parentUuid) === lastId) {
        if (expectedRequest !== undefined) {
          if (state === 'in-turn' && rec.uuid && lastStop === 'end_turn' && !stopBlocked && lastText) {
            return { text: lastText, requestUuid: matched, endEntryId: rec.uuid };
          }
        } else {
          stopComplete = true;
        }
      }
      continue;
    }
    if (state === 'closed' && !(rec.type === 'attachment' && rec.attachment?.hookEvent === 'Stop')) continue;
    if (state === 'before') continue;
    if (rec.type === 'attachment' && rec.attachment?.hookEvent === 'Stop') {
      // Count only the two documented result types, and only when the result belongs to the current
      // message (its parent chain leads to one of that message's records).
      const kind = rec.attachment.type;
      if ((kind === 'hook_success' || kind === 'hook_blocking_error') && lastId !== undefined && ownerMessage(rec.parentUuid) === lastId) {
        if (kind === 'hook_blocking_error') stopBlocked = true;
      }
      continue;
    }
    if (rec.type !== 'assistant' || !Array.isArray(content)) continue;
    if (marker !== null && (!rec.uuid || !requestBranch.has(rec.uuid))) continue;
    const id = rec.message?.id;
    if (id === undefined || id !== lastId) { lastId = id; lastText = ''; stopComplete = false; stopBlocked = false; }
    lastStop = rec.message?.stop_reason;
    const parts = (content as Array<Record<string, unknown>>)
      .filter((b) => b?.type === 'text' && typeof b.text === 'string' && (b.text as string).trim())
      .map((b) => b.text as string);
    if (parts.length) { lastText = lastText ? `${lastText}\n\n${parts.join('\n\n')}` : parts.join('\n\n'); newest = lastText; }
  }
  if (marker === null) return { text: newest, requestUuid: null };
  const finished = !tornTail && (lastStop === 'end_turn' || lastStop === 'stop_sequence') && stopComplete && !stopBlocked;
  return { text: finished ? lastText : '', requestUuid: matched };
}

/** The reply text only (see findHandoffReply). */
export function lastAssistantText(jsonl: string, marker: string | null = null, requestUuid?: string | null): string {
  return findHandoffReply(jsonl, marker, requestUuid).text;
}

/**
 * Read a transcript from `offset` to its end (whole lines only), or null when the file cannot be read,
 * or when more than `max` bytes were written since `offset` (coverage of the request's turn is lost).
 */
async function readFrom(file: string, offset: number, max: number, end?: number): Promise<string | null> {
  try {
    const st = await fs.promises.stat(file);
    const size = end ?? st.size;
    if (size > st.size || size < offset || size - offset > max) return null;
    const fh = await fs.promises.open(file, 'r');
    try {
      const len = size - offset;
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, offset);
      return buf.toString('utf-8');
    } finally { await fh.close(); }
  } catch {
    return null; // @silent-fallback-ok — unreadable: the wait continues to its bound, then the runner declines
  }
}

function lastEntryId(jsonl: string): string | null {
  const lines = jsonl.trimEnd().split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    try { const r = JSON.parse(lines[i]) as { uuid?: unknown; isSidechain?: boolean }; if (!r?.isSidechain && typeof r?.uuid === 'string') return r.uuid; } catch { /* @silent-fallback-ok — a torn line */ }
  }
  return null;
}

const UNLINKED_TRANSCRIPT_METADATA = new Set([
  'ai-title', 'api-request', 'api-request-blob', 'api-request-shape', 'atis-latch',
  'cost-state', 'data-flow-records', 'file-history-delta', 'file-history-snapshot',
  'last-prompt', 'mode', 'permission-mode', 'session-owner', 'tools-used',
]);

function isUnlinkedMetadata(row: { type?: string; uuid?: string; parentUuid?: string | null }): boolean {
  return !row.uuid && !row.parentUuid && UNLINKED_TRANSCRIPT_METADATA.has(row.type ?? '');
}

/** The Stop hook can arrive before Claude Code commits the rest of the turn. */
const TURN_BOUNDARY_RETRY_MS = 25;
const TURN_BOUNDARY_WAIT_MS = 1_000;

function completedTurnParent(jsonl: string, anchor: string): string | null {
  if (!jsonl.endsWith('\n')) return null;
  let parent: string | null = null;
  let complete = false;
  for (const line of jsonl.trimEnd().split('\n')) {
    if (!line.trim()) continue;
    let row: { uuid?: string; parentUuid?: string; type?: string; subtype?: string; isSidechain?: boolean; attachment?: { hookEvent?: string; type?: string }; message?: { stop_reason?: string } };
    try { row = JSON.parse(line); } catch { if (!parent) continue; return null; } // @silent-fallback-ok — incomplete or clipped transcript
    if (!row || row.isSidechain) continue;
    const duration = row.type === 'system' && row.subtype === 'turn_duration';
    if (!parent) {
      if (row.uuid === anchor) { parent = anchor; complete = duration; }
      continue;
    }
    if (isUnlinkedMetadata(row)) continue;
    if (complete || !row.uuid || row.parentUuid !== parent) throw new Error('reply-boundary-unknown: transcript advanced before arming');
    const closing = duration
      || (row.type === 'system' && row.subtype === 'stop_hook_summary')
      || (row.type === 'attachment' && row.attachment?.hookEvent === 'Stop')
      || (row.type === 'attachment' && row.attachment?.type === 'deferred_tools_record')
      || (row.type === 'assistant' && row.message?.stop_reason === 'end_turn');
    if (!closing) throw new Error('reply-boundary-unknown: transcript advanced before arming');
    parent = row.uuid;
    complete = duration;
  }
  return complete ? parent : null;
}

export function startShadowFoldRunner(d: ShadowRunnerBootDeps): ShadowRunnerHandle {
  const now = d.now ?? Date.now;
  let inFlight: string | null = null;
  let stopped = false;
  let active: { session: LiveTopicSession; foreground: AbortController; proof: string } | null = null;
  let runs = 0;
  let lastAt: number | null = null;
  /**
   * One record per wait, so the request marker, the timer and completion live together. `marker` is the
   * fold id the injected request carries; the reply is the assistant text after the session's copy of it.
   */
  interface Wait { resolve: (text: string | null) => void; marker: string | null; expectedRequest?: string; expectedParent?: string; endEntryId?: string; requestUuid: string | null; offset: number | null; claimed: boolean; recheck: boolean; freshStop: boolean; done: boolean }
  const waiters = new Map<string, Wait>();

  const live = (s: RunnerSessionLike): LiveTopicSession | null => {
    if (typeof s.telegramTopicId !== 'number' || s.telegramTopicId <= 0) return null;
    return { topicKey: String(s.telegramTopicId), tmuxSession: s.tmuxSession, instarSessionId: s.id, claudeSessionId: s.claudeSessionId ?? null, framework: s.framework ?? CLAUDE_CODE_FRAMEWORK, ...(s.model ? { model: s.model } : {}) };
  };

  const deps = (raw: RunnerSessionLike): ShadowRunnerDeps => {
    const b = d.base;
    const estimate = (s: LiveTopicSession): BenefitEstimate => {
      if (!b.ledger || !s.claudeSessionId) return { status: 'unknown', reason: 'no token ledger for this session' };
      if (b.ledger.lagging(s.claudeSessionId)) return { status: 'unknown', reason: 'the live context size is behind the ledger poller' };
      return estimateFoldBenefit({
        liveContextTokens: b.ledger.liveContextTokens(s.claudeSessionId), packetTokens: b.packetTokens(s.topicKey),
        cache: 'accounted', warm: true, // a turn just ended: the prompt cache is warm (§7.2 "written while the cache is warm")
        costs: { handoffOutputTokens: 4_000, sendBacks: 0, fixedTokens: 60_000 },
        trailingTurnsPerHour: b.ledger.turnsLastHour(s.claudeSessionId), openThreads: 0,
      });
    };
    const startWait = (s: LiveTopicSession, boundMs: number, onTick: () => void, marker: string | null = null): { wait: Wait; reply: Promise<string | null> } => {
      let wait!: Wait;
      const reply = new Promise<string | null>((resolve) => {
        const tick = setInterval(onTick, 30_000);
        wait = {
          claimed: false, recheck: false, freshStop: false, done: false, marker, requestUuid: null, offset: null,
          resolve: (text) => {
            if (wait.done) return;
            wait.done = true;
            clearTimeout(timer); clearInterval(tick);
            if (waiters.get(s.instarSessionId) === wait) waiters.delete(s.instarSessionId); // only the owner cleans up
            resolve(text);
          },
        };
        const timer = setTimeout(() => wait.resolve(null), boundMs);
        waiters.set(s.instarSessionId, wait);
      });
      return { wait, reply };
    };
    return {
      ...b, stateDir: d.stateDir, enabled: d.enabled, now,
      estimate,
      foldedSpans: (topicKey, finished) => foldedSpansFromArchive(b.archive, topicKey, finished, b.messages(topicKey, 500).map((m) => m.messageId)),
      answerer: b.answerer,
      session: {
        exists: (s) => b.sessionOps.exists(s.tmuxSession),
        paneIdle: async (s) => { const w = await b.sessionOps.workState(s.tmuxSession); return w === 'idle' ? true : w === 'working' ? false : 'unknown'; },
        liveToolShell: (s) => { try { return b.sessionOps.hasLiveToolShell(s.tmuxSession); } catch { return 'unknown'; } }, // @silent-fallback-ok — an unreadable process tree is unknown (not clean)
        liveHelpers: (s) => (s.claudeSessionId ? b.sessionOps.hasActiveSubagents(s.claudeSessionId) : 'unknown'),
        pendingInjection: (s) => b.sessionOps.pendingInjection(s.tmuxSession),
        inject: async (s, text) => b.sessionOps.inject(s.tmuxSession, text),
        awaitTurnEnd: (s, boundMs, onTick) => startWait(s, boundMs, onTick).reply,
        armTurnWait: async (s, boundMs, onTick, request, expectedParent) => {
          const marker = handoffRequestId(request);
          if (!marker) throw new Error('reply-boundary-unknown: no request marker');
          // Record the transcript's length BEFORE the caller injects: only records written after it can be
          // the request or its reply, so nothing that scrolled out or was pasted earlier can stand in.
          const file = d.transcriptPath(raw);
          if (!file) throw new Error('reply-boundary-unknown: no transcript path');
          let offset = (await fs.promises.stat(file)).size;
          let parent = expectedParent;
          if (expectedParent !== undefined) {
            const deadline = Date.now() + TURN_BOUNDARY_WAIT_MS;
            let inspected = -1;
            do {
              if (offset !== inspected) {
                inspected = offset;
                const baseline = await readFrom(file, Math.max(0, offset - RUNNER_TRANSCRIPT_TAIL_BYTES), RUNNER_TRANSCRIPT_TAIL_BYTES, offset);
                const candidate = baseline && completedTurnParent(baseline, expectedParent);
                if (candidate) { parent = candidate; break; }
              }
              if (Date.now() >= deadline || stopped || active?.foreground.signal.aborted) {
                throw new Error('reply-boundary-unknown: no committed turn duration');
              }
              await new Promise((resolve) => setTimeout(resolve, TURN_BOUNDARY_RETRY_MS));
              offset = (await fs.promises.stat(file)).size;
            } while (true);
          }
          if (stopped || active?.foreground.signal.aborted) throw new Error('reply-boundary-unknown: runner stopped');
          const w = startWait(s, boundMs, onTick, marker);
          w.wait.expectedRequest = request;
          w.wait.expectedParent = parent;
          w.wait.offset = offset;
          return { reply: w.reply, parentEntryId: parent, cancel: () => w.wait.resolve(null), endEntryId: () => w.wait.endEntryId ?? null };
        },
      },
      transcript: {
        read: async () => { const p = d.transcriptPath(raw); return p ? readTail(p, RUNNER_TRANSCRIPT_TAIL_BYTES) : null; },
        lastEntryId,
        openBackgroundTasks: (jsonl, bashShellAbsentAt) => openBackgroundTasks(jsonl, { bashShellAbsentAt }),
      },
      ...(d.onRow ? { log: d.onRow } : {}),
      ...(d.onDegraded ? { onDegraded: d.onDegraded } : {}),
    };
  };

  const trigger = (raw: RunnerSessionLike) => {
    if (stopped || inFlight !== null || !d.enabled()) return; // one shadow fold per machine at a time; never queued
    const s = live(raw);
    if (!s || s.framework !== CLAUDE_CODE_FRAMEWORK) return;
    inFlight = s.topicKey;
    runs++;
    lastAt = now();
    const foreground = new AbortController();
    const proof = randomBytes(24).toString('hex');
    active = { session: s, foreground, proof };
    void runShadowFoldOnStop(deps(raw), s, { signal: foreground.signal, proof })
      // The runner closes its own fold on a thrown step; a throw that escapes it (before begin) is reported, never silent.
      .catch((e) => { // @silent-fallback-ok — reported through onDegraded (DegradationReporter in server.ts)
        d.onDegraded?.({ topicKey: s.topicKey, foldId: null, reason: `runner-threw: ${e instanceof Error ? e.name : 'error'}` }); return null; })
      .finally(() => { inFlight = null; active = null; });
  };

  const unsubscribe = d.onStop((p) => {
    const iid = p.instar_session_id;
    if (!iid) return;
    // A runner waiting on this session's handoff turn takes the reply; it never re-triggers.
    const w = waiters.get(iid);
    if (w) {
      // One read at a time per wait; a Stop that arrives during a read asks for one re-read after it.
      if (w.claimed) { w.recheck = true; w.freshStop = true; return; }
      w.claimed = true;
      const session = d.sessions().find((x) => x.id === iid);
      const file = session ? d.transcriptPath(session) : null;
      const readReply = (): Promise<string> => (!file ? Promise.resolve(null)
        : w.offset !== null ? readFrom(file, w.offset, RUNNER_TRANSCRIPT_TAIL_BYTES) : readTail(file, RUNNER_TRANSCRIPT_TAIL_BYTES))
        .then((tail) => {
          if (!tail) return '';
          // Continuity: once the request entry is matched, later reads accept only that same entry.
          const found = findHandoffReply(tail, w.marker, w.requestUuid, w.expectedRequest, w.expectedParent);
          if (found.requestUuid && !w.requestUuid) w.requestUuid = found.requestUuid;
          w.endEntryId = found.endEntryId;
          return found.text;
        });
      let retries = 0;
      let candidate = '';
      const attempt = (): void => {
        w.recheck = false;
        if (w.freshStop) { w.freshStop = false; retries = 0; } // each newly observed Stop gets a fresh retry window
        void readReply().then((text) => {
          if (w.done) return;
          // Accept a reply only when two reads a moment apart agree: a message written as several
          // records (or a record still being written) is never taken half-done.
          if (w.recheck) return attempt(); // a Stop arrived during this read: confirm against a fresh snapshot
          if (text && (w.endEntryId || text === candidate)) return w.resolve(text);
          if (text) { candidate = text; setTimeout(() => { if (!w.done) attempt(); }, STABLE_REPLY_CONFIRM_MS); return; }
          candidate = '';
          // Not answered yet (a late Stop from an earlier turn, a turn still running, or a transcript
          // that has not caught up with the Stop): re-read once if another Stop came in meanwhile;
          // otherwise re-read a few times on a short schedule (the transcript can lag the hook), then
          // release and keep waiting for the next Stop or the bound.
          if (w.recheck) return attempt();
          // After the schedule, keep polling at a capped interval until the wait's own bound resolves it.
          const delay = TRANSCRIPT_LAG_RETRY_MS[retries++] ?? TRANSCRIPT_POLL_CAP_MS;
          setTimeout(() => { if (!w.done) attempt(); }, delay);
        }).catch(() => { w.claimed = false; }); // @silent-fallback-ok — readTail returns null on error; keep waiting until the bound
      };
      attempt();
      return;
    }
    const raw = d.sessions().find((x) => x.id === iid);
    if (raw) trigger(raw);
  });

  return {
    stop: () => { stopped = true; unsubscribe(); for (const w of [...waiters.values()]) w.resolve(null); },
    yieldToPrompt: (instarSessionId, claudeSessionId, proof) => {
      if (active?.session.instarSessionId !== instarSessionId || active.session.claudeSessionId !== claudeSessionId) return;
      if (active.proof !== proof) return;
      active.foreground.abort(); // release the live carriers synchronously, before the prompt hook exits
      waiters.get(instarSessionId)?.resolve(null);
    },
    status: () => ({ runs, inFlight, lastAt }),
  };
}
