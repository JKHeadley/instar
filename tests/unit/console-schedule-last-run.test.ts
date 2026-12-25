/**
 * The run history of a job keeps its last finished run, however many skips came after it,
 * and says when it does not list everything. All runs and skips here are made up.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain browser module
import { buildHistory } from '../../dashboard/console/schedule-model.js';

type Mark = { kind: string; at: number; duration: string | null; error: string | null; day: string };
type History = { marks: Mark[]; strip: Mark[]; notes: string[] };

const NOW = Date.parse('2026-12-25T12:00:00Z');
const at = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const skips = (n: number) => Array.from({ length: n }, (_, i) => ({ timestamp: at(i + 1), reason: 'quota' }));
const run = (minutes: number, result: string, more: object = {}) => ({ runId: `made-up-${minutes}`, startedAt: at(minutes), durationSeconds: 18, result, ...more });
const history = (runs: object[], events: object[], total = runs.length): History =>
  buildHistory({ ok: true, data: { runs, total } }, { ok: true, data: { events } }, NOW);
/** What the sheet looks for: the newest entry that is a finished run. */
const lastFinished = (h: History) => h.marks.find((m) => m.kind !== 'skipped' && m.kind !== 'pending');

describe('the last finished run in the history of a job', () => {
  it('49 newer skips: it is the fiftieth entry, and nothing is left out', () => {
    const h = history([run(600, 'success')], skips(49));
    expect(lastFinished(h)?.duration).toBe('18 s');
    expect(h.marks).toHaveLength(50);
    expect(h.notes).toEqual([]);
  });

  it('50 newer skips: it stays, as the last entry, and nothing is left out', () => {
    const h = history([run(600, 'success')], skips(50));
    expect(lastFinished(h)?.duration).toBe('18 s');
    expect(h.marks).toHaveLength(51);
    expect(h.marks.at(-1)!.kind).toBe('success');
    expect(h.notes).toEqual([]);
  });

  it('51 newer skips: it stays, newest first, and the list says that it is not complete', () => {
    const h = history([run(600, 'success'), run(900, 'success')], skips(51));
    expect(h.marks).toHaveLength(51);
    expect(h.marks.at(-1)!.at).toBe(Date.parse(at(600)));
    expect(h.marks.map((m) => m.at)).toEqual(h.marks.map((m) => m.at).sort((a, b) => b - a));
    expect(h.marks.every((m) => m.day)).toBe(true);
    expect(h.notes).toEqual(['Only the newest 50 entries and the last finished run are listed.']);
    expect(h.strip).toHaveLength(20);
    expect(h.strip.every((m) => m.kind === 'skipped')).toBe(true);
  });

  it('a failed run is a finished run, with its error', () => {
    const h = history([run(600, 'failure', { error: 'exit 1' }), run(900, 'success')], skips(60));
    expect(lastFinished(h)).toMatchObject({ kind: 'failure', error: 'exit 1' });
  });

  it('a run that still goes on is not the last finished one', () => {
    const h = history([run(5, 'pending', { durationSeconds: 0 }), run(600, 'success')], skips(60));
    expect(lastFinished(h)?.at).toBe(Date.parse(at(600)));
  });

  it('no finished run at all: none is made up', () => {
    const h = history([run(600, 'pending', { durationSeconds: 0 })], skips(60));
    expect(lastFinished(h)).toBeUndefined();
    expect(h.marks).toHaveLength(50);
    expect(h.notes).toEqual(['Only the newest 50 entries are listed.']);
  });

  it('more runs on the machine than were read: the list says so', () => {
    const h = history(Array.from({ length: 50 }, (_, i) => run(i + 1, 'success')), [], 80);
    expect(h.marks).toHaveLength(50);
    expect(h.notes).toEqual(['Only the newest 50 entries are listed.']);
  });

  it('a short history: as before, without that line', () => {
    const h = history([run(30, 'success'), run(90, 'failure')], skips(3));
    expect(h.marks.map((m) => m.kind)).toEqual(['skipped', 'skipped', 'skipped', 'success', 'failure']);
    expect(h.notes).toEqual([]);
  });
});
