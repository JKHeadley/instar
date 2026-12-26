/**
 * The note a job leaves for its next run, when the run's row would pass 2,048 bytes.
 * It used to be dropped whole, and the next run was given an older note as the last one.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JobRunHistory } from '../../src/scheduler/JobRunHistory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CAP = 2048;
const MARK = '\n[This note was cut here: only its start fits in the run record.]';
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), 'utf-8');

describe('the note for the next run and the row limit', () => {
  let dir: string;
  let history: JobRunHistory;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-note-cut-'));
    history = new JobRunHistory(dir);
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/JobRunHistory-note-cut.test.ts:cleanup' }));

  /** A finished run; with a note, it is left the way the scheduler does it: after the completion. */
  function finished(note?: string, start: Record<string, unknown> = {}): string {
    const runId = history.recordStart({ slug: 'watch', sessionId: 'made-up', trigger: 'scheduled', ...start } as never);
    history.recordCompletion({ runId, result: 'success' });
    if (note !== undefined) history.recordHandoff(runId, note);
    return runId;
  }
  /** What the next run gets, read by a server that has just started. */
  const next = () => new JobRunHistory(dir).getLastHandoff('watch');

  it('a long note reaches the next run up to where it fits, and not an older one', () => {
    finished('older note');
    const long = Array.from({ length: 300 }, (_, i) => `step ${i}`).join(', ');
    const runId = finished(long);

    const got = next()!;
    expect(got.fromRunId).toBe(runId);
    expect(got.handoffNotes.endsWith(MARK)).toBe(true);
    const kept = got.handoffNotes.slice(0, -MARK.length);
    expect(long.startsWith(kept)).toBe(true);
    // As much as fits: one more character would pass the limit.
    const row = history.findRun(runId)!;
    expect(row.truncated).toBe(true);
    expect(bytes(row)).toBeLessThanOrEqual(CAP);
    expect(bytes({ ...row, handoffNotes: long.slice(0, kept.length + 1) + MARK })).toBeGreaterThan(CAP);
  });

  it('exactly at the limit the note is whole, one byte more and it is cut', () => {
    const room = CAP - bytes({ ...history.findRun(finished())!, handoffNotes: '' });
    const whole = history.findRun(finished('n'.repeat(room)))!;
    expect(bytes(whole)).toBe(CAP);
    expect(whole.handoffNotes).toBe('n'.repeat(room));
    expect(whole.truncated).toBeUndefined();

    const cut = history.findRun(finished('n'.repeat(room + 1)))!;
    expect(cut.handoffNotes).toMatch(/^n{500,}\n\[This note was cut here/);
    expect(bytes(cut)).toBeLessThanOrEqual(CAP);
  });

  it.each([['ä', 'two bytes'], ['語', 'three bytes'], ['🌱', 'four bytes'], ['"', 'escaped in the file']])(
    'letters of more than one byte are never cut in half: %s (%s)', (letter) => {
      for (const shift of ['', 'a']) {
        const runId = finished(shift + letter.repeat(2000));
        const kept = next()!.handoffNotes.slice(0, -MARK.length);
        expect(kept.length).toBeGreaterThan(100);
        expect(kept.slice(shift.length).replaceAll(letter, '')).toBe('');
        expect(bytes(history.findRun(runId))).toBeLessThanOrEqual(CAP);
      }
    });

  it('what is written to the run later does not push the note out, and it is marked once', () => {
    finished('older note');
    const runId = finished('n'.repeat(3000));
    const before = next()!.handoffNotes.length;
    history.recordReflection(runId, { summary: 's'.repeat(900), strengths: [], improvements: [], deviationAnalysis: null, purposeDrift: null, suggestedChanges: [] });
    history.recordEmailOutboxId(runId, 'made-up-outbox-id');

    const got = next()!;
    expect(got.fromRunId).toBe(runId);
    expect(got.handoffNotes.length).toBeGreaterThan(before - 100);
    expect(got.handoffNotes.split(MARK)).toHaveLength(2);
    expect(bytes(history.findRun(runId))).toBeLessThanOrEqual(CAP);
  });

  it('when nothing of the note fits, the next run gets none, and not an older one', () => {
    finished('older note');
    const bare = bytes(history.findRun(finished())!);
    // The record of how the run was launched stays longer than the note; here it fills the row.
    const launch = (pad: number) => ({ cliVersion: '1', requested: {}, applied: [{ feature: 'made-up', requestedValue: 'x', value: 'l'.repeat(pad), channel: 'argv' }], dropped: [] });
    const pad = CAP - bare - bytes({ launch: launch(0) }) - 40;
    const runId = finished('n'.repeat(3000), { launch: launch(pad) });
    expect(history.findRun(runId)!.launch, 'the row is not full').toBeDefined();
    expect(next()).toBeNull();

    finished('a new one that fits');
    expect(next()!.handoffNotes).toBe('a new one that fits');
  });

  it('a run that left no note does not hide the one before it', () => {
    const runId = finished('still the last note');
    finished();
    expect(next()).toMatchObject({ fromRunId: runId, handoffNotes: 'still the last note' });
  });
});
