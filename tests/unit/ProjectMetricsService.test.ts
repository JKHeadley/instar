import { publicationOnly } from '../../src/server/projectMomentumMetricCheck.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import { readListMomentum } from '../../src/server/workProjectsRoutes.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProjectMetricsService, parseReaderOutput, type ProjectMetricsDeps } from '../../src/server/ProjectMetricsService.js';
import { mountProjectMetricsRoutes } from '../../src/server/projectMetricsRoutes.js';
import { otherMachines } from '../../src/server/projectMetricsWiring.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildCaptureRuntime } from '../../src/server/projectMomentumCaptureRuntime.js';
import { stepMarkSources } from '../../src/server/projectMomentumMetricCheck.js';
import { latestFreshness, openEpisode } from '../../src/core/MomentumCaptureService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:1234'; const MIN = 60_000;
let home: string; let now: number; let printed: Record<string, string>; let ran: string[];
const line = (value: number | null, cases = 10) => JSON.stringify({ value, at: new Date(now).toISOString(), cases, worst: 4100 });
const metric = (o: object = {}) => ({ id: 'response', name: 'Gate opening', role: 'result', kind: 'climb', unit: 'ms', better: 'down', target: 300, freshForMinutes: 120, minCases: 8, steps: { fast: 300 }, reader: { program: 'read.py', args: ['list'] }, ...o });
const counter = { ...metric(), id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', unit: '%', target: 0, steps: {}, reader: { program: 'read.py', args: ['missing'] } };
const define = (d: object = {}) => { fs.mkdirSync(path.join(home, 'state/project-metrics'), { recursive: true }); fs.writeFileSync(path.join(home, 'state/project-metrics/telegram-1234.json'), JSON.stringify({ conversationKey: KEY, picture: 'stopwatch', metrics: [metric(), counter], ...d })); };
const make = (o: Partial<ProjectMetricsDeps> = {}) => new ProjectMetricsService({
  stateDir: path.join(home, 'state'), projectDir: home, now: () => now,
  ...{ acting: () => true }, projects: () => [{ key: KEY, title: 'Garden' }], milestones: () => [{ nodeId: 'fast', target: '2026-12-31T00:00:00Z', status: 'active' }],
  run: async (_f, a) => { ran.push(a[0]); return { stdout: printed[a[0]] }; }, ...o,
});
beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'pmetrics-')); fs.writeFileSync(path.join(home, 'read.py'), '#'); now = Date.UTC(2026, 11, 28, 12); ran = []; printed = { list: line(2400), missing: line(0) }; });
afterEach(() => { SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/ProjectMetricsService.test.ts' }); });

describe('a project without numbers', () => {
  const asking = (o: Partial<ProjectMetricsDeps> = {}, live = (_key: string) => true) => {
    const told: string[] = [];
    return { told, service: make({ tell: async (key, _subject, text) => { if (!live(key)) return false; expect(text).toContain(`${key.replace(':', '-')}.json`); told.push(key); return true; }, ...o }) };
  };
  const later = async (s: ProjectMetricsService, ms: number) => { now += ms; await s.tick(); };
  const DAY = 24 * 60 * MIN;
  it('is asked at once and once more a day later, also across a restart', async () => {
    const first = asking(); await first.service.tick(); await later(first.service, 60 * MIN);
    expect(first.told).toEqual([KEY]);
    const again = asking(); await again.service.tick(); expect(again.told).toEqual([]);
    await later(again.service, DAY); expect(again.told).toEqual([KEY]);
    await later(again.service, DAY); await later(again.service, 10 * DAY); expect(again.told).toEqual([KEY]);
  });
  it('is not asked once its file is there, even a refused one, nor while it is paused', async () => {
    define({ metrics: [] }); const a = asking(); await a.service.tick(); expect(a.told).toEqual([]);
    const p = asking({ projects: () => [{ key: 'telegram:7', title: 'Pears', paused: true }] }); await p.service.tick(); expect(p.told).toEqual([]);
  });
  it('waits its turn: one letter in ten minutes, and one without a session holds nobody up', async () => {
    const keys = ['telegram:7', 'telegram:8', 'telegram:9'];
    const { told, service } = asking({ projects: () => keys.map((key) => ({ key, title: key })) }, (key) => key !== 'telegram:7');
    await service.tick(); await later(service, 9 * MIN); expect(told).toEqual(['telegram:8']);
    await later(service, MIN); expect(told).toEqual(['telegram:8', 'telegram:9']);
  });
  it('is not asked when another machine measures it, and a machine that is off holds up no ask', async () => {
    const view = { key: KEY, title: 'Garden', state: 'ok', metrics: [] } as never;
    const a = asking({ elsewhere: async () => ({ views: [{ machineId: 'mini', view }], away: [] }) }); await a.service.tick(); expect(a.told).toEqual([]);
    const b = asking({ elsewhere: async () => ({ views: [], away: ['laptop'] }) }); await b.service.tick(); expect(b.told).toEqual([KEY]);
  });
  it('gets one letter, not one each turn, when that letter cannot be written down', async () => {
    fs.mkdirSync(path.join(home, 'state/project-metrics/asked.json.new'), { recursive: true });
    const { told, service } = asking({ report: () => undefined }); await service.tick(); await later(service, 10 * MIN); await later(service, 10 * MIN);
    expect(told).toEqual([KEY]);
  });
  it('whose letter fails does not keep the next one from being asked', async () => {
    const tried: string[] = []; const { service } = asking({ report: () => undefined, projects: () => ['telegram:7', 'telegram:8'].map((key) => ({ key, title: key })),
      tell: async (key) => { tried.push(key); if (key === 'telegram:7') throw new Error('no way there'); return true; } });
    await service.tick(); await later(service, 10 * MIN);
    expect(tried).toEqual(['telegram:7', 'telegram:8']);
  });
  it('asks nobody when the record of what was asked cannot be read', async () => {
    fs.mkdirSync(path.join(home, 'state/project-metrics'), { recursive: true }); fs.writeFileSync(path.join(home, 'state/project-metrics/asked.json'), '{');
    const said: string[] = []; const { told, service } = asking({ report: (t) => { said.push(t); } }); await service.tick();
    expect([told, said.length]).toEqual([[], 1]);
  });
});

it('shares the journal only within one metrics overview and keeps each project’s own result', async () => {
  const projects = [KEY, 'telegram:2345', 'telegram:3456'].map((key, i) => ({ key, title: 'Garden ' + i, paused: i === 2 }));
  define();
  for (const { key } of projects.slice(1)) {
    fs.writeFileSync(path.join(home, 'state/project-metrics', key.replace(':', '-') + '.json'),
      JSON.stringify({ conversationKey: key, picture: 'stopwatch', metrics: [metric(), counter] }));
  }
  let reads = 0;
  const read = createMomentumUnionReader({ selfMachineId: 'local', peers: null,
    journal: { flush() {}, readKindComplete: () => { reads++; return { complete: true, entries: [] }; } } });
  const touched: string[] = [];
  const later: Promise<unknown>[] = [];
  let target = '2026-12-31T00:00:00Z';
  const service = make({ projects: () => projects, milestones: key => {
    touched.push(key);
    readListMomentum(read);
    if (touched.length === 1) later.push(Promise.resolve().then(() => readListMomentum(read)));
    return key === KEY ? [{ nodeId: 'fast', status: 'active', target }] : [];
  } });
  const expected = () => projects.filter(p => !p.paused).map(p => service.project(p.key));
  const first = service.overview();
  expect(touched).toEqual([KEY, 'telegram:2345']);
  expect(reads).toBe(1);
  expect(first).toEqual(expected());
  expect(reads).toBe(3);
  target = '2027-01-02T00:00:00Z';
  const next = service.overview();
  expect(reads).toBe(4);
  expect(next).toEqual(expected());
  expect(next[0].metrics[0].due).toBe(Date.parse(target));
  expect(next[1]).toEqual(first[1]);
  expect(reads).toBe(6);
  await Promise.all(later);
  expect(reads).toBe(7);

  // The local response includes paused projects measured here, unlike the owner overview.
  const local = service.own();
  expect(reads).toBe(8);
  expect(local).toEqual(projects.map(p => service.view(p.key, p.title)));
  expect(reads).toBe(11);
});

describe('a number that moves toward its goal counts as progress of its step, once', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const TASTINGS = { id: 'tastings', name: 'Graded tastings', unit: 'tastings', better: 'up', target: 10, minCases: 1, freshForMinutes: 120, steps: { tasted: 6, season: 10 } };
  /** The real capture runtime over the real numbers; `held` puts a judged wait on the step, `pr` gives it a pull request. */
  const project = ({ held = false, pr = false } = {}) => {
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    let metrics = make({ milestones: () => [] }); let seq = 0;
    const entries: MomentumUnionEntry[] = [];
    const add = (recordType: string, writerRole: string, body: object, recordKey = recordType) => { entries.push({ origin: 'm1', data: { recordType, writerRole, conversationKey: KEY, recordKey, op: 'put', hlc: { physical: now, logical: ++seq, node: 'm1' }, body: { conversationKey: KEY, ...body } } } as MomentumUnionEntry); };
    add('milestone-node', 'project-session', { nodeId: 'tasted', parentId: null, title: 'Taste six jams', result: 'Six graded tastings', check: pr ? { type: 'pr-merged', spec: '2', artifactRefs: [] } : { type: 'command', spec: '["npx","vitest","run","jam.test.ts"]', artifact: 'src/jam.ts', artifactRefs: [] }, target: '2026-12-31T00:00:00Z', forecast: 'f', confidence: 'medium', dependsOn: [], status: 'active' });
    let revision = '';
    const judge = (tasted: 'blocks' | 'not-blocking') => add('wait-judgment', 'judge', { waitId: 'w', waitRevision: revision, dispositions: { tasted }, category: 'external', recheckAt: null });
    if (held) {
      add('momentum-wait', 'project-session', { waitId: 'w', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['tasted'], evidence: [{ type: 'pr', ref: '1' }], reviewDeadline: '2027-01-01T00:00:00Z' });
      revision = `${now}.${seq}.m1`; judge('blocks');
    }
    const sources = stepMarkSources(() => metrics); let draft = 'DRAFT:a'; let journal = 'emitted';
    const start = () => { const made = buildCaptureRuntime({ stateDir: path.join(home, 'momentum'), enabled: () => true, holdsLease: () => true, union: () => ({ complete: true, entries }),
      write: (r) => { add(r.type, 'server', r.body as object, `${r.type}:${r.keyParts.join('/')}`); return { outcome: 'emitted' }; },
      subscribeStop: null, runningSessions: () => [], readers: { metric: sources.read, pr: async () => ({ ok: true, state: 'open', fingerprint: draft }) } as never, stepMarks: sources.stepMarks,
      scrub: (text) => ({ text }), checkpointRef: () => null, linkedProgressAttempt: () => ({ key: 'owner', attemptKey: null }), recordLinkedProgress: () => ({ outcome: journal }), cosClaim: null, isOwnerPaused: () => false, isParked: () => false, intervalMs: 3 * MIN }); made.stop(); return made.capture; };
    let capture = start(); let turn = 0;
    const seen = () => latestFreshness(entries, KEY)?.verdict;
    /** The reader prints this count for a sample `age` old. */
    const measure = async (value: number | null, age = 0) => { printed.list = JSON.stringify({ value, at: new Date(now - age).toISOString(), cases: 5 }); await metrics.tick(); };
    const end = async () => { await capture.handle({ id: `t${++turn}`, conversationKey: KEY, tmuxSession: 's', framework: 'claude-code', at: now } as never); return seen(); };
    return {
      measure, end,
      restart: () => { metrics = make({ milestones: () => [] }); capture = start(); },
      later: (minutes: number) => { now += minutes * MIN; },
      /** The scheduled look between two turns. */
      between: async () => { await capture.reassess(KEY); return seen(); },
      release: async () => { judge('not-blocking'); await capture.released(KEY, ['tasted']); return seen(); },
      again: () => { turn--; return end(); },
      journal: (outcome: string) => { journal = outcome; },
      openPr: () => { draft = 'OPEN:a'; },
      keptNumbers: () => Object.keys((latestFreshness(entries, KEY)?.fingerprints ?? {}) as object).filter((id) => id.startsWith('metric:')).length,
      waking: () => openEpisode(entries, KEY) !== null,
      /** An hour later the reader prints this count, a turn ends, and Momentum looks. */
      look: async (value: number | null, age = 0) => { now += 61 * MIN; await measure(value, age); return end(); },
    };
  };

  it('a new graded tasting counts although the loss stays the same; a repeat, a restart, an older, worse or stale reading does not', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project();
    expect(await p.look(3)).toBe('stalled'); // the start is no movement
    expect(await p.look(4)).toBe('progress');
    expect(await p.look(4)).toBe('stalled');
    p.restart();
    expect(await p.look(4)).toBe('stalled');
    expect(await p.look(3)).toBe('stalled'); // an older sample, and then the same high count again
    expect(await p.look(4)).toBe('stalled');
    expect(await p.look(5, 3 * 60 * MIN)).toBe('stalled'); // three hours old when it was read
    expect(await p.look(null)).toBe('stalled');
    expect(await p.look(5)).toBe('progress');
  });

  it('only a newer sample can raise the count, and an improvement seen too late waits for a new sample', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project();
    await p.look(3);
    expect(await p.look(4, 61 * MIN)).toBe('stalled'); // taken at the very time of the 3
    await p.look(3);
    expect(await p.look(4, 62 * MIN)).toBe('stalled'); // read later, but taken before the newest sample
    expect(await p.look(4)).toBe('progress');
    p.later(61); await p.measure(5); p.later(180);
    expect(await p.end()).toBe('stalled'); // the 5 was fresh when it was read, three hours before anybody looked
    expect(await p.look(5)).toBe('progress');
    expect(await p.look(5)).toBe('stalled');
  });

  it('a number that should fall counts when it falls', async () => {
    define({ metrics: [metric({ ...TASTINGS, better: 'down', target: 1, steps: { tasted: 2 } }), counter] });
    const p = project();
    await p.look(5);
    expect(await p.look(6)).toBe('stalled');
    expect(await p.look(4)).toBe('progress');
    expect(await p.look(4)).toBe('stalled');
    expect(await p.look(2)).toBe('progress');
    expect(await p.look(1)).toBe('stalled'); // the step asked for 2
  });

  it('one improvement counts once over looks between turns, a restart and the next turn', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project();
    await p.look(3); await p.look(3);
    p.later(61); await p.measure(4);
    expect(await p.between()).toBe('progress');
    p.later(5);
    expect(await p.between()).toBe('stalled');
    expect(p.waking()).toBe(true);
    p.restart();
    expect(await p.end()).toBe('stalled');
    expect(await p.look(5)).toBe('progress');
  });

  it('a turn end tried again after its progress was written neither counts it twice nor calls the step stalled', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project();
    await p.look(3);
    p.journal('failed');
    expect(await p.look(4)).toBe('progress');
    p.journal('emitted');
    expect(await p.again()).toBe('couldnt-check');
    expect(await p.look(4)).toBe('stalled');
  });

  it.each([false, true])('a quiet step wakes, also when its first number (%s) has just come', async (withNumber) => {
    define({ metrics: [metric({ ...TASTINGS, steps: { season: 10 } }), counter] });
    const p = project({ pr: true });
    await p.look(3); await p.look(3);
    p.openPr();
    expect(await p.look(3)).toBe('progress');
    expect(p.waking()).toBe(false);
    if (withNumber) define({ metrics: [metric(TASTINGS), counter] });
    p.later(5);
    expect(await p.between()).toBe('stalled');
    expect(p.waking()).toBe(true);
  });

  it('another grader or another definition starts anew, and past the value of the step nothing more counts for it', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project();
    await p.look(3);
    fs.writeFileSync(path.join(home, 'read.py'), '# a stricter grader');
    expect(await p.look(4)).toBe('stalled');
    expect(await p.look(5)).toBe('progress');
    define({ metrics: [metric({ ...TASTINGS, minCases: 2 }), counter] });
    expect(await p.look(6)).toBe('stalled');
    expect(await p.look(8)).toBe('stalled');
  });

  it.each([[null, 4], [null, 3], [5, 4], [5, 3]] as Array<[number | null, number]>)('a grader away for a while (its stand-in reads %s) goes on from its own last value when it is back with %s', async (standIn, back) => {
    fs.writeFileSync(path.join(home, 'jars.py'), '#');
    define({ metrics: [metric(TASTINGS), metric({ ...TASTINGS, id: 'jars', name: 'Labelled jars', reader: { program: 'jars.py', args: ['jars'] } }), counter] });
    const p = project(); const look = (n: number | null) => { printed.jars = JSON.stringify({ value: 7, at: new Date(now + 61 * MIN).toISOString(), cases: 5 }); return p.look(n); };
    expect(await look(3)).toBe('stalled');
    fs.writeFileSync(path.join(home, 'read.py'), '# a stand-in');
    expect(await look(standIn)).toBe('stalled');
    expect(await look(standIn)).toBe('stalled');
    fs.writeFileSync(path.join(home, 'read.py'), '#');
    expect(await look(back)).toBe(back === 4 ? 'progress' : 'stalled');
    expect(await look(back)).toBe('stalled');
  });

  it('old versions of a grader do not pile up in the record', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project();
    for (let version = 0; version < 25; version++) { fs.writeFileSync(path.join(home, 'read.py'), `# ${version}`); await p.look(3); }
    expect(p.keptNumbers()).toBe(21);
    fs.writeFileSync(path.join(home, 'read.py'), '# 23');
    expect(await p.look(4)).toBe('progress'); // the newest ones are the ones kept
  });

  it('a step that a judged wait holds stays held, whatever its number does', async () => {
    define({ metrics: [metric(TASTINGS), counter] });
    const p = project({ held: true });
    await p.look(3);
    expect(await p.look(4)).toBe('idle');
    // What was seen while it was held is not saved up for the release.
    p.later(5);
    expect(await p.release()).toBe('stalled');
    expect(await p.look(5)).toBe('progress');
  });
});

