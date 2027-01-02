import fs from 'node:fs';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import lockfile from 'proper-lockfile';
import { hostname } from 'node:os';
import { PROJECT_JOURNAL_MAX_BYTES, sanitizeMachineId, type JournalEntry } from './CoherenceJournal.js';
import { journalSourceSnapshot } from './CreationPlacementSnapshot.js';
import { HybridLogicalClock, type HlcTimestamp } from './HybridLogicalClock.js';
import { PROJECT_MOMENTUM_RECORD_KIND as kind, projectMomentumStoreSchema, MOMENTUM_AGENT_KEY } from './ProjectMomentumRecords.js';
import { validateReplicatedEnvelope } from './ReplicatedRecordEnvelope.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

type Source = NonNullable<ReturnType<typeof journalSourceSnapshot>>;
type Segment = {
  file: string; identity: string; digest: string; first: number; last: number;
  rows: Array<[number, JournalEntry]>;
};
const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const isArchive = (file: string) => /\.project-momentum-record\.\d+\.jsonl$/.test(file);
const isPeer = (file: string) => path.basename(path.dirname(file)) === 'peers';
const counters = { bumpSchemaReject() {}, bumpDroppedField() {}, bumpJailReject() {} };

function identify(file: string) {
  const s = fs.statSync(file, { bigint: true });
  if (!s.isFile()) throw new Error('Expected a project journal file');
  return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(':');
}

// The local stream is chronological. Replica files are consumed backwards, in
// directory order. Retain the first occurrence too, for Map insertion order.
function retain(entries: JournalEntry[], peer: boolean): Segment['rows'] {
  const earliest = new Map<string, number>();
  const winners = new Map<string, number>();
  const keep = new Set<number>();
  for (const [i, { data: d }] of entries.entries()) {
    const body = d.body as Record<string, unknown> | undefined;
    const h = d.hlc as HlcTimestamp | undefined;
    const key = d.conversationKey;
    const heartbeat = d.recordType === 'momentum-state' && key === MOMENTUM_AGENT_KEY && body?.kind === 'heartbeat';
    if (d.writerRole !== 'server' || d.op !== 'put' || !body || typeof key !== 'string'
      || typeof d.recordKey !== 'string' || typeof d.origin !== 'string'
      || !h || !Number.isSafeInteger(h.physical) || !Number.isSafeInteger(h.logical) || typeof h.node !== 'string'
      || (!heartbeat && d.recordType !== 'momentum-freshness') || body.receiptScan === 'unknown'
      || (peer && !validateReplicatedEnvelope(d, projectMomentumStoreSchema, counters).ok)) {
      keep.add(i);
      continue;
    }
    const id = JSON.stringify([key, d.recordType, d.recordKey, d.origin]);
    const prev = winners.get(id);
    if (prev === undefined) keep.add(i);
    if (prev === undefined || HybridLogicalClock.compare(h, entries[prev].data.hlc as HlcTimestamp) > 0) winners.set(id, i);
    const first = earliest.get(key);
    if (first === undefined || h.physical < (entries[first].data.hlc as HlcTimestamp).physical) earliest.set(key, i);
  }
  for (const i of earliest.values()) keep.add(i);
  for (const i of winners.values()) keep.add(i);
  return [...keep].sort((a, b) => a - b).map(i => [i, entries[i]]);
}

function parse(bytes: Buffer, file: string): JournalEntry[] {
  const lines = bytes.toString('utf8').split('\n');
  const rows: JournalEntry[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line) continue;
    try {
      const entry = JSON.parse(line) as JournalEntry;
      if (!Number.isSafeInteger(entry.seq) || entry.kind !== kind || !entry.data) throw new Error('Invalid project record');
      rows.push(entry);
    } catch (error) {
      // Only the local writer can have a torn last line in progress.
      if (!(error instanceof SyntaxError) || isArchive(file) || isPeer(file) || i !== lines.length - 1) throw error;
    }
  }
  if (isArchive(file) && !rows.length) throw new Error('Empty project archive');
  return isPeer(file) ? rows.reverse() : rows;
}

function segment(file: string, identity: string, bytes: Buffer, entries: JournalEntry[]): Segment {
  const peer = isPeer(file);
  const first = entries[peer ? entries.length - 1 : 0].seq;
  for (const [i, row] of entries.entries()) {
    if (row.seq !== first + (peer ? entries.length - 1 - i : i)) throw new Error('Missing project sequence');
  }
  return { file, identity, digest: digest(bytes), first, last: first + entries.length - 1, rows: retain(entries, peer) };
}

// A copied cache is never a local cursor, even when the same path exists on a new owner.
function binding(st: fs.BigIntStats) {
  return [hostname(), st.dev, st.ino, st.birthtimeNs].join(':');
}

/** Which saved file is there right now: undefined when there is none. */
function generation(file: string) {
  return fs.statSync(file, { bigint: true, throwIfNoEntry: false }) ? identify(file) : undefined;
}

