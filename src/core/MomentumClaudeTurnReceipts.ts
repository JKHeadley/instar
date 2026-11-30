/**
 * Project Momentum S10: the Claude Code transcript receipt tailer (docs/specs/project-momentum-s10-continuation.md §2).
 *
 * The binding is derived on the server, never read from the Stop payload (F10):
 * - the Claude session id comes from instar's own session record (`claudeSessionId`, found by tmux name);
 * - the transcript path is `<account config home>/projects/<cwd encoded as Claude Code encodes it>/<id>.jsonl`, and its
 *   realpath must stay inside that `projects/<cwd>` directory;
 * - the Stop payload's `session_id` and `transcript_path` must equal the derived values, or the scan is unknown
 *   (`binding-mismatch` evidence).
 *
 * A per-transcript cursor (`project-momentum/claude-cursors/`) advances at every Stop and holds the open prompt's id, its
 * markers and the turn counter. A first look with no cursor scans back over the last 2 MB from the first complete line.
 * The cursor commits only after the queue line carrying the scan is appended (§2: the matcher result goes into the
 * queue line before the cursor commits).
 */
// RULE 3: EXEMPT — reads Claude Code's own transcript JSONL records (the same records foldCleanStop reads); no
// screen-scraping or heuristic state detection.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { closeClaudeTurn, emptyScanState, feedClaudeLine, type ScanState, type TurnScan } from './MomentumWakeReceipt.js';
import { openBackgroundTasks } from '../monitoring/foldCleanStop.js';

const WINDOW = 2 * 1024 * 1024;

/** Claude Code's project-directory encoding of a cwd (every non-alphanumeric character becomes '-'). */
export function encodeClaudeCwd(cwd: string): string { return path.resolve(cwd).replace(/[^a-zA-Z0-9]/g, '-'); }

export interface DerivedClaudeBinding { claudeSessionId: string; transcriptPath: string; projectDir: string }

/** The server-derived binding for a Claude session, or null when instar's own record has no Claude session id yet. */
export function deriveClaudeBinding(r: { claudeSessionId?: string | null; cwd?: string | null; configHome?: string | null }): DerivedClaudeBinding | null {
  if (!r.claudeSessionId || !/^[A-Za-z0-9-]{8,80}$/.test(r.claudeSessionId) || !r.cwd || !r.configHome) return null;
  const projectDir = path.join(r.configHome, 'projects', encodeClaudeCwd(r.cwd));
  return { claudeSessionId: r.claudeSessionId, transcriptPath: path.join(projectDir, `${r.claudeSessionId}.jsonl`), projectDir };
}

/** The realpath check (R79): the transcript must resolve inside its `projects/<cwd>` directory. */
export function transcriptInsideProject(b: DerivedClaudeBinding): boolean {
  try {
    const real = fs.realpathSync(b.transcriptPath);
    const dir = fs.realpathSync(b.projectDir);
    return real.startsWith(dir + path.sep) && path.dirname(real) === dir;
  } catch { return false; } // @silent-fallback-ok: an unresolvable path is a binding mismatch (scan unknown), never a match
}

interface Cursor { offset: number; ino: number; state: ScanState }

export interface ClaudeStopScan {
  /** The closed turn's scan, or an unknown scan with its reason. */
  scan: TurnScan;
  /** The offset the cursor commits to once the queue line is appended. */
  commit: () => void;
  /** The derived transcript path (carried in the queue line). */
  transcriptPath: string;
  /** The Stop payload disagreed with the derived binding (`binding-mismatch` evidence). */
  bindingMismatch: boolean;
  /** §5: background tasks started in this turn and still open at its Stop (foldCleanStop's reading of the turn's records). */
  backgroundTasksStarted: number;
}

export class ClaudeTranscriptReceipts {
  constructor(private readonly cursorDir: string) { fs.mkdirSync(cursorDir, { recursive: true, mode: 0o700 }); }

  private cursorFile(p: string): string { return path.join(this.cursorDir, `${crypto.createHash('sha256').update(p).digest('hex').slice(0, 32)}.cursor`); }

  private read(p: string): Cursor | null {
    try {
      const v = JSON.parse(fs.readFileSync(this.cursorFile(p), 'utf8')) as Cursor;
      return typeof v.offset === 'number' && typeof v.ino === 'number' && v.state && Array.isArray(v.state.markers) ? v : null;
    } catch { return null; } // @silent-fallback-ok: no cursor yet is a first look (scan back over the window)
  }

