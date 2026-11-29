/**
 * Project roster daily record: the line format and the pure reader (docs/specs/project-roster-shadow-inventory.md,
 * "Daily record"). A run is one or more JSON lines sharing a runId. The reader picks one winning run per UTC date and
 * registry machine, then works out which discrepancies appeared, persisted or stopped being seen. It is a signal only:
 * it decides nothing and changes nothing.
 */
import { createHash } from 'node:crypto';
import type { InventoryRow, RosterInventoryClass } from './projectRosterInventory.js';

export const HISTORY_LINE_MAX_BYTES = 64 * 1024;
export const HISTORY_FORMAT_VERSION = 1;

/** One row as the daily record keeps it: about 100 bytes, no titles or goals. */
export interface HistoryRow {
  class: RosterInventoryClass;
  subReasons?: string[];
  /** The conversation key, or null for a row that has none (a malformed key is in keySha). */
  key: string | null;
  /** SHA-256 hex of the full raw malformed key: a correlation id, not a privacy measure. */
  keySha?: string;
  projects: string[];
  closed?: string;
}

export interface RunHeader {
  date: string; // UTC YYYY-MM-DD
  writerMachine: string | null;
  writerEpoch: number | null;
  registryMachine: string | null;
  writtenAt: string;
  seq: number;
  previousRunDate: string | null;
  previousWriteFailed: boolean;
  complete: boolean;
  counts: Record<string, number>;
  /** The independent join's verdict for this run (development-agent stage), or null when it did not run. */
  comparator: { match: boolean; mismatches: number; compared: number; skipped: number } | null;
}

export interface HistoryLine extends RunHeader {
  v: number;
  runId: string;
  chunkIndex: number;
  chunkCount: number;
  manifest: string;
  rows: HistoryRow[];
}

export interface HistoryRun extends RunHeader { runId: string; rows: HistoryRow[] }

/** Rows that describe a disagreement between the two lists. `both` agrees, and `unknown-source` proves nothing. */
const NOT_DISCREPANCY: ReadonlySet<string> = new Set(['both', 'unknown-source']);

export function toHistoryRow(r: InventoryRow): HistoryRow {
  const out: HistoryRow = { class: r.class, key: r.conversationKey, projects: r.projects.map((p) => p.id).sort() };
  if (r.subReasons && r.subReasons.length > 0) out.subReasons = [...r.subReasons];
  if (r.storedKeySha256) out.keySha = r.storedKeySha256;
  if (r.closedRegistryMatch) out.closed = r.closedRegistryMatch.id;
  return out;
}

function canonical(header: RunHeader, rows: HistoryRow[]): string {
  return JSON.stringify({ header, rows });
}

/** The manifest digest of a whole run, over its header and every row in order. */
export function manifestOf(header: RunHeader, rows: HistoryRow[]): string {
  return createHash('sha256').update(canonical(header, rows)).digest('hex');
}

/** Split one run into lines no larger than maxBytes each (a single oversized row still gets its own line). */
export function buildRunLines(runId: string, header: RunHeader, rows: HistoryRow[], maxBytes = HISTORY_LINE_MAX_BYTES): string[] {
  const manifest = manifestOf(header, rows);
  const lineFor = (chunk: HistoryRow[], index: number, count: number) =>
    JSON.stringify({ v: HISTORY_FORMAT_VERSION, runId, chunkIndex: index, chunkCount: count, manifest, ...header, rows: chunk } satisfies HistoryLine);
  const chunks: HistoryRow[][] = [];
  let current: HistoryRow[] = [];
  // Measure with a placeholder count wide enough for any real one, so the final line is never larger than measured.
  for (const row of rows) {
    const trial = [...current, row];
    if (current.length > 0 && Buffer.byteLength(lineFor(trial, 99999, 99999)) > maxBytes) { chunks.push(current); current = [row]; } else current = trial;
  }
  chunks.push(current);
  return chunks.map((c, i) => lineFor(c, i, chunks.length));
}

function isLine(v: unknown): v is HistoryLine {
  const l = v as Partial<HistoryLine> | null;
  return !!l && typeof l === 'object' && l.v === HISTORY_FORMAT_VERSION && typeof l.runId === 'string' && typeof l.manifest === 'string'
    && Number.isInteger(l.chunkIndex) && Number.isInteger(l.chunkCount) && (l.chunkCount as number) > 0
    && typeof l.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.date) && typeof l.writtenAt === 'string' && typeof l.seq === 'number'
    && typeof l.complete === 'boolean' && Array.isArray(l.rows) && (l.registryMachine === null || typeof l.registryMachine === 'string');
}

