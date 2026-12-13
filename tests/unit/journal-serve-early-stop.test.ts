/**
 * The journal serve path stops reading at the first entry the peer already
 * holds. Before, every peer request read and parsed every own stream file whole
 * on the server's main thread, even for a peer a few entries behind.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { readTailTolerant, type JournalEntry } from '../../src/core/CoherenceJournal.js';

const OWN = 'm_self456';
let tmpDir: string;
let dir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-serve-early-stop-'));
  dir = path.join(tmpDir, 'state', 'coherence-journal');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${OWN}.meta.json`), JSON.stringify({ incarnation: 'own-inc-1', kinds: {} }));
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/journal-serve-early-stop.test.ts' });
});

function placement(seq: number): JournalEntry {
  return {
    seq,
    ts: new Date(1_700_000_000_000 + seq * 1000).toISOString(),
    machine: OWN,
    kind: 'topic-placement',
    topic: 100,
    data: { owner: OWN, epoch: seq, reason: 'placed' },
  } as JournalEntry;
}
function write(file: string, from: number, to: number): void {
  const rows: string[] = [];
  for (let i = from; i <= to; i++) rows.push(JSON.stringify(placement(i)));
  fs.writeFileSync(path.join(dir, file), rows.join('\n') + '\n');
}
/** An applier whose file reads are counted, by bytes and by file. */
function countingApplier(): { applier: JournalSyncApplier; bytes: () => number; opened: () => string[] } {
  let bytes = 0;
  const opened: string[] = [];
  const fsImpl = {
    ...fs,
    openSync: (p: fs.PathLike, flags: fs.OpenMode) => { opened.push(path.basename(String(p))); return fs.openSync(p, flags); },
    readSync: (fd: number, buf: Buffer, off: number, len: number, pos: number) => { bytes += len; return fs.readSync(fd, buf, off, len, pos); },
  };
  return { applier: new JournalSyncApplier({ stateDir: tmpDir, fsImpl: fsImpl as never }), bytes: () => bytes, opened: () => opened };
}

describe('buildServeBatch reads only what the peer lacks', () => {
  it('a peer five entries behind costs a tail read, not the whole stream', () => {
    write(`${OWN}.topic-placement.jsonl`, 1, 10_000);
    const size = fs.statSync(path.join(dir, `${OWN}.topic-placement.jsonl`)).size;
    const { applier, bytes } = countingApplier();
    const batch = applier.buildServeBatch('topic-placement', 9_995, OWN);
    expect(batch.entries.map((e) => e.seq)).toEqual([9_996, 9_997, 9_998, 9_999, 10_000]);
    expect(batch.oldestRetainedSeq).toBeUndefined();
    expect(bytes()).toBeLessThan(200 * 1024);
    expect(bytes()).toBeLessThan(size / 4);
  });

  it('archives are not opened once the current file reached the peer position', () => {
    write(`${OWN}.topic-placement.1700000000000.jsonl`, 1, 500);
    write(`${OWN}.topic-placement.jsonl`, 501, 600);
    const { applier, opened } = countingApplier();
    const batch = applier.buildServeBatch('topic-placement', 590, OWN);
    expect(batch.entries.map((e) => e.seq)).toEqual([591, 592, 593, 594, 595, 596, 597, 598, 599, 600]);
    expect(opened().filter((n) => n.endsWith('.jsonl'))).toEqual([`${OWN}.topic-placement.jsonl`]);
  });

  it('a peer position inside an archive is still served across both files', () => {
    write(`${OWN}.topic-placement.1700000000000.jsonl`, 1, 500);
    write(`${OWN}.topic-placement.jsonl`, 501, 520);
    const { applier } = countingApplier();
    const batch = applier.buildServeBatch('topic-placement', 495, OWN);
    expect(batch.entries.map((e) => e.seq)).toEqual(Array.from({ length: 25 }, (_, i) => 496 + i));
    expect(batch.oldestRetainedSeq).toBeUndefined();
  });

  it('a position that rotated out is still a full read and still signals the hole', () => {
    write(`${OWN}.topic-placement.jsonl`, 10, 15);
    const { applier } = countingApplier();
    const batch = applier.buildServeBatch('topic-placement', 3, OWN);
    expect(batch.oldestRetainedSeq).toBe(10);
    expect(batch.entries.map((e) => e.seq)).toEqual([10, 11, 12, 13, 14, 15]);
  });

  it('a caught-up peer gets nothing and no hole', () => {
    write(`${OWN}.topic-placement.jsonl`, 1, 50);
    const { applier } = countingApplier();
    const batch = applier.buildServeBatch('topic-placement', 50, OWN);
    expect(batch.entries).toEqual([]);
    expect(batch.oldestRetainedSeq).toBeUndefined();
  });
});

describe('readTailTolerant stopAfter', () => {
  it('keeps the entry that stopped it and reports stopped; without the test the result is unchanged', () => {
    write(`${OWN}.topic-placement.jsonl`, 1, 100);
    const file = path.join(dir, `${OWN}.topic-placement.jsonl`);
    const stopped = readTailTolerant(fs as never, file, Number.MAX_SAFE_INTEGER, 64 * 1024 * 1024, undefined, (e) => e.seq <= 97);
    expect(stopped.entries.map((e) => e.seq)).toEqual([100, 99, 98, 97]);
    expect(stopped.stopped).toBe(true);
    const full = readTailTolerant(fs as never, file, Number.MAX_SAFE_INTEGER, 64 * 1024 * 1024);
    expect(full.entries.length).toBe(100);
    expect(full.stopped).toBeUndefined();
  });
});
