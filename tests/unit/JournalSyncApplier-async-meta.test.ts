// safe-git-allow: test fixture cleanup uses fs.rmSync on tmp dirs only.
// safe-fs-allow: test fixture cleanup uses fs.rmSync on tmp dirs only.
/**
 * The peer meta sidecar written off the main thread (asyncMetaWrite). The 12 Dec 2026 Studio
 * stall: JournalSyncApplier.persistMeta held the event loop 4,492 ms during a main check. These
 * prove a slow disk no longer blocks the loop, the replica is still durable first, and the file
 * ends with the newest meta after back-to-back applies.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { withinLimit } from '../helpers/elapsedBound.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { JOURNAL_KINDS, type JournalEntry, type JournalFs } from '../../src/core/CoherenceJournal.js';

let tmpDir: string;
beforeEach(() => { tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-sync-async-meta-')); });
afterEach(() => { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* best-effort */ } });

const PEER = 'm_peer123';
const peers = () => path.join(tmpDir, 'state', 'coherence-journal', 'peers');
const metaFile = () => path.join(peers(), `${PEER}.meta.json`);
const replica = () => path.join(peers(), `${PEER}.topic-placement.jsonl`);
function placement(seq: number): JournalEntry {
  return { seq, ts: new Date(1_700_000_000_000 + seq * 1000).toISOString(), machine: PEER, kind: 'topic-placement', topic: 100, data: { owner: PEER, epoch: seq, reason: 'placed' } };
}
const lastHeld = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8')).kinds['topic-placement'].lastHeldSeq as number;

/** node:fs through the applier's seam, with overrides for fault injection. */
function fsWith(over: Partial<JournalFs>): JournalFs {
  return {
    openSync: fs.openSync, writeSync: fs.writeSync, fdatasyncSync: fs.fdatasyncSync, closeSync: fs.closeSync,
    existsSync: fs.existsSync, statSync: fs.statSync, renameSync: fs.renameSync, writeFileSync: fs.writeFileSync,
    readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, truncateSync: fs.truncateSync, mkdirSync: fs.mkdirSync,
    readSync: fs.readSync, ...over,
  };
}

/** A real write held back until `release()`, so the test controls how long the "disk" takes. */
function slowDisk() {
  const writes: string[] = [];
  let release!: () => void;
  let gate = new Promise<void>((r) => { release = r; });
  const impl = async (tmp: string, data: string, finalPath: string) => {
    writes.push(data);
    await gate;
    await fs.promises.writeFile(tmp, data);
    await fs.promises.rename(tmp, finalPath);
  };
  return { impl, writes, release: () => { release(); gate = Promise.resolve(); } };
}

