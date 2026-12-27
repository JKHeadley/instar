/**
 * JobRunHistory keeps only the last days of a large ledger in memory.
 *
 * Harm guarded: every start read, parsed and kept the whole ledger, which only ever grows. What must not follow from
 * loading less: a rare job that looks as if it had never run, a lost row, or a figure that hides how far it reaches.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JobRunHistory, RECENT_DAYS } from '../../src/scheduler/JobRunHistory.js';
import type { JobRun } from '../../src/scheduler/JobRunHistory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const DAY = 86_400_000;
const PER_DAY = 120;
const DAYS = 45;
const at = (daysOld: number): string => new Date(Date.now() - daysOld * DAY).toISOString();
const run = (slug: string, daysOld: number, over: Partial<JobRun> = {}): JobRun => ({
  runId: `${slug}-${daysOld}`, slug, sessionId: 's', trigger: 'scheduled', startedAt: at(daysOld), result: 'success', ...over,
});
/** A job that runs all day: more than 4 MB over 45 days, oldest first. */
const busy = (): JobRun[] => Array.from({ length: DAYS * PER_DAY }, (_, i) => run('busy', DAYS - (i + 0.5) / PER_DAY, { outputSummary: 'x'.repeat(850) }));
const RECENT = RECENT_DAYS * PER_DAY;

