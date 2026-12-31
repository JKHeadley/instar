/**
 * Feature-is-alive proof for project apps (docs/specs/project-apps.md): an AgentServer booted on its
 * production path with a real ProjectAppsRuntime mounts the routes; the agent's Bearer can offer but
 * never attach; the owner's dashboard unlock (operator session) attaches; the switch off answers 503;
 * and the Work read carries the app for the project.
 */
import { describe, it, expect, vi, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import * as work from '../../src/server/workProjectsRoutes.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import type { MomentumUnionRead } from '../../src/core/ProjectMomentumUnion.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ProjectAppsRuntime } from '../../src/server/ProjectAppsRuntime.js';
import { projectAppRecordStoreSchema, type UnionEntry } from '../../src/core/ProjectAppStore.js';
import { projectAppsLog } from '../../src/server/projectAppsLog.js';
import type { InstarConfig } from '../../src/core/types.js';

const servers: AgentServer[] = [];
const dirs: string[] = [];
afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/project-apps-alive.test.ts' });
});

const CK = 'telegram:128732';
const REF = 'builtin:maturation-board';

function boot(extra: Record<string, unknown> = {}, deps: Partial<ConstructorParameters<typeof ProjectAppsRuntime>[0]> = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'project-apps-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  const config = {
    projectName: 'project-apps-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', dashboardPin: '246810', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, ...extra,
  } as unknown as InstarConfig;
  const union: UnionEntry[] = [];
  let t = 1_700_000_000_000;
  const runtime = new ProjectAppsRuntime({
    emit: (_k, build) => {
      const data = build({ physical: t++, logical: 0, node: 'm_e2e' }, 'm_e2e');
      if (!data || !projectAppRecordStoreSchema.validate(data, { countDroppedField() {}, countJailReject() {} })) return { outcome: 'dropped:invalid' };
      union.push({ data, origin: 'm_e2e' });
      return { outcome: 'emitted' };
    },
    loadUnion: () => union, now: () => t, machineId: 'm_e2e',
    isActingMachine: () => false, holdsLease: () => true, projectKeys: () => [CK], publicBase: () => null, platformFor: () => null,
    builtinSummary: () => ({ state: 'pending', why: 'Reading the board…' }), builtinAvailable: () => true,
    log: (entry) => projectAppsLog(stateDir, entry), ...deps,
  });
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const initiativeTracker = new InitiativeTracker(stateDir);
  const server = new AgentServer({ config, sessionManager, initiativeTracker, state: new StateManager(stateDir), projectAppsRuntime: () => runtime } as any);
  servers.push(server);
  return { app: server.getApp(), stateDir, initiativeTracker, runtime };
}

const enc = encodeURIComponent;

