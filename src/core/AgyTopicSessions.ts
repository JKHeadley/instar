/**
 * AgyTopicSessions — conversation continuity for interactive antigravity-cli
 * (agy) topic sessions: which agy conversation a topic is in, where it lives,
 * and how a respawn (or an account move) resumes it.
 *
 * Facts this rests on (agy 1.5.21, probed on the Mac Studio 2026-12-01;
 * /private/tmp/claude-501/agyprobe/tui-probe.md):
 *   - A conversation id is created at a session's first message and written to
 *     the run log given by `--log-file` (`Created/Streaming conversation <id>`).
 *   - `--conversation=<id>` resumes that conversation ONLY if
 *     `$HOME/.gemini/antigravity-cli/conversations/<id>.db` exists in the HOME
 *     agy runs under; otherwise agy SILENTLY starts fresh (log: "not found,
 *     ignoring --conversation flag").
 *   - The `.db` file alone carries the conversation: with the conversation's
 *     other files (brain/<id>, annotations/<id>.pbtxt) removed and only a
 *     COPIED .db put back, `--conversation=<id>` resumed it and the model
 *     recalled the earlier turn (verified 21:13). So moving a conversation to
 *     another home is a copy of that one file. Never the OAuth token (Google
 *     terms clause 6): the copy names exactly one `conversations/<id>.db` (and
 *     its annotations file), validated by id shape.
 *
 * How a topic's conversation is tracked: every agy spawn gets its OWN log file
 * (unique per spawn — a reused log could mix sessions), recorded here with the
 * home and account it ran under. The NEXT spawn for that topic reads the prior
 * log for the conversation id (no kill-time hook needed; the log outlives the
 * process), places the .db in the new home if the home changed, and resumes.
 * The prior log is then deleted (bounded accumulation).
 *
 * Moving a conversation between account homes (round-6 decision D13):
 *   - only after the old pane's process has exited (agy holds the SQLite file
 *     open; a copy taken under a live writer can be torn) — bounded wait, and a
 *     process still alive at the bound means no copy and a disclosed fresh start;
 *   - async copy (`fs.promises.copyFile` with COPYFILE_FICLONE: an APFS clone
 *     when possible), the `-wal`/`-shm` side files with it when present (a stale
 *     side file left beside a replaced .db is removed — SQLite would replay it);
 *   - folders Instar creates are 0700, files 0600;
 *   - both pool rows must belong to the same owner principal (no entitlement or
 *     conversation sharing across people — Google terms clause 6);
 *   - the source copy is pruned only after the new session's log shows agy
 *     actually resumed that conversation (`settleAgyMove`).
 * A lost or ignored resume gets one plain notice to the person and the existing
 * continuation-summary injection (SessionManager). Cross-account resume is
 * ASSUMED until the live test (verified only between homes of one login).
 *
 * Run logs live in the slot's 0700 `run-logs/` folder (D12, slotFolder.ts).
 *
 * Signal vs authority: this module decides nothing about WHICH account runs a
 * session (that is the quota gate's, via agySessionPlacement) — it only keeps
 * continuity honest: a resume is claimed only when the .db is in the launch
 * home, and a resume agy ignored is detected from the new log.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { atomicWriteFileSync } from './hostSemaphoreCore.js';
import { agyRunLogPath, createAgyRunLog, isAgyRunLogLive, markAgyRunLogFinished } from '../providers/adapters/antigravity-cli/slotFolder.js';
import {
  agyConversationDbPath,
  agyConversationExists,
  agyConversationPathsContained,
  agyLogShowsIgnoredResume,
  captureAgyConversationId,
  isAgyConversationId,
  parseAgyConversationIdFromLog,
} from '../providers/adapters/antigravity-cli/observability/sessionId.js';

export interface AgyTopicEntry {
  /** The log file of the most recent agy spawn for this topic. */
  logFile: string;
  /** The HOME it ran under. */
  home: string;
  /** Pool account id, or null for the default home. */
  accountId: string | null;
  sessionName: string;
  /** The conversation id when already known (resumed launch), else null (read from the log later). */
  conversationId: string | null;
  /** The pane's process id (agy itself — the launch line `exec`s it), when known. */
  panePid?: number | null;
  /**
   * A conversation copied in from another home for this spawn: the source copy is
   * pruned once the new log shows agy resumed it (settleAgyMove), kept otherwise.
   */
  pendingMove?: { conversationId: string; fromHome: string } | null;
  updatedAt: string;
}