describe('readings', () => {
  it('uses the source time and the project’s own rising count without running another reader', async () => {
    define({ metrics: [metric({ better: 'up' }), counter] });
    const s = make();
    printed.list = line(15);
    await s.tick();
    const wake = now;
    now += 61 * MIN;
    printed.list = line(16);
    await s.tick();
    expect(s.improvedSince?.(KEY, wake)).toBe(true);
    expect(s.improvedSince('telegram:900', wake)).toBe(false);
    expect(s.improvedSince(KEY, now)).toBe(false);
    expect(ran).toHaveLength(4);
    now += 60 * MIN;
    await s.tick();
    expect(s.improvedSince(KEY, wake)).toBe(true);
    now += 60 * MIN; // The last usable sample is exactly 120 minutes old.
    printed.list = line(null);
    await s.tick();
    expect(s.improvedSince(KEY, wake)).toBe(true);
    now += 61 * MIN;
    printed.list = line(17, 1);
    await s.tick();
    expect(s.improvedSince(KEY, wake)).toBe(false); // last usable reading is stale
  });

  it('compares a falling result to the wake baseline and ignores partial recovery and old samples', async () => {
    define();
    const s = make();
    const wake = now;
    const read = async (minutes: number, value: number) => {
      now = wake + minutes * MIN;
      printed.list = line(value);
      await s.tick();
    };
    await read(0, 1000);
    await read(180, 1400);
    await read(241, 1200);
    expect(s.improvedSince?.(KEY, wake)).toBe(false);
    expect(s.improvedSince(KEY, wake + 121 * MIN)).toBe(false);
    expect(s.improvedSince(KEY, wake + 180 * MIN)).toBe(true);
    await read(302, 900);
    expect(s.improvedSince(KEY, wake)).toBe(true);
    expect(s.improvedSince(KEY, wake + 121 * MIN)).toBe(false);
  });

  it('compares completed results across midnight and ignores a reading older than a day', async () => {
    define({ metrics: [metric({ freshForMinutes: 48 * 60 }), counter] });
    now = Date.UTC(2026, 11, 28, 23, 50);
    const wake = now;
    const s = make();
    const source = (at: number, value: number) => ({ key: KEY, id: 'response', at, recordedAt: at, cases: 20, value });
    await s.tick();
    const log = path.join(home, 'state/project-metrics/readings.jsonl');
    const reader = JSON.parse(fs.readFileSync(log, 'utf8').split('\n')[0]).reader;
    now += 20 * MIN;
    fs.appendFileSync(log, JSON.stringify({ ...source(now, 1000), reader }) + '\n');
    expect(make().improvedSince?.(KEY, wake)).toBe(true);
    for (const hours of [23, 24, 25, 72, 119]) {
      now = wake + hours * 60 * MIN;
      fs.appendFileSync(log, JSON.stringify({ ...source(now, 1000), reader }) + '\n');
      expect(make().improvedSince(KEY, wake)).toBe(hours <= 24);
    }
  });

  it('one number is answered from its own readings only, however many the other projects have', async () => {
    define(); const s = make(); await s.tick(); const alone = JSON.stringify(s.view(KEY, 'Garden').metrics);
    const other = Array.from({ length: 500 }, (_, i) => JSON.stringify({ key: 'telegram:5678', id: 'response', recordedAt: now, at: now, value: i, cases: 10, reader: 'x' })).join('\n');
    fs.appendFileSync(path.join(home, 'state/project-metrics/readings.jsonl'), `${other}\n`);
    const full = make(); expect(JSON.stringify(full.view(KEY, 'Garden').metrics)).toBe(alone);
    const held = (full as unknown as { readings: Map<string, unknown[]> }).readings; expect([held.get(`${KEY} response`)?.length, held.get('telegram:5678 response')?.length]).toEqual([1, 500]);
  });
  it('runs each program, keeps the reading over a restart, and runs it again after half its life', async () => {
    define(); const s = make();
    expect(s.summary(KEY)).toEqual({ state: 'pending', why: 'Waiting for the first measurement.' });
    expect(await s.tick()).toBe(2); expect(ran).toEqual(['list', 'missing']);
    now += 59 * MIN; expect(await s.tick()).toBe(0);
    now += MIN; expect(await s.tick()).toBe(2);
    const again = make().view(KEY, 'Garden');
    expect(again).toMatchObject({ state: 'ok', picture: 'stopwatch', colour: 'amber' });
    expect(again.metrics[0]).toMatchObject({ verdict: { value: 2400, start: 2400, why: 'too-early' }, worst: 4100, due: Date.parse('2026-12-31T00:00:00Z'), measurable: true });
    expect(make().summary(KEY)).toMatchObject({ state: 'ok', headline: 'Gate opening: 2400 ms, goal 300 ms (not there yet)' });
  });
  it('the line on the work page is rounded, but never onto the goal, and names no goal before there is one', async () => {
    const said = async (v: number, o: object = {}) => { define({ metrics: [metric({ unit: '%', target: 8, ...o }), counter] }); SafeFsExecutor.safeRmSync(path.join(home, 'state/project-metrics/readings.jsonl'), { force: true, operation: 'tests/unit/ProjectMetricsService.test.ts' }); printed.list = line(v); const s = make(); await s.tick(); const x = s.summary(KEY); return x.state === 'ok' ? x.headline : x.state; };
    expect(await said(16.867469879518072)).toBe('Gate opening: 16.9%, goal 8% (not there yet)');
    expect(await said(8.02)).toBe('Gate opening: 8.02%, goal 8% (not there yet)');
    expect(await said(12, { goalFrom: '2027-01-01' })).toBe('Gate opening: 12%. The goal is set later.');
  });
  it('looks for a newer reading at least every six hours, however long one counts', async () => {
    define({ metrics: [metric({ freshForMinutes: 2880 }), { ...counter, freshForMinutes: 2880 }] }); const s = make(); expect(await s.tick()).toBe(2);
    now += 359 * MIN; expect(await s.tick()).toBe(0);
    now += MIN; expect(await s.tick()).toBe(2);
  });
  it('a paused project is not measured, keeps its page with its last numbers, and no list counts it', async () => {
    let paused = false; define(); const s = make({ projects: () => [{ key: KEY, title: 'Garden', ...(paused ? { paused } : {}) }] }); await s.tick();
    paused = true; now += 26 * 60 * MIN; expect(await s.tick()).toBe(0);
    expect(s.project(KEY)).toMatchObject({ state: 'ok', colour: 'grey', metrics: [{ verdict: { why: 'stale', value: 2400 } }, {}] });
    expect(s.overview()).toEqual([]);
  });
  it('a step without a milestone carries its own day, and is reached when its value and every counter-number hold together', async () => {
    const steps = { fast: 300, soon: 1000 }; const stepDays = { soon: '2026-12-27', fast: '2026-12-29' };
    define({ metrics: [metric({ steps, stepDays }), counter] }); const s = make(); await s.tick();
    const step = () => s.view(KEY, '').metrics[0].steps.find((x) => x.nodeId === 'soon')!;
    expect(step()).toEqual({ nodeId: 'soon', value: 1000, due: Date.parse('2026-12-27T23:59:59'), reachedAt: null });
    // A milestone's date wins over the day in the file.
    expect(s.view(KEY, '').metrics[0].due).toBe(Date.parse('2026-12-31T00:00:00Z'));
    expect(s.view(KEY, '').metrics[0]).not.toHaveProperty('stepDays');
    now += 60 * MIN; printed = { list: line(900), missing: line(4) }; await s.tick(); expect(step().reachedAt).toBeNull();
    // Not the day of the first good value: a check failed on it. A check that fails later takes nothing back.
    now += 60 * MIN; const at = new Date(now).toISOString(); printed = { list: line(950), missing: line(0) }; await s.tick(); expect(step().reachedAt).toBe(at);
    now += 60 * MIN; printed = { list: line(900), missing: line(4) }; await s.tick(); expect(step().reachedAt).toBe(at);
  });
  it('a step with a row and a day of its own is reached on the day its row was complete', async () => {
    define({ metrics: [metric({ target: 100, steps: { soon: 1000 }, stepDays: { soon: '2026-12-31' }, inARow: { count: 5, unit: 'day', steps: { soon: 2 } } }), counter] }); const s = make(); const times: string[] = [];
    const reached = () => s.view(KEY, '').metrics[0].steps[0].reachedAt;
    for (let i = 0; i < 2; i++) { printed = { list: line(900), missing: line(0) }; times.push(new Date(now).toISOString()); await s.tick(); expect(reached()).toBeNull(); now += 24 * 60 * MIN; }
    printed = { list: line(900), missing: line(0) }; await s.tick(); expect(reached()).toBe(times[1]);
  });
  it('shows the weeks in a row from the program itself, also when its newest line has no number', async () => {
    const periods = [{ end: '2026-12-18', value: 200, cases: 9 }, { end: '2026-12-25', value: 250, cases: 9 }];
    define({ metrics: [metric({ inARow: { count: 3, unit: 'week' } }), counter] }); const s = make(); printed.list = JSON.stringify({ value: 250, at: new Date(now).toISOString(), cases: 9, periods }); await s.tick();
    expect(s.view(KEY, '').metrics.map((m) => m.run)).toEqual([{ n: 2, count: 3, unit: 'week', done: null, lastBreak: null, breakName: null }, null]);
    now += 60 * MIN; printed.list = JSON.stringify({ value: null, periods: [...periods, { end: '2026-12-26', value: 900, cases: 9 }].slice(1, 2) }); await s.tick();
    expect(s.view(KEY, '').metrics[0]).toMatchObject({ run: { n: 1 }, verdict: { colour: 'grey' } });
  });
  it('keeps how many cases a program left out', async () => {
    define(); const s = make(); printed.list = JSON.stringify({ value: 5, at: new Date(now).toISOString(), cases: 9, leftOut: 2 }); await s.tick();
    expect(s.view(KEY, '').metrics.map((m) => [m.cases, m.leftOut])).toEqual([[9, 2], [10, null]]);
  });
  it('tells whether a milestone is reached from its own readings only', async () => {
    define(); const s = make(); printed.list = line(300); await s.tick();
    expect(s.milestone).toBeTypeOf('function');
    const { definitionHash } = await import('../../src/core/ProjectMetricMilestone.js');
    const spec = `response#${definitionHash(s.definition(KEY)!.def!.metrics, 'response')}`;
    expect(s.milestone(KEY, 'fast', spec)).toMatchObject({ ok: true, state: 'reached' }); expect(s.newestAt(KEY, spec)).toBe(now);
    expect(s.milestone('telegram:999', 'fast', spec)).toEqual({ ok: false, reason: 'metrics-definition-missing' });
    // A changed program is run at once, and until then its earlier version's reading is no evidence.
    fs.writeFileSync(path.join(home, 'read.py'), '# changed'); expect(s.milestone(KEY, 'fast', spec)).toEqual({ ok: false, reason: 'metric-program-changed:response' });
    now += MIN; expect(await s.tick()).toBe(2); expect(await s.tick()).toBe(0); expect(s.milestone(KEY, 'fast', spec)).toMatchObject({ ok: true, state: 'reached' });
  });
  it('a program that fails or prints nonsense is a grey reading, not a skipped one', async () => {
    define(); const s = make(); await s.tick();
    now += 60 * MIN; printed = { list: 'Traceback', missing: line(null, 3) }; await s.tick();
    const v = s.view(KEY, ''); expect(v.metrics.map((m) => m.verdict.colour)).toEqual(['grey', 'grey']);
    expect(v.metrics[0].verdict).toMatchObject({ why: 'unreadable', value: 2400 });
    const t = make({ run: async () => { throw new Error('timeout'); } }); now += 60 * MIN; expect(await t.tick()).toBe(2);
    expect(t.view(KEY, '').colour).toBe('grey');
  });
  it('goes grey by itself when nothing runs any more', async () => {
    define(); const s = make(); await s.tick(); now += 121 * MIN;
    expect(s.view(KEY, '').metrics[0].verdict).toMatchObject({ colour: 'grey', why: 'stale' });
    expect(s.summary('telegram:1')).toEqual({ state: 'pending', why: 'Waiting for the first measurement.' });
  });
  it('tries again sooner after a failed run, so a source that was away for a moment does not leave the number grey for long', async () => {
    define(); printed.list = line(null); const s = make(); await s.tick(); ran = [];
    now += 14 * MIN; expect(await s.tick()).toBe(0);
    now += MIN; printed.list = line(2400); expect(await s.tick()).toBe(1); expect(ran).toEqual(['list']);
    now += 15 * MIN; expect(await s.tick()).toBe(0);
  });
  it('one number that cannot be kept is reported, the next one goes on, and the program is not started again every minute', async () => {
    define(); const heard: string[] = []; let calls = 0;
    const s = make({ report: (x) => { heard.push(x); }, onReading: () => { if (++calls === 1) throw new Error('no room'); } });
    expect(await s.tick()).toBe(1); expect(heard).toEqual([`[project-metrics] ${KEY} response: no room`]); expect(ran).toEqual(['list', 'missing']);
    const log = path.join(home, 'state/project-metrics/readings.jsonl'); fs.renameSync(log, `${log}.kept`); fs.mkdirSync(log); // a file that cannot be written
    now += 60 * MIN; expect(await s.tick()).toBe(0); expect(heard).toHaveLength(3);
    now += MIN; expect(await s.tick()).toBe(0); expect(ran).toHaveLength(4);
    const lost = make({ report: (x) => { heard.push(x); }, projects: () => { throw new Error('no list'); } }); expect(await lost.tick()).toBe(0); expect(heard[3]).toContain('no list');
  });
  it('says whether a second reader confirmed the program, and when it changed since', async () => {
    define(); const s = make(); await s.tick(); const conf = () => s.view(KEY, '').metrics[0].confirmed;
    expect(conf()).toBe('no');
    const version = JSON.parse(fs.readFileSync(path.join(home, 'state/project-metrics/readings.jsonl'), 'utf8').split('\n')[0]).reader;
    fs.writeFileSync(path.join(home, 'state/project-metrics/confirmed.json'), JSON.stringify({ [KEY]: { response: version } })); expect(conf()).toBe('yes');
    fs.writeFileSync(path.join(home, 'read.py'), '# another program'); now += 60 * MIN; await s.tick(); expect(conf()).toBe('changed');
  });
  it('takes the source\'s own time, not the time of the run', () => {
    expect(parseReaderOutput('noise\n{"value":1,"at":"2026-12-27T00:00:00Z","cases":9}\n', now)).toEqual({ at: Date.parse('2026-12-27T00:00:00Z'), value: 1, cases: 9 });
    expect(parseReaderOutput('{"value":1,"cases":9}', now)).toMatchObject({ value: null, why: 'no time of the source' });
    expect(parseReaderOutput('{"value":1,"at":"2099-01-01T00:00:00Z","cases":9}', now)).toEqual({ at: now, value: null, cases: 0, why: 'a source time in the future' });
    expect(parseReaderOutput('{"value":"1","at":"2026-12-27T00:00:00Z","cases":9}', now)).toMatchObject({ value: null, why: 'neither a number nor null' });
    expect(parseReaderOutput('{"value":null,"at":"2026-12-27T00:00:00Z","cases":9}', now)).toEqual({ at: Date.parse('2026-12-27T00:00:00Z'), value: null, cases: 9 });
  });
});