describe('project apps — production wiring', () => {
  it('reads progress once for two metric summaries and reads again after an app change', async () => {
    let calls = 0;
    const read = (): MomentumUnionRead => { calls++; return { complete: true, entries: [] }; };
    const load = 'readListMomentum' in work ? work.readListMomentum as (fn: typeof read) => MomentumUnionRead : (fn: typeof read) => fn();
    const seen: string[] = [];
    const { app, initiativeTracker, runtime } = boot({}, {
      builtinSummary: (id, key) => {
        if (id === 'project-metrics') { seen.push(key); load(read); }
        return { state: 'pending' };
      },
    });
    for (const [id, topic] of [['garden', '21'], ['pond', '22']]) {
      await initiativeTracker.create({ id, title: id, description: '', phases: [{ id: 'a', name: 'A' }], kind: 'project', telegramTopicId: topic });
    }
    const list = () => request(app).get('/work/projects').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'project-apps-e2e').expect(200);
    await list();
    expect(seen.sort()).toEqual(['telegram:21', 'telegram:22']);
    expect(calls).toBe(1);
    runtime.invalidateWork();
    await list();
    expect(calls).toBe(2);
    expect(seen).toHaveLength(4);
    expect(fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf8')).toContain('foldProjectMomentum(ck, readListMomentum(_metricsMomentum).entries)');
  }, 60_000);

  it('does not send the list again when only the time of an app summary is new', async () => {
    let headline = 'Three beds planted';
    let asOf = '2031-01-01T08:00:00.000Z';
    const { app, initiativeTracker, runtime } = boot({}, { builtinSummary: () => ({ state: 'ok', headline, counts: [], asOf }) });
    await initiativeTracker.create({ id: 'garden', title: 'Garden', description: '', phases: [{ id: 'a', name: 'A' }], kind: 'project', telegramTopicId: '21' });
    const list = (tag = '') => request(app).get('/work/projects').set({ Authorization: 'Bearer e2e-token', 'X-Instar-AgentId': 'project-apps-e2e', 'If-None-Match': tag });
    const first = await list().expect(200);
    expect(first.body.projects[0].apps[0].summary).toMatchObject({ headline, asOf });
    asOf = '2031-01-01T08:01:00.000Z';
    runtime.invalidateWork();
    expect((await list(first.headers.etag)).status).toBe(304);
    headline = 'Four beds planted';
    runtime.invalidateWork();
    const changed = await list(first.headers.etag);
    expect(changed.status).toBe(200);
    expect(changed.body.projects[0].apps[0].summary).toMatchObject({ headline, asOf });
  }, 60_000);

  it('carries the attached app identity to the matching topic before pinning', async () => {
    const pins: string[] = [];
    const { app } = boot({}, {
      isActingMachine: () => true,
      publicBase: () => 'https://example.invalid',
      platformFor: () => ({ platform: 'telegram', ops: {
        send: async (ck, _text, ref) => { pins.push([ck, ref].join('|')); return '77'; },
        pin: async (_ck, id) => { pins.push(id); },
        edit: async () => 'edited',
      } }),
    });
    const unlock = await request(app).post('/dashboard/unlock').send({ pin: '246810' });
    const answer = () => request(app).post('/work/projects/' + enc(CK) + '/apps/' + enc(REF) + '/answer')
      .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'project-apps-e2e')
      .set('x-instar-operator-session', unlock.body.operatorSessionToken)
      .send({ answer: 'attach', requestId: 'test-pin-request' });
    expect((await answer()).status).toBe(200);
    expect((await answer()).status).toBe(200);
    await vi.waitFor(() => expect(pins).toEqual([CK + '|' + REF, '77']));
  });

  it('offers with the Bearer, refuses a Bearer attach, attaches with the owner unlock, and logs an Open', async () => {
    const { app, stateDir } = boot();
    const auth = (r: request.Test) => r.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'project-apps-e2e');

    expect((await request(app).post(`/work/projects/${enc(CK)}/app-offers`).send({ appRef: REF, why: 'x' })).status).toBe(401);
    const offer = await auth(request(app).post(`/work/projects/${enc(CK)}/app-offers`)).send({ appRef: REF, why: 'Four same-shaped status messages.' });
    expect(offer.status, JSON.stringify(offer.body)).toBe(200);
    const again = await auth(request(app).post(`/work/projects/${enc(CK)}/app-offers`)).send({ appRef: REF, why: 'again' });
    expect(again.body.error).toBe('already-offered');

    const bearerAttach = await auth(request(app).post(`/work/projects/${enc(CK)}/apps/${enc(REF)}/answer`)).send({ answer: 'attach' });
    expect(bearerAttach.status).toBe(403);
    expect(bearerAttach.body.error).toBe('owner-proof-required');

    const unlock = await request(app).post('/dashboard/unlock').send({ pin: '246810' });
    const session = unlock.body.operatorSessionToken as string | undefined;
    expect(typeof session, JSON.stringify(unlock.body)).toBe('string');
    const ownerAttach = await auth(request(app).post(`/work/projects/${enc(CK)}/apps/${enc(REF)}/answer`)).set('x-instar-operator-session', session!).send({ answer: 'attach', requestId: 'req-e2e-0001' });
    expect(ownerAttach.status, JSON.stringify(ownerAttach.body)).toBe(200);

    const opened = await auth(request(app).post(`/work/projects/${enc(CK)}/apps/${enc(REF)}/opened`)).send({});
    expect(opened.status).toBe(200);
    expect(fs.readFileSync(path.join(stateDir, 'logs', 'project-apps.jsonl'), 'utf8')).toContain('"event":"opened"');
    const stats = await auth(request(app).get('/work/projects/apps/stats'));
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({ attached: 1, offers: 1, opens: 1 });
  });

  it('an app approved on the phone needs no second tap, and the owner can still remove it', async () => {
    const ref = 'custom:pa_0123456789abcdef';
    const { app } = boot({}, {
      customApp: () => ({ appId: 'pa_0123456789abcdef', title: 'Garden list', conversationKey: CK, specOk: true, runState: 'served' }),
      customAppsOf: () => [ref],
    });
    const auth = (r: request.Test) => r.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'project-apps-e2e');
    const offer = async () => (await auth(request(app).post(`/work/projects/${enc(CK)}/app-offers`)).send({ appRef: ref, why: 'x' })).body.error;
    expect(await offer()).toBe('already-attached');
    const session = (await request(app).post('/dashboard/unlock').send({ pin: '246810' })).body.operatorSessionToken as string;
    const removed = await auth(request(app).post(`/work/projects/${enc(CK)}/apps/${enc(ref)}/answer`)).set('x-instar-operator-session', session).send({ answer: 'detach' });
    expect(removed.status, JSON.stringify(removed.body)).toBe(200);
    expect(await offer()).toBe('owner-declined');
  });

  it('answers 503 project-apps-off when the switch is off', async () => {
    const { app } = boot({ projectApps: { enabled: false } });
    const r = await request(app).post(`/work/projects/${enc(CK)}/app-offers`).set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'project-apps-e2e').send({ appRef: REF, why: 'x' });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('project-apps-off');
  });
});
