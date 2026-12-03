/**
 * The project roster daily record's pure reader (docs/specs/project-roster-shadow-inventory.md, "Daily record"):
 * chunking with a manifest, the one-winner-per-date-and-registry-machine rule, and the transition rules — appeared,
 * persisted, stopped being seen (with a reason only when the run's own rows show one), and not re-observed.
 */
import { describe, it, expect } from 'vitest';
import {
  buildRunLines, parseHistory, assembleRuns, pickWinners, historyTransitions, readHistory, discrepancyId,
  type RunHeader, type HistoryRow,
} from '../../src/core/projectRosterHistory.js';

const header = (over: Partial<RunHeader> = {}): RunHeader => ({
  date: '2026-11-29', writerMachine: 'm_a', writerEpoch: 3, registryMachine: 'm_a', writtenAt: '2026-11-29T08:00:00.000Z', seq: 1,
  previousRunDate: null, previousWriteFailed: false, complete: true, counts: {}, comparator: null, ...over,
});
const row = (cls: HistoryRow['class'], key: string | null, projects: string[] = [], extra: Partial<HistoryRow> = {}): HistoryRow => ({ class: cls, key, projects, ...extra });
const A = row('registry-only', 'telegram:1', ['a']);
const B = row('roster-only', 'telegram:2', []);
const run = (date: string, rows: HistoryRow[], over: Partial<RunHeader> = {}, runId = `r-${date}-${over.registryMachine ?? 'm_a'}-${over.seq ?? 1}`) =>
  buildRunLines(runId, header({ date, writtenAt: `${date}T08:00:00.000Z`, ...over }), rows).join('\n');

describe('roster history — lines and assembly', () => {
  it('a small run is one line, and it round-trips', () => {
    const lines = buildRunLines('r1', header(), [A, B]);
    expect(lines).toHaveLength(1);
    const { eligible, ineligible } = assembleRuns(parseHistory(lines.join('\n')).lines);
    expect(ineligible).toEqual([]);
    expect(eligible[0].rows).toEqual([A, B]);
  });

  it('a large run is split by measured size, every line under the limit, and reassembles in order', () => {
    const rows = Array.from({ length: 400 }, (_, i) => row('registry-only', `telegram:${i + 1}`, [`project-${i}-${'x'.repeat(40)}`]));
    const lines = buildRunLines('big', header(), rows, 4096);
    expect(lines.length).toBeGreaterThan(5);
    for (const l of lines) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(4096);
    const shuffled = [...lines].reverse().join('\n');
    const { eligible } = assembleRuns(parseHistory(shuffled).lines);
    expect(eligible[0].rows.map((r) => r.key)).toEqual(rows.map((r) => r.key));
  });

  it('a run missing a chunk, or whose rows were altered, is not eligible', () => {
    const rows = Array.from({ length: 200 }, (_, i) => row('registry-only', `telegram:${i + 1}`, [`p${i}-${'y'.repeat(40)}`]));
    const lines = buildRunLines('cut', header(), rows, 4096);
    expect(assembleRuns(parseHistory(lines.slice(1).join('\n')).lines).ineligible).toEqual([expect.objectContaining({ runId: 'cut', reason: 'missing-chunk' })]);
    const tampered = JSON.parse(lines[0]); tampered.rows[0].key = 'telegram:999';
    expect(assembleRuns(parseHistory([JSON.stringify(tampered), ...lines.slice(1)].join('\n')).lines).ineligible).toEqual([expect.objectContaining({ runId: 'cut', reason: 'manifest-mismatch' })]);
  });

  it('a duplicated or out-of-range chunk index makes the run inconsistent', () => {
    const [line] = buildRunLines('dup', header(), [A]);
    expect(assembleRuns(parseHistory(`${line}\n${line}`).lines).ineligible[0]).toMatchObject({ runId: 'dup', reason: 'inconsistent', date: '2026-11-29', registryMachine: 'm_a' });
    const wide = JSON.parse(line); wide.chunkIndex = 5;
    expect(assembleRuns(parseHistory(`${line}\n${JSON.stringify(wide)}`).lines).ineligible[0].reason).toBe('inconsistent');
  });

  it('unparsable and foreign lines are counted, never guessed at', () => {
    const r = parseHistory(`not json\n{"v":2}\n${run('2026-11-29', [A])}\n`);
    expect(r.malformed).toBe(2);
    expect(r.lines).toHaveLength(1);
  });
});

describe('roster history — winners', () => {
  it('per date and registry machine: complete first, then newest writtenAt, then sequence, then writer', () => {
    const text = [
      run('2026-11-29', [A], { complete: false, writtenAt: '2026-11-29T23:00:00.000Z', seq: 9 }, 'late-incomplete'),
      run('2026-11-29', [A], { writtenAt: '2026-11-29T08:00:00.000Z', seq: 1 }, 'early-complete'),
      run('2026-11-29', [A], { writtenAt: '2026-11-29T09:00:00.000Z', seq: 2 }, 'later-complete'),
      run('2026-11-29', [B], { registryMachine: 'm_b', writerMachine: 'm_b' }, 'other-machine'),
    ].join('\n');
    const { eligible } = assembleRuns(parseHistory(text).lines);
    const w = pickWinners(eligible);
    expect(w.map((x) => x.runId).sort()).toEqual(['later-complete', 'other-machine']);
    const tie = pickWinners(assembleRuns(parseHistory([
      run('2026-11-29', [A], { writerMachine: 'm_a' }, 't1'), run('2026-11-29', [A], { writerMachine: 'm_z' }, 't2'),
    ].join('\n')).lines).eligible);
    expect(tie[0].runId).toBe('t2');
  });
});