function restore(file: string, limit: number): { parts: Segment[]; size: number; ends: Map<string, number>; from?: string } {
  const none: ReturnType<typeof restore> = { parts: [], size: 0, ends: new Map(), from: generation(file) };
  let fd: number;
  try {
    fd = fs.openSync(file, 'r');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return none;
    // It may hold ranges that nothing else proves: unread is not missing. The caller answers incomplete and writes nothing.
    throw error;
  }
  try {
    // One open file, so that a checkpoint renamed into place meanwhile does not look damaged.
    const st = fs.fstatSync(fd, { bigint: true });
    const size = Number(st.size);
    // A writer never publishes more than the entire reader budget.
    if (size > limit) return none;
    const raw = fs.readFileSync(fd, 'utf8');
    try {
      const payload = raw.slice(65);
      if (Buffer.byteLength(raw) !== size || raw.slice(0, 65) !== digest(payload) + '\n') throw new Error('Damaged project snapshot');
      const [saved, parts] = JSON.parse(payload);
      if (saved.version !== 2 || !Array.isArray(saved.ends) || saved.binding !== binding(st) || saved.file !== file || !Array.isArray(parts)) throw new Error('Foreign project snapshot');
      return { parts, size, ends: new Map<string, number>(saved.ends), from: none.from };
    } catch {
      // @silent-fallback-ok: old, foreign and damaged snapshots have no coverage. Replay originals within budget.
      return none;
    }
  } finally { fs.closeSync(fd); }
}

/** Returns true when another reader is saving, or has saved since this one read. Its state may be the newer one. */
function publish(file: string, parts: Segment[], saved: ReturnType<typeof restore>, stable: () => boolean, limit: number): boolean {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const serialized = JSON.stringify(parts);
    const tmp = file + '.' + randomUUID() + '.tmp';
    const fd = fs.openSync(tmp, 'wx', 0o600);
    let published = false;
    try {
      try {
        const header = { version: 2, ends: [...saved.ends], binding: binding(fs.fstatSync(fd, { bigint: true })), file };
        const payload = '[' + JSON.stringify(header) + ',' + serialized + ']';
        if (Buffer.byteLength(payload) + 65 > limit) return false;
        fs.writeFileSync(fd, digest(payload) + '\n' + payload);
        fs.fsyncSync(fd);
      } finally { fs.closeSync(fd); }
      let release: () => void;
      try {
        release = lockfile.lockSync(file, { stale: 10_000, realpath: false });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ELOCKED') return true;
        throw error;
      }
      // The server and its worker both save here. Under one lock, neither may replace a state that it has not read.
      try {
        if (generation(file) !== saved.from) return true;
        if (!stable()) return false;
        fs.renameSync(tmp, file);
        published = true;
        saved.from = generation(file);
      } finally { release(); }
    } finally {
      if (!published) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'discard unpublished project snapshot' });
    }
  } catch {
    // @silent-fallback-ok: the originals remain authoritative. A later read retries this optional cache write.
  }
  return false;
}

function foldPeers(rows: JournalEntry[]): MomentumUnionEntry[] {
  const groups = new Map<string, Map<string, MomentumUnionEntry>>();
  for (const row of rows) {
    const parsed = validateReplicatedEnvelope(row.data, projectMomentumStoreSchema, counters);
    if (!parsed.ok) continue;
    const { recordKey, origin, hlc, op } = parsed.envelope;
    let group = groups.get(recordKey);
    if (!group) groups.set(recordKey, group = new Map());
    const old = group.get(origin);
    if (!old || HybridLogicalClock.compare(hlc, old.data.hlc as HlcTimestamp) > 0) {
      group.set(origin, { origin, data: { ...parsed.storeFields, recordKey, origin, hlc, op } });
    }
  }
  return [...groups.values()].flatMap(group => [...group.values()]);
}

