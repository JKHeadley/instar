/**
 * Project Momentum: Codex turn-end capture (docs/specs/project-momentum-registry-additions.md §6; CMT-2416).
 *
 * Codex reports no Stop hook to the server. Its turn ends are the `task_complete` event records in the session's
 * rollout file. This tails a rollout through a per-file byte cursor (machine-local, beside the turn-end queue) and
 * returns each completed turn once. The cursor moves only past complete lines; a partial last line waits.
 */
// RULE 3: EXEMPT — reads Codex's own documented rollout JSONL event records (`event_msg` / `task_complete`), the
// same records CodexDeliveryObserver consumes; no screen-scraping or heuristic state detection.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface CodexTurnEnd { turnId: string; at: number; lastMessage: string | null; /** The byte offset just past this record's line. */ offset: number }

const MAX_READ = 2 * 1024 * 1024;

export class CodexRolloutTailer {
  constructor(private readonly cursorDir: string) { fs.mkdirSync(cursorDir, { recursive: true, mode: 0o700 }); }

  private cursorFile(rolloutPath: string): string {
    return path.join(this.cursorDir, `${crypto.createHash('sha256').update(rolloutPath).digest('hex').slice(0, 32)}.cursor`);
  }

  private read(rolloutPath: string): { offset: number; ino: number } | null {
    try { const v = JSON.parse(fs.readFileSync(this.cursorFile(rolloutPath), 'utf8')); return typeof v.offset === 'number' && typeof v.ino === 'number' ? v : null; } catch { /* @silent-fallback-ok — no cursor yet (first look at this rollout) or an unreadable one is null by contract: poll() then starts at the rollout's current end and writes a fresh cursor, never replaying old turn ends */ return null; }
  }

  private write(rolloutPath: string, v: { offset: number; ino: number }): void {
    const f = this.cursorFile(rolloutPath);
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 });
    fs.renameSync(tmp, f);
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
      const v = { offset: st.size, ino: st.ino };
      return { ends: [], commit: () => this.write(rolloutPath, v), commitThrough: () => {} };
    }
    if (cur.offset === st.size) return { ends: [], commit: () => {}, commitThrough: () => {} };
    const fd = fs.openSync(rolloutPath, 'r');
    const ends: CodexTurnEnd[] = [];
    let offset = cur.offset;
    try {
      const buf = Buffer.alloc(Math.min(st.size - cur.offset, MAX_READ));
      const n = fs.readSync(fd, buf, 0, buf.length, cur.offset);
      let start = 0;
      // A single line longer than the whole window would never move the cursor: skip past it (its tail fails to
      // parse on the next read and is skipped too), so later turn ends are still read.
      if (n === MAX_READ && buf.subarray(0, n).indexOf(0x0a) < 0) offset = cur.offset + n;
      for (;;) {
        const nl = buf.indexOf(0x0a, start);
        if (nl < 0 || nl >= n) break;
        const line = buf.subarray(start, nl).toString('utf8');
        start = nl + 1;
        offset = cur.offset + start;
        if (!line) continue;
        let ev: { type?: unknown; timestamp?: unknown; payload?: { type?: unknown; turn_id?: unknown; last_agent_message?: unknown } };
        try { ev = JSON.parse(line); } catch { continue; } // @silent-fallback-ok: a corrupt rollout line is skipped; the next turn end still arrives
        if (ev.type !== 'event_msg' || ev.payload?.type !== 'task_complete') continue;
        const at = typeof ev.timestamp === 'string' ? Date.parse(ev.timestamp) : NaN;
        ends.push({
          turnId: typeof ev.payload.turn_id === 'string' ? ev.payload.turn_id : `offset-${offset}`,
          at: Number.isFinite(at) ? at : Date.now(),
          lastMessage: typeof ev.payload.last_agent_message === 'string' ? ev.payload.last_agent_message : null,
          offset,
        });
      }
    } finally { fs.closeSync(fd); }
    const v = { offset, ino: st.ino };
    return { ends, commit: () => this.write(rolloutPath, v), commitThrough: (o: number) => this.write(rolloutPath, { offset: o, ino: st.ino }) };
  }
}
