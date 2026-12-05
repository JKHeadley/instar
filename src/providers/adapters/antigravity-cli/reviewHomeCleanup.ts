/**
 * D73 (round 8): a review leaves no payload in the toolless home.
 *
 * agy keeps every conversation in its home: `conversations/<id>.db`,
 * `brain/<id>/`, `annotations/<id>.pbtxt`, `presence/<id>.lock`, opaque
 * `implicit/*.pb` entries, and one `history.jsonl` line per prompt carrying the
 * workspace path. After a review's findings are parsed (and on every other exit
 * of the pass), Instar removes that conversation's files through SafeFsExecutor
 * and trims the pass's lines from history.jsonl.
 *
 * Which entries belong to the pass:
 *  - the conversation id agy reported (`conversation_id` in its JSON result, else
 *    its own log records via parseAgyConversationIdFromLog) — exact; else every conversation / brain entry that appeared since the
 *    snapshot taken right before the launch;
 *  - `implicit/<id>.pb`, plus any other `implicit/` entry that appeared since the
 *    snapshot (on 1.5.21 implicit names did not always match conversation ids);
 *  - history lines whose `workspace` is the pass's own (unique) workspace.
 *
 * Never touches the login file or anything outside `<home>/.gemini/antigravity-cli/`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export interface AgyRuntimeSnapshot {
  conversations: Set<string>;
  brain: Set<string>;
  implicit: Set<string>;
}

function stateDir(home: string): string {
  return path.join(home, '.gemini', 'antigravity-cli');
}

function list(dir: string): Set<string> {
  try { return new Set(fs.readdirSync(dir)); } catch { return new Set(); /* @silent-fallback-ok — absent dir = empty */ }
}

/** Taken right before the review launch. */
export function snapshotAgyRuntime(home: string): AgyRuntimeSnapshot {
  const d = stateDir(home);
  return { conversations: list(path.join(d, 'conversations')), brain: list(path.join(d, 'brain')), implicit: list(path.join(d, 'implicit')) };
}

function rm(target: string, removed: string[], root: string): void {
  if (!fs.existsSync(target)) return;
  SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'antigravity-cli:review-home-cleanup' });
  removed.push(path.relative(root, target).split(path.sep).join('/'));
}

function sameWorkspace(a: unknown, ws: readonly string[]): boolean {
  return typeof a === 'string' && ws.includes(a);
}

/**
 * Remove one review pass's conversation state from the toolless home. Returns the
 * removed paths (relative to `.gemini/`) and the number of history lines trimmed.
 */