describe('definitions', () => {
  it('no file reads as not measured yet; a refused file says why and runs nothing', async () => {
    expect(make().view(KEY, 'Garden')).toMatchObject({ state: 'not-measured-yet', colour: 'grey', metrics: [] });
    for (const [d, word] of [[{ metrics: [metric()] }, 'counter-number'], [{ picture: 'pie' }, 'picture'], [{ conversationKey: 'telegram:1' }, 'another conversation'], [{ metrics: [] }, 'no numbers'],
      [{ metrics: [metric({ reader: { program: '/bin/sh' } }), counter] }, 'reader'], [{ metrics: [metric({ reader: { program: '../x.py' } }), counter] }, 'reader'], [{ metrics: [metric({ role: 'x' }), counter] }, 'lacks']] as const) {
      define(d); const s = make(); expect(await s.tick()).toBe(0);
      const v = s.view(KEY, ''); expect(v).toMatchObject({ state: 'definition-refused', colour: 'grey' }); expect(v.problems.join(' ')).toContain(word);
    }
  });
  it('a program linked from inside to outside the agent\'s folder is refused', () => {
    const out = path.join(os.tmpdir(), `pm-out-${process.pid}.py`); fs.writeFileSync(out, '#');
    try { fs.symlinkSync(out, path.join(home, 'link.py')); define({ metrics: [metric({ reader: { program: 'link.py' } }), counter] }); expect(make().view(KEY, '').state).toBe('definition-refused'); }
    finally { SafeFsExecutor.safeUnlinkSync(out, { operation: 'tests/unit/ProjectMetricsService.test.ts' }); }
  });
  it('a number without a program is allowed and stays grey', async () => {
    define({ metrics: [metric({ reader: null }), counter] }); const s = make(); expect(await s.tick()).toBe(1);
    expect(s.view(KEY, '').metrics[0]).toMatchObject({ measurable: false, verdict: { colour: 'grey', why: 'never-measured' } });
  });
});

