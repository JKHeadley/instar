/**
 * Project Momentum: Codex turn-end capture (docs/specs/project-momentum-registry-additions.md §6; CMT-2416), with the
 * S10 receipt envelope (docs/specs/project-momentum-s10-continuation.md §2).
 *
 * Codex reports no Stop hook to the server. Its turn ends are the `task_complete` event records in the session's
 * rollout file. This tails a rollout through a per-file byte cursor (machine-local, beside the turn-end queue) and
 * returns each completed turn once. The cursor moves only past complete lines; a partial last line waits.
 *
 * S10: the cursor also carries the open turn's envelope (`activeTurnId`), the markers seen in it so far and the turn
 * counter (`turnSeq`), so a turn that spans several polls keeps its markers (C06) and `commitThrough(offset)` saves the
 * envelope state as of that offset (R90). Each returned turn end carries its turn id, `turnSeq` and its scan (the
 * markers and `complete` or `unknown`); MomentumWakeReceipt resolves the scan against the delivery rows.
 */
// RULE 3: EXEMPT — reads Codex's own documented rollout JSONL event records (`event_msg` / `task_started` /
// `task_complete` / `turn_aborted`, `response_item` user messages), the same records CodexDeliveryObserver consumes; no
// screen-scraping or heuristic state detection.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { emptyScanState, feedCodexLine, type ScanState, type TurnScan } from './MomentumWakeReceipt.js';

export interface CodexTurnEnd {
  turnId: string;
  at: number;
  lastMessage: string | null;
  /** The byte offset just past this record's line. */
  offset: number;
  /** s10 §2: this capturing cursor's turn counter for the turn (per rollout file, per machine). */
  turnSeq?: number;
  /** s10 §2: the turn's marker scan, closed at its `task_complete` (or as unknown at a `turn_aborted`). */
  scan?: TurnScan;
}

const MAX_READ = 2 * 1024 * 1024;

interface Cursor { offset: number; ino: number; state?: ScanState }

function validState(v: unknown): ScanState | undefined {
  const s = v as ScanState | null;
  if (!s || typeof s !== 'object' || typeof s.turnSeq !== 'number' || !Array.isArray(s.markers)) return undefined;
  return { activeTurnId: typeof s.activeTurnId === 'string' ? s.activeTurnId : null, openedAt: typeof s.openedAt === 'number' ? s.openedAt : null, markers: s.markers.slice(0, 16), turnSeq: s.turnSeq, unknownReason: typeof s.unknownReason === 'string' ? s.unknownReason : null, openingText: typeof s.openingText === 'string' ? s.openingText : null, taskNotification: s.taskNotification === true, userHeads: Array.isArray(s.userHeads) ? s.userHeads.filter((h): h is string => typeof h === 'string').slice(0, 16) : [], lastTurnId: typeof s.lastTurnId === 'string' ? s.lastTurnId : null };
}

export class CodexRolloutTailer {
  constructor(private readonly cursorDir: string) { fs.mkdirSync(cursorDir, { recursive: true, mode: 0o700 }); }

  private cursorFile(rolloutPath: string): string {
    return path.join(this.cursorDir, `${crypto.createHash('sha256').update(rolloutPath).digest('hex').slice(0, 32)}.cursor`);
  }

  private read(rolloutPath: string): Cursor | null {
    try { const v = JSON.parse(fs.readFileSync(this.cursorFile(rolloutPath), 'utf8')); return typeof v.offset === 'number' && typeof v.ino === 'number' ? { offset: v.offset, ino: v.ino, state: validState(v.state) } : null; } catch { /* @silent-fallback-ok — no cursor yet (first look at this rollout) or an unreadable one is null by contract: poll() then starts at the rollout's current end and writes a fresh cursor, never replaying old turn ends */ return null; }
  }

