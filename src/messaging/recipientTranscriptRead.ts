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
import { CLAUDE_CODE_FRAMEWORK } from '../core/frameworkFacts.js';

const CHUNK_BYTES = 1024 * 1024;
/** Past this much tail without reaching the delivery time, the answer is unknown. */
const MAX_SCAN_BYTES = 32 * 1024 * 1024;
/** Entries this much older than the delivery end the scan (clock and write skew). */
const EARLIER_MARGIN_MS = 2 * 60_000;
const TIMESTAMP_RE = /"timestamp":"(\d{4}-\d\d-\d\dT[\d:.]+Z)"/g;

/**
 * true: `needle` is in the transcript. false: the file was written after `sinceMs`
 * and the scan reached entries older than `sinceMs` (or the start of the file)
 * without finding it. null: cannot tell (no file, unreadable, nothing written since
 * delivery, or the tail since delivery is larger than the scan bound).
 */
export function transcriptHolds(transcriptPath: string, needle: string, sinceMs: number): boolean | null {
  if (!needle || !Number.isFinite(sinceMs)) return null;
  let fd: number | null = null;
  try {
    const st = fs.statSync(transcriptPath);
    // Nothing written since delivery: the session may be idle or this may not be the
    // file it now writes (a new conversation id). Cannot tell, so no resend or bounce.
    if (st.mtimeMs < sinceMs) return null;
    const size = st.size;
    fd = fs.openSync(transcriptPath, 'r');
    const overlap = Buffer.byteLength(needle);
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
      if (text.includes(needle)) return true;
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

/** The few fields of a session record the read check uses. */
export interface ReadCheckSession {
  id: string;
  tmuxSession: string;
  framework?: string;
  claudeSessionId?: string;
  cwd?: string;
}

/**
 * Was a delivered message read? `true` read, `false` not read, `null` cannot tell.
 *
 * - The session it was typed into is still running: its transcript answers
 *   (Claude Code sessions only; any other framework cannot tell).
 * - It was typed into a pinned session that has since ended or been replaced
 *   (a restart or an account move gives a new session id): the ended session's
 *   own transcript can still show it was read. An ended session of another
 *   framework cannot tell, as while it ran. Otherwise it was not read, so the
 *   retry path fails it as "session ended" and the sender is told. Before this,
 *   such a message stayed "delivered" with nobody told.
 * - No pin and no running session: cannot tell (unchanged).
 */
export function recipientReadVerdict(opts: {
  name: string | undefined;
  pin: string | undefined;
  running: ReadonlyArray<ReadCheckSession>;
  pinnedRecord: () => ReadCheckSession | null;
  transcriptRead: (s: ReadCheckSession & { claudeSessionId: string }) => boolean | null;
}): boolean | null {
  const isClaude = (s: ReadCheckSession): s is ReadCheckSession & { claudeSessionId: string } =>
    (s.framework ?? CLAUDE_CODE_FRAMEWORK) === CLAUDE_CODE_FRAMEWORK && !!s.claudeSessionId;
  const live = opts.running.find((x) => x.tmuxSession === opts.name && (!opts.pin || x.id === opts.pin));
  if (live) return isClaude(live) ? opts.transcriptRead(live) : null;
  if (!opts.pin) return null;
  let ended: ReadCheckSession | null = null;
  try { ended = opts.pinnedRecord(); } catch { /* @silent-fallback-ok: an unreadable record means the old transcript cannot vouch */ }
  // An ended session of another framework could not vouch while it ran either
  // (cannot tell above), so its end says nothing new: still cannot tell. Answering
  // "not read" here bounced every message a Codex session had long since answered
  // the moment it restarted (31 and 76 false notices on 12 Dec). Ended records are
  // pruned (an hour for a killed one), so with the record gone the session now
  // running under the same name stands in for its framework.
  const otherFramework = (s: ReadCheckSession | null | undefined) => !!s && (s.framework ?? CLAUDE_CODE_FRAMEWORK) !== CLAUDE_CODE_FRAMEWORK;
  if (otherFramework(ended ?? opts.running.find((x) => x.tmuxSession === opts.name))) return null;
  if (ended && isClaude(ended) && opts.transcriptRead(ended) === true) return true;
  return false;
}
