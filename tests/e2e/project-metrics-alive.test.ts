/**
 * Feature-is-alive proof for project metrics: an AgentServer on its production path, the real wiring and a real reader
 * program. The server runs the program, writes the reading and answers 200; before that it answers 503, never a number.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { getProjectMetrics, readerRunner, startProjectMetrics } from '../../src/server/projectMetricsWiring.js';
import { metricsProjects, readRegistryTopics, readListMomentum } from '../../src/server/workProjectsRoutes.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import type { InstarConfig } from '../../src/core/types.js';

const CK = 'telegram:1234'; const AUTH = { Authorization: 'Bearer e2e-token' };
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'project-metrics-e2e-')); const stateDir = path.join(dir, '.instar');
for (const d of ['state/sessions', 'state/jobs', 'logs', 'project-metrics']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
const reader = (name: string, body: string) => { fs.writeFileSync(path.join(dir, name), body); return name; };
const config = {
  projectName: 'project-metrics-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', dashboardPin: '246810', developmentAgent: true,
  sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
  scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
} as unknown as InstarConfig;
const sessionManager = createMockSessionManager() as any; sessionManager.on = () => undefined;
const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir) } as any);
let service: ReturnType<typeof startProjectMetrics> | null = null;
afterAll(async () => { service?.stop(); await server.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/project-metrics-alive.test.ts' }); });
const one = `/work/projects/${encodeURIComponent(CK)}/metrics`;

describe('project metrics are alive', () => {
  it('answers 503 before it runs, then the measured number, and nobody without a key', async () => {
    expect((await request(server.getApp()).get(one).set(AUTH)).status).toBe(503);
    const heard: string[] = [];
    const program = reader('read.mjs', 'console.log(JSON.stringify({ value: Number(process.argv[2]), at: new Date().toISOString(), cases: 10, leftOut: 2, key: !!process.env.INSTAR_AUTH_TOKEN }));');
    const metric = { name: 'Gate opening', kind: 'climb', unit: 'ms', better: 'down', target: 300, freshForMinutes: 120, minCases: 8, steps: {} };
    fs.writeFileSync(path.join(stateDir, 'project-metrics/telegram-1234.json'), JSON.stringify({ conversationKey: CK, picture: 'stopwatch', metrics: [
      { ...metric, id: 'response', role: 'result', reader: { program, args: ['2400'] } },
      { ...metric, id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', unit: '%', target: 0, reader: { program, args: ['0'] } }] }));
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', ...{ acting: () => true }, projects: () => [{ key: CK, title: 'Garden' }], milestones: () => [], onReading: (k) => { heard.push(k); } });
    expect(await service.tick()).toBe(2);
    expect(heard).toEqual([CK, CK]);
    const r = await request(server.getApp()).get(one).set(AUTH);
    expect(r.status).toBe(200);
    expect(r.body.metrics[0].definitionHash).toMatch(/^[a-f0-9]{16}$/);
    expect(r.body).toMatchObject({ state: 'ok', title: 'Garden', metrics: [{ id: 'response', verdict: { value: 2400 } }, { id: 'missing', verdict: { value: 0, colour: 'green' } }] });
    expect((await request(server.getApp()).get('/work/projects/metrics').set(AUTH)).body.projects).toHaveLength(1);
    // After a restart the pin hears once of the numbers that already stand, and can read them at that moment.
    const seen: unknown[] = [];
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', ...{ acting: () => true }, projects: () => [{ key: CK, title: 'Garden' }], milestones: () => [], onReading: (k) => { seen.push(getProjectMetrics()?.summary(k).state); } });
    expect(seen).toEqual(['ok']);
    const restored = await request(server.getApp()).get(one).set(AUTH).expect(200);
    expect(restored.body.metrics[0]).toMatchObject({ cases: 10, leftOut: 2 });
    expect([401, 403]).toContain((await request(server.getApp()).get(one)).status);
    expect((await request(server.getApp()).post(one).set(AUTH).send({ value: 1 })).status).toBe(404);
  });
  it('tells a complete count that found none from a program that forgot its value', async () => {
    const key = 'telegram:4567';
    const count = (id: string, value: string) => ({ id, name: 'Ripe pears', role: 'cause', kind: 'climb', unit: '%', better: 'up', target: 100, noneText: 'None seen yet', freshForMinutes: 120, minCases: 8, steps: {},
      reader: { program: reader(`${id}.mjs`, `console.log(JSON.stringify({ ${value} at: new Date().toISOString(), cases: 10 }));`) } });
    const { noneText: _, ...result } = count('size', 'value: 5,');
    fs.writeFileSync(path.join(stateDir, 'project-metrics/telegram-4567.json'), JSON.stringify({ conversationKey: key, picture: 'band', metrics: [{ ...result, role: 'result' },
      { ...result, id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', better: 'down', target: 5 }, count('none', 'value: null,'), count('forgot', '')] }));
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', ...{ acting: () => true }, projects: () => [{ key, title: 'Orchard' }], milestones: () => [] });
    expect(await service.tick()).toBe(4);
    const page = (await request(server.getApp()).get(`/work/projects/${encodeURIComponent(key)}/metrics`).set(AUTH)).body;
    expect(page.metrics.map((m: any) => [m.id, m.verdict.why, m.noneText])).toEqual([['size', 'too-early', undefined], ['missing', 'at-target', undefined], ['none', 'none-yet', 'None seen yet'], ['forgot', 'unreadable', 'None seen yet']]);
  });
  it('shows verified words only on the authenticated project page and omits them from peer measurements', async () => {
    const words = 'Shorter garden waits.';
    const timestamp = '2026-12-01T02:00:00Z';
    fs.writeFileSync(path.join(stateDir, 'project-metrics/purposes.json'), JSON.stringify({ [CK]: { words, message: '42' } }));
    const store = { isReady: () => true, getMessageByNumber: (topicId: number, messageId: number) => ({
      topicId, messageId, fromUser: true, telegramUserId: 7, text: words, timestamp, sessionName: null }) };
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token',
      projects: () => [{ key: CK, title: 'Garden' }], milestones: () => [], ownerId: () => 7, purposeStore: () => store });
    expect([401, 403]).toContain((await request(server.getApp()).get(one)).status);
    const next = { words: 'Plant the hedge', due: '2999-01-04T12:00:00Z' };
    fs.writeFileSync(path.join(stateDir, 'project-metrics/milestones.json'), JSON.stringify({ schemaVersion: 1, projects: { [CK]: { goal: 'A closed hedge.', goalOrigin: 'yours', origin: 'yours', steps: [next] } } }));
    expect((await request(server.getApp()).get(one).set(AUTH)).body).toMatchObject({ purpose: { words, date: timestamp }, next });
    for (const query of ['', '?scope=local']) {
      expect(JSON.stringify((await request(server.getApp()).get('/work/projects/metrics' + query).set(AUTH)).body)).not.toContain(words);
    }
  });
  it('reads progress once per HTTP request for both the overview and the local metrics list', async () => {
    const projects = [{ key: 'telegram:2345', title: 'Beds' }, { key: 'telegram:3456', title: 'Paths' }];
    const result = { id: 'size', name: 'Area', role: 'result', kind: 'climb', unit: 'm2', better: 'up',
      target: 300, freshForMinutes: 120, minCases: 8, steps: {}, reader: { program: reader('area.mjs', 'console.log(1)') } };
    for (const { key } of projects) {
      fs.writeFileSync(path.join(stateDir, 'project-metrics', key.replace(':', '-') + '.json'),
        JSON.stringify({ conversationKey: key, picture: 'stopwatch', metrics: [result,
          { ...result, id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', better: 'down', target: 0 }] }));
    }
    let reads = 0;
    const read = createMomentumUnionReader({ selfMachineId: 'local', peers: null,
      journal: { flush() {}, readKindComplete: () => { reads++; return { complete: true, entries: [] }; } } });
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token',
      projects: () => projects, milestones: () => { readListMomentum(read); return []; } });
    for (const query of ['', '?scope=local']) {
      const before = reads;
      const r = await request(server.getApp()).get('/work/projects/metrics' + query).set(AUTH).expect(200);
      expect(r.body.projects.map((p: { key: string }) => p.key).sort()).toEqual(projects.map(p => p.key));
      expect(r.body.projects.map((p: { state: string }) => p.state)).toEqual(['ok', 'ok']);
      expect(reads - before).toBe(1);
    }
  });
  it('serves a paired definition error without forwarding it again or running its reader here', async () => {
    const project = { key: 'telegram:5678', title: 'Orchard' };
    let asked = 0;
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', ...{ acting: () => true },
      projects: () => [project], milestones: () => [],
      elsewhere: async () => { asked++; return { away: [], views: [{ machineId: 'm0', view: { ...project, measuredOn: 'Shelf', colour: 'grey', decidedBy: null, state: 'definition-refused', picture: null, metrics: [], problems: ['Missing target'] } }] }; },
    });
    const local = '/work/projects/metrics?scope=local';
    expect((await request(server.getApp()).get(local).set(AUTH)).body.projects).toEqual([]);
    expect(asked).toBe(0);
    const r = await request(server.getApp()).get('/work/projects/metrics').set(AUTH);
    expect(r.status).toBe(200);
    expect(r.body.projects).toMatchObject([{ ...project, measuredOn: 'Shelf', state: 'definition-refused' }]);
    expect(asked).toBe(1);
    expect((await request(server.getApp()).get(local).set(AUTH)).body.projects).toEqual([]);
    expect([401, 403]).toContain((await request(server.getApp()).get(local)).status);
  });
  it('a project that stands only in the registry is measured and has its page; a closed one is not', async () => {
    const tracker = new InitiativeTracker(stateDir);
    for (const [id, topic] of [['harbour', '101'], ['balloons', '102']]) await tracker.create({ id, title: id, description: 'A made-up project.', kind: 'project', phases: [{ id: 'one', name: 'One' }], telegramTopicId: topic } as never);
    const program = reader('open.mjs', 'console.log(JSON.stringify({ value: 7, at: new Date().toISOString(), cases: 10 }));');
    const metric = { id: 'boats', name: 'Boats in', role: 'result', kind: 'climb', unit: 'boats', better: 'up', target: 9, freshForMinutes: 120, minCases: 1, steps: {}, reader: { program } };
    for (const t of [101, 102]) fs.writeFileSync(path.join(stateDir, `project-metrics/telegram-${t}.json`), JSON.stringify({ conversationKey: `telegram:${t}`, picture: 'stairs', metrics: [metric, { ...metric, id: 'late', name: 'Late boats', role: 'counter', kind: 'hold', better: 'down', target: 8 }] }));
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', milestones: () => [],
      projects: () => metricsProjects([], () => readRegistryTopics({ tracker, topicName: () => null, chiefOfStaffTopicId: null, otherMachine: () => false, closedProjects: () => new Map([['telegram:102', Date.now() + 60_000]]) })) ?? [] });
    expect(await service.tick()).toBe(2);
    const page = (key: string) => request(server.getApp()).get(`/work/projects/${encodeURIComponent(key)}/metrics`).set(AUTH);
    expect((await page('telegram:101').expect(200)).body).toMatchObject({ state: 'ok', metrics: [{ id: 'boats', verdict: { value: 7 } }, { id: 'late' }] });
    await page('telegram:102').expect(404);
  });
  it('a step with a day of its own shows on the page when it was reached', async () => {
    const program = reader('pears.mjs', 'console.log(JSON.stringify({ value: Number(process.argv[2]), at: new Date().toISOString(), cases: 10 }));');
    const metric = { id: 'pears', name: 'Pears in', role: 'result', kind: 'climb', unit: 'pears', better: 'up', target: 9, freshForMinutes: 120, minCases: 1, steps: { half: 5 }, stepDays: { half: '2026-12-31' }, reader: { program, args: ['7'] } };
    fs.writeFileSync(path.join(stateDir, 'project-metrics/telegram-103.json'), JSON.stringify({ conversationKey: 'telegram:103', picture: 'stairs', metrics: [metric, { ...metric, id: 'bruised', name: 'Bruised pears', role: 'counter', kind: 'hold', better: 'down', target: 0, steps: {}, stepDays: undefined, reader: { program, args: ['0'] } }] }));
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', projects: () => [{ key: 'telegram:103', title: 'Pears' }], milestones: () => [] });
    const page = async () => (await request(server.getApp()).get(`/work/projects/${encodeURIComponent('telegram:103')}/metrics`).set(AUTH).expect(200)).body.metrics;
    expect((await page())[0].steps[0]).toMatchObject({ nodeId: 'half', reachedAt: null }); expect(await service.tick()).toBe(2);
    // Reached with the later of the two: the value alone is not enough.
    const [pears, bruised] = await page(); expect(pears.steps[0].reachedAt).toBe(new Date(Math.max(pears.verdict.measuredAt, bruised.verdict.measuredAt)).toISOString());
  });
  it('the days in a row that a program reports stand on the page', async () => {
    const program = reader('plums.mjs', 'const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }; console.log(JSON.stringify({ value: 9, at: new Date().toISOString(), cases: 10, periods: [3, 2, 1].map((n) => ({ end: day(n), value: n === 3 ? 4 : 9, cases: 10 })) }));');
    const metric = { id: 'plums', name: 'Plums in', role: 'result', kind: 'climb', unit: 'plums', better: 'up', target: 9, freshForMinutes: 120, minCases: 1, steps: {}, inARow: { count: 3, unit: 'day' }, reader: { program } };
    fs.writeFileSync(path.join(stateDir, 'project-metrics/telegram-104.json'), JSON.stringify({ conversationKey: 'telegram:104', picture: 'stairs', metrics: [metric, { ...metric, id: 'bruised', name: 'Bruised plums', role: 'counter', kind: 'hold', target: 1, inARow: undefined }] }));
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', projects: () => [{ key: 'telegram:104', title: 'Plums' }], milestones: () => [] });
    expect(await service.tick()).toBe(2);
    const r = await request(server.getApp()).get(`/work/projects/${encodeURIComponent('telegram:104')}/metrics`).set(AUTH).expect(200);
    expect(r.body.metrics[0].run).toMatchObject({ n: 2, count: 3, unit: 'day', done: null });
  });
  it('a reader gets this server\'s key and nothing else of the environment, and a hung one is ended', async () => {
    process.env.PM_E2E_OTHER = 'x';
    const run = readerRunner({ cwd: dir, port: 1, authToken: 'e2e-token', limitMs: 20_000 });
    const env = JSON.parse((await run(path.join(dir, reader('env.mjs', 'console.log(JSON.stringify(process.env)); process.exit(1);')), [])).stdout);
    delete process.env.PM_E2E_OTHER;
    expect(env).toMatchObject({ INSTAR_AUTH_TOKEN: 'e2e-token' }); expect(env.PM_E2E_OTHER).toBeUndefined();
    const hung = readerRunner({ cwd: dir, port: 1, authToken: 'e2e-token', limitMs: 300 });
    expect(await hung(path.join(dir, reader('hang.mjs', 'setInterval(() => {}, 1000);')), [])).toEqual({ stdout: '', error: 'The reader took too long.' });
  });

  it('asks a running project that has no numbers, and not the one that has them', async () => {
    const told: string[] = [];
    service?.stop();
    service = startProjectMetrics({ stateDir, projectDir: dir, port: 0, authToken: 'e2e-token', projects: () => [{ key: CK, title: 'Garden' }, { key: 'telegram:6789', title: 'Pond' }],
      milestones: () => [], tell: async (key) => { told.push(key); return true; } });
    await service.tick();
    expect(told).toEqual(['telegram:6789']);
  });
});
