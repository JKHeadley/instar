/**
 * The durable turn-end queue for Project Momentum (docs/specs/project-momentum-registry-additions.md §6).
 *
 * The Stop hook path only appends: one small JSON line per turn end, synchronously, so the hook adds nothing
 * measurable to its latency and an event is never lost to a crash before processing. A consumer runs
 * asynchronously after the hook has returned. It reads from a durable byte cursor, processes each event, and
 * advances the cursor only after the event's next assessment has been written, so an event picked up but not
 * finished before a stop is processed again on restart. Processing is idempotent per event id.
 *
 * Machine-local by design: turn ends happen on the machine running the session, and the records the consumer
 * writes are replicated through the momentum journal.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export interface TurnEndEvent {
  id: string;
  conversationKey: string;
  tmuxSession: string;
  framework: string;
  at: number;
  /** The session's last message, if the hook carried it (scrubbed before any record is written). */
  lastMessage: string | null;
  claudeSessionId: string | null;
  // ── s10 §2 (docs/specs/project-momentum-s10-continuation.md): optional; an older queue line without them is assessed
  // exactly as before (R72). The matcher's scan is written into the line BEFORE the transcript or rollout cursor commits.
  /** The Codex `turn_id` or the Claude `promptId` of the turn that ended. */
  turnId?: string;
  /** The capturing cursor's turn counter (per binding, per capturing machine). */
  turnSeq?: number;
  /** The turn's marker scan (MomentumWakeReceipt.TurnScan), resolved against the delivery rows at assessment. */
  receipt?: import('./MomentumWakeReceipt.js').TurnScan;
  /** Claude: the server-derived transcript path. */
  transcriptPath?: string;
  /** Codex: the rollout the turn end came from. */
  rolloutPath?: string;
  /** The instar session incarnation that ended the turn. */
  instarSessionId?: string;
  /** The Stop payload disagreed with the derived binding (§2). */
  bindingMismatch?: boolean;
  /** s10 §5 background hold, computed here at capture on the owning machine. */
  backgroundHold?: { kind: 'subagent' | 'background-task'; startedAt: number; untilMs: number; taskKey?: string } | null;
}

const MAX_LINE = 64 * 1024;
const MAX_FILE = 32 * 1024 * 1024;

