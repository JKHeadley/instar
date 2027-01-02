/**
 * Rung 6 part B: did a recipient session actually take a message in?
 *
 * "Delivered" only proves the server typed the message into the session's pane.
 * On 8 Dec 2026 two GOs were marked delivered and never entered the receiving
 * session (Studio Turns b6b4e820 to One Decision Card; the Chief's 22:10 order to
 * Loose Ends), costing 18 and 29 minutes. The session's own transcript is the
 * record of what entered its context, so the message id appearing there is the
 * read proof.
 *
 * Reads backwards from the end of the file in bounded chunks and stops once it
 * passes entries older than the delivery, so a large transcript costs only the
 * tail written since. Never throws.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveFrameworkTranscriptPath } from '../core/FrameworkSessionStore.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { rolloutPartitionHint } from '../providers/adapters/openai-codex/observability/sessionPaths.js';

const CHUNK_BYTES = 1024 * 1024;
/** Past this much tail without reaching the delivery time, the answer is unknown. */
const MAX_SCAN_BYTES = 32 * 1024 * 1024;
/** Entries this much older than the delivery end the scan (clock and write skew). */
const EARLIER_MARGIN_MS = 2 * 60_000;
/** A long text is pasted in pieces: the mark between two of them, as the file holds it, can stand inside a number. */
const PIECE_MARK_RE = /\\n<\/pasted_content id=\\"[0-9a-f]+\\">(?:\\n)+(?:<pasted_content id=\\"[0-9a-f]+\\">\\n)?/g;
const PIECE_MARK_MAX_BYTES = 200;
const TIMESTAMP_RE = /"timestamp":"(\d{4}-\d\d-\d\dT[\d:.]+Z)"/g;

/**
 * true: the head of message `messageId` is in the transcript. The bare number is no proof: it
 * also stands in a list of messages that the session itself asked for. false: the file was written after `sinceMs`
 * and the scan reached entries older than `sinceMs` (or the start of the file)
 * without finding it. null: cannot tell (no file, unreadable, nothing written since
 * delivery, or the tail since delivery is larger than the scan bound).
 */