  private write(rolloutPath: string, v: Cursor): void {
    const f = this.cursorFile(rolloutPath);
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 });
    fs.renameSync(tmp, f);
  }

  /** s10 §2: the cursor's committed offset and inode for a rollout, or null when there is none yet. */
  cursorOf(rolloutPath: string): { offset: number; ino: number } | null {
    const c = this.read(rolloutPath);
    return c ? { offset: c.offset, ino: c.ino } : null;
  }

  /** s10 §4.1: the rollout's current end (its size) and inode, sampled now; null when it cannot be read. */
  sampleEnd(rolloutPath: string): { size: number; ino: number } | null {
    try { const st = fs.statSync(rolloutPath); return { size: st.size, ino: st.ino }; } catch { return null; } // @silent-fallback-ok: an unreadable rollout is capture-unavailable to the caller, never an end
  }

  /**
   * s10 §2: establish the cursor at the rollout's current end when there is none (or the file was replaced), so a wake
   * minted afterwards always lands after the cursor. True once a cursor exists for this file's inode.
   */
  establish(rolloutPath: string): boolean {
    let st: fs.Stats;
    try { st = fs.statSync(rolloutPath); } catch { return false; } // @silent-fallback-ok: no file, no cursor: the binding stays in S7 mode
    const cur = this.read(rolloutPath);
    if (cur && cur.ino === st.ino && cur.offset <= st.size) return true;
    try { this.write(rolloutPath, { offset: st.size, ino: st.ino, state: emptyScanState(0) }); return true; } catch { return false; } // @silent-fallback-ok: an unwritable cursor leaves the binding in S7 mode
  }

  /**
   * s10 §4.1 freshest-record rule (post-cap 2, GPT v-2): read the rollout from the cursor to its current end without
   * committing, and say whether a newer turn opened there (an unread `task_started`, or an envelope already open in the
   * cursor). 'none' = the newest record is still the last captured turn end; 'unknown' = it could not be read.
   */
  peekTurnAfter(rolloutPath: string, triggeringTurnId?: string | null): 'newer-turn' | 'none' | 'unknown' {
    const cur = this.read(rolloutPath);
    if (!cur) return 'unknown';
    if (cur.state?.activeTurnId) return 'newer-turn';
    // The cursor's last closed turn must be the delivery's triggering turn: a different one is a newer record (reviewer 5).
    if (triggeringTurnId && cur.state && cur.state.lastTurnId !== triggeringTurnId) return cur.state.lastTurnId ? 'newer-turn' : 'unknown';
    let st: fs.Stats;
    try { st = fs.statSync(rolloutPath); } catch { return 'unknown'; } // @silent-fallback-ok: unreadable is unknown (the working reading stands)
    if (st.ino !== cur.ino || st.size < cur.offset) return 'unknown';
    if (st.size === cur.offset) return 'none';
    const len = Math.min(st.size - cur.offset, MAX_READ);
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(rolloutPath, 'r');
    try { fs.readSync(fd, buf, 0, len, cur.offset); } finally { fs.closeSync(fd); }
    const text = buf.toString('utf8');
    if (/"type"\s*:\s*"task_started"/.test(text)) return 'newer-turn';
    return len < st.size - cur.offset ? 'unknown' : 'none';
  }

  /**
   * New turn ends since the cursor. A first look at a file starts at its current end (history before the session
   * was seen is not replayed). `commit` must be called with the returned offset once the turn ends are queued.
   */
  poll(rolloutPath: string): { ends: CodexTurnEnd[]; commit: () => void; commitThrough: (offset: number) => void } {
    let st: fs.Stats;
    try { st = fs.statSync(rolloutPath); } catch { return { ends: [], commit: () => {}, commitThrough: () => {} }; }
    const cur = this.read(rolloutPath);
    if (!cur || cur.ino !== st.ino || cur.offset > st.size) {
      const v = { offset: st.size, ino: st.ino, state: emptyScanState(0) };
      return { ends: [], commit: () => this.write(rolloutPath, v), commitThrough: () => {} };
    }
    if (cur.offset === st.size) return { ends: [], commit: () => {}, commitThrough: () => {} };
    const fd = fs.openSync(rolloutPath, 'r');
    const ends: CodexTurnEnd[] = [];
    // The scanner state after each returned end (the envelope is closed there), so commitThrough(end.offset) saves it.
    const stateAt = new Map<number, ScanState>();
    const scan: ScanState = cur.state ? { ...cur.state, markers: [...cur.state.markers] } : emptyScanState(0);
    let offset = cur.offset;
    try {
      const buf = Buffer.alloc(Math.min(st.size - cur.offset, MAX_READ));
      const n = fs.readSync(fd, buf, 0, buf.length, cur.offset);
      let start = 0;
      // A single line longer than the whole window would never move the cursor: skip past it (its tail fails to
      // parse on the next read and is skipped too), so later turn ends are still read. An open turn is then unknown.
      if (n === MAX_READ && buf.subarray(0, n).indexOf(0x0a) < 0) { offset = cur.offset + n; if (scan.activeTurnId) scan.unknownReason = scan.unknownReason ?? 'line-over-window'; }
      for (;;) {
        const nl = buf.indexOf(0x0a, start);
        if (nl < 0 || nl >= n) break;
        const line = buf.subarray(start, nl).toString('utf8');
        start = nl + 1;
        offset = cur.offset + start;
        if (!line) continue;
        let closed: TurnScan | null = null;
        try { closed = feedCodexLine(scan, line); } catch { closed = null; } // @silent-fallback-ok: the scanner never throws; a defect reads as no close, and the turn's next envelope line closes it as unknown
        let ev: { type?: unknown; timestamp?: unknown; payload?: { type?: unknown; turn_id?: unknown; last_agent_message?: unknown } } | null = null;
        if (line.includes('task_complete')) { try { ev = JSON.parse(line); } catch { ev = null; } } // @silent-fallback-ok: a corrupt rollout line is skipped; the next turn end still arrives
        if (!ev || ev.type !== 'event_msg' || ev.payload?.type !== 'task_complete') {
          // A turn closed by a turn_aborted or an early task_started is a scan, not a turn end (Codex writes no
          // task_complete for it). Its markers and its unknown reason are carried into the next turn, so the next turn
          // end's receipt reads unknown and a wake it carried stays held (R84). It takes no turnSeq of its own, so the
          // receipts' sequence shows no gap for it.
          if (closed) {
            scan.markers = [...closed.markers, ...scan.markers].slice(0, 16);
            scan.unknownReason = scan.unknownReason ?? closed.unknownReason ?? 'carried-unknown';
            scan.turnSeq = closed.turnSeq - 1;
          }
          continue;
        }
        const at = typeof ev.timestamp === 'string' ? Date.parse(ev.timestamp) : NaN;
        const turnId = typeof ev.payload.turn_id === 'string' ? ev.payload.turn_id : `offset-${offset}`;
        ends.push({
          turnId,
          at: Number.isFinite(at) ? at : Date.now(),
          lastMessage: typeof ev.payload.last_agent_message === 'string' ? ev.payload.last_agent_message : null,
          offset,
          ...(closed ? { turnSeq: closed.turnSeq, scan: { ...closed, turnId } } : {}),
        });
        stateAt.set(offset, { ...scan, markers: [...scan.markers] });
      }
    } finally { fs.closeSync(fd); }
    const v: Cursor = { offset, ino: st.ino, state: { ...scan, markers: [...scan.markers] } };
    return {
      ends,
      commit: () => this.write(rolloutPath, v),
      // Per end: the envelope state saved as of that offset, so a restart resumes inside the right turn (R90).
      commitThrough: (o: number) => this.write(rolloutPath, { offset: o, ino: st.ino, state: stateAt.get(o) ?? v.state }),
    };
  }
}