export function cleanAgyReviewRun(input: {
  home: string;
  snapshot: AgyRuntimeSnapshot;
  conversationId: string | null;
  workspace: string;
}): { removed: string[]; historyLinesTrimmed: number } {
  const d = stateDir(input.home);
  const root = path.join(input.home, '.gemini');
  const removed: string[] = [];
  const ids = new Set<string>();
  if (input.conversationId && ID_RE.test(input.conversationId)) ids.add(input.conversationId);
  else {
    for (const f of list(path.join(d, 'conversations'))) {
      if (input.snapshot.conversations.has(f)) continue;
      const id = f.replace(/\.db(-wal|-shm|-journal)?$/, '');
      if (ID_RE.test(id)) ids.add(id);
    }
    for (const f of list(path.join(d, 'brain'))) if (!input.snapshot.brain.has(f) && ID_RE.test(f)) ids.add(f);
  }
  for (const id of ids) {
    for (const suffix of ['.db', '.db-wal', '.db-shm', '.db-journal']) rm(path.join(d, 'conversations', `${id}${suffix}`), removed, root);
    rm(path.join(d, 'brain', id), removed, root);
    rm(path.join(d, 'annotations', `${id}.pbtxt`), removed, root);
    rm(path.join(d, 'presence', `${id}.lock`), removed, root);
    rm(path.join(d, 'implicit', `${id}.pb`), removed, root);
  }
  for (const f of list(path.join(d, 'implicit'))) {
    if (!input.snapshot.implicit.has(f)) rm(path.join(d, 'implicit', f), removed, root);
  }

  // history.jsonl: drop the pass's own lines (its workspace path is unique).
  let trimmed = 0;
  const hist = path.join(d, 'history.jsonl');
  let text: string | null = null;
  try { text = fs.readFileSync(hist, 'utf8'); } catch { text = null; /* @silent-fallback-ok — no history file */ }
  if (text !== null) {
    const ws = [input.workspace];
    try { ws.push(fs.realpathSync(input.workspace)); } catch { /* @silent-fallback-ok — the workspace may already be gone */ }
    if (input.workspace.startsWith('/private/')) ws.push(input.workspace.slice('/private'.length));
    else ws.push(`/private${input.workspace}`);
    const kept: string[] = [];
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      let drop = false;
      try { drop = sameWorkspace((JSON.parse(line) as { workspace?: unknown }).workspace, ws); } catch { drop = false; /* @silent-fallback-ok — keep a line we cannot read */ }
      if (drop) trimmed++;
      else kept.push(line);
    }
    if (trimmed > 0) {
      const tmp = `${hist}.instar-trim-${process.pid}`;
      fs.writeFileSync(tmp, kept.length ? `${kept.join('\n')}\n` : '', { mode: 0o600 });
      fs.renameSync(tmp, hist);
    }
  }
  return { removed, historyLinesTrimmed: trimmed };
}

// ── D86: live-pass markers and the orphan sweep ──────────────────────────────

/** `<slot>/review-live/<passId>.json` — {pid, startedAt}; the pass is live while its pid is. */
export function agyReviewLiveDir(slotDir: string): string {
  return path.join(slotDir, 'review-live');
}

function safeId(id: string): string {
  return id.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120) || 'pass';
}

/** Mark a review (or canary) pass live on this slot. Call `markAgyReviewDone` in a finally. */
export function markAgyReviewLive(slotDir: string, passId: string, nowMs: number = Date.now()): void {
  const dir = agyReviewLiveDir(slotDir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, `${safeId(passId)}.json`), JSON.stringify({ pid: process.pid, startedAt: new Date(nowMs).toISOString() }), { mode: 0o600 });
}

export function markAgyReviewDone(slotDir: string, passId: string): void {
  const f = path.join(agyReviewLiveDir(slotDir), `${safeId(passId)}.json`);
  try { SafeFsExecutor.safeRmSync(f, { force: true, operation: 'antigravity-cli:review-live-marker' }); } catch { /* @silent-fallback-ok — the sweep removes a dead marker */ }
}

function pidAlive(pid: unknown): boolean {
  if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (err) { return (err as NodeJS.ErrnoException).code === 'EPERM'; }
}

/** Live pass ids on a slot (dead markers are removed as they are read). */
export function liveAgyReviewPasses(slotDir: string, isAlive: (pid: unknown) => boolean = pidAlive): Set<string> {
  const live = new Set<string>();
  const dir = agyReviewLiveDir(slotDir);
  for (const f of list(dir)) {
    if (!f.endsWith('.json')) continue;
    let pid: unknown = null;
    try { pid = (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { pid?: unknown }).pid; } catch { pid = null; /* @silent-fallback-ok — unreadable marker = dead */ }
    if (isAlive(pid)) live.add(f.slice(0, -'.json'.length));
    else { try { SafeFsExecutor.safeRmSync(path.join(dir, f), { force: true, operation: 'antigravity-cli:review-live-marker' }); } catch { /* @silent-fallback-ok */ } }
  }
  return live;
}

export interface AgyReviewSweepResult { removedPasses: string[]; removedConversationEntries: string[]; historyCleared: boolean; skippedLive: boolean }

/** Minimum age before orphaned toolless conversation data is swept (a probe may be mid-run). */
export const AGY_REVIEW_ORPHAN_MIN_AGE_MS = 30 * 60_000;

