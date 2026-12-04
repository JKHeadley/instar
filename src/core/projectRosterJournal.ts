/**
 * Project roster daily record writer (docs/specs/project-roster-shadow-inventory.md, "Daily record"). Appends one run
 * per UTC date (plus one retry after an incomplete run) to a local JSON-lines file beside the registry it read, `.instar/state/project-roster-inventory.jsonl`.
 * Signal only: it opens no card, sends no alert and changes nothing. Off unless `chiefOfStaff.rosterInventoryJournal`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { buildRunLines, parseHistory, assembleRuns, toHistoryRow, type RunHeader } from './projectRosterHistory.js';
import { compareRosterInventory } from './projectRosterCompare.js';
import type { LocalRosterRead } from './projectRosterLocal.js';

export const ROSTER_HISTORY_FILE = 'project-roster-inventory.jsonl';
export const ROSTER_HISTORY_ROTATE_BYTES = 4 * 1024 * 1024;
export const ROSTER_HISTORY_ARCHIVES = 4;
/** How much of the file end is read to tell whether the last line is torn (the marker reads the whole file). */
const TAIL_BYTES = 64 * 1024;
/** One run per date, plus one retry when the first was incomplete. */
export const MAX_RUNS_PER_DATE = 2;

export interface RosterJournalDeps {
  stateDir: string;
  enabled(): boolean;
  machineId(): string | null;
  epoch(): number | null;
  read(): LocalRosterRead;
  now?: () => Date;
  log?: (message: string) => void;
  rotateBytes?: number;
}

export type RosterJournalOutcome = 'off' | 'already-recorded' | 'recorded' | 'write-failed';

export function rosterHistoryPath(stateDir: string): string { return path.join(stateDir, 'state', ROSTER_HISTORY_FILE); }

/** The current file and its archives, oldest first, for a reader. Missing archives are skipped. */
export function rosterHistoryFiles(stateDir: string): string[] {
  const base = rosterHistoryPath(stateDir);
  const out: string[] = [];
  for (let i = ROSTER_HISTORY_ARCHIVES; i >= 1; i--) if (fs.existsSync(`${base}.${i}`)) out.push(`${base}.${i}`);
  if (fs.existsSync(base)) out.push(base);
  return out;
}

/**
 * Read the current file and its archives as one consistent snapshot. A rotation between listing the files and reading
 * them could otherwise show a run twice or not at all, so each file's identity (inode and size) is taken before and
 * after the read; if the set changed, the read is retried once, and a second change is reported as `unstable`, never
 * as a gap in the history. The identity is listed again for the check, so a file created between the two listings also
 * changes it. A rewrite of the same file at the same size would not be seen; the writer only appends and
 * rotates, so that cannot happen here.
 */
export function readRosterHistorySnapshot(stateDir: string, warn?: (file: string, err: unknown) => void): { text: string; unreadableFiles: number; unstable: boolean } {
  const identity = () => rosterHistoryFiles(stateDir).map((f) => {
    try { const st = fs.statSync(f); return `${f}|${st.ino}|${st.size}`; } catch { return `${f}|gone`; /* @silent-fallback-ok: a vanished file changes the identity and forces the retry */ }
  }).join('\n');
  let last = { text: '', unreadableFiles: 0 };
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = identity();
    let text = ''; let unreadableFiles = 0;
    for (const f of rosterHistoryFiles(stateDir)) {
      try {
        text += fs.readFileSync(f, 'utf8');
        if (text.length > 0 && !text.endsWith('\n')) text += '\n';
      } catch (err) {
        /* @silent-fallback-ok: the snapshot reports unreadable files explicitly to callers */
        unreadableFiles++;
        warn?.(f, err);
      }
    }
    last = { text, unreadableFiles };
    if (identity() === before) return { ...last, unstable: false };
  }
  return { ...last, unstable: true };
}

export class ProjectRosterJournal {
  private markerDate: string | null = null;
  /** For markerDate: whether a complete run was recorded, and how many runs were. */
  private markerComplete = false;
  private markerRuns = 0;
  /** The newest run date before markerDate, so a same-day retry names the day before, not today. */
  private beforeMarker: string | null = null;
  private lastSeq = 0;
  private previousWriteFailed = false;
  private primed = false;

  constructor(private readonly d: RosterJournalDeps) {}

  private file(): string { return rosterHistoryPath(this.d.stateDir); }

  /** The last TAIL_BYTES of a file, without a partial first line, and whether the file ends mid-line. */
  private tail(f: string): { text: string; torn: boolean } | null {
    if (!fs.existsSync(f)) return null;
    const size = fs.statSync(f).size;
    if (size === 0) return { text: '', torn: false };
    const fd = fs.openSync(f, 'r');
    try {
      const len = Math.min(size, TAIL_BYTES);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      let text = buf.toString('utf8');
      const torn = !text.endsWith('\n');
      if (len < size) text = text.slice(text.indexOf('\n') + 1);
      return { text, torn };
    } finally { fs.closeSync(fd); }
  }