describe('routes', () => {
  const app = (owner = true, on = true) => { const a = express(); const r = express.Router(); const s = on ? make() : null; mountProjectMetricsRoutes(r, { service: () => s, ownerOk: () => owner }); a.use(r); return a; };
  it('returns the hash that binds a milestone to its own step and every counter rule', async () => {
    define({ metrics: [metric({ steps: { fast: 450 } }), counter] });
    const s = make();
    const { body } = await request(app()).get(`/work/projects/${encodeURIComponent(KEY)}/metrics`).expect(200);
    expect(body.metrics[0].definitionHash).toMatch(/^[a-f0-9]{16}$/);
    const spec = `response#${body.metrics[0].definitionHash}`;
    expect(s.milestoneRule(KEY, 'fast', spec)).toBe('Gate opening, 450 ms or less, at least 8 cases, no older than 120 minutes. Also Missed plants, 0 % or less, at least 8 cases, no older than 120 minutes');
    expect(s.milestoneRule(KEY, 'other', spec)).toBeNull();
    expect(s.milestoneRule(KEY, 'fast', 'response#0000000000000000')).toBeNull();
    printed.list = line(400); await s.tick();
    expect(s.milestone(KEY, 'fast', spec)).toMatchObject({ ok: true, state: 'reached' });
  });

  it('answers one project and all of them; an unknown key, a stranger and a switched-off agent get nothing', async () => {
    define();
    expect((await request(app()).get(`/work/projects/${encodeURIComponent(KEY)}/metrics`)).body).toMatchObject({ key: KEY, title: 'Garden', state: 'ok' });
    expect((await request(app()).get('/work/projects/metrics')).body.projects).toHaveLength(1);
    expect((await request(app()).get('/work/projects/telegram%3A1/metrics')).status).toBe(404);
    expect((await request(app(false)).get('/work/projects/metrics')).status).toBe(403);
    expect((await request(app(true, false)).get('/work/projects/metrics')).status).toBe(503);
  });
});