describe('JournalSyncApplier asyncMetaWrite', () => {
  it('a slow meta write does not block the event loop; the replica is durable before apply returns', async () => {
    const disk = slowDisk();
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    const res = a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1), placement(2)] }]);
    expect(res.applied).toBe(2);
    // The replica bytes are on disk before apply returned (ack-after-durable unchanged).
    expect(fs.readFileSync(replica(), 'utf8').trim().split('\n')).toHaveLength(2);
    // The meta write is still held by the slow disk, yet the loop turns.
    let turned = false;
    await new Promise<void>((r) => setImmediate(() => { turned = true; r(); }));
    expect(turned).toBe(true);
    // Only the synchronous incarnation fence is on disk (written before the first row); the per-kind meta is not.
    expect(JSON.parse(fs.readFileSync(metaFile(), 'utf8')).kinds['topic-placement']).toBeUndefined();
    // The running state comes from memory, not the unwritten file.
    expect(a.getAdvertState()[PEER]?.['topic-placement']).toBeDefined();
    disk.release();
    expect(await a.flushMeta(5000)).toBe('persisted');
    expect(lastHeld(metaFile())).toBe(2);
  });

  it('back-to-back applies never overlap writes and the file ends with the newest meta', async () => {
    const disk = slowDisk();
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2)] }]);
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(3)] }]);
    // One write in flight; only the newest waiting meta is queued behind it (the middle one is skipped).
    expect(disk.writes).toHaveLength(1);
    disk.release();
    expect(await a.flushMeta(5000)).toBe('persisted');
    expect(disk.writes).toHaveLength(2);
    expect(JSON.parse(disk.writes[1]).kinds['topic-placement'].lastHeldSeq).toBe(3);
    expect(lastHeld(metaFile())).toBe(3);
    // A fresh applier (the next boot) reads the landed meta and treats a resend as duplicates.
    const next = new JournalSyncApplier({ stateDir: tmpDir });
    const again = next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(3)] }]);
    expect(again).toMatchObject({ applied: 0, duplicates: 1 });
  });

  it('flushMeta gives up at its bound instead of hanging when the disk never answers', async () => {
    const disk = slowDisk();
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    const started = Date.now();
    expect(await a.flushMeta(200)).toBe('timeout');
    expect(Date.now() - started).toBeLessThan(withinLimit(200)); // the disk itself never answers
    disk.release();
    expect(await a.flushMeta(5000)).toBe('persisted');
  });

  it('a failed async write is logged and never throws into apply', async () => {
    const logs: string[] = [];
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, logger: (m) => logs.push(m), metaWriteAsync: async () => { throw new Error('disk full'); } });
    expect(() => a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }])).not.toThrow();
    expect(await a.flushMeta(5000)).toBe('failed');
    expect(logs.some((l) => l.includes('persistMeta failed') && l.includes('disk full'))).toBe(true);
  });

  it('after closeMetaWrites an apply writes its meta before returning; a peer still in flight queues behind its write', async () => {
    const disk = slowDisk();
    const OTHER = 'm_other789';
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    const closing = a.closeMetaWrites(5000);
    // A producer that arrives during teardown, for a peer with nothing in flight: synchronous.
    const other: JournalEntry = { ...placement(1), machine: OTHER, data: { owner: OTHER, epoch: 1, reason: 'placed' } };
    a.apply(OTHER, [{ kind: 'topic-placement', incarnation: 'o-1', entries: [other] }]);
    expect(lastHeld(path.join(peers(), `${OTHER}.meta.json`))).toBe(1);
    // The same peer as the write in flight: queued behind it, never a second writer on its .tmp.
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2)] }]);
    disk.release();
    expect(await closing).toBe('persisted');
    expect(lastHeld(metaFile())).toBe(2);
  });

  it('a crash with the meta several batches behind the replica: the next boot re-sends as duplicates, no second durable row', async () => {
    const disk = slowDisk(); // never released: the process "dies" with the meta write stuck
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    const seen: number[] = [];
    // Boot 0 wrote a meta at seq 1 (synchronously), then batches 2..4 were accepted while one write stalled.
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    for (const s of [2, 3, 4]) a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(s)] }]);
    expect(lastHeld(metaFile())).toBe(1); // on disk the meta lags by three batches
    const next = new JournalSyncApplier({ stateDir: tmpDir, onReplicatedRecordsCommitted: (_m, _k, es) => { for (const e of es) seen.push(e.seq); } });
    const replay = next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2), placement(3), placement(4), placement(5)] }]);
    expect(replay).toMatchObject({ applied: 1, duplicates: 3 });
    const seqs = fs.readFileSync(replica(), 'utf8').trim().split('\n').map((l) => JSON.parse(l).seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
  });

  it('a torn unterminated tail is cut at load, so the next row is a clean line of its own', () => {
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    fs.appendFileSync(replica(), JSON.stringify(placement(2)) + '\n' + '{"seq":3,"ts":"20');
    const next = new JournalSyncApplier({ stateDir: tmpDir });
    expect(next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2), placement(3)] }])).toMatchObject({ applied: 1, duplicates: 1 });
    const raw = fs.readFileSync(replica(), 'utf8');
    expect(raw.endsWith('\n')).toBe(true);
    expect(raw.trim().split('\n').map((l) => JSON.parse(l).seq)).toEqual([1, 2, 3]);
  });

  it('a crash after a flip with the new rows durable but the end-of-apply meta stuck: the fence names the new incarnation', () => {
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-A', entries: [placement(1), placement(2)] }]);
    const disk = slowDisk(); // never released: the process dies here
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1), placement(2)] }])).toMatchObject({ applied: 2, quarantined: 1 });
    expect(JSON.parse(fs.readFileSync(metaFile(), 'utf8')).incarnation).toBe('inc-B');
    const next = new JournalSyncApplier({ stateDir: tmpDir });
    // The next B page: B's valid rows are kept (no second quarantine), the re-sent ones are duplicates.
    expect(next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1), placement(2), placement(3)] }])).toMatchObject({ applied: 1, duplicates: 2, quarantined: 0 });
    expect(fs.readFileSync(replica(), 'utf8').trim().split('\n').map((l) => JSON.parse(l).seq)).toEqual([1, 2, 3]);
  });

  it('a crash during the first ever batch: the meta naming the incarnation is on disk before the first row', () => {
    const disk = slowDisk();
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1), placement(2)] }]);
    const next = new JournalSyncApplier({ stateDir: tmpDir });
    expect(next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1), placement(2)] }])).toMatchObject({ applied: 0, duplicates: 2 });
  });

  it('an incarnation change waits while an older meta write is in flight, then applies on the next sync', async () => {
    const disk = slowDisk();
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-A', entries: [placement(1)] }]);
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1)] }])).toMatchObject({ applied: 0, quarantined: 0 });
    disk.release();
    expect(await a.flushMeta(5000)).toBe('persisted');
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1)] }])).toMatchObject({ applied: 1, quarantined: 1 });
    expect(await a.flushMeta(5000)).toBe('persisted');
    expect(JSON.parse(fs.readFileSync(metaFile(), 'utf8')).incarnation).toBe('inc-B');
  });

  it('an incarnation change after a lagged crash still quarantines and starts fresh', () => {
    const disk = slowDisk();
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    const a = new JournalSyncApplier({ stateDir: tmpDir, asyncMetaWrite: true, metaWriteAsync: disk.impl });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2)] }]);
    const next = new JournalSyncApplier({ stateDir: tmpDir });
    const res = next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-2', entries: [placement(1)] }]);
    expect(res).toMatchObject({ applied: 1, quarantined: 1 });
    expect(fs.readFileSync(replica(), 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it('a flip whose quarantine fails for one kind appends nothing and fences nothing until every old replica is aside', () => {
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-A', entries: [placement(1)] }]);
    const other = JOURNAL_KINDS.find((k) => k !== 'topic-placement')!;
    const otherFile = path.join(peers(), `${PEER}.${other}.jsonl`);
    fs.writeFileSync(otherFile, JSON.stringify({ seq: 1, kind: other, machine: PEER }) + '\n');
    let failOther = true;
    const io = fsWith({ renameSync: ((from: fs.PathLike, to: fs.PathLike) => {
      if (failOther && String(from) === otherFile) throw new Error('injected rename failure');
      return fs.renameSync(from, to);
    }) as typeof fs.renameSync });
    const a = new JournalSyncApplier({ stateDir: tmpDir, fsImpl: io });
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1)] }])).toMatchObject({ applied: 0 });
    expect(fs.existsSync(replica())).toBe(false); // the topic-placement half moved aside; no B row written
    expect(fs.existsSync(otherFile)).toBe(true);
    expect(JSON.parse(fs.readFileSync(metaFile(), 'utf8')).incarnation).toBe('inc-A'); // no B fence yet
    failOther = false;
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1)] }])).toMatchObject({ applied: 1 });
    expect(fs.existsSync(otherFile)).toBe(false);
    expect(fs.readFileSync(replica(), 'utf8').trim().split('\n')).toHaveLength(1);
    expect(JSON.parse(fs.readFileSync(metaFile(), 'utf8')).incarnation).toBe('inc-B');
  });

  it('after a failed multi-kind quarantine the async queue never publishes B: reopened from disk, the meta still says A', async () => {
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-A', entries: [placement(1), placement(2)] }]);
    const other = JOURNAL_KINDS.find((k) => k !== 'topic-placement')!;
    const otherFile = path.join(peers(), `${PEER}.${other}.jsonl`);
    fs.writeFileSync(otherFile, JSON.stringify({ seq: 1, kind: other, machine: PEER }) + '\n');
    const io = fsWith({ renameSync: ((from: fs.PathLike, to: fs.PathLike) => {
      if (String(from) === otherFile) throw new Error('injected rename failure');
      return fs.renameSync(from, to);
    }) as typeof fs.renameSync });
    const a = new JournalSyncApplier({ stateDir: tmpDir, fsImpl: io, asyncMetaWrite: true });
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1)] }])).toMatchObject({ applied: 0 });
    expect(await a.closeMetaWrites(5000)).toBe('persisted');
    const onDisk = JSON.parse(fs.readFileSync(metaFile(), 'utf8'));
    expect(onDisk.incarnation).toBe('inc-A');
    expect(onDisk.kinds['topic-placement'].lastHeldSeq).toBe(2);
    // The next boot sees A and flips again on B's next page (no B watermark was adopted).
    const next = new JournalSyncApplier({ stateDir: tmpDir });
    expect(next.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-B', entries: [placement(1)] }])).toMatchObject({ applied: 1, quarantined: 1 });
  });

  it('a torn tail that cannot be cut (truncate fails) refuses appends to that replica until a retry cuts it', () => {
    new JournalSyncApplier({ stateDir: tmpDir }).apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    fs.appendFileSync(replica(), '{"seq":2,"ts":"20');
    let failTruncate = true;
    const io = fsWith({ truncateSync: ((f: fs.PathLike, len?: number) => {
      if (failTruncate) throw new Error('injected truncate failure');
      return fs.truncateSync(f, len);
    }) as typeof fs.truncateSync });
    const a = new JournalSyncApplier({ stateDir: tmpDir, fsImpl: io });
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2)] }])).toMatchObject({ applied: 0 });
    expect(fs.readFileSync(replica(), 'utf8').endsWith('"ts":"20')).toBe(true); // nothing joined onto the torn bytes
    failTruncate = false;
    expect(a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(2)] }])).toMatchObject({ applied: 1 });
    expect(fs.readFileSync(replica(), 'utf8').trim().split('\n').map((l) => JSON.parse(l).seq)).toEqual([1, 2]);
  });

  it('without asyncMetaWrite the meta is on disk when apply returns (unchanged default)', () => {
    const a = new JournalSyncApplier({ stateDir: tmpDir });
    a.apply(PEER, [{ kind: 'topic-placement', incarnation: 'inc-1', entries: [placement(1)] }]);
    expect(lastHeld(metaFile())).toBe(1);
  });
});