describe('roster history — transitions', () => {
  const idA = discrepancyId(A); const idB = discrepancyId(B);

  it('the seeded sequence: A on days one and two, B appears on day two, only B remains on day three', () => {
    const text = [run('2026-11-27', [A]), run('2026-11-28', [A, B]), run('2026-11-29', [B])].join('\n');
    const [m] = readHistory(text).machines;
    expect(m.runs[0]).toMatchObject({ appeared: [idA], persisted: [], stopped: [] });
    expect(m.runs[1]).toMatchObject({ appeared: [idB], persisted: [idA], stopped: [] });
    expect(m.runs[2]).toMatchObject({ appeared: [], persisted: [idB], stopped: [{ id: idA, reason: 'none-seen' }] });
    expect(m.open).toEqual([idB]);
  });

  it('an incomplete run never ends a discrepancy; it stays not re-observed', () => {
    const text = [run('2026-11-27', [A]), run('2026-11-28', [], { complete: false }), run('2026-11-29', [])].join('\n');
    const [m] = readHistory(text).machines;
    expect(m.runs[1]).toMatchObject({ notReObserved: [idA], stopped: [] });
    expect(m.runs[2].stopped).toEqual([{ id: idA, reason: 'none-seen' }]);
  });

  it('a missing date is a gap, and nothing ends during it', () => {
    const [m] = readHistory([run('2026-11-25', [A]), run('2026-11-29', [A])].join('\n')).machines;
    expect(m.runs[1]).toMatchObject({ gapDaysBefore: 3, persisted: [idA] });
  });

  it('a date with only unusable runs is a gap entry, and its open discrepancies are not re-observed', () => {
    const big = Array.from({ length: 100 }, (_, i) => row('both', `telegram:${i + 100}`, [`q${i}-${'z'.repeat(40)}`]));
    const lines = buildRunLines('broken', header({ date: '2026-11-29', writtenAt: '2026-11-29T08:00:00.000Z' }), big, 2048);
    const text = [run('2026-11-28', [A]), lines.slice(1).join('\n')].join('\n');
    const [m] = readHistory(text).machines;
    expect(m.runs[1]).toMatchObject({ date: '2026-11-29', runId: null, complete: false, notReObserved: [discrepancyId(A)], stopped: [] });
  });

  it('a project pulled into another key\'s conflict by a binding is not re-linked', () => {
    const t = readHistory([run('2026-11-28', [A]), run('2026-11-29', [row('both', 'telegram:1', ['a']), row('conflict', 'telegram:4', ['a'], { subReasons: ['initiativeId-mismatch'] })])].join('\n')).machines[0];
    expect(t.runs[1].stopped).toEqual([{ id: discrepancyId(A), reason: 'class-changed' }]);
  });

  it('a reason is given only when the run shows it: closed, re-linked, class changed', () => {
    const closed = readHistory([run('2026-11-28', [A]), run('2026-11-29', [row('roster-only', 'telegram:1', [], { closed: 'a' })])].join('\n')).machines[0];
    expect(closed.runs[1].stopped).toEqual([{ id: idA, reason: 'closed' }]);
    const relinked = readHistory([run('2026-11-28', [A]), run('2026-11-29', [row('both', 'telegram:7', ['a'])])].join('\n')).machines[0];
    expect(relinked.runs[1].stopped).toEqual([{ id: idA, reason: 're-linked' }]);
    const changed = readHistory([run('2026-11-28', [A]), run('2026-11-29', [row('both', 'telegram:1', ['a'])])].join('\n')).machines[0];
    expect(changed.runs[1].stopped).toEqual([{ id: idA, reason: 'class-changed' }]);
  });

  it('runs against different registry machines are never compared with each other', () => {
    const text = [run('2026-11-28', [A]), run('2026-11-29', [], { registryMachine: 'm_b', writerMachine: 'm_b' })].join('\n');
    const machines = readHistory(text).machines;
    expect(machines.map((m) => m.registryMachine)).toEqual(['m_a', 'm_b']);
    expect(machines[0].open).toEqual([idA]);
  });

  it('both and unknown-source rows are not discrepancies', () => {
    const [m] = readHistory(run('2026-11-29', [row('both', 'telegram:1', ['a']), row('unknown-source', 'telegram:2')])).machines;
    expect(m.runs[0].appeared).toEqual([]);
  });

  it('a malformed key is tracked by its hash', () => {
    const k = row('malformed-key', null, ['a'], { keySha: 'f'.repeat(64) });
    expect(discrepancyId(k)).toContain(`sha:${'f'.repeat(64)}`);
  });

  it('historyTransitions on an empty history is empty', () => {
    expect(historyTransitions([])).toEqual([]);
  });
});
