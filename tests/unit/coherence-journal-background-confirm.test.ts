// safe-git-allow: test fixture cleanup uses fs.rmSync on a temporary folder only.
/**
 * The journal's timer lets the disk confirm in the background. "Safe up to here" (highWaterSeq) still never runs
 * ahead of the disk. The disk here answers only when a case tells it to. A crash between writing and confirming:
 * CoherenceJournal.test.ts, "kill-9 between data fsync and meta write".
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CoherenceJournal, type JournalFs } from '../../src/core/CoherenceJournal.js';

let dir: string;
let journal: CoherenceJournal;
/** Background questions to the disk, oldest first, each still without an answer. */
let asked: Array<(error: Error | null) => void>;
let waited: number;

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-confirm-')); asked = []; waited = 0; });
afterEach(() => { journal.close(); for (const answer of asked) answer(null); fs.rmSync(dir, { recursive: true, force: true }); });

function open(more: Partial<ConstructorParameters<typeof CoherenceJournal>[0]> = {}, io: Partial<JournalFs> = {}): CoherenceJournal {
  const disk = {
    ...fs,
    fdatasyncSync: () => { waited++; },
    fdatasync: (_fd: number, done: (error: Error | null) => void) => { asked.push(done); },
    ...io,
  } as unknown as JournalFs;
  journal = new CoherenceJournal({ stateDir: dir, machineId: 'm_garden', flushIntervalMs: 1_000_000, fsImpl: disk, ...more });
  journal.open();
  return journal;
}
const answer = (error: Error | null = null) => { expect(asked.length, 'questions to the disk without an answer').toBeGreaterThan(0); asked.shift()!(error); };
const place = (epoch: number) => journal.emitPlacement(7, { owner: 'm_garden', epoch, reason: 'placed' });
const safeUpTo = () => journal.getOwnAdvert()['topic-placement'].lastSeq;
const inTheFiles = () => fs.readdirSync(path.join(dir, 'state', 'coherence-journal')).filter((f) => f.includes('.topic-placement.')).sort()
  .flatMap((f) => fs.readFileSync(path.join(dir, 'state', 'coherence-journal', f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).seq as number))
  .sort((a, b) => a - b);

describe('the journal while the disk is slow', () => {
  it('the timer writes the line, does not wait for the disk and lets the next line wait for its answer', async () => {
    open({ flushIntervalMs: 5 });
    place(1);
    const until = Date.now() + 10_000;
    while (inTheFiles().length === 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 5));
    expect(inTheFiles()).toEqual([1]);
    place(2);
    await new Promise((r) => setTimeout(r, 40));
    expect([waited, asked.length, safeUpTo(), inTheFiles(), journal.pendingCount]).toEqual([0, 1, 0, [1], 1]);
    answer();
    expect(safeUpTo()).toBe(1);
  });

  it('a reader sees a line at once; it counts as safe only after the answer, and a later line only after its own', () => {
    open();
    place(1);
    journal.flush({ wait: false });
    expect(journal.readKindComplete('topic-placement').entries.map((e) => e.seq)).toEqual([1]);
    place(2);
    journal.flush({ wait: false }); // the disk still owes the first answer
    const read = journal.readKindComplete('topic-placement');
    expect([read.complete, read.entries.map((e) => e.seq)]).toEqual([true, [1, 2]]);
    expect([asked.length, safeUpTo()]).toEqual([1, 0]);
    answer();
    expect([asked.length, safeUpTo()]).toEqual([1, 1]);
    answer();
    expect([safeUpTo(), waited]).toEqual([2, 0]);
  });

  it.each(['flush', 'close'] as const)('%s() during an open question returns when everything before it is safe', (what) => {
    open();
    place(1);
    journal.flush({ wait: false });
    expect(asked.length).toBe(1);
    place(2);
    journal[what]();
    expect([safeUpTo(), waited, inTheFiles()]).toEqual([2, 2, [1, 2]]);
    answer(new Error('too late to matter')); // the background answer of the first line
    expect([safeUpTo(), journal.getDegradation().flushErrors]).toEqual([2, 0]);
  });

  it('a disk that says no: the line does not count as safe and is not written twice', () => {
    open();
    place(1);
    journal.flush({ wait: false });
    answer(new Error('disk says no'));
    expect([safeUpTo(), journal.getDegradation().flushErrors, journal.pendingCount]).toEqual([0, 1, 0]);
    place(2);
    journal.flush({ wait: false });
    answer();
    expect([safeUpTo(), inTheFiles()]).toEqual([2, [1, 2]]);
  });

  it('an error while the position is saved stays inside the journal', () => {
    let full = false;
    const save = ((...args: Parameters<typeof fs.renameSync>) => { if (full) throw new Error('no space left'); fs.renameSync(...args); }) as typeof fs.renameSync;
    open({}, { renameSync: save });
    place(1);
    journal.flush({ wait: false });
    full = true;
    expect(() => answer()).not.toThrow();
    expect(journal.getDegradation().flushErrors).toBe(1);
    full = false;
    place(2);
    journal.flush({ wait: false });
    answer();
    expect([safeUpTo(), inTheFiles()]).toEqual([2, [1, 2]]);
  });

  it('a file that is full is put aside meanwhile without losing a line', () => {
    open({ retention: { 'topic-placement': { maxFileBytes: 1, rotateKeep: 0 } } });
    for (const epoch of [1, 2, 3]) {
      place(epoch);
      journal.flush({ wait: false });
      expect(asked.length).toBe(1);
      if (epoch === 2) journal.flush(); else answer();
      if (epoch === 2) answer();
    }
    expect([safeUpTo(), inTheFiles()]).toEqual([3, [1, 2, 3]]);
  });

  it('the disk is asked one question at a time, also for two kinds of lines', () => {
    open();
    place(1);
    journal.emitLifecycle({ sessionId: 'garden-1', status: 'created' });
    journal.flush({ wait: false });
    const safe = () => [safeUpTo(), journal.getOwnAdvert()['session-lifecycle'].lastSeq].reduce((a, b) => a + b);
    expect([asked.length, safe()]).toEqual([1, 0]);
    answer();
    expect([asked.length, safe()]).toEqual([1, 1]);
    answer();
    expect([asked.length, safe()]).toEqual([0, 2]);
  });

  it('who waits for one line hears of it after the answer', async () => {
    open();
    place(1);
    let safe = false;
    const wait = journal.awaitDurableSeq('topic-placement', 1, 10_000, 5).then(() => { safe = true; });
    await new Promise((r) => setTimeout(r, 30));
    expect([safe, asked.length]).toEqual([false, 1]);
    answer();
    await wait;
    expect([safe, waited]).toEqual([true, 0]);
  });

  it('who waits for one line is not told that it failed while the disk is only slow', async () => {
    open();
    place(1);
    await journal.awaitDurableSeq('topic-placement', 1, 20, 5); // no answer in this time
    expect([safeUpTo(), waited, inTheFiles()]).toEqual([1, 1, [1]]);
  });
});