/** Parse the JSONL text; unparsable or foreign lines are counted, never guessed at. */
export function parseHistory(text: string): { lines: HistoryLine[]; malformed: number } {
  const lines: HistoryLine[] = [];
  let malformed = 0;
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    try { const v = JSON.parse(raw); if (isLine(v)) lines.push(v); else malformed++; } catch { malformed++; /* @silent-fallback-ok: counted in `malformed` */ }
  }
  return { lines, malformed };
}

/** Reassemble runs. A run is eligible only when every chunk is present once and the manifest digest matches. */
export interface IneligibleRun { runId: string; reason: 'missing-chunk' | 'manifest-mismatch' | 'inconsistent'; date: string; registryMachine: string | null }

export function assembleRuns(lines: HistoryLine[]): { eligible: HistoryRun[]; ineligible: IneligibleRun[] } {
  const byRun = new Map<string, HistoryLine[]>();
  for (const l of lines) { const a = byRun.get(l.runId) ?? []; a.push(l); byRun.set(l.runId, a); }
  const eligible: HistoryRun[] = [];
  const ineligible: IneligibleRun[] = [];
  for (const [runId, parts] of byRun) {
    const count = parts[0].chunkCount;
    const bad = (reason: IneligibleRun['reason']) => ineligible.push({ runId, reason, date: parts[0].date, registryMachine: parts[0].registryMachine });
    const byIndex = new Map<number, HistoryLine>();
    let dup = false;
    for (const p of parts) { if (byIndex.has(p.chunkIndex)) dup = true; else byIndex.set(p.chunkIndex, p); }
    // Every line must agree on the run's shape, and each index 0..count-1 must appear exactly once.
    if (dup || parts.some((p) => p.chunkCount !== count || p.manifest !== parts[0].manifest || p.date !== parts[0].date
      || p.registryMachine !== parts[0].registryMachine || p.chunkIndex < 0 || p.chunkIndex >= count)) { bad('inconsistent'); continue; }
    const ordered: HistoryLine[] = [];
    for (let i = 0; i < count; i++) { const p = byIndex.get(i); if (p) ordered.push(p); }
    if (ordered.length !== count) { bad('missing-chunk'); continue; }
    const first = ordered[0];
    const header: RunHeader = {
      date: first.date, writerMachine: first.writerMachine, writerEpoch: first.writerEpoch, registryMachine: first.registryMachine,
      writtenAt: first.writtenAt, seq: first.seq, previousRunDate: first.previousRunDate, previousWriteFailed: first.previousWriteFailed,
      complete: first.complete, counts: first.counts, comparator: first.comparator,
    };
    const rows = ordered.flatMap((p) => p.rows);
    if (manifestOf(header, rows) !== first.manifest) { bad('manifest-mismatch'); continue; }
    eligible.push({ ...header, runId, rows });
  }
  return { eligible, ineligible };
}

/** One winning run per (date, registryMachine): complete first, then newest writtenAt and seq, then writer id. */
export function pickWinners(runs: HistoryRun[]): HistoryRun[] {
  const best = new Map<string, HistoryRun>();
  const better = (a: HistoryRun, b: HistoryRun): boolean => {
    if (a.complete !== b.complete) return a.complete;
    if (a.writtenAt !== b.writtenAt) return a.writtenAt > b.writtenAt;
    if (a.seq !== b.seq) return a.seq > b.seq;
    return String(a.writerMachine ?? '') > String(b.writerMachine ?? '');
  };
  for (const r of runs) {
    const k = `${r.date}|${r.registryMachine ?? ''}`;
    const cur = best.get(k);
    if (!cur || better(r, cur)) best.set(k, r);
  }
  return [...best.values()].sort((a, b) => (a.date === b.date ? String(a.registryMachine ?? '').localeCompare(String(b.registryMachine ?? '')) : a.date.localeCompare(b.date)));
}

const GAP = '\u0000gap';
function gapRun(date: string, registryMachine: string | null): HistoryRun {
  return { date, registryMachine, runId: GAP, rows: [], complete: false, writerMachine: null, writerEpoch: null, writtenAt: '', seq: 0, previousRunDate: null, previousWriteFailed: false, counts: {}, comparator: null };
}

/** A discrepancy's identity: its class, its key (or the malformed key's hash) and its project set. */
export function discrepancyId(r: HistoryRow): string {
  return `${r.class}|${r.key ?? `sha:${r.keySha ?? ''}`}|${r.projects.join(',')}`;
}

export type StopReason = 'closed' | 're-linked' | 'class-changed' | 'none-seen';

