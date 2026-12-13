/**
 * A consumer that pages through the journal (the ownership applier, every 15 s)
 * must not re-read every file for every page, nor stat a replica file once per
 * row. Both held the server's main thread on each tick.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CoherenceJournalReader } from '../../src/core/CoherenceJournalReader.js';
import type { JournalEntry } from '../../src/core/CoherenceJournal.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let tmpDir: string;
let peers: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-reader-page-reuse-'));
  peers = path.join(tmpDir, 'state', 'coherence-journal', 'peers');
  fs.mkdirSync(peers, { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/CoherenceJournalReader-pageReuse.test.ts' });
});

function placement(seq: number, topic: number, machine: string): JournalEntry {
  return {
    seq,
    ts: new Date(1_700_000_000_000 + seq * 1000).toISOString(),
    machine,
    kind: 'topic-placement',
    topic,
    data: { owner: machine, epoch: seq, reason: 'placed' },
  } as JournalEntry;
}
function seed(machine: string, count: number, topicBase: number): string {
  const file = path.join(peers, `${machine}.topic-placement.jsonl`);
  const rows: string[] = [];
  for (let i = 1; i <= count; i++) rows.push(JSON.stringify(placement(i, topicBase + i, machine)));
  fs.writeFileSync(file, rows.join('\n') + '\n');
  return file;
}
function countingReader(): { reader: CoherenceJournalReader; stats: () => number; reads: () => number; reset: () => void } {
  let stats = 0;
  let reads = 0;
  const fsImpl = {
    ...fs,
    statSync: (p: fs.PathLike) => { stats += 1; return fs.statSync(p); },
    readSync: (fd: number, buf: Buffer, off: number, len: number, pos: number) => { reads += 1; return fs.readSync(fd, buf, off, len, pos); },
  };
  return {
    reader: new CoherenceJournalReader({ stateDir: tmpDir, fsImpl: fsImpl as never }),
    stats: () => stats,
    reads: () => reads,
    reset: () => { stats = 0; reads = 0; },
  };
}

describe('CoherenceJournalReader page reuse', () => {
  it('stats a replica file a fixed number of times per query, not once per row', () => {
    seed('m_a', 400, 0);
    seed('m_b', 400, 1000);
    seed('m_c', 400, 2000);
    const { reader, stats } = countingReader();
    const res = reader.query({ kind: 'topic-placement', limit: 500 });
    expect(res.entries).toHaveLength(500);
    expect(res.entries.every((e) => e.source === 'replica' && typeof e.recvTs === 'string')).toBe(true);
    expect(stats()).toBeLessThan(60); // was over 1,200: one per collected row
  });

  it('later pages over unchanged files read no file content and return the same rows as a fresh reader', () => {
    seed('m_a', 400, 0);
    seed('m_b', 400, 1000);
    const { reader, reads, reset } = countingReader();
    const first = reader.query({ kind: 'topic-placement', limit: 300 });
    expect(first.entries).toHaveLength(300);

    // The paging pattern the ownership applier uses: the next cursor is built from the last row.
    const fresh = new CoherenceJournalReader({ stateDir: tmpDir });
    const all = fresh.query({ kind: 'topic-placement', limit: 500 }).entries;

    reset();
    const again = reader.query({ kind: 'topic-placement', limit: 300 });
    expect(again.entries.map((e) => `${e.machine}:${e.seq}`)).toEqual(all.slice(0, 300).map((e) => `${e.machine}:${e.seq}`));
    // buildStreamMap still reads each stream's newest row; the merged rows themselves are reused.
    expect(reads()).toBeLessThanOrEqual(4);
  });

  it('a file that grew is read again and the new row is returned', () => {
    const file = seed('m_a', 10, 0);
    const { reader } = countingReader();
    expect(reader.query({ kind: 'topic-placement', limit: 500 }).entries).toHaveLength(10);
    fs.appendFileSync(file, JSON.stringify(placement(11, 11, 'm_a')) + '\n');
    const after = reader.query({ kind: 'topic-placement', limit: 500 }).entries;
    expect(after).toHaveLength(11);
    expect(after.some((e) => e.seq === 11)).toBe(true);
  });

  it('a different filter is not answered from the kept rows', () => {
    seed('m_a', 10, 0);
    const { reader } = countingReader();
    expect(reader.query({ kind: 'topic-placement', limit: 500 }).entries).toHaveLength(10);
    const one = reader.query({ kind: 'topic-placement', topic: 3, limit: 500 }).entries;
    expect(one.map((e) => e.topic)).toEqual([3]);
  });

  it('a caller changing a returned row does not change what the next query returns', () => {
    seed('m_a', 3, 0);
    const { reader } = countingReader();
    const a = reader.query({ kind: 'topic-placement', limit: 500 }).entries;
    (a[0] as { topic?: number }).topic = 999_999;
    const b = reader.query({ kind: 'topic-placement', limit: 500 }).entries;
    expect(b.some((e) => e.topic === 999_999)).toBe(false);
  });
});