  private write(p: string, v: Cursor): void {
    const f = this.cursorFile(p);
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 });
    fs.renameSync(tmp, f);
  }

  /** s10 §4.1: the transcript's current end, sampled now; null when it cannot be read. */
  sampleEnd(transcriptPath: string): { size: number; ino: number } | null {
    try { const st = fs.statSync(transcriptPath); return { size: st.size, ino: st.ino }; } catch { return null; } // @silent-fallback-ok: unreadable is capture-unavailable to the caller
  }

  cursorOf(transcriptPath: string): { offset: number; ino: number } | null {
    const c = this.read(transcriptPath);
    return c ? { offset: c.offset, ino: c.ino } : null;
  }

  /**
   * Scan the transcript up to its current end at a Stop and close the open turn. `payload` is the Stop hook's own
   * `session_id` / `transcript_path`, compared against the derived binding, never used to find the file.
   */
  scanAtStop(b: DerivedClaudeBinding, payload: { sessionId: string | null; transcriptPath: string | null }, stopAt: number): ClaudeStopScan {
    const unknown = (reason: string, mismatch = false): ClaudeStopScan => ({
      scan: { turnId: 'unknown', turnSeq: 0, turnOpenedAt: null, turnEndAt: stopAt, markers: [], scan: 'unknown', unknownReason: reason },
      commit: () => {}, transcriptPath: b.transcriptPath, bindingMismatch: mismatch, backgroundTasksStarted: 0,
    });
    const mismatch = (payload.sessionId !== null && payload.sessionId !== b.claudeSessionId) || (payload.transcriptPath !== null && path.resolve(payload.transcriptPath) !== path.resolve(b.transcriptPath));
    if (!transcriptInsideProject(b)) return unknown('transcript-outside-project', true);
    let st: fs.Stats;
    try { st = fs.statSync(b.transcriptPath); } catch { return unknown('transcript-unreadable'); }
    const cur = this.read(b.transcriptPath);
    const fresh = !cur || cur.ino !== st.ino || cur.offset > st.size;
    const start = fresh ? Math.max(0, st.size - WINDOW) : cur!.offset;
    const state: ScanState = fresh ? emptyScanState(cur && cur.ino === st.ino ? cur.state.turnSeq : 0) : { ...cur!.state, markers: [...cur!.state.markers] };
    const len = Math.min(st.size - start, WINDOW);
    let buf = Buffer.alloc(0);
    if (len > 0) {
      const fd = fs.openSync(b.transcriptPath, 'r');
      try { buf = Buffer.alloc(len); fs.readSync(fd, buf, 0, len, start); } finally { fs.closeSync(fd); }
    }
    let i = 0;
    if (fresh && start > 0) { const nl = buf.indexOf(0x0a); if (nl < 0) return unknown('no-line-boundary'); i = nl + 1; } // from the first complete line boundary
    let offset = start + i;
    // Where the closing turn's own records begin in the buffer (a first look reads history before it).
    let turnStartIdx = i;
    for (;;) {
      const nl = buf.indexOf(0x0a, i);
      if (nl < 0) break;
      const before = state.activeTurnId;
      feedClaudeLine(state, buf.subarray(i, nl).toString('utf8'), b.claudeSessionId, JSON.parse, { historyScan: fresh });
      if (fresh && state.activeTurnId !== before) turnStartIdx = i;
      i = nl + 1;
      offset = start + i;
    }
    // A read that did not reach the transcript's end (a turn larger than the window) is unknown (§1).
    const reachedEnd = start + len === st.size;
    if (!reachedEnd) state.unknownReason = state.unknownReason ?? 'read-short';
    if (mismatch) state.unknownReason = state.unknownReason ?? 'binding-mismatch';
    const scan = closeClaudeTurn(state, stopAt);
    const v: Cursor = { offset, ino: st.ino, state };
    let bg = 0;
    // Only the closing turn's own records count (a first look reads history before it, R118).
    try { bg = openBackgroundTasks(buf.subarray(turnStartIdx).toString('utf8')); } catch { bg = 0; } // @silent-fallback-ok: an unreadable chunk holds no background task (the wake goes out as before)
    return { scan, commit: () => this.write(b.transcriptPath, v), transcriptPath: b.transcriptPath, bindingMismatch: mismatch, backgroundTasksStarted: bg };
  }

  /** Read from the cursor to the end without committing (the shared body of the peek and the idle catch-up). */
  private tail(b: DerivedClaudeBinding): { text: string; end: number; cur: Cursor } | null {
    const cur = this.read(b.transcriptPath);
    if (!cur) return null;
    let st: fs.Stats;
    try { st = fs.statSync(b.transcriptPath); } catch { return null; } // @silent-fallback-ok: unreadable is unknown to the caller
    if (st.ino !== cur.ino || st.size < cur.offset) return null;
    const len = Math.min(st.size - cur.offset, WINDOW);
    if (len === 0) return { text: '', end: cur.offset, cur };
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(b.transcriptPath, 'r');
    try { fs.readSync(fd, buf, 0, len, cur.offset); } finally { fs.closeSync(fd); }
    const lastNl = buf.lastIndexOf(0x0a);
    if (lastNl < 0) return { text: '', end: cur.offset, cur };
    return { text: buf.subarray(0, lastNl + 1).toString('utf8'), end: cur.offset + lastNl + 1, cur };
  }

  /** s10 §4.1 freshest-record rule: did a new prompt open past the cursor (a turn not yet stopped)? */
  peekTurnAfter(b: DerivedClaudeBinding, triggeringTurnId?: string | null): 'newer-turn' | 'none' | 'unknown' {
    const t = this.tail(b);
    if (!t) return 'unknown';
    if (t.cur.state.activeTurnId) return 'newer-turn';
    // The cursor's last closed turn must be the delivery's triggering turn (reviewer 5).
    if (triggeringTurnId && t.cur.state.lastTurnId !== triggeringTurnId) return t.cur.state.lastTurnId ? 'newer-turn' : 'unknown';
    return /"type"\s*:\s*"user"/.test(t.text) && /"promptId"/.test(t.text) ? 'newer-turn' : 'none';
  }

  /**
   * s10 §4.1 (GPT r5-2): Claude writes records after a Stop (system records). With no new prompt or queued record past
   * the cursor, capture is caught up through the end, so the cursor moves there (nothing in that tail is a turn).
   */
  catchUpIdle(b: DerivedClaudeBinding): boolean {
    const t = this.tail(b);
    if (!t) return false;
    if (t.end === t.cur.offset) return true;
    if (/"type"\s*:\s*"user"/.test(t.text) || /queued_command/.test(t.text) || t.cur.state.activeTurnId) return false;
    try { this.write(b.transcriptPath, { ...t.cur, offset: t.end }); return true; } catch { return false; } // @silent-fallback-ok: an unwritten cursor is not caught up (no cancel)
  }
}