/**
 * D86 sweep (boot + daily): for one slot,
 *  - remove `review-work/<id>` and `review-tmp/<id>` with no live pass;
 *  - when NO pass is live on the slot, remove the toolless home's conversation data
 *    (conversations/, brain/, implicit/, annotations/, presence/ entries) older than
 *    `minAgeMs`, and clear history.jsonl — the toolless home is Instar's alone, and
 *    only reviews, the canary and probes run in it.
 * Never touches the login file, config, settings, bin/ or builtin/.
 */
export function sweepAgyReviewOrphans(input: {
  slotDir: string;
  nowMs?: number;
  minAgeMs?: number;
  isAlive?: (pid: unknown) => boolean;
}): AgyReviewSweepResult {
  const nowMs = input.nowMs ?? Date.now();
  const minAge = input.minAgeMs ?? AGY_REVIEW_ORPHAN_MIN_AGE_MS;
  const live = liveAgyReviewPasses(input.slotDir, input.isAlive);
  const removedPasses: string[] = [];
  for (const sub of ['review-work', 'review-tmp']) {
    const dir = path.join(input.slotDir, sub);
    for (const id of list(dir)) {
      if (live.has(safeId(id))) continue;
      SafeFsExecutor.safeRmSync(path.join(dir, id), { recursive: true, force: true, operation: 'antigravity-cli:review-orphan-sweep' });
      removedPasses.push(`${sub}/${id}`);
    }
  }
  const removedConversationEntries: string[] = [];
  let historyCleared = false;
  if (live.size === 0) {
    const home = path.join(input.slotDir, 'toolless');
    const d = stateDir(home);
    const root = path.join(home, '.gemini');
    for (const sub of ['conversations', 'brain', 'implicit', 'annotations', 'presence']) {
      for (const f of list(path.join(d, sub))) {
        const abs = path.join(d, sub, f);
        let mtimeMs = nowMs;
        try { mtimeMs = fs.lstatSync(abs).mtimeMs; } catch { continue; /* @silent-fallback-ok — vanished */ }
        if (nowMs - mtimeMs < minAge) continue;
        rm(abs, removedConversationEntries, root);
      }
    }
    const hist = path.join(d, 'history.jsonl');
    try {
      const st = fs.statSync(hist);
      if (st.size > 0 && nowMs - st.mtimeMs >= minAge) {
        const tmp = `${hist}.instar-trim-${process.pid}`;
        fs.writeFileSync(tmp, '', { mode: 0o600 });
        fs.renameSync(tmp, hist);
        historyCleared = true;
      }
    } catch { /* @silent-fallback-ok — no history file */ }
  }
  return { removedPasses, removedConversationEntries, historyCleared, skippedLive: live.size > 0 };
}

// ── P15: review run logs keep agy's own records only ─────────────────────────

const AGY_RECORD_PREFIX_RE = /^[IWEF]\d{4} \d{2}:\d{2}:\d{2}\.\d+\s+\d+ \S+:\d+\] /;

/**
 * After the run's log has been corroborated (identity, credit use), rewrite it to
 * keep only agy's own records: lines without agy's record prefix (continuations of
 * a multi-line prompt) and records carrying user, model or tool text are dropped,
 * so the review payload does not stay in the log. Returns the lines dropped.
 */
export async function trimAgyReviewRunLog(file: string): Promise<number> {
  const { agyOwnLogRecords } = await import('./observability/sessionId.js');
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return 0; /* @silent-fallback-ok — no log */ }
  const kept: string[] = [];
  let dropped = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line === '') continue;
    if (AGY_RECORD_PREFIX_RE.test(line) && agyOwnLogRecords(line).length === 1) kept.push(line);
    else dropped++;
  }
  if (dropped > 0) {
    const tmp = `${file}.instar-trim-${process.pid}`;
    fs.writeFileSync(tmp, kept.length ? `${kept.join('\n')}\n` : '', { mode: 0o600 });
    fs.renameSync(tmp, file);
  }
  return dropped;
}