export interface RunTransitions {
  date: string;
  /** null for a date that has only unusable runs: a history gap, during which nothing ends. */
  runId: string | null;
  complete: boolean;
  /** Whole UTC days between this run and the previous winner for the same registry machine, minus one; 0 = none missed. */
  gapDaysBefore: number;
  appeared: string[];
  persisted: string[];
  stopped: Array<{ id: string; reason: StopReason }>;
  notReObserved: string[];
}

export interface MachineHistory { registryMachine: string | null; runs: RunTransitions[]; open: string[] }

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

function stopReason(gone: HistoryRow, now: HistoryRow[]): StopReason {
  if (now.some((r) => r.closed !== undefined && gone.projects.includes(r.closed))) return 'closed';
  const goneKey = gone.key ?? `sha:${gone.keySha ?? ''}`;
  // Only a row that links the project to another key in the registry counts; a binding pulling it into a conflict does not.
  if (now.some((r) => (r.class === 'both' || r.class === 'registry-only') && (r.key ?? `sha:${r.keySha ?? ''}`) !== goneKey && r.projects.some((p) => gone.projects.includes(p)))) return 're-linked';
  if (gone.key !== null && now.some((r) => r.key === gone.key && r.class !== gone.class)) return 'class-changed';
  return 'none-seen';
}

/**
 * Work out transitions for each registry machine from its winning runs, in date order. Only a complete run can end a
 * discrepancy; an incomplete run, or a missing date, leaves an open discrepancy as `not re-observed`.
 */
export function historyTransitions(winners: HistoryRun[], unusable: Array<Pick<IneligibleRun, 'date' | 'registryMachine'>> = []): MachineHistory[] {
  const byMachine = new Map<string, HistoryRun[]>();
  for (const r of winners) { const k = r.registryMachine ?? ''; const a = byMachine.get(k) ?? []; a.push(r); byMachine.set(k, a); }
  // A date with only unusable runs is a gap entry: an empty, incomplete run, so open discrepancies stay not re-observed.
  for (const u of unusable) {
    const k = u.registryMachine ?? ''; const a = byMachine.get(k) ?? [];
    if (!a.some((r) => r.date === u.date)) { a.push({ ...gapRun(u.date, u.registryMachine) }); byMachine.set(k, a); }
  }
  const out: MachineHistory[] = [];
  for (const [k, runs] of byMachine) {
    runs.sort((a, b) => a.date.localeCompare(b.date));
    const open = new Map<string, HistoryRow>();
    const result: RunTransitions[] = [];
    let prevDate: string | null = null;
    for (const run of runs) {
      const seen = new Map<string, HistoryRow>();
      for (const row of run.rows) if (!NOT_DISCREPANCY.has(row.class)) seen.set(discrepancyId(row), row);
      const t: RunTransitions = { date: run.date, runId: run.runId === GAP ? null : run.runId, complete: run.complete, gapDaysBefore: prevDate ? Math.max(0, daysBetween(prevDate, run.date) - 1) : 0, appeared: [], persisted: [], stopped: [], notReObserved: [] };
      for (const [id, row] of seen) { if (open.has(id)) t.persisted.push(id); else t.appeared.push(id); open.set(id, row); }
      for (const [id, row] of open) {
        if (seen.has(id)) continue;
        if (run.complete) { t.stopped.push({ id, reason: stopReason(row, run.rows) }); open.delete(id); } else t.notReObserved.push(id);
      }
      for (const a of [t.appeared, t.persisted, t.notReObserved]) a.sort();
      t.stopped.sort((a, b) => a.id.localeCompare(b.id));
      result.push(t);
      prevDate = run.date;
    }
    out.push({ registryMachine: k === '' ? null : k, runs: result, open: [...open.keys()].sort() });
  }
  return out.sort((a, b) => String(a.registryMachine ?? '').localeCompare(String(b.registryMachine ?? '')));
}

/** The whole read: parse, assemble, pick winners, transitions. */
export function readHistory(text: string): { machines: MachineHistory[]; runs: number; ineligible: number; malformedLines: number; winners: Array<Pick<HistoryRun, 'date' | 'registryMachine' | 'runId' | 'complete' | 'writtenAt' | 'counts' | 'comparator' | 'previousRunDate' | 'previousWriteFailed'>> } {
  const { lines, malformed } = parseHistory(text);
  const { eligible, ineligible } = assembleRuns(lines);
  const winners = pickWinners(eligible);
  return {
    machines: historyTransitions(winners, ineligible), runs: eligible.length, ineligible: ineligible.length, malformedLines: malformed,
    winners: winners.map((w) => ({ date: w.date, registryMachine: w.registryMachine, runId: w.runId, complete: w.complete, writtenAt: w.writtenAt, counts: w.counts, comparator: w.comparator, previousRunDate: w.previousRunDate, previousWriteFailed: w.previousWriteFailed })),
  };
}