it('names an old reading on the work page without exposing the placeholder target', async () => {
  define({ metrics: [metric({ goalFrom: '2027-01-01', target: 999 }), counter] });
  const s = make();
  await s.tick();
  now += 121 * MIN;
  expect(s.summary(KEY)).toMatchObject({ headline: 'Gate opening: 2400 ms. This reading is out of date.' });
});

describe('a purpose with evidence', () => {
  const words = 'Open the garden gate faster.';
  const timestamp = '2026-12-03T01:20:00Z';
  const proposed = { serves: 'The garden', goal: 'Under 300 ms.' };
  const ref = { conversation: 'telegram:9', message: '1234567890123456' };
  const write = (row: object | string) => {
    const dir = path.join(home, 'state/project-metrics'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'purposes.json'), typeof row === 'string' ? row : JSON.stringify({ [KEY]: row }));
  };
  const message = { topicId: 9, messageId: Number(ref.message), text: words, fromUser: true, telegramUserId: 7, timestamp, sessionName: null };
  const withMessage = (o: object) => make({ ownerId: () => 7, purposeStore: () => ({ isReady: () => true, getMessageByNumber: () => ({ ...message, ...o }) }) });
  const read = async (s: ProjectMetricsService) => {
    const app = express(), router = express.Router();
    mountProjectMetricsRoutes(router, { service: () => s, ownerOk: () => true });
    app.use(router);
    const r = await request(app).get('/work/projects/telegram%3A1234/metrics');
    expect(r.status).toBe(200);
    return r.body.purpose;
  };

  it('uses the original time and the exact owner text before a divider on imported history', async () => {
    write({ ...ref, words, date: '1999-01-01' });
    const s = withMessage({ origin: 'imported', text: words + '\n---\nPasted example' });
    expect(await read(s)).toEqual({ words, date: timestamp });
    write({ ...ref, words: 'Pasted example', ...proposed });
    expect(await read(s)).toEqual(proposed);
  });
  it('keeps the proposal without crediting changed, forwarded, pasted or relayed words', async () => {
    write({ ...proposed, ...ref, words });
    for (const o of [{ text: 'Open the garden gate slowly.' }, { telegramUserId: 8 }, { forwarded: true }, { origin: 'relay' },
      { origin: 'a2a' }, { fromUser: false }, { text: '[Pasted text] ' + words }, { text: '> ' + words }, { topicId: 10 }]) {
      expect(await read(withMessage(o))).toEqual(proposed);
    }
    write({ words, ...proposed });
    expect(await read(withMessage({}))).toEqual(proposed);
  });
  it('requires every cited goal message from the owner and keeps the separate proposed goal', async () => {
    const goalYours = 'Under one second.';
    const s = make({ ownerId: () => 7, purposeStore: () => ({ isReady: () => true,
      getMessageByNumber: (topicId, messageId) => ({ ...message, topicId, messageId, telegramUserId: messageId === 4 ? 8 : 7 }) }) });
    for (const refs of [[], [ref, { message: '4' }], [ref, {}], [ref, { message: '9007199254740993' }]]) {
      write({ ...proposed, goalYours, goalYoursMessages: refs }); expect(await read(s)).toEqual(proposed);
    }
    write({ ...proposed, goalYours, goalYoursMessages: [ref, { message: '5' }] });
    expect(await read(s)).toEqual({ ...proposed, goalYours });
  });
  it('retries unavailable history and remembers a successful lookup until the file changes', async () => {
    let ready = false, calls = 0;
    const store = { isReady: () => ready, getMessageByNumber: () => { if (++calls === 1) throw new Error('closed'); return message; } };
    const s = make({ ownerId: () => 7, purposeStore: () => store });
    write({ ...ref, words, ...proposed });
    expect(await read(s)).toEqual(proposed);
    ready = true;
    expect(await read(s)).toEqual(proposed);
    expect(await read(s)).toMatchObject({ words });
    expect(await read(s)).toMatchObject({ words });
    expect(calls).toBe(2);
    define(); await s.tick(); write('{');
    expect(await read(s)).toBeUndefined();
    expect(s.project(KEY)?.metrics[0].verdict.value).toBe(2400);
  });
});

