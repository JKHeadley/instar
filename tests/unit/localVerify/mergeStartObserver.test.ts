import { expect, it } from 'vitest';
import { MergeStartObserver } from '../../../src/localVerify/mergeStartObserver.js';

const write = { repo: 'org/app', writer: 'periodic' as const, mergePr: 2, mergeHead: 'a'.repeat(40), expectedMain: 'b'.repeat(40) };
const run = { pr: 3, baseSha: write.expectedMain, headSha: 'c'.repeat(40), firstQueuedAt: 50, attemptId: 'test', lane: 'local' as const };
function setup() {
  let now = 100, seq = 0;
  const lease = { holds: true, holder: 'studio', epoch: 2 };
  const rows: Record<string, unknown>[] = [];
  const observer = new MergeStartObserver('studio', () => now, () => lease, () => String(++seq), r => rows.push(r));
  return { observer, rows, lease, advance: (ms: number) => { now += ms; } };
}

it.each([-1, 0, 44_999, 45_000, 45_001])('settle observation at %i milliseconds', elapsed => {
  const { observer, advance, rows } = setup();
  const done = observer.open(write)!;
  advance(elapsed);
  observer.start(run);
  done('unknown');
  observer.start(run);
  const matches = rows.filter(x => x.event === 'settle-overlap');
  expect(matches).toHaveLength(elapsed >= 0 && elapsed < 45_000 ? 1 : 0);
  if (matches.length) expect(matches[0]).toMatchObject({ ...run, ...write, deadline: 45_100, remainingMs: 45_000 - elapsed });
  expect(rows.at(-1)).toMatchObject({ result: 'unknown', writeId: '1' });
});

it('settle observation ignores the same PR, another base, a lost lease and a new epoch', () => {
  const { observer, rows, lease } = setup();
  observer.open(write);
  observer.start({ ...run, pr: 2 });
  observer.start({ ...run, baseSha: 'other' });
  lease.holds = false;
  observer.start(run);
  expect(observer.open(write)).toBeUndefined();
  lease.holds = true;
  lease.epoch++;
  observer.start(run);
  expect(rows).toHaveLength(1);
});

it('settle observation preserves the identity of overlapping writers and late replies', () => {
  const { observer, rows } = setup();
  const old = observer.open(write)!;
  observer.open({ ...write, writer: 'handoff' });
  old('declined');
  observer.start(run);
  expect(rows.at(-1)).toMatchObject({ writer: 'handoff', writeId: '2' });
});

it.each([[null, 'unknown'], ['c'.repeat(40), 'conflict'], [run.baseSha, 'advisory']] as const)(
  'settle observation preserves an unverified overlap with PR field %s across a delayed return',
  (advisoryMain, baseEvidence) => {
    const { observer, rows, advance } = setup();
    observer.open({ ...write, expectedMain: null, advisoryMain });
    advance(45_001);
    observer.start(run, 45_099);
    observer.start(run, 45_100);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ baseEvidence, at: 45_099, remainingMs: 1 });
  });