  /**
   * After a restart, read the files once to rebuild the date marker, the day's run count and completeness, and the
   * sequence number. Only a fully written (usable) run counts, so a partly written run is retried; a torn last line or an incomplete newest run
   * marks the next run's previousWriteFailed.
   */
  private prime(): void {
    if (this.primed) return;
    this.primed = true;
    try {
      // The whole current file and the newest archive are read (each rotates at 4 MB), so no run is cut by a read window.
      const f = this.file();
      const read = (file: string) => { try { const text = fs.readFileSync(file, 'utf8'); return { text, torn: text.length > 0 && !text.endsWith('\n') }; } catch { return null; /* @silent-fallback-ok: a missing file has no runs */ } };
      const cur = read(f);
      const parsed = parseHistory(cur?.text ?? '');
      const runs = assembleRuns(parsed.lines);
      // The newest archive is always read too: a rotation can put today's first run, or the day before, in `.1`.
      const arch = read(`${f}.1`);
      const archParsed = parseHistory(arch?.text ?? '');
      const usable = [...assembleRuns(archParsed.lines).eligible, ...runs.eligible];
      for (const l of [...archParsed.lines, ...parsed.lines]) if (l.seq > this.lastSeq) this.lastSeq = l.seq;
      for (const r of usable) if (!this.markerDate || r.date > this.markerDate) this.markerDate = r.date;
      const sameDay = usable.filter((r) => r.date === this.markerDate);
      this.markerRuns = sameDay.length;
      this.markerComplete = sameDay.some((r) => r.complete);
      for (const r of usable) if (r.date < (this.markerDate ?? '') && (!this.beforeMarker || r.date > this.beforeMarker)) this.beforeMarker = r.date;
      const newest = parsed.lines.length ? parsed.lines[parsed.lines.length - 1] : null;
      if (cur?.torn || (newest && runs.ineligible.some((x) => x.runId === newest.runId))) this.previousWriteFailed = true;
    } catch (e) {
      // @silent-fallback-ok: logged; an unreadable tail means the next run may repeat a date, which the reader's winner rule absorbs.
      this.d.log?.(`[roster-history] could not read the history tail: ${(e as Error)?.message}`);
    }
  }

  private rotateIfNeeded(pendingBytes: number): void {
    const f = this.file();
    let size = 0;
    try { size = fs.statSync(f).size; } catch { return; /* @silent-fallback-ok: no file yet, nothing to rotate */ }
    if (size === 0 || size + pendingBytes <= (this.d.rotateBytes ?? ROSTER_HISTORY_ROTATE_BYTES)) return;
    const oldest = `${f}.${ROSTER_HISTORY_ARCHIVES}`;
    if (fs.existsSync(oldest)) SafeFsExecutor.safeUnlinkSync(oldest, { operation: 'project-roster-history-rotate' });
    for (let i = ROSTER_HISTORY_ARCHIVES - 1; i >= 1; i--) if (fs.existsSync(`${f}.${i}`)) fs.renameSync(`${f}.${i}`, `${f}.${i + 1}`);
    fs.renameSync(f, `${f}.1`);
  }

  private enabled(): boolean {
    try { return this.d.enabled(); } catch { return false; /* @silent-fallback-ok: an unreadable switch is off */ }
  }

  /**
   * Whether a run would be written now: the record is on, and today has no run yet, or only one run that was
   * incomplete. That one retry lets a passing problem (a source failing or changing during the read) not use up the
   * day; the winner rule picks a complete run over an incomplete one. Cheap; reads nothing else.
   */
  due(): boolean {
    if (!this.enabled()) return false;
    this.prime();
    return this.allowed((this.d.now?.() ?? new Date()).toISOString().slice(0, 10));
  }

  private allowed(date: string): boolean {
    if (this.markerDate !== date) return true;
    return !this.markerComplete && this.markerRuns < MAX_RUNS_PER_DATE;
  }

  /** Record today's run if the record is on and today has none yet. Never throws. */
  record(): RosterJournalOutcome {
    if (!this.enabled()) return 'off';
    this.prime();
    const now = this.d.now?.() ?? new Date();
    const date = now.toISOString().slice(0, 10);
    if (!this.allowed(date)) return 'already-recorded';
    try {
      const read = this.d.read();
      const a = read.answer;
      const comparator = a.coverage.registry.state === 'current' && a.coverage.roster.state === 'current'
        ? compareRosterInventory(read.inputs.projects, read.inputs.bindings, a.rows)
        : null;
      const header: RunHeader = {
        date, writerMachine: this.d.machineId(), writerEpoch: this.d.epoch(), registryMachine: a.coverage.registryMachine,
        writtenAt: now.toISOString(), seq: this.lastSeq + 1, previousRunDate: this.markerDate === date ? this.beforeMarker : this.markerDate, previousWriteFailed: this.previousWriteFailed,
        complete: a.complete, counts: { ...a.counts }, comparator,
      };
      const lines = buildRunLines(randomUUID(), header, a.rows.map(toHistoryRow));
      fs.mkdirSync(path.dirname(this.file()), { recursive: true });
      const payload = lines.join('\n') + '\n';
      this.rotateIfNeeded(Buffer.byteLength(payload) + 1);
      // A torn last line from an earlier failed append is closed off first, so it can never swallow this run's first line.
      const t = this.tail(this.file());
      fs.appendFileSync(this.file(), (t && t.torn ? '\n' : '') + payload);
      this.lastSeq += 1;
      if (this.markerDate !== date) { this.beforeMarker = this.markerDate; this.markerDate = date; this.markerRuns = 0; this.markerComplete = false; }
      this.markerRuns += 1; this.markerComplete = this.markerComplete || a.complete;
      this.previousWriteFailed = false;
      return 'recorded';
    } catch (e) {
      // @silent-fallback-ok: logged, and the next run carries previousWriteFailed: true.
      this.previousWriteFailed = true;
      this.d.log?.(`[roster-history] run not recorded: ${(e as Error)?.message}`);
      return 'write-failed';
    }
  }
}