/**
 * Where an Antigravity conversation lives: a Telegram topic, a Slack channel (or thread), or an
 * app conversation (`appConversationKey`, the app's conversation key). The app target is how an
 * app message reaches the held-message store and gets its wait notice (wave 3, Claude/Codex parity).
 */
export interface AgyConversationTarget {
  telegramTopicId?: number;
  slackChannelId?: string;
  slackThreadTs?: string;
  appConversationKey?: string;
}

/** The app place prefix the app spawns already pass as `memoryPlaceKey` (`app:<conversationKey>`). */
export const AGY_APP_PLACE_PREFIX = 'app:';

/**
 * The conversation target of a spawn's options. An app spawn names its conversation either
 * explicitly (`appConversationKey`) or through the memory place it already passes
 * (`memoryPlaceKey: 'app:<key>'`). Telegram and Slack fields win when present.
 */
export function agyConversationTargetOf(o?: AgyConversationTarget & { memoryPlaceKey?: string } | null): AgyConversationTarget {
  if (!o) return {};
  const out: AgyConversationTarget = {};
  if (typeof o.telegramTopicId === 'number') out.telegramTopicId = o.telegramTopicId;
  if (o.slackChannelId) out.slackChannelId = o.slackChannelId;
  if (o.slackThreadTs) out.slackThreadTs = o.slackThreadTs;
  if (out.telegramTopicId === undefined && !out.slackChannelId) {
    const app = o.appConversationKey
      ?? (typeof o.memoryPlaceKey === 'string' && o.memoryPlaceKey.startsWith(AGY_APP_PLACE_PREFIX) ? o.memoryPlaceKey.slice(AGY_APP_PLACE_PREFIX.length) : undefined);
    if (app && /^[\w.:-]{1,200}$/.test(app)) out.appConversationKey = app;
  }
  return out;
}

/** Topic key for a conversation surface: `telegram:<topicId>`, `slack:<channel>[:<thread>]` or `app:<key>`. */
export function agyTopicKey(input: AgyConversationTarget): string | null {
  if (typeof input.telegramTopicId === 'number' && Number.isFinite(input.telegramTopicId)) {
    return `telegram:${input.telegramTopicId}`;
  }
  if (input.slackChannelId) {
    return input.slackThreadTs ? `slack:${input.slackChannelId}:${input.slackThreadTs}` : `slack:${input.slackChannelId}`;
  }
  if (input.appConversationKey) return `app:${input.appConversationKey}`;
  return null;
}

/**
 * The agy key for a topic-profile key: the orchestrator keys a Telegram topic by its bare
 * id and Slack/app conversations as `slack:...` / `app:...`, which agy already uses.
 */
export function agyKeyOfProfileKey(profileKey: string): string {
  return /^\d+$/.test(profileKey) ? `telegram:${profileKey}` : profileKey;
}

/** Persistent per-topic store (`<stateDir>/state/agy-topic-sessions.json`). */
export class AgyTopicSessionStore {
  private readonly filePath: string;
  private entries: Record<string, AgyTopicEntry> = {};

  constructor(stateDir: string) {
    this.filePath = path.join(stateDir, 'state', 'agy-topic-sessions.json');
    this.load();
  }

  get(key: string): AgyTopicEntry | null {
    return this.entries[key] ?? null;
  }

  set(key: string, entry: AgyTopicEntry): void {
    this.entries[key] = entry;
    this.flush();
  }

  /** Merge fields into an existing entry (no-op when the key is unknown). */
  patch(key: string, fields: Partial<Omit<AgyTopicEntry, 'logFile' | 'home'>>): void {
    const cur = this.entries[key];
    if (!cur) return;
    this.entries[key] = { ...cur, ...fields };
    this.flush();
  }

  /** Every conversation id a topic still references (current or mid-move) — kept by retention (D73). */
  referencedConversationIds(): Set<string> {
    const out = new Set<string>();
    for (const e of Object.values(this.entries)) {
      if (e.conversationId) out.add(e.conversationId);
      if (e.pendingMove?.conversationId) out.add(e.pendingMove.conversationId);
    }
    return out;
  }