/** Read-only project views only. Spending and settlement always read the original union. */
export function readProjectHistory(stateDir: string, machineId: string, source: Source | null = journalSourceSnapshot(stateDir, kind, machineId),
  limit = PROJECT_JOURNAL_MAX_BYTES, retry = true): MomentumUnionRead {
  const incomplete: MomentumUnionRead = { complete: false, entries: [], reason: 'read-failed' };
  if (!source) return incomplete;
  try {
    const file = path.join(stateDir, 'cache', 'project-history', sanitizeMachineId(machineId) + '.snapshot');
    const own = source.files.filter(f => !isPeer(f)).reverse();
    const peers = source.files.filter(isPeer);
    const ordered = [...own, ...peers];
    const stamps = new Map(ordered.map(f => [f, identify(f)]));
    const stable = () => {
      const after = journalSourceSnapshot(stateDir, kind, machineId);
      return after?.version === source.version && after.files.length === source.files.length && after.files.every((f, i) =>
        f === source.files[i] && identify(f) === stamps.get(f));
    };
    const size = (f: string) => fs.statSync(f).size;
    const archives = ordered.filter(isArchive);
    const currentBytes = ordered.filter(f => !isArchive(f)).reduce((n, f) => n + size(f), 0);
    if (currentBytes > limit) return incomplete;
    // Verify the checkpoint independently of today's tail. A growing tail can
    // exhaust the view budget but must never erase a known archive boundary.
    const saved = restore(file, limit);
    const parts = new Map(saved.parts.map(p => [p.file, p]));
    if (saved.parts.some(p => !stamps.has(p.file))) return incomplete;
    const reusable = (f: string) => parts.get(f)?.identity === stamps.get(f);
    const missing = archives.filter(f => !reusable(f));
    const cost = currentBytes + saved.size + missing.reduce((n, f) => n + size(f), 0);
    const replay = cost > limit && source.bytes <= limit;
    // Above the raw ceiling, read at most one archive per pass (plus digest verification).
    const fits = replay || (cost <= limit && (source.bytes <= limit || missing.length <= 1));
    const next = missing[0];
    if (!fits && (!next || size(next) > Math.min(limit, 64 * 1024 * 1024))) return incomplete;
    const ranges = new Map<string, Array<[number, number]>>();
    const closed = new Map<string, number>();
    const local: MomentumUnionEntry[] = [];
    const remote: JournalEntry[] = [];
    let advanced = false;
    for (const f of ordered) {
      if (!fits && f !== next) continue;
      const hit = !replay && reusable(f) ? parts.get(f) : undefined;
      let rows: JournalEntry[];
      if (hit) {
        fs.accessSync(f, fs.constants.R_OK);
        rows = hit.rows.map(([, entry]) => entry);
      } else {
        if (isPeer(f) && size(f) > 64 * 1024 * 1024) return incomplete;
        const raw = fs.readFileSync(f);
        rows = parse(raw, f);
        // Check every replacement, including raw replay and intermediate
        // catch-up passes. Keep other stale segments as evidence until checked.
        const prior = parts.get(f);
        if (prior && (rows.length !== prior.last - prior.first + 1 ||
          rows[isPeer(f) ? rows.length - 1 : 0].seq !== prior.first)) return incomplete;
        if (isArchive(f) && !reusable(f)) {
          const part = segment(f, stamps.get(f)!, raw, rows);
          if (part.digest !== digest(fs.readFileSync(f))) return incomplete;
          parts.set(f, part);
          advanced = true;
        }
      }
      if (!fits) continue;
      if (rows.length) {
        const stream = f.replace(/\.\d+\.jsonl$/, '.jsonl');
        const spans = ranges.get(stream) ?? [];
        const first = hit?.first ?? rows[isPeer(f) ? rows.length - 1 : 0].seq;
        const last = hit?.last ?? rows[isPeer(f) ? 0 : rows.length - 1].seq;
        if (!hit && rows.some((row, i) => row.seq !== (isPeer(f) ? last - i : first + i))) return incomplete;
        spans.push([first, last]);
        if (isArchive(f)) closed.set(stream, Math.max(closed.get(stream) ?? 0, last));
        ranges.set(stream, spans);
      }
      for (const entry of rows) {
        if (isPeer(f)) remote.push(entry);
        else local.push({ data: entry.data, origin: String(entry.data.origin ?? machineId) });
      }
    }
    const commit = () => publish(file, archives.flatMap(f => parts.get(f) ?? []), saved, stable, limit);
    // Local project journals start at one and retain every archive. Check even
    // a single catch-up step before it can establish an incorrect first range.
    if (advanced && !fits) {
      let expected = 1;
      for (const f of own) {
        const part = parts.get(f);
        if (!part || !reusable(f)) break;
        if (part.first !== expected) return incomplete;
        expected = part.last + 1;
      }
      commit();
    }
    if (!fits || !stable()) return incomplete;
    // Archive and current names share a stream key, so rotation can cover
    // the last observed record even when there is no new current file yet.
    for (const stream of saved.ends.keys()) {
      if (!ranges.has(stream)) return incomplete;
    }
    for (const [stream, spans] of ranges) {
      spans.sort((a, b) => a[0] - b[0]);
      if (!isPeer(stream) && spans[0][0] !== 1) return incomplete;
      if (spans.some(([first], i) => i > 0 && first !== spans[i - 1][1] + 1)) return incomplete;
      const end = spans[spans.length - 1][1];
      const prior = saved.ends.get(stream);
      if (prior !== undefined && end < prior) return incomplete;
      if (end !== prior) {
        saved.ends.set(stream, end);
        // One saved record beyond the archives proves that a current file existed.
        // Later appends ride along with the next archive: rewriting the whole cache
        // for each of them would cost far more than it protects.
        if (prior === undefined || prior <= (closed.get(stream) ?? 0)) advanced = true;
      }
    }
    const entries = local.concat(foldPeers(remote));
    const again = () => retry ? readProjectHistory(stateDir, machineId, source, limit, false) : incomplete;
    if (advanced && commit()) return again();
    if (!stable()) return incomplete;
    // Another reader may have seen and saved a record that is gone again. Ask the saved state last, also when nothing was saved here.
    return generation(file) === saved.from ? { complete: true, entries } : again();
  } catch {
    // @silent-fallback-ok: a read or validation failure invalidates the entire count.
    return incomplete;
  }
}
