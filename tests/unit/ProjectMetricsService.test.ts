import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProjectMetricsService, parseReaderOutput, type ProjectMetricsDeps } from '../../src/server/ProjectMetricsService.js';
import { mountProjectMetricsRoutes } from '../../src/server/projectMetricsRoutes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const KEY = 'telegram:1234'; const MIN = 60_000;
let home: string; let now: number; let acting: boolean; let printed: Record<string, string>; let ran: string[];
const line = (value: number | null, cases = 10) => JSON.stringify({ value, at: new Date(now).toISOString(), cases, worst: 4100 });
const metric = (o: object = {}) => ({ id: 'response', name: 'Gate opening', role: 'result', kind: 'climb', unit: 'ms', better: 'down', target: 300, freshForMinutes: 120, minCases: 8, steps: { fast: 300 }, reader: { program: 'read.py', args: ['list'] }, ...o });
const counter = { ...metric(), id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', unit: '%', target: 0, steps: {}, reader: { program: 'read.py', args: ['missing'] } };
const define = (d: object = {}) => { fs.mkdirSync(path.join(home, 'state/project-metrics'), { recursive: true }); fs.writeFileSync(path.join(home, 'state/project-metrics/telegram-1234.json'), JSON.stringify({ conversationKey: KEY, picture: 'stopwatch', metrics: [metric(), counter], ...d })); };
const make = (o: Partial<ProjectMetricsDeps> = {}) => new ProjectMetricsService({
  stateDir: path.join(home, 'state'), projectDir: home, now: () => now, acting: () => acting,
  projects: () => [{ key: KEY, title: 'Garden' }], milestones: () => [{ nodeId: 'fast', target: '2026-12-31T00:00:00Z', status: 'active' }],
  run: async (_f, a) => { ran.push(a[0]); return { stdout: printed[a[0]] }; }, ...o,
});
beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'pmetrics-')); fs.writeFileSync(path.join(home, 'read.py'), '#'); now = Date.UTC(2026, 11, 28, 12); acting = true; ran = []; printed = { list: line(2400), missing: line(0) }; });
afterEach(() => { SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/ProjectMetricsService.test.ts' }); });

describe('readings', () => {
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
  it('keeps how many cases a program left out', async () => {
    define(); const s = make(); printed.list = JSON.stringify({ value: 5, at: new Date(now).toISOString(), cases: 9, leftOut: 2 }); await s.tick();
    expect(s.view(KEY, '').metrics.map((m) => [m.cases, m.leftOut])).toEqual([[9, 2], [10, null]]);
  });
  it('tells whether a milestone is reached from its own readings only, and nothing on another machine', async () => {
    define(); const s = make(); printed.list = line(300); await s.tick();
    expect(s.milestone).toBeTypeOf('function');
    const { definitionHash } = await import('../../src/core/ProjectMetricMilestone.js');
    const spec = `response#${definitionHash(s.definition(KEY)!.def!.metrics, 'response')}`;
    expect(s.milestone(KEY, 'fast', spec)).toMatchObject({ ok: true, state: 'reached' }); expect(s.newestAt(KEY, spec)).toBe(now);
    expect(s.milestone('telegram:999', 'fast', spec)).toEqual({ ok: false, reason: 'metrics-definition-missing' });
    // A changed program is run at once, and until then its earlier version's reading is no evidence.
    fs.writeFileSync(path.join(home, 'read.py'), '# changed'); expect(s.milestone(KEY, 'fast', spec)).toEqual({ ok: false, reason: 'metric-program-changed:response' });
    now += MIN; expect(await s.tick()).toBe(2); expect(await s.tick()).toBe(0); expect(s.milestone(KEY, 'fast', spec)).toMatchObject({ ok: true, state: 'reached' });
    acting = false; expect(s.milestone(KEY, 'fast', spec)).toEqual({ ok: false, reason: 'metrics-on-another-machine' });
  });
  it('a program that fails or prints nonsense is a grey reading, not a skipped one', async () => {
    define(); const s = make(); await s.tick();
    now += 60 * MIN; printed = { list: 'Traceback', missing: line(null, 3) }; await s.tick();
    const v = s.view(KEY, ''); expect(v.metrics.map((m) => m.verdict.colour)).toEqual(['grey', 'grey']);
    expect(v.metrics[0].verdict).toMatchObject({ why: 'unreadable', value: 2400 });
    const t = make({ run: async () => { throw new Error('timeout'); } }); now += 60 * MIN; expect(await t.tick()).toBe(2);
    expect(t.view(KEY, '').colour).toBe('grey');
  });
  it('goes grey by itself when nothing runs any more; another machine writes nothing', async () => {
    define(); const s = make(); await s.tick(); now += 121 * MIN;
    expect(s.view(KEY, '').metrics[0].verdict).toMatchObject({ colour: 'grey', why: 'stale' });
    acting = false; expect(await s.tick()).toBe(0); expect(ran.length).toBe(2);
    expect(s.summary('telegram:1')).toEqual({ state: 'pending' });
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
    expect(parseReaderOutput('{"value":"1","at":"2026-12-27T00:00:00Z","cases":9}', now)).toMatchObject({ value: null });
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
    acting = false; expect((await request(app()).get('/work/projects/metrics')).body).toMatchObject({ error: 'measured-on-another-machine' });
  });
});

it('names an old reading on the work page without exposing the placeholder target', async () => {
  define({ metrics: [metric({ goalFrom: '2027-01-01', target: 999 }), counter] });
  const s = make();
  await s.tick();
  now += 121 * MIN;
  expect(s.summary(KEY)).toMatchObject({ headline: 'Gate opening: 2400 ms. This reading is out of date.' });
});