  /** The key whose most recent spawn was `sessionName`, or null. */
  keyForSession(sessionName: string): string | null {
    return Object.keys(this.entries).find((k) => this.entries[k].sessionName === sessionName) ?? null;
  }

  /** Forget a topic's conversation (a forced-fresh respawn): drop the entry and sweep its log. */
  forget(key: string): void {
    const entry = this.entries[key];
    if (!entry) return;
    delete this.entries[key];
    this.flush();
    if (entry.logFile) {
      try {
        if (fs.existsSync(entry.logFile)) SafeFsExecutor.safeUnlinkSync(entry.logFile, { operation: 'agy-topic-sessions:forget-log' });
      } catch {
        // @silent-fallback-ok — a leftover log is harmless; nothing points at it any more.
      }
    }
  }

  /** True when the topic's next spawn has a conversation id to resume (recorded, or in its run log). */
  hasConversation(key: string): boolean {
    const entry = this.entries[key];
    if (!entry) return false;
    // The same test the spawn applies before it resumes (resolveKnown): a well-formed id
    // whose files sit inside this entry's home. Anything else would promise a resume
    // the spawn will not make.
    const fromLog = entry.logFile ? captureAgyConversationId({ logFile: entry.logFile }).conversationId : null;
    return agyConversationPathsContained(entry.home, fromLog ?? entry.conversationId);
  }

  /**
   * Set a topic's entry aside for a forced-fresh respawn: removed so the next spawn
   * starts fresh, but its log is NOT swept, so `restore` can put it back if the
   * respawn is abandoned (the kill failed, or a circuit-breaker revert). Returns the
   * entry, or null when the topic had none.
   */
  take(key: string): AgyTopicEntry | null {
    const entry = this.entries[key];
    if (!entry) return null;
    delete this.entries[key];
    this.flush();
    return entry;
  }

  /** Put back an entry `take` set aside, only if the topic has had no newer spawn since. */
  restore(key: string, entry: AgyTopicEntry): boolean {
    if (this.entries[key]) return false;
    this.entries[key] = entry;
    this.flush();
    return true;
  }