export class MomentumTurnEndQueue {
  private readonly file: string;
  private readonly cursorFile: string;
  private consuming = false;

  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = path.join(dir, 'turn-ends.jsonl');
    this.cursorFile = path.join(dir, 'turn-ends.cursor');
  }

  /** Append one event. Synchronous and small; a failure is swallowed so it can never break the hook. */
  append(e: Omit<TurnEndEvent, 'id'>): string | null {
    try {
      const ev: TurnEndEvent = { ...e, id: crypto.randomUUID(), lastMessage: e.lastMessage ? e.lastMessage.slice(0, 16_000) : null };
      const line = JSON.stringify(ev);
      if (line.length > MAX_LINE) return null;
      fs.appendFileSync(this.file, line + '\n', { mode: 0o600 });
      return ev.id;
    } catch { return null; } // @silent-fallback-ok: a lost turn end is caught by the next turn end or the stopgap; the hook must not fail
  }

  private readCursor(): number {
    try { const n = Number(fs.readFileSync(this.cursorFile, 'utf8').trim()); return Number.isFinite(n) && n >= 0 ? n : 0; } catch { return 0; }
  }

  private writeCursor(n: number): void {
    const tmp = `${this.cursorFile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, String(n), { mode: 0o600 });
    fs.renameSync(tmp, this.cursorFile);
  }

  /**
   * Process pending events in order. `handle` must return true only once the event's assessment is durably
   * written; false (or a throw) stops this run at that event, and the next run retries it. Returns the count handled.
   */
  async consume(handle: (e: TurnEndEvent) => Promise<boolean>, maxEvents = 200): Promise<number> {
    if (this.consuming) return 0;
    this.consuming = true;
    try {
      let size = 0;
      try { size = fs.statSync(this.file).size; } catch { /* @silent-fallback-ok — the queue file is created by the first append, so no file means nothing pending; the cursor is not moved, so any other stat failure is simply retried at the next drain */ return 0; }
      let cursor = this.readCursor();
      if (cursor > size) cursor = 0; // the file was compacted underneath us: start over (handling is idempotent)
      if (cursor === size) { this.compactIfDone(size); return 0; }
      const fd = fs.openSync(this.file, 'r');
      let handled = 0;
      try {
        const buf = Buffer.alloc(Math.min(size - cursor, 4 * 1024 * 1024));
        const n = fs.readSync(fd, buf, 0, buf.length, cursor);
        const text = buf.subarray(0, n).toString('utf8');
        let offset = cursor;
        for (const line of text.split('\n')) {
          const lineBytes = Buffer.byteLength(line, 'utf8') + 1;
          if (offset + lineBytes > cursor + n) break; // a partial last line: wait for the rest
          if (handled >= maxEvents) break;
          if (line.trim()) {
            let ev: TurnEndEvent | null = null;
            try { ev = JSON.parse(line) as TurnEndEvent; } catch (err) {
              momentumDegradationReporter.report({ feature: 'ProjectMomentum.turnEndQueue.parse', primary: 'Parse a complete turn-end line from the durable queue', fallback: 'Skip the line and advance the cursor past it', reason: `turn-end line did not parse (${lineBytes} bytes; ${err instanceof Error ? err.name : 'error'})`, impact: 'This turn end is not assessed; the project is assessed at its next turn end or re-assessment instead.' });
              ev = null;
            }
            if (ev && typeof ev.id === 'string') {
              let ok = false;
              try { ok = await handle(ev); } catch { ok = false; }
              if (!ok) break; // retry from here next time
              handled++;
            }
          }
          offset += lineBytes;
          this.writeCursor(offset);
        }
      } finally { fs.closeSync(fd); }
      return handled;
    } finally { this.consuming = false; }
  }

  /**
   * s10 §4.1 (internal D2): is any turn-end line for this conversation still waiting past the cursor? Read-only. An
   * unreadable queue answers true (a cancel must never race its own pending receipt).
   */
  pendingFor(conversationKey: string): boolean {
    let size = 0;
    try { size = fs.statSync(this.file).size; } catch { return false; } // @silent-fallback-ok: no queue file is nothing pending (the first append creates it)
    const cursor = this.readCursor();
    if (cursor >= size) return false;
    try {
      const fd = fs.openSync(this.file, 'r');
      try {
        const len = Math.min(size - cursor, 8 * 1024 * 1024);
        const buf = Buffer.alloc(len);
        const n = fs.readSync(fd, buf, 0, len, cursor);
        const needle = JSON.stringify(conversationKey);
        for (const line of buf.subarray(0, n).toString('utf8').split('\n')) if (line.includes(`"conversationKey":${needle}`)) return true;
        return len < size - cursor; // an unread tail past the window may hold one
      } finally { fs.closeSync(fd); }
    } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.turnEndQueue.pendingFor', primary: 'Read the durable turn-end queue past its cursor', fallback: 'Answer that a turn end may still be waiting', reason: `queue read failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'A held delivery is not cancelled on this pass; it is re-checked at the next read-spacing.' });
      return true;
    }
  }

  /** Once everything is consumed and the file has grown large, start a fresh file and reset the cursor. */
  private compactIfDone(size: number): void {
    if (size < MAX_FILE) return;
    try {
      const tmp = `${this.file}.${process.pid}.empty`;
      fs.writeFileSync(tmp, '', { mode: 0o600 });
      // Only swap if nothing was appended since the size we consumed to; otherwise try again next run.
      if (fs.statSync(this.file).size !== size) { try { fs.renameSync(tmp, `${tmp}.discard`); } catch { /* ignore */ } return; }
      fs.renameSync(tmp, this.file);
      this.writeCursor(0);
    } catch { /* @silent-fallback-ok: an uncompacted file only grows; the cursor still reads correctly */ }
  }
}