describe('JobRunHistory: the recent part of a large ledger', () => {
  let stateDir: string;
  let file: string;

  const write = (rows: JobRun[]): void => fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  /** The busy job's rows and the given ones, in the order of time. */
  const open = (extra: JobRun[] = [], rows = busy()): JobRunHistory => {
    write([...rows, ...extra].sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1)));
    expect(fs.statSync(file).size).toBeGreaterThan(4 * 1024 * 1024);
    return new JobRunHistory(stateDir, { skipCompaction: true });
  };
  const inMemory = (h: JobRunHistory): number => (h as unknown as { cachedRuns: JobRun[] }).cachedRuns.length;
  const ids = (rows: JobRun[]): string[] => rows.map((r) => r.runId);
  const temps = (): string[] => fs.readdirSync(path.dirname(file)).filter((n) => n.includes('.tmp-'));

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-history-recent-'));
    file = path.join(stateDir, 'ledger', 'job-runs.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/JobRunHistory-recent-part.test.ts:cleanup' });
  });

  it('loads the last days only, and an answer without a range says from when it counts', () => {
    const h = open();
    const { total, since } = h.query({ limit: 1 });
    expect(total).toBe(RECENT);
    expect(Math.abs(Date.parse(since!) - (Date.now() - RECENT_DAYS * DAY))).toBeLessThan(60_000);
    expect(h.stats('busy')).toMatchObject({ totalRuns: RECENT, since: expect.any(String) });
    expect(h.allStats()[0]).toMatchObject({ slug: 'busy', totalRuns: RECENT, since: expect.any(String) });
    // A day more than asked for, and at most one small read around it.
    expect(inMemory(h)).toBeGreaterThanOrEqual(RECENT + PER_DAY);
    expect(inMemory(h)).toBeLessThan(RECENT + 3 * PER_DAY);
  });

  it('loads the last days again after the file was replaced', () => {
    const h = open();
    h.query();
    write(busy().slice(100));
    expect(h.query({ limit: 1 }).total).toBe(RECENT);
    expect(inMemory(h)).toBeLessThan(RECENT + 3 * PER_DAY);
  });

  it('a small ledger is loaded whole and names no beginning', () => {
    write([run('rare', 400), run('rare', 1)]);
    const answer = new JobRunHistory(stateDir).query({ slug: 'rare' });
    expect(ids(answer.runs)).toEqual(['rare-1', 'rare-400']);
    expect(answer.since).toBeUndefined();
  });

  it('a question with a range gets all of it', () => {
    const h = open([run('rare', 29)]);
    for (const days of [1, 10, 20, 30, 100]) {
      expect(h.query({ slug: 'busy', sinceHours: days * 24, limit: 1 })).toMatchObject({ total: Math.min(days, DAYS) * PER_DAY });
    }
    expect(h.query({ sinceHours: 24 }).since).toBeUndefined();
    expect(h.stats('rare', 30 * 24).totalRuns).toBe(1);
    expect(inMemory(h)).toBeLessThan(RECENT + 3 * PER_DAY); // the older rows were not kept
  });

  it('shows the only run of a job that ran 40 days ago', () => {
    const h = open([run('rare', 40)]);
    expect(ids(h.query({ slug: 'rare' }).runs)).toEqual(['rare-40']);
    expect(ids(h.localRunsForSlug('rare', 20))).toEqual(['rare-40']);
    expect(h.stats('rare')).toMatchObject({ totalRuns: 0, lastRun: { runId: 'rare-40' } });
  });

  it('fills the last five runs of a job from the older part when only three are recent', () => {
    const h = open([33, 32, 31, 3, 2, 1].map((d) => run('weekly', d)));
    expect(ids(h.query({ slug: 'weekly', limit: 5 }).runs)).toEqual(['weekly-1', 'weekly-2', 'weekly-3', 'weekly-31', 'weekly-32']);
    expect(h.query({ slug: 'weekly', limit: 5 })).toMatchObject({ total: 6 });
    expect(h.query({ slug: 'weekly', limit: 3 })).toMatchObject({ total: 3, since: expect.any(String) });
  });

  it('counts and pages through more older runs than it keeps per job', () => {
    const many = Array.from({ length: 120 }, (_, i) => run('many', 40 - i / 100, { result: i % 2 ? 'success' : 'failure' }));
    const h = open(many);
    expect(h.query({ slug: 'many', limit: 5 })).toMatchObject({ total: 120, runs: { length: 5 } });
    expect(ids(h.query({ slug: 'many', limit: 20, offset: 90 }).runs)).toEqual(ids(many).reverse().slice(90, 110));
    expect(h.query({ slug: 'many', limit: 5, result: 'failure' }).total).toBe(60);
  });

  it("finds this machine's runs behind more runs of another machine than it keeps per job", () => {
    const mine = Array.from({ length: 30 }, (_, i) => run('shared', 44 - i / 100, { machineId: 'm_one' }));
    const others = Array.from({ length: 80 }, (_, i) => run('shared', 40 - i / 100, { machineId: 'm_two' }));
    const h = open([...mine, ...others]);
    h.setMachineId('m_one');
    expect(ids(h.localRunsForSlug('shared', 20))).toEqual(ids(mine).reverse().slice(0, 20));
  });

  it('looks for a job without any run once, not at every question', () => {
    const h = open();
    expect(h.query({ slug: 'never' }).runs).toEqual([]);
    const opened = vi.spyOn(fs, 'openSync');
    expect(h.query({ slug: 'never' }).runs).toEqual([]);
    expect(h.getLastHandoff('never')).toBeNull();
    expect(h.stats('never').lastRun).toBeUndefined();
    expect(opened).not.toHaveBeenCalled();
  });

  it('does not remember a failed look as "never ran", and says the read was not healthy', () => {
    const h = open([run('rare', 40, { handoffNotes: 'the older note' })]);
    h.query();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(fs, 'openSync').mockImplementationOnce(() => { throw new Error('made up'); });
    expect(h.getLastHandoff('rare')).toBeNull();
    expect(h.isReadHealthy()).toBe(false);
    expect(h.getLastHandoff('rare')).toMatchObject({ handoffNotes: 'the older note', fromRunId: 'rare-40' });
    expect(h.isReadHealthy()).toBe(true);
  });

  it('the newest note counts, wherever it is', () => {
    const h = open([run('noted', 40, { handoffNotes: 'first' }), run('noted', 30, { handoffNotes: 'second' }), run('noted', 20), run('fresh', 35, { handoffNotes: 'old' }), run('fresh', 2, { handoffNotes: 'new' })]);
    expect(h.getLastHandoff('noted')?.handoffNotes).toBe('second');
    expect(h.getLastHandoff('fresh')?.handoffNotes).toBe('new');
  });

  it('a run that began in the older part and ends now is one run', () => {
    const h = open([run('long', 21, { result: 'pending' })]);
    expect(h.findRun('long-21')?.result).toBe('pending');
    expect(h.findRun('long-2')).toBeNull();
    h.recordCompletion({ runId: 'long-21', result: 'success' });
    expect(h.findRun('long-21')?.result).toBe('success');
    for (const again of [h, new JobRunHistory(stateDir, { skipCompaction: true })]) {
      const { runs, total } = again.query({ slug: 'long' });
      expect([total, runs.map((r) => r.result)]).toEqual([1, ['success']]);
      expect(again.query({ slug: 'long', sinceHours: 30 * 24 }).total).toBe(1);
      expect(again.query({ slug: 'long', sinceHours: 30 * 24, result: 'pending' }).total).toBe(0);
    }
  });

  it('rows written late with an old time do not push the beginning past newer rows', () => {
    // One such row before every recent one, so that whatever place is read, one of them stands there.
    const rows = busy().flatMap((r, i) => (i >= (DAYS - 20) * PER_DAY ? [run('late', 60 + i / 1e4), r] : [r]));
    write(rows);
    const h = new JobRunHistory(stateDir, { skipCompaction: true });
    expect(h.query({ slug: 'busy', limit: 1 }).total).toBe(RECENT);
  });

  it('many old runs closed at once do not hide the recent runs before them', () => {
    const rows = busy();
    const closed = Array.from({ length: 1000 }, (_, i) => run('closed', 40 - i / 1000, { completedAt: at(12), result: 'failure', outputSummary: 'x'.repeat(850) }));
    const written = rows.findIndex((r) => r.startedAt > at(12));
    write([...rows.slice(0, written), ...closed, ...rows.slice(written)]);
    expect(new JobRunHistory(stateDir, { skipCompaction: true }).query({ slug: 'busy', limit: 1 }).total).toBe(RECENT);
  });

  it('the clean-up at the start leaves the older part byte for byte as it is', () => {
    const recent = busy().slice(-RECENT / 2);
    const older = busy().slice(0, -RECENT).flatMap((r) => [{ ...r, result: 'pending' as const }, r]);
    const migration = { kind: 'migration.completed', runId: 'm-1', startedAt: at(30), completedAt: at(30), trigger: 'cli', perEntry: [] };
    const oldText = older.map((r) => JSON.stringify(r)).join('\n') + '\n' + JSON.stringify(migration) + '\n';
    fs.writeFileSync(file, oldText + recent.flatMap((r) => [{ ...r, result: 'pending' }, r]).map((r) => JSON.stringify(r)).join('\n') + '\n');
    vi.spyOn(console, 'log').mockImplementation(() => {});

    const h = new JobRunHistory(stateDir);

    const text = fs.readFileSync(file, 'utf-8');
    expect(text.startsWith(oldText.slice(0, -500_000))).toBe(true);
    expect(text).toContain(JSON.stringify(migration));
    expect(text.trimEnd().split('\n').slice(-recent.length)).toEqual(recent.map((r) => JSON.stringify(r)));
    expect(h.query({ limit: 1 }).total).toBe(recent.length);
    expect(temps()).toEqual([]);
  });

  it('a row appended by another process during the clean-up is still there', () => {
    write(busy().flatMap((r) => [{ ...r, result: 'pending' as const }, r]));
    const between = JSON.stringify(run('other', 0)) + '\n';
    const append = fs.appendFileSync.bind(fs);
    const cut = fs.truncateSync.bind(fs);
    vi.spyOn(fs, 'truncateSync').mockImplementation((...args) => { append(file, between); cut(...args); });

    const h = new JobRunHistory(stateDir);

    expect(fs.readFileSync(file, 'utf-8').endsWith(between)).toBe(true);
    expect(ids(h.query({ slug: 'other' }).runs)).toEqual(['other-0']);
    expect(h.query({ slug: 'busy', limit: 1 }).total).toBe(RECENT);
    expect(temps()).toEqual([]);
  });

  it('the rule for this file names its real place and sets no limit', () => {
    const registry = JSON.parse(fs.readFileSync(new URL('../../src/data/state-coherence-registry.json', import.meta.url), 'utf-8')) as { entries: Array<{ category: string; paths: string[]; retention?: Record<string, unknown> }> };
    const rules = registry.entries.filter((c) => c.paths.some((p) => p.endsWith('job-runs.jsonl')));
    expect(rules.map((c) => c.category).sort()).toEqual(['audit-job-runs', 'job-run-state']);
    for (const rule of rules) {
      expect(rule.paths.filter((p) => p.endsWith('job-runs.jsonl'))).toEqual(['ledger/job-runs.jsonl']);
      expect(rule.retention ?? {}).not.toHaveProperty('maxBytes');
      expect(rule.retention ?? {}).not.toHaveProperty('keepSegments');
    }
  });
});