describe('a project measured on another machine', () => {
  const ask = (s: ProjectMetricsService, url: string) => { const a = express(); const r = express.Router(); mountProjectMetricsRoutes(r, { service: () => s, ownerOk: () => true }); a.use(r); return request(a).get(url); };
  const one = `/work/projects/${encodeURIComponent(KEY)}/metrics`;
  /** The machine with the file, measured once; the caller has no file. */
  const measured = async () => { define(); const s = make({ machineName: () => 'Desk' }); await s.tick(); const views = s.overview().map((view) => ({ machineId: 'm0', view })); SafeFsExecutor.safeRmSync(path.join(home, 'state/project-metrics'), { recursive: true, force: true, operation: 'tests/unit/ProjectMetricsService.test.ts' }); return views; };

  it('is shown here from that machine, starts no program here, and stands on the work page', async () => {
    const views = await measured(); ran = []; const heard: string[] = []; let asked = 0;
    const s = make({ elsewhere: async () => { asked++; return { views, away: [] }; }, onReading: (k) => { heard.push(k); } });
    expect(await s.tick()).toBe(0); expect(ran).toEqual([]); expect(heard).toEqual([KEY]);
    expect((await ask(s, one)).body).toMatchObject({ state: 'ok', measuredOn: 'Desk', metrics: [{ verdict: { value: 2400 } }, {}] });
    expect(s.summary(KEY)).toMatchObject({ state: 'ok', headline: expect.stringContaining('2400 ms') });
    expect(s.milestone(KEY, 'fast', 'response#0123456789abcdef')).toEqual({ ok: false, reason: 'metrics-on-another-machine' });
    now += 5 * MIN; await s.tick(); expect([asked, heard]).toEqual([2, [KEY]]); // the same numbers are no news
  });
  it('a cached result that passes its freshness limit loses both the value and the green light', async () => {
    const views = await measured();
    const s = make({ elsewhere: async () => ({ views, away: [] }) });
    now += 119 * MIN;
    await s.tick();
    expect(s.project(KEY)?.metrics[1]?.verdict.colour).toBe('green');
    now += 2 * MIN;
    expect(s.project(KEY)).toMatchObject({ colour: 'grey', metrics: [{ verdict: { value: null } }, { verdict: { colour: 'grey', value: null } }] });
  });
  it('its own file always wins, and then nobody is asked', async () => {
    define(); let asked = 0; const s = make({ ...{ acting: () => false }, elsewhere: async () => { asked++; return { views: [], away: ['m0'] }; } });
    expect(await s.tick()).toBe(2); expect((await ask(s, one)).status).toBe(200); expect(asked).toBe(0);
  });
  it('a failed round keeps its original time for fifteen minutes and expires only once', async () => {
    const views = await measured(); let up = true; const heard: string[] = [];
    const s = make({ elsewhere: async () => { if (up) return { views, away: [] }; throw new Error('no answer'); }, onReading: (k) => heard.push(k), report: () => {} });
    await s.tick(); up = false;
    now += 14 * MIN;
    expect((await ask(s, one)).body).toMatchObject({ state: 'ok', metrics: [{ verdict: { value: 2400, measuredAt: now - 14 * MIN } }, {}] });
    expect(s.milestone(KEY, 'fast', 'response#0123456789abcdef').ok).toBe(false);
    now += 2 * MIN; const gone = await ask(s, one); expect([gone.status, gone.body.error]).toEqual([503, 'measured-on-another-machine']);
    expect((await ask(s, '/work/projects/metrics')).body).toMatchObject({ projects: [{ state: 'not-answering' }] });
    expect(s.summary(KEY)).toEqual({ state: 'pending' });
    expect(heard).toEqual([KEY, KEY]);
    up = true; now += MIN;
    expect((await ask(s, one)).body).toMatchObject({ state: 'ok', measuredOn: 'Desk' });
  });
  it('a machine that never named this project does not make it look measured elsewhere', async () => {
    const s = make({ elsewhere: async () => ({ views: [], away: ['m0'] }) });
    await s.tick(); expect((await ask(s, one)).body.state).toBe('not-measured-yet');
    expect(s.summary(KEY)).toEqual({ state: 'pending', why: 'Waiting for the first measurement.' });
  });
  it('removal on the measuring machine counts even while another machine is silent', async () => {
    let views = await measured(); const s = make({ elsewhere: async () => ({ views, away: ['m1'] }) });
    await s.tick(); expect(s.project(KEY)?.state).toBe('ok'); views = []; now += 5 * MIN; await s.tick(); expect(s.project(KEY)).toMatchObject({ state: 'not-measured-yet' });
    expect((await ask(s, '/work/projects/metrics?scope=local')).body).toEqual({ projects: [] });
    define(); expect((await ask(s, '/work/projects/metrics?scope=local')).body.projects).toHaveLength(1);
  });
  it('the newest measurement wins in either order even against a greener or empty view', async () => {
    const [older] = await measured();
    const fresh = { machineId: 'm2', view: { ...older.view, measuredOn: 'Shelf', colour: 'grey' as const,
      metrics: older.view.metrics.map((m) => ({ ...m, verdict: { ...m.verdict, measuredAt: now + 1 } })) } };
    const empty = { machineId: 'm1', view: { ...older.view, metrics: [] } };
    for (const views of [[older, empty, fresh], [fresh, older, empty]]) {
      const s = make({ elsewhere: async () => ({ views, away: [] }) });
      await s.tick();
      expect(s.project(KEY)).toMatchObject({ measuredOn: 'Shelf', colour: 'grey' });
      expect(s.project(KEY)).not.toHaveProperty('machineId');
    }
  });
  it('the measuring machine can return 503 while restarting and then recover', async () => {
    const views = await measured();
    const serve = (status: number, body: unknown) => new Promise<{ port: number; close: () => void }>((ok) => { const a = express(); a.get('/work/projects/metrics', (req, res) => { res.status(req.query.scope === 'local' ? status : 400).json(body); }); const h = a.listen(0, '127.0.0.1', () => ok({ port: (h.address() as { port: number }).port, close: () => { h.close(); } })); });
    const good = await serve(200, { projects: views.map((x) => x.view) }); const off = await serve(503, { error: 'project-metrics-off' }); const odd = await serve(200, { projects: 'none' }); const dead = await serve(200, {}); dead.close();
    const from = (...on: Array<{ port: number }>) => otherMachines({ config: { authToken: 't' } as never, recordRopeResult: null as never, resolvePeerUrls: () => on.map((o, n) => ({ machineId: `m${n}`, url: `http://127.0.0.1:${o.port}`, kind: 'tailscale' })) as never })();
    try {
      expect((await from(off, odd, dead)).away.sort()).toEqual(['m0', 'm1', 'm2']);
      let source = good;
      const s = make({ elsewhere: () => from(source) });
      await s.tick(); source = off; now += 14 * MIN;
      expect((await ask(s, one)).body).toMatchObject({ state: 'ok', measuredOn: 'Desk' });
      now += 2 * MIN; expect((await ask(s, one)).status).toBe(503);
      source = good; now += MIN;
      expect((await ask(s, one)).body.state).toBe('ok');
    } finally { for (const o of [good, off, odd]) o.close(); }
  });
});

it('keeps a real measured step out of publication checks even when the primary number reaches its target', async () => {
  define();
  printed.list = line(240);
  printed.missing = line(0, 2);
  const metrics = make();
  await metrics.tick();
  expect(publicationOnly(KEY, 'fast', metrics)).toBe(false);
  expect(publicationOnly(KEY, 'report', metrics)).toBe(true);
  expect(publicationOnly(KEY, 'fast', make())).toBe(false);
  expect(publicationOnly(KEY, 'report', null)).toBeNull();
  expect(metrics.project(KEY)?.metrics.find(m => m.id === 'response')?.steps[0].reachedAt).toBeNull();
});