export function transcriptHolds(transcriptPath: string, messageId: string, sinceMs: number): boolean | null {
  if (!messageId || !Number.isFinite(sinceMs)) return null;
  const needle = `| id: ${messageId}`; // as MessageFormatter writes every head
  let fd: number | null = null;
  try {
    const st = fs.statSync(transcriptPath);
    // Nothing written since delivery: the session may be idle or this may not be the
    // file it now writes (a new conversation id). Cannot tell, so no resend or bounce.
    if (st.mtimeMs < sinceMs) return null;
    const size = st.size;
    fd = fs.openSync(transcriptPath, 'r');
    const overlap = Buffer.byteLength(needle) + PIECE_MARK_MAX_BYTES;
    let end = size;
    let scanned = 0;
    while (end > 0) {
      if (scanned >= MAX_SCAN_BYTES) return null;
      const start = Math.max(0, end - CHUNK_BYTES);
      // Read a little past `end` so a needle split across two chunks is still seen.
      const readEnd = Math.min(size, end + overlap);
      const buf = Buffer.alloc(readEnd - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      const text = buf.toString('utf8');
      if (text.includes(needle) || text.replace(PIECE_MARK_RE, '').includes(needle)) return true;
      scanned += end - start;
      let earliest = Infinity;
      for (const m of text.matchAll(TIMESTAMP_RE)) {
        const t = Date.parse(m[1]);
        if (Number.isFinite(t) && t < earliest) earliest = t;
      }
      if (earliest < sinceMs - EARLIER_MARGIN_MS) return false;
      end = start;
    }
    return false;
  } catch {
    return null; // @silent-fallback-ok: unknown keeps today's behaviour (the message stays delivered)
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: close after read */ } }
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The live copy of a Claude Code session's transcript. A session that moved to
 * another subscription login keeps its id, and the old login's folder keeps a
 * stale copy, so the most recently written copy is the one the session writes.
 */
export function findLiveClaudeTranscript(sessionId: string, projectDir: string, homeDir: string = os.homedir()): string | null {
  if (!UUID_RE.test(sessionId)) return null;
  const candidates = [resolveFrameworkTranscriptPath({ framework: CLAUDE_CODE_FRAMEWORK, sessionId, projectDir, homeDir })];
  try {
    for (const ent of fs.readdirSync(homeDir, { withFileTypes: true })) {
      if (ent.isDirectory() && /^\.claude-[A-Za-z0-9._-]+$/.test(ent.name)) {
        candidates.push(resolveFrameworkTranscriptPath({ framework: CLAUDE_CODE_FRAMEWORK, sessionId, projectDir, homeDir, configHome: path.join(homeDir, ent.name) }));
      }
    }
  } catch { /* @silent-fallback-ok: an unreadable home leaves the default candidate */ }
  let best: string | null = null;
  let bestMs = -Infinity;
  for (const c of candidates) {
    try {
      const st = fs.statSync(c);
      if (st.isFile() && st.mtimeMs > bestMs) { best = c; bestMs = st.mtimeMs; }
    } catch { /* @silent-fallback-ok: absent candidate */ }
  }
  return best;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * The file names of a rollout day folder. A folder's time changes when a file is added or
 * removed, so an unchanged folder is not read again: every waiting message asks for the same
 * few folders every 15 seconds, and one can hold thousands of files. A folder that changed
 * within the last two seconds is not kept, because a second change could carry the same time.
 */
const dayFolders = new Map<string, { mtimeMs: number; names: string[] }>();
const MAX_DAY_FOLDERS = 200;
function namesInDayFolder(dir: string): string[] {
  const { mtimeMs } = fs.statSync(dir);
  const known = dayFolders.get(dir);
  if (known?.mtimeMs === mtimeMs) return known.names;
  const names = fs.readdirSync(dir);
  dayFolders.delete(dir);
  if (Date.now() - mtimeMs > 2_000) {
    if (dayFolders.size >= MAX_DAY_FOLDERS) dayFolders.clear();
    dayFolders.set(dir, { mtimeMs, names });
  }
  return names;
}

/**
 * The live copy of a Codex session's rollout. Instar runs Codex under per-account
 * homes (`~/.codex-<name>`) as well as `~/.codex`, and files them under the LOCAL
 * day the CONVERSATION began, so only the days around the session's start and around
 * the date in the thread id are listed in each home (a sessions tree holds thousands
 * of files; it is never walked). A resumed session starts days after its conversation. A session
 * moved between accounts can leave a stale copy behind, so the most recently
 * written match wins. null when the id is malformed, the start time is unknown,
 * or no copy is found.
 */
export function findLiveCodexRollout(threadId: string, startedAt: string | undefined, homeDir: string = os.homedir()): string | null {
  if (!UUID_RE.test(threadId)) return null;
  const startMs = startedAt ? Date.parse(startedAt) : NaN;
  if (!Number.isFinite(startMs)) return null;
  const homes = [path.join(homeDir, '.codex')];
  try {
    for (const ent of fs.readdirSync(homeDir, { withFileTypes: true })) {
      if (ent.isDirectory() && /^\.codex-[A-Za-z0-9._-]+$/.test(ent.name)) homes.push(path.join(homeDir, ent.name));
    }
  } catch { /* @silent-fallback-ok: an unreadable home leaves the default candidate */ }
  const startDays = [-1, 0, 1].map((k) => {
    const d = new Date(startMs + k * 86_400_000);
    return path.join(String(d.getFullYear()), pad2(d.getMonth() + 1), pad2(d.getDate()));
  });
  const days = new Set([...startDays, ...(rolloutPartitionHint(threadId) ?? []).map((day) => path.normalize(day))]);
  const suffix = `-${threadId}.jsonl`;
  let best: string | null = null;
  let bestMs = -Infinity;
  for (const home of homes) {
    for (const day of days) {
      const dir = path.join(home, 'sessions', day);
      let names: string[] = [];
      try { names = namesInDayFolder(dir); } catch { continue; /* @silent-fallback-ok: absent day folder */ }
      for (const f of names) {
        if (!f.startsWith('rollout-') || !f.endsWith(suffix)) continue;
        try {
          const st = fs.statSync(path.join(dir, f));
          if (st.isFile() && st.mtimeMs > bestMs) { best = path.join(dir, f); bestMs = st.mtimeMs; }
        } catch { /* @silent-fallback-ok: vanished between list and stat */ }
      }
    }
  }
  return best;
}

/** The few fields of a session record the read check uses. */
export interface ReadCheckSession {
  id: string;
  tmuxSession: string;
  framework?: string;
  /** The Claude Code session id, or for Codex the Codex thread id. */
  claudeSessionId?: string;
  cwd?: string;
  /** ISO start time; picks the Codex rollout's day folder. */
  startedAt?: string;
}

/** The transcript file the read check reads for a session: Codex rollout or Claude transcript. */
export function findSessionTranscript(
  s: ReadCheckSession & { claudeSessionId: string },
  projectDir: string,
  homeDir: string = os.homedir(),
): string | null {
  return s.framework === CODEX_CLI_FRAMEWORK
    ? findLiveCodexRollout(s.claudeSessionId, s.startedAt, homeDir)
    : findLiveClaudeTranscript(s.claudeSessionId, s.cwd ?? projectDir, homeDir);
}

/**
 * Was a delivered message read? `true` read, `false` not read, `null` cannot tell.
 *
 * - The session it was typed into is still running: its transcript answers
 *   (Claude Code transcripts and Codex rollouts; any other framework cannot tell).
 * - It was typed into a pinned session that has since ended or been replaced
 *   (a restart or an account move gives a new session id): the ended session's
 *   own transcript can still show it was read. An ended Codex session answers
 *   from its rollout exactly as a running one does (not found = cannot tell);
 *   an ended session of any other framework cannot tell, as while it ran.
 *   An ended Claude session whose transcript does not show it was not read, so
 *   the retry path fails it as "session ended" and the sender is told.
 * - No pin and no running session: cannot tell (unchanged).
 */
export function recipientReadVerdict(opts: {
  name: string | undefined;
  pin: string | undefined;
  running: ReadonlyArray<ReadCheckSession>;
  pinnedRecord: () => ReadCheckSession | null;
  transcriptRead: (s: ReadCheckSession & { claudeSessionId: string }) => boolean | null;
}): boolean | null {
  const fw = (s: ReadCheckSession) => s.framework ?? CLAUDE_CODE_FRAMEWORK;
  const readable = (s: ReadCheckSession): s is ReadCheckSession & { claudeSessionId: string } =>
    (fw(s) === CLAUDE_CODE_FRAMEWORK || fw(s) === CODEX_CLI_FRAMEWORK) && !!s.claudeSessionId;
  const live = opts.running.find((x) => x.tmuxSession === opts.name && (!opts.pin || x.id === opts.pin));
  if (live) {
    if (!readable(live)) return null;
    const seen = opts.transcriptRead(live);
    // A running Codex session queues input typed during a turn and writes it to the
    // rollout only when the turn ends, so its absence mid-turn proves nothing: only
    // a positive read counts until the session has ended.
    return fw(live) === CODEX_CLI_FRAMEWORK && seen === false ? null : seen;
  }
  if (!opts.pin) return null;
  let ended: ReadCheckSession | null = null;
  try { ended = opts.pinnedRecord(); } catch { /* @silent-fallback-ok: an unreadable record means the old transcript cannot vouch */ }
  // A non-Claude session's end says nothing new: a Codex one answers from its own
  // rollout (unknown stays unknown), any other framework cannot tell. Answering
  // "not read" here bounced every message a Codex session had long since answered
  // the moment it restarted (31 and 76 false notices on 12 Dec). Ended records are
  // pruned (an hour for a killed one), so with the record gone the session now
  // running under the same name stands in for its framework.
  const standIn = ended ?? opts.running.find((x) => x.tmuxSession === opts.name);
  if (standIn && fw(standIn) !== CLAUDE_CODE_FRAMEWORK) return ended && readable(ended) ? opts.transcriptRead(ended) : null;
  if (ended && readable(ended) && opts.transcriptRead(ended) === true) return true;
  return false;
}