  /** Forget whichever topic the session `sessionName` was last spawned for (platform-agnostic). */
  forgetBySession(sessionName: string): boolean {
    const key = Object.keys(this.entries).find((k) => this.entries[k].sessionName === sessionName);
    if (!key) return false;
    this.forget(key);
    return true;
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Record<string, Partial<AgyTopicEntry>>;
      if (!parsed || typeof parsed !== 'object') return;
      for (const [key, v] of Object.entries(parsed)) {
        if (!v || typeof v.home !== 'string' || typeof v.logFile !== 'string') continue;
        this.entries[key] = {
          logFile: v.logFile,
          home: v.home,
          accountId: typeof v.accountId === 'string' ? v.accountId : null,
          sessionName: typeof v.sessionName === 'string' ? v.sessionName : '',
          conversationId: isAgyConversationId(v.conversationId) ? v.conversationId : null,
          panePid: typeof v.panePid === 'number' && Number.isInteger(v.panePid) && v.panePid > 1 ? v.panePid : null,
          pendingMove: v.pendingMove && isAgyConversationId(v.pendingMove.conversationId) && typeof v.pendingMove.fromHome === 'string'
            ? { conversationId: v.pendingMove.conversationId, fromHome: v.pendingMove.fromHome }
            : null,
          updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : new Date(0).toISOString(),
        };
      }
    } catch (err) {
      // @silent-fallback-ok — an unreadable store means no topic resumes (each starts fresh); logged.
      console.warn(`[AgyTopicSessions] could not read ${this.filePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private flush(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      atomicWriteFileSync(this.filePath, JSON.stringify(this.entries, null, 2), { operation: 'agy-topic-sessions:flush' });
    } catch (err) {
      // @silent-fallback-ok — continuity is best-effort; the session itself still runs. Logged.
      console.warn(`[AgyTopicSessions] could not write ${this.filePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

export type AgyConversationPlacement =
  | 'already-there'
  | 'copied'
  | 'refreshed'
  | 'not-found'
  | 'error'
  /** The old pane's agy process was still running at the wait bound: no copy (D13). */
  | 'source-busy'
  /** The two accounts belong to different people: never moved (D13, terms clause 6). */
  | 'other-owner';

/**
 * The files that make up one conversation in a home (the .db and its SQLite side
 * files, the annotations). Throws unless the id is a strict UUID and every path
 * stays inside the home's conversations/ and annotations/ folders.
 */
function conversationFiles(home: string, conversationId: string): { db: string; sides: string[]; annotations: string } {
  if (!agyConversationPathsContained(home, conversationId)) throw new Error('refused: conversation id does not name a file inside the home');
  const db = agyConversationDbPath(home, conversationId);
  return {
    db,
    sides: [`${db}-wal`, `${db}-shm`],
    annotations: path.join(home, '.gemini', 'antigravity-cli', 'annotations', `${conversationId}.pbtxt`),
  };
}

/** Newest mtime of a conversation's .db and its WAL (the WAL holds the latest turns until a checkpoint). */
function conversationMtime(home: string, conversationId: string): number | null {
  if (!agyConversationPathsContained(home, conversationId)) return null;
  const f = conversationFiles(home, conversationId);
  let newest: number | null = null;
  for (const p of [f.db, f.sides[0]]) {
    try { newest = Math.max(newest ?? 0, fs.statSync(p).mtimeMs); } catch { /* @silent-fallback-ok — an absent file contributes no mtime */ }
  }
  try { fs.statSync(f.db); } catch { /* @silent-fallback-ok — no .db means no conversation, whatever the WAL says */ return null; }
  return newest;
}

/**
 * Decide what a placement would do, without copying. `copy` means the target must
 * receive (or refresh) the source files.
 */
function placementDecision(conversationId: string, fromHome: string, toHome: string): AgyConversationPlacement | 'copy' | 'refresh' {
  if (!agyConversationPathsContained(fromHome, conversationId) || !agyConversationPathsContained(toHome, conversationId)) return 'not-found';
  if (path.resolve(fromHome) === path.resolve(toHome)) {
    return agyConversationExists(toHome, conversationId) ? 'already-there' : 'not-found';
  }
  const srcM = conversationMtime(fromHome, conversationId);
  const dstM = conversationMtime(toHome, conversationId);
  if (srcM === null) return dstM !== null ? 'already-there' : 'not-found';
  if (dstM !== null && dstM >= srcM) return 'already-there';
  return dstM !== null ? 'refresh' : 'copy';
}

/**
 * Put conversation `<id>`'s files in `toHome` so `--conversation=<id>` resumes
 * there. Copies ONLY `conversations/<id>.db` with its `-wal`/`-shm` side files
 * and `annotations/<id>.pbtxt` when present — never anything else from the
 * home, never the token. A copy already in `toHome` is replaced only by a
 * strictly newer source (the conversation continued elsewhere since). Sync form
 * (tests and simple callers); the spawn path uses placeAgyConversationAsync.
 */
export function placeAgyConversation(conversationId: string, fromHome: string, toHome: string): AgyConversationPlacement {
  const d = placementDecision(conversationId, fromHome, toHome);
  if (d !== 'copy' && d !== 'refresh') return d;
  try {
    const src = conversationFiles(fromHome, conversationId);
    const dst = conversationFiles(toHome, conversationId);
    // Side files first, then the .db last (its presence is what "resumable" checks).
    src.sides.forEach((s, i) => {
      if (fs.existsSync(s)) copyFileAtomic(s, dst.sides[i]);
      else removeIfPresent(dst.sides[i]);
    });
    copyFileAtomic(src.db, dst.db);
    if (fs.existsSync(src.annotations)) copyFileAtomic(src.annotations, dst.annotations);
    return d === 'refresh' ? 'refreshed' : 'copied';
  } catch (err) {
    // @silent-fallback-ok — the caller launches fresh and discloses it; logged here.
    console.warn(`[AgyTopicSessions] could not place conversation ${conversationId} in ${toHome}: ${err instanceof Error ? err.message : String(err)}`);
    return 'error';
  }
}

/**
 * The spawn path's placement (D13): async clone-copy, and only once the old
 * pane's process has exited and both accounts belong to the same person.
 */
/**
 * Account-move continuity §2: the checks the spawn path's post-stop copy will
 * apply, run BEFORE a move stops the session (Antigravity's .db cannot be
 * copied under a live writer, so the copy itself stays after the stop). Same
 * owner on both sides (an unreadable principal fails), a placeable source
 * (not `not-found`), and a target home that exists and is writable.
 */
export function agyMovePreconditions(input: {
  conversationId: string | null;
  fromHome: string;
  toHome: string;
  fromPrincipal: string | null | undefined;
  toPrincipal: string | null | undefined;
}): { ok: true } | { ok: false; why: 'no-session-id' | 'source-file-not-found' | 'other-owner' | 'principal-unreadable' | 'target-not-writable' } {
  if (!input.conversationId) return { ok: false, why: 'no-session-id' };
  if (!input.fromPrincipal || !input.toPrincipal) return { ok: false, why: 'principal-unreadable' };
  if (input.fromPrincipal !== input.toPrincipal) return { ok: false, why: 'other-owner' };
  if (placementDecision(input.conversationId, input.fromHome, input.toHome) === 'not-found') return { ok: false, why: 'source-file-not-found' };
  try {
    fs.accessSync(input.toHome, fs.constants.W_OK);
    if (!fs.statSync(input.toHome).isDirectory()) return { ok: false, why: 'target-not-writable' };
  } catch {
    return { ok: false, why: 'target-not-writable' };
  }
  return { ok: true };
}

export async function placeAgyConversationAsync(input: {
  conversationId: string;
  fromHome: string;
  toHome: string;
  /** Owner principal of each side's account; a known mismatch refuses the move. */
  fromPrincipal?: string | null;
  toPrincipal?: string | null;
  /** Resolves true once the old pane's process has exited (bounded by the caller). */
  priorExited?: () => Promise<boolean>;
}): Promise<AgyConversationPlacement> {
  const d = placementDecision(input.conversationId, input.fromHome, input.toHome);
  if (d !== 'copy' && d !== 'refresh') return d;
  if (input.fromPrincipal && input.toPrincipal && input.fromPrincipal !== input.toPrincipal) return 'other-owner';
  if (input.priorExited && !(await input.priorExited())) return 'source-busy';
  try {
    const src = conversationFiles(input.fromHome, input.conversationId);
    const dst = conversationFiles(input.toHome, input.conversationId);
    for (let i = 0; i < src.sides.length; i++) {
      if (fs.existsSync(src.sides[i])) await copyFileAtomicAsync(src.sides[i], dst.sides[i]);
      else removeIfPresent(dst.sides[i]);
    }
    await copyFileAtomicAsync(src.db, dst.db);
    if (fs.existsSync(src.annotations)) await copyFileAtomicAsync(src.annotations, dst.annotations);
    return d === 'refresh' ? 'refreshed' : 'copied';
  } catch (err) {
    // @silent-fallback-ok — the caller launches fresh and discloses it; logged here.
    console.warn(`[AgyTopicSessions] could not place conversation ${input.conversationId} in ${input.toHome}: ${err instanceof Error ? err.message : String(err)}`);
    return 'error';
  }
}

function refuseCredential(src: string, dst: string): void {
  if (/oauth/i.test(path.basename(src)) || /oauth/i.test(path.basename(dst))) {
    throw new Error('refused: never copy agy credentials');
  }
}

/** mkdir -p with every folder Instar creates at 0700 (existing folders are left as agy made them). */
function mkdirPrivate(dir: string): void {
  const prev = process.umask(0o077);
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  } finally {
    process.umask(prev);
  }
  // P11: explicit, so an existing looser folder is tightened too (mkdir's mode applies only on create).
  fs.chmodSync(dir, 0o700);
}

function tmpNameFor(dst: string): string {
  return `${dst}.instar-tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
}

function removeIfPresent(p: string): void {
  try {
    if (fs.existsSync(p)) SafeFsExecutor.safeUnlinkSync(p, { operation: 'agy-topic-sessions:stale-side-file' });
  } catch {
    // @silent-fallback-ok — best effort; a leftover stale side file is reported by the resume check (ignored → fresh + notice).
  }
}

function copyFileAtomic(src: string, dst: string): void {
  refuseCredential(src, dst);
  mkdirPrivate(path.dirname(dst));
  const tmp = tmpNameFor(dst);
  try {
    fs.copyFileSync(src, tmp, fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE);
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, dst);
    fs.chmodSync(dst, 0o600); // P11: explicit on the placed file
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'agy-topic-sessions:copy-cleanup' });
    } catch {
      /* @silent-fallback-ok: best-effort tmp cleanup — the original error is rethrown */
    }
    throw err;
  }
}

async function copyFileAtomicAsync(src: string, dst: string): Promise<void> {
  refuseCredential(src, dst);
  mkdirPrivate(path.dirname(dst));
  const tmp = tmpNameFor(dst);
  try {
    await fs.promises.copyFile(src, tmp, fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE);
    await fs.promises.chmod(tmp, 0o600);
    await fs.promises.rename(tmp, dst);
    await fs.promises.chmod(dst, 0o600); // P11: explicit on the placed file
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'agy-topic-sessions:copy-cleanup' });
    } catch {
      /* @silent-fallback-ok: best-effort tmp cleanup — the original error is rethrown */
    }
    throw err;
  }
}

/**
 * Has a prior pane's agy process exited? `isAlive` answers for the recorded pid and
 * the tmux session; polled every `pollMs` up to `timeoutMs`. False at the bound.
 */
export async function waitForAgyPriorExit(isAlive: () => boolean, opts: { timeoutMs?: number; pollMs?: number; sleep?: (ms: number) => Promise<void> } = {}): Promise<boolean> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const pollMs = Math.max(10, opts.pollMs ?? 250);
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); }));
  let waited = 0;
  for (;;) {
    let alive = true;
    try { alive = isAlive(); } catch { /* @silent-fallback-ok — an unreadable liveness reads as alive (no copy under a possible writer) */ alive = true; }
    if (!alive) return true;
    if (waited >= timeoutMs) return false;
    await sleep(pollMs);
    waited += pollMs;
  }
}

/** True while a pid exists (signal 0). EPERM = exists under another user = alive. */
export function agyPidAlive(pid: number | null | undefined): boolean {
  if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * A unique log path for ONE agy spawn, in the slot run-logs folder of the home it
 * launches under (D12): `<slot>/run-logs/interactive-<session>-<time>.log`.
 */
export function agySpawnLogPath(home: string, tmuxSession: string, nowMs: number): string {
  return agyRunLogPath(home, 'interactive', tmuxSession, nowMs);
}

/** Create the spawn's log (0600 in the 0700 run-logs folder, folder pruned); fall back to the bare path. */
function createSpawnLog(home: string, tmuxSession: string, nowMs: number): string {
  try {
    return createAgyRunLog(home, 'interactive', tmuxSession, nowMs);
  } catch (err) {
    // @silent-fallback-ok — agy creates the file itself at launch; logged so a permissions problem is visible.
    console.warn(`[AgyTopicSessions] could not prepare the run-logs folder for ${home}: ${err instanceof Error ? err.message : String(err)}`);
    return agySpawnLogPath(home, tmuxSession, nowMs);
  }
}

export interface AgyTopicResumePlan {
  /** The conversation to pass as `--conversation=<id>`, or undefined for a fresh start. */
  conversationId?: string;
  /** What happened to a known conversation (absent when none was known). */
  placement?: AgyConversationPlacement;
  /** The conversation id that was known but could not be resumed (for disclosure). */
  lostConversationId?: string;
  /** The log file this spawn must use. */
  logFile: string;
  /** Set when the conversation was copied in from another home (record it as the entry's pendingMove). */
  movedFrom?: { conversationId: string; fromHome: string };
}

interface ResumePlanInput {
  store: AgyTopicSessionStore;
  key: string | null;
  home: string;
  /** The agent state dir (kept for callers; logs now live in the slot's run-logs folder). */
  stateDir: string;
  tmuxSession: string;
  nowMs: number;
  /** A forced-fresh spawn (context wall, explicit new): never resume. */
  fresh?: boolean;
  /**
   * IGNORED (kept so older callers still compile): the conversation id is taken only
   * from the topic's own run log (round-7 precision).
   */
  explicitConversationId?: string;
}

/** Shared first half: the new log, the known id, the prior log swept. */
function resolveKnown(input: ResumePlanInput): { logFile: string; prior: AgyTopicEntry | null; known: string | null } {
  const logFile = createSpawnLog(input.home, input.tmuxSession, input.nowMs);
  const prior = input.key ? input.store.get(input.key) : null;

  // The id comes ONLY from this topic's own spawn record — its own run log, or the id
  // captured from that log earlier (round-7 precision). A caller-supplied id (another
  // engine's resume UUID, a forwarded value) is never used to pick an agy conversation.
  let known: string | null = null;
  if (!input.fresh && prior) {
    const fromLog = prior.logFile ? captureAgyConversationId({ logFile: prior.logFile }).conversationId : null;
    const candidate = fromLog ?? prior.conversationId;
    known = agyConversationPathsContained(input.home, candidate) ? candidate : null;
  }

  return { logFile, prior, known };
}

/**
 * Sweep the prior spawn's log (its id, if any, is already in `known`) — but NEVER a
 * live run's log (D34): not while it is registered live in this process, and not
 * while the caller says the prior pane is still running.
 */
function sweepPriorLog(prior: AgyTopicEntry | null, newLog: string, priorStillRunning: boolean): void {
  if (!prior?.logFile || prior.logFile === newLog || priorStillRunning || isAgyRunLogLive(prior.logFile)) return;
  try {
    if (fs.existsSync(prior.logFile)) SafeFsExecutor.safeUnlinkSync(prior.logFile, { operation: 'agy-topic-sessions:prior-log-sweep' });
  } catch {
    // @silent-fallback-ok — a leftover log is harmless; the run-logs prune removes it later.
  }
}

function finishPlan(logFile: string, known: string, fromHome: string, toHome: string, placement: AgyConversationPlacement): AgyTopicResumePlan {
  if (placement === 'already-there' || placement === 'copied' || placement === 'refreshed') {
    const moved = placement !== 'already-there' && path.resolve(fromHome) !== path.resolve(toHome);
    return { logFile, conversationId: known, placement, ...(moved ? { movedFrom: { conversationId: known, fromHome } } : {}) };
  }
  return { logFile, placement, lostConversationId: known };
}

/**
 * Decide the resume for an agy topic spawn launching under `home`. Reads the
 * prior spawn's log for the conversation id, places the conversation files in
 * `home` when the home changed (account move / placement change), and returns
 * the id only when the file is in `home`. Sweeps the prior log. Sync form: no
 * exit wait and no owner check — the spawn path uses planAgyTopicResumeAsync.
 */
export function planAgyTopicResume(input: ResumePlanInput): AgyTopicResumePlan {
  const { logFile, prior, known } = resolveKnown(input);
  sweepPriorLog(prior, logFile, false);
  if (!known) return { logFile };
  const fromHome = prior?.home ?? input.home;
  return finishPlan(logFile, known, fromHome, input.home, placeAgyConversation(known, fromHome, input.home));
}

/**
 * The spawn path's resume plan (D13): as planAgyTopicResume, but a move between
 * homes copies asynchronously, only after the prior pane's agy process exited
 * (its recorded pid and its tmux session), and only between accounts of the same
 * owner principal.
 */
export async function planAgyTopicResumeAsync(input: ResumePlanInput & {
  /** The account the new spawn runs on (null = the default home). */
  toAccountId?: string | null;
  /** Owner principal of a pool account (null/undefined = the agent's owner). */
  principalOf?: (accountId: string | null) => string | null | undefined;
  /** Is the prior session's tmux session still alive? */
  isSessionAlive?: (tmuxSession: string) => boolean;
  /** Bound on the exit wait (default 15 s). */
  exitWaitMs?: number;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<AgyTopicResumePlan> {
  const { logFile, prior, known } = resolveKnown(input);
  const priorAlive = () => agyPidAlive(prior?.panePid ?? null) || (!!prior?.sessionName && !!input.isSessionAlive?.(prior.sessionName));
  // The pane is the truth about the prior run: once it is confirmed gone, its log is
  // finished (the in-process registry may still list it when no end event fired).
  const settlePrior = (stillRunning: boolean) => {
    if (!stillRunning && prior?.logFile) markAgyRunLogFinished(prior.logFile);
    sweepPriorLog(prior, logFile, stillRunning);
  };
  if (!known) {
    settlePrior(priorAlive());
    return { logFile };
  }
  const fromHome = prior?.home ?? input.home;
  const principal = (id: string | null | undefined) => {
    try {
      return input.principalOf ? (input.principalOf(id ?? null) ?? 'owner') : 'owner';
    } catch {
      // @silent-fallback-ok — an unreadable principal refuses the move (unknown is never "same person").
      return `unknown:${String(id)}`;
    }
  };
  const placement = await placeAgyConversationAsync({
    conversationId: known,
    fromHome,
    toHome: input.home,
    fromPrincipal: principal(prior?.accountId ?? null),
    toPrincipal: principal(input.toAccountId ?? null),
    priorExited: () => waitForAgyPriorExit(
      priorAlive,
      { ...(input.exitWaitMs !== undefined ? { timeoutMs: input.exitWaitMs } : {}), ...(input.pollMs !== undefined ? { pollMs: input.pollMs } : {}), ...(input.sleep ? { sleep: input.sleep } : {}) },
    ),
  });
  settlePrior(placement === 'source-busy' || priorAlive());
  return finishPlan(logFile, known, fromHome, input.home, placement);
}

/** Record the spawn just launched for a topic. */
export function recordAgyTopicSpawn(store: AgyTopicSessionStore, key: string | null, entry: Omit<AgyTopicEntry, 'updatedAt'>, nowMs: number): void {
  if (!key) return;
  mkdirPrivate(path.dirname(entry.logFile));
  store.set(key, { ...entry, updatedAt: new Date(nowMs).toISOString() });
}

/**
 * A topic session ended: read its log once more and keep the conversation id on
 * the entry, so a later respawn resumes even after the run-logs prune removed
 * the log. Returns the id (or null).
 */
export function captureAgyTopicConversation(store: AgyTopicSessionStore, sessionName: string, readFile?: (p: string) => string): string | null {
  const key = store.keyForSession(sessionName);
  if (!key) return null;
  const entry = store.get(key)!;
  const id = captureAgyConversationId({ logFile: entry.logFile, ...(readFile ? { readFile } : {}) }).conversationId;
  if (id && id !== entry.conversationId) store.patch(key, { conversationId: id });
  return id ?? entry.conversationId;
}

export type AgyMoveSettlement = 'none' | 'pending' | 'pruned' | 'ignored';

/**
 * Settle a moved conversation (D13): once the new session's log shows agy resumed
 * it, remove the source home's copy (.db, side files, annotations); when agy
 * ignored the id, keep the source (the conversation still lives there) and return
 * `ignored` so the caller sends the one notice + continuation. `pending` before
 * the first message.
 */
export function settleAgyMove(store: AgyTopicSessionStore, key: string, readFile?: (p: string) => string): AgyMoveSettlement {
  const entry = store.get(key);
  const move = entry?.pendingMove;
  if (!entry || !move) return 'none';
  let text = '';
  try {
    text = (readFile ?? ((p: string) => fs.readFileSync(p, 'utf8')))(entry.logFile);
  } catch {
    // @silent-fallback-ok — no log yet (no message sent) reads as pending.
    return 'pending';
  }
  const outcome = agyResumeOutcome(text, move.conversationId);
  if (outcome === 'pending') return 'pending';
  store.patch(key, { pendingMove: null });
  if (outcome === 'ignored') return 'ignored';
  if (path.resolve(move.fromHome) !== path.resolve(entry.home) && agyConversationPathsContained(move.fromHome, move.conversationId)) {
    const f = conversationFiles(move.fromHome, move.conversationId);
    for (const p of [...f.sides, f.db, f.annotations]) {
      try {
        if (fs.existsSync(p)) SafeFsExecutor.safeUnlinkSync(p, { operation: 'agy-topic-sessions:prune-moved-source' });
      } catch {
        // @silent-fallback-ok — a leftover source copy is only disk; it is never resumed (the newer copy wins).
      }
    }
  }
  return 'pruned';
}

/**
 * After a resumed launch: did agy actually resume? `resumed` once the new log
 * streams the expected id; `ignored` when agy logged that it ignored the flag
 * (the .db vanished between placement and launch); `pending` before the first
 * message (agy loads the conversation lazily).
 */
export function agyResumeOutcome(logText: string, conversationId: string): 'resumed' | 'ignored' | 'pending' {
  if (agyLogShowsIgnoredResume(logText)) return 'ignored';
  return parseAgyConversationIdFromLog(logText) === conversationId ? 'resumed' : 'pending';
}
