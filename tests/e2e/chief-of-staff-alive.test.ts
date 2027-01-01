// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" test for the Chief of Staff status surface
 * (docs/specs/chief-of-staff-topic.md §5): GET /chief-of-staff and
 * GET /chief-of-staff/projects/:key.
 *
 * Boots the REAL AgentServer twice on the production init path: once with no loop
 * (the feature is dev-gated off — the routes must answer an honest 503, never a
 * fabricated empty status), and once with a REAL ChiefOfStaffLoop over a real
 * CoherenceJournal (200 with the real shape; a bound project appears in the summary
 * and its detail; an unknown key is 404).
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { AgentServer } from '../../src/server/AgentServer.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { CHIEF_OF_STAFF_KIND_REGISTRATION, CHIEF_OF_STAFF_RECORD_KIND, CHIEF_OF_STAFF_STORE_KEY, buildBindingPut, buildRenewal, buildCheckEvent, buildIntent, buildOutcome, buildBackgroundLiveEvent, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';

const AUTH = 'test-e2e-cos';
const CK = 'telegram:141014';
const tmpDirs: string[] = [];

function mkConfig(): { config: InstarConfig; stateDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-alive-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}
const sm = () => ({ listRunningSessions: () => [], getSession: () => null, getCachedRunningSessions: () => ({ count: 0, sessions: [] }) }) as never;
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/chief-of-staff-alive.test.ts' }); });

describe('Chief of Staff E2E (feature is alive)', () => {
  it('mounts the source-backed anchor route behind operator authorization', async () => {
    const { config, stateDir } = mkConfig();
    const tracker = new InitiativeTracker(stateDir);
    const project = await tracker.create({
      id: 'anchor-pilot', title: 'Anchor Pilot', kind: 'project', description: 'Fixture',
      phases: [{ id: 'first', name: 'First' }], telegramTopicId: '141014',
    });
    const server = new AgentServer({
      config, sessionManager: sm(), state: new StateManager(stateDir), initiativeTracker: tracker,
    });
    await server.start();
    try {
      const body = {
        expectedVersion: project.version, conversationKey: CK,
        sourceMessage: { conversationKey: CK, messageId: '41', at: '2026-11-26T22:00:00Z' },
      };
      const route = '/projects/anchor-pilot/alignment-anchor';
      await request(server.getApp()).put(route).set('X-Instar-Request', '1').send(body).expect(401);
      await request(server.getApp()).put(route).set(auth()).set('X-Instar-Request', '1').send(body)
        .expect(403, { error: 'dashboard-operator-session-required' });
      expect(tracker.get(project.id)?.approvedProjectAnchor).toBeUndefined();
    } finally { await server.stop(); }
  });


  it('without the loop (dev-gated off) the routes answer an honest 503', async () => {
    const { config, stateDir } = mkConfig();
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir) });
    await server.start();
    try {
      const r = await request(server.getApp()).get('/chief-of-staff').set(auth());
      expect(r.status).toBe(503); expect(r.body.error).toMatch(/not enabled/);
      await request(server.getApp()).get('/chief-of-staff/pr-search?q=instar.sh').set(auth()).expect(503);
      await request(server.getApp()).post('/chief-of-staff/project-binding-preview')
        .set({ ...auth(), 'X-Instar-Request': '1' }).send({}).expect(503);
      const d = await request(server.getApp()).get(`/chief-of-staff/projects/${encodeURIComponent(CK)}`).set(auth());
      expect(d.status).toBe(503);
      const ask = await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/pause-ask`).set(auth()).send({ action: 'pause', marker: '[source: telegram 1/2 2026-11-13]' });
      expect(ask.status).toBe(503);
      // cos-measured-done-items: mounted, and honest without the loop.
      const rep = await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/agent-report`).set(auth()).send({ state: 'not-met', evidence: 'x' });
      expect(rep.status).toBe(503);
      expect((await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/agent-wait`).set(auth()).send({ until: null, reason: 'x' })).status).toBe(503);
      expect((await request(server.getApp()).get(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/restore?t=x`)).status).toBe(503);
      expect((await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/restore`).send({ t: 'x' })).status).toBe(503);
    } finally { await server.stop(); }
  });

  it('returns unknown wake timing through the real dashboard worker for an unenrolled project in a pool', async () => {
    const { config, stateDir } = mkConfig();
    const reg = new ReplicatedKindRegistry(); reg.register(CHIEF_OF_STAFF_KIND_REGISTRATION);
    const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 }); journal.open(); journal.setReplicatedKindRegistry(reg);
    let t = Date.parse('2026-11-09T12:00:00Z');
    const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [CHIEF_OF_STAFF_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
    const loadUnion = (): UnionEntry[] => journal.readTail(CHIEF_OF_STAFF_RECORD_KIND, 10_000).entries.map((e) => ({ data: e.data as Record<string, unknown>, origin: 'm1' }));
    const { ChiefOfStaffDashboardJournal } = await import('../../dist/core/ChiefOfStaffDashboardJournal.js');
    const dashboardJournal = new ChiefOfStaffDashboardJournal({ stateDir, machineId: 'm1' });
    const loop = new ChiefOfStaffLoop({
      now: () => Date.now(), machineId: 'm1', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      momentumPacing: () => 'inspect-only', dashboardMomentumPacing: () => ({}),
      dashboardMachines: () => [{ machineId: 'm1' }, { machineId: 'm2' }],
      journal: { emit: (k, b) => { const r = emitter.emit(CHIEF_OF_STAFF_STORE_KEY, k, b); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}) }; }, loadUnion, loadUnionCompleteReadOnly: loadUnion, readDashboard: () => dashboardJournal.read(true) },
      verifyRenewal: () => true,
      gather: async () => { throw new Error('not exercised here'); },
      judge: async () => null,
      protocol: { claim: async () => ({ outcome: 'rejected', reason: 'e2e' }), standDown: () => false, settleOpenIntent: async () => undefined, operatorLeaseLive: () => false } as never,
      mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => 'http://localhost/chief-of-staff', localHour: () => 8,
    });
    // One confirmed binding, written through the real emitter.
    emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Ship the thing', doneDefinition: [{ id: 'd1', kind: 'judgment', text: 'owner says done' }], checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: new Date().toISOString() } as never));
    emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `project-inspection:${CK}:held`, buildCheckEvent({
      conversationKey: CK, verdict: 'moving', waitFacet: 'all-held', evidenceHash: 'c'.repeat(64),
      evidenceIds: [], progressSeen: false, machine: 'm1', at: new Date().toISOString(),
    }, true));
    journal.flush();
    config.developmentAgent = true;
    config.dashboardPin = '424242';
    config.chiefOfStaff = { bindingBatchPreview: true };
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), chiefOfStaffLoop: loop });
    await server.start();
    try {
      const r = await request(server.getApp()).get('/chief-of-staff').set(auth());
      expect(r.status).toBe(200); expect(r.body.error).toBeUndefined();
      expect(loop.actionGate(CK).nextActionAllowedAt).toBeNull();
      expect(r.body.projects[0]).toMatchObject({ timing: 'not-known', nextActionAllowedAt: null, nextCheckAt: null });
      expect(r.body).toMatchObject({ projects: [{ lastVerdict: 'moving', activity: 'waiting', stateWords: 'All steps waiting', progressWords: 'No progress has been verified.' }] });
      expect(loadUnion()).toHaveLength(2);
    } finally { await server.stop(); journal.close(); }
  });
  it('with a real loop over a real journal the routes are alive (200) with the real shape', async () => {
    const { config, stateDir } = mkConfig();
    const reg = new ReplicatedKindRegistry(); reg.register(CHIEF_OF_STAFF_KIND_REGISTRATION);
    const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 }); journal.open(); journal.setReplicatedKindRegistry(reg);
    let t = Date.parse('2026-11-09T12:00:00Z');
    const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [CHIEF_OF_STAFF_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
    const loadUnion = (): UnionEntry[] => journal.readTail(CHIEF_OF_STAFF_RECORD_KIND, 10_000).entries.map((e) => ({ data: e.data as Record<string, unknown>, origin: 'm1' }));
    const { ChiefOfStaffDashboardJournal } = await import('../../dist/core/ChiefOfStaffDashboardJournal.js');
    const dashboardJournal = new ChiefOfStaffDashboardJournal({ stateDir, machineId: 'm1' });
    const loop = new ChiefOfStaffLoop({
      now: () => Date.now(), machineId: 'm1', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      journal: { emit: (k, b) => { const r = emitter.emit(CHIEF_OF_STAFF_STORE_KEY, k, b); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}) }; }, loadUnion, loadUnionCompleteReadOnly: loadUnion, loadUnionComplete: () => { journal.flush(); return loadUnion(); }, awaitDurable: async () => { journal.flush(); }, readDashboard: () => dashboardJournal.read() },
      verifyRenewal: () => true,
      gather: async () => { throw new Error('not exercised here'); },
      judge: async () => null,
      protocol: { claim: async () => ({ outcome: 'rejected', reason: 'e2e' }), standDown: () => false, settleOpenIntent: async () => undefined, operatorLeaseLive: () => false } as never,
      mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => 'http://localhost/chief-of-staff', localHour: () => 8,
    });
    // One confirmed binding, written through the real emitter.
    emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Ship the thing', doneDefinition: [{ id: 'd1', kind: 'judgment', text: 'owner says done' }], checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: new Date().toISOString() } as never));
    journal.flush();
    const concurrent = dashboardJournal.read();
    expect(dashboardJournal.read()).toBe(concurrent);
    expect((await concurrent).complete).toEqual(expect.arrayContaining([expect.objectContaining({ origin: 'm1' })]));

    config.developmentAgent = true;
    config.dashboardPin = '424242';
    config.chiefOfStaff = { bindingBatchPreview: true };
    const tracker = new InitiativeTracker(stateDir);
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), chiefOfStaffLoop: loop, initiativeTracker: tracker });
    await server.start();
    try {
      const r = await request(server.getApp()).get('/chief-of-staff').set(auth());
      expect(r.status).toBe(200); expect(r.body.error).toBeUndefined();
      expect(r.body.lease).toEqual(expect.objectContaining({ live: expect.any(Boolean) }));
      expect(r.body.protocol).toBeNull(); // no protocol injected in this boot — reported as null, not fabricated
      expect(Array.isArray(r.body.projects)).toBe(true);
      expect(r.body.projects.map((p: { conversationKey: string }) => p.conversationKey)).toEqual([CK]);
      expect(r.body.projects[0].goal).toBe('Ship the thing');
      expect(r.body.projects[0]).toMatchObject({
        lastProgressAt: null, lastProgressKind: null, waitingOn: [], stalledSince: null,
        progressCheckedAt: null, progressEvidenceComplete: false,
      });

      const unlock = await request(server.getApp()).post('/dashboard/unlock').send({ pin: '424242' }).expect(200);
      const preview = await request(server.getApp()).post('/chief-of-staff/project-binding-preview')
        .set({ ...auth(), 'X-Instar-Request': '1', 'X-Instar-Operator-Session': unlock.body.operatorSessionToken })
        .send({ draft: {
          version: 1, id: '1'.repeat(32), createdAt: '2026-11-26T20:00:00Z',
          sourceMessageRefs: ['telegram:1/2'],
          items: [{
            kind: 'project-bind', title: 'Already bound project',
            binding: { conversationKey: CK, goal: 'Ship the thing', doneDefinition: [
              { id: 'd1', kind: 'judgment', text: 'owner says done' },
            ], checkCadenceHours: 24, linked: {} },
          }],
        } }).expect(200);
      expect(preview.body.items[0].disposition).toBe('already-tracked');
      expect(loadUnion()).toHaveLength(1);

      // Ending a park: the full key names no session, and the answer is the same whether or not the project exists.
      for (const key of [CK, 'telegram:999']) await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(key)}/unpark`).set({ ...auth(), 'X-Instar-Request': '1' })
        .send({ reason: 'New plan.' }).expect(403, { error: 'project-or-chief-session-required' });
      expect(loadUnion()).toHaveLength(1);
      const d = await request(server.getApp()).get(`/chief-of-staff/projects/${encodeURIComponent(CK)}`).set(auth());
      expect(d.status).toBe(200); expect(d.body.conversationKey).toBe(CK); expect(Array.isArray(d.body.checks)).toBe(true); expect(Array.isArray(d.body.intents)).toBe(true);
      // Owner pause (spec cos-owner-pause-record): the read carries pausedBy and the unknown-event count; the ask route is
      // mounted and answers honestly — this boot has no Telegram callback machine, so 503 not-callback-machine, never 404.
      expect(d.body.pausedBy).toBeNull();
      expect(r.body.projects[0].pausedBy).toBeNull();
      expect(r.body.unknownLifecycleEvents).toEqual({});
      const ask = await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/pause-ask`).set(auth()).send({ action: 'pause', marker: '[source: telegram 1/2 2026-11-13]' });
      expect(ask.status).toBe(503); expect(ask.body.error).toBe('not-callback-machine');
      // His written word (§3.2a) closes and reopens through the same route: alive here, and as honest about this boot.
      for (const action of ['close', 'reopen']) {
        const word = await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/pause-ask`).set(auth()).send({ action, marker: '[source: document 11111111-2222-4333-8444-555555555555/owner:c1 version 4]' });
        expect([word.status, word.body.error], action).toEqual([503, 'not-callback-machine']);
      }
      // cos-measured-done-items: the read shows nothing moved, and the route is alive: the agent's own token is not a
      // project session, so it is refused by name (never 404, never written).
      expect(d.body.measured.active).toBe(false);
      expect(d.body.measured.items.every((i: { moved: boolean }) => !i.moved)).toBe(true);
      const rep = await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/agent-report`).set(auth()).send({ state: 'not-met', evidence: 'streak 0 of 7' });
      expect(rep.status).toBe(403); expect(rep.body.error).toBe('project-session-required');
      expect(loadUnion().filter((e) => e.data.event === 'agent-item-report')).toHaveLength(0);
      // "Waiting on us until": alive, and only the Chief of Staff's own session may write it.
      const wait = await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/agent-wait`).set(auth()).send({ until: new Date(Date.now() + 86_400_000).toISOString(), reason: 'Our part first' });
      expect(wait.status).toBe(403); expect(wait.body.error).toBe('chief-session-required');
      expect(loadUnion().filter((e) => e.data.event === 'agent-wait')).toHaveLength(0);
      expect((await request(server.getApp()).post('/chief-of-staff/projects/absent/items/d1/restore')
        .send({ t: '0'.repeat(32) })).status).toBe(403);
      // The owner's restore needs no sign-in, only the item's own token; a wrong one is refused and writes nothing.
      expect((await request(server.getApp()).get(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/restore?t=wrong`)).status).toBe(403);
      expect((await request(server.getApp()).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/d1/restore`).send({ t: 'wrong' })).status).toBe(403);
      expect(loadUnion().filter((e) => e.data.event === 'item-owner-decision')).toHaveLength(0);

      // Chat placements: wired to the running server, written to the journal, and taken back again.
      const placements = (route: string, body: Record<string, unknown>) => request(server.getApp()).post(`/chief-of-staff/placements${route}`).set(auth()).send(body);
      const rows = [{ chat: 'telegram:77', parent: CK, kind: 'helper', basis: 'content' }];
      expect((await placements('', { batch: 'garden', rows })).body).toEqual({ ok: true, rows: [{ chat: 'telegram:77', result: 'placed' }] });
      expect(loop.tree().get('telegram:77')).toMatchObject({ parentConversationKey: CK, importBatch: 'garden', importKind: 'helper' });
      expect((await request(server.getApp()).get('/chief-of-staff/placements').set(auth())).body).toEqual({ batches: [{ batch: 'garden', placed: 1 }] });
      expect((await placements('/undo', { batch: 'garden' })).body).toEqual({ ok: true, rows: [{ chat: 'telegram:77', result: 'taken-back' }], more: false });
      expect((await placements('', { batch: 'garden', rows: [{ chat: 'telegram:77' }] })).status).toBe(400);
      // A machine that answers with an older version is named and holds nothing up; one that does not answer is not named.
      const pool = server as unknown as { docPoolRegistry: unknown }, before = pool.docPoolRegistry;
      pool.docPoolRegistry = { getCapacities: () => [{ machineId: 'm2', nickname: 'Attic computer', online: true, seamlessnessFlags: {} },
        { machineId: 'm3', nickname: 'Shed computer', online: false }, { machineId: 'm4', nickname: 'Hall computer', online: true, seamlessnessFlags: { chatPlacements: true } }] };
      expect((await placements('', { batch: 'attic', rows: [{ ...rows[0], chat: 'telegram:79' }], preview: true })).body)
        .toEqual({ ok: true, rows: [{ chat: 'telegram:79', result: 'would-place' }], olderMachines: ['Attic computer'] });
      pool.docPoolRegistry = before;
      // A project's own chat: refused until the running server's registry names that parent.
      const phases = [{ id: 'first', name: 'First' }], own = [{ chat: 'telegram:78', parent: CK, kind: 'project', basis: 'content' }];
      await tracker.create({ id: 'big-garden', kind: 'project', title: 'Big garden', description: 'Holds the small one', phases, telegramTopicId: CK.slice('telegram:'.length) });
      const small = await tracker.create({ id: 'small-garden', kind: 'project', title: 'Small garden', description: 'A part of it', phases, telegramTopicId: '78' });
      expect((await placements('', { batch: 'beds', rows: own })).body.rows).toEqual([{ chat: 'telegram:78', result: 'skipped', reason: 'is-project' }]);
      const part = await tracker.create({ id: 'small-part', kind: 'project', title: 'Small garden', description: 'A part of it', phases, telegramTopicId: '78', parentProjectId: 'big-garden' });
      await tracker.update(small.id, { status: 'archived', ifMatch: small.version });
      expect((await placements('', { batch: 'beds', rows: own })).body.rows).toEqual([{ chat: 'telegram:78', result: 'placed' }]);
      expect(loop.tree().get('telegram:78')).toMatchObject({ parentConversationKey: CK, importBatch: 'beds' });
      expect((await placements('/undo', { batch: 'beds' })).body.rows).toEqual([{ chat: 'telegram:78', result: 'taken-back' }]);
      for (const id of ['big-garden', part.id]) await tracker.update(id, { status: 'archived', ifMatch: tracker.get(id)!.version });

      const groups = '/chief-of-staff/groups';
      const changeGroup = (fields: object) => request(server.getApp()).post(groups).set(auth()).send(fields);
      expect(await loop.placements.ownerGroup(null, 'Cloud atlas', 'atlas', () => true)).toBe('saved');
      const original = (await request(server.getApp()).get(groups).set(auth())).body.groups;
      expect(original).toMatchObject([{ title: 'Cloud atlas', owner: true }]);
      const groupId = original[0].id, take = { id: groupId, remove: true }, restore = { id: groupId, restore: true };
      expect((await changeGroup(take)).status).toBe(409);
      expect((await changeGroup({ ...take, why: ' 1234567 ' })).status).toBe(400);
      expect((await changeGroup({ ...take, restore: true })).status).toBe(400);
      expect((await changeGroup({ ...take, why: ' As asked ' })).body).toEqual({ ok: true, id: groupId });
      expect((await request(server.getApp()).get(groups).set(auth())).body.groups).toEqual([]);
      expect((await changeGroup({ ...restore, why: 'As asked' })).status).toBe(400);
      expect((await changeGroup(restore)).body).toEqual({ ok: true, id: groupId });
      expect((await request(server.getApp()).get(groups).set(auth())).body.groups).toEqual(original);

      const nf = await request(server.getApp()).get('/chief-of-staff/projects/telegram:1').set(auth());
      expect(nf.status).toBe(404);

      // Incident replay at the HTTP seam: the link lives beyond the first 100 open
      // PRs and only its body says instar.sh. The fresh agent has no topic history
      // or memory to consult and the server uses GitHub directly.
      const originalFetch = globalThis.fetch;
      vi.stubEnv('GITHUB_TOKEN', 'e2e-fixture');
      const github = vi.fn(async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
        if (url !== 'https://api.github.com/graphql') return originalFetch(url, init);
        const { variables } = JSON.parse(String(init?.body)) as { variables: { states: string[]; cursor: string | null } };
        const cursorStep = Number(variables.cursor ?? 0);
        const nextCursor = variables.states[0] === 'OPEN' && cursorStep < 2 ? String(cursorStep + 1) : null;
        const results = variables.states[0] === 'MERGED' ? [] : nextCursor
          ? Array.from({ length: 50 }, (_, index) => cursorStep * 50 + index + 1)
          : [3342];
        const nodes = results.map(number => ({
          number, title: `Existing feature ${number}`, body: number === 3342 ? 'Permanent agent addresses on instar.sh' : '',
          headRefName: `topic/fixture-${number}`, baseRefName: 'main', state: 'OPEN',
          updatedAt: '2026-11-23T00:00:00.000Z', mergedAt: null,
        }));
        return new Response(JSON.stringify({
          data: { repository: { isPrivate: false, pullRequests: { nodes, pageInfo: { hasNextPage: nextCursor !== null, endCursor: nextCursor } } } },
        }));
      });
      vi.stubGlobal('fetch', github);
      try {
        const priorWork = await request(server.getApp()).get('/chief-of-staff/pr-search?q=instar.sh').set(auth()).expect(200);
        expect(priorWork.body).toMatchObject({
          coverage: { open: { status: 'fresh' }, merged: { status: 'fresh' } },
          matchCount: 1,
          items: [{ number: 3342, url: 'https://github.com/JKHeadley/instar/pull/3342' }],
        });
        expect(github).toHaveBeenCalledTimes(4);
      } finally {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
      }

      await request(server.getApp()).get('/chief-of-staff').set(auth())
        .set('X-Instar-Internal-Needs-Origin', 'needs').expect(200);
      const trace = await request(server.getApp()).get('/health?requestStarts=1').set(auth()).expect(200);
      const timings = trace.body.requestStarts.entries.filter((entry: { route: string }) => entry.route === 'GET /chief-of-staff');
      expect(timings.at(-1)).toMatchObject({ origin: 'unattributed', outcome: 'finished', status: 200 });
      expect(timings.at(-1).finishedMs).toBeGreaterThanOrEqual(timings.at(-1).startedMs);
      const noAuth = await request(server.getApp()).get('/chief-of-staff');
      expect(noAuth.status).toBe(401);

      // §1.4: the CoS topic is a system topic — adopted by standbys and listed to the console like Attention/Updates.
      new StateManager(stateDir).set('chief-of-staff-topic', 900);
      const sys = await request(server.getApp()).get('/telegram/system-topics').set(auth());
      expect(sys.status).toBe(200); expect(sys.body.topics.chiefOfStaff).toBe(900);
      const st = await request(server.getApp()).get('/chief-of-staff').set(auth());
      expect(st.body.conversationKey).toBe('telegram:900');
    } finally { await server.stop(); journal.close(); }
  });
  it('shows the same delivered wake deadline on the dashboard and action gate without a failure charge', async () => {
    const { config, stateDir } = mkConfig();
    const key = 'telegram:703';
    const now = Date.parse('2026-12-28T15:49:28Z');
    const at = '2026-12-28T15:42:56.000Z';
    const bindingHlc = { physical: now - 900_000, logical: 0, node: 'm1' };
    const intentKey = key + ':1:1';
    const builds = [
      buildBindingPut({ conversationKey: key, goal: 'Plant flowers', doneDefinition: [{ id: 'step', kind: 'judgment', text: 'Check the pots' }],
        checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: at } as never),
      buildCheckEvent({ conversationKey: key, verdict: 'stalled', evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm1', at }),
      buildIntent({ conversationKey: key, action: 'restart-inject', leaseEpoch: 1, sequence: 1, claimedAt: at, machine: 'm1', holderSignature: 's' }),
      buildOutcome({ intentKey, transition: 'executing', writer: 'ownership-machine', machine: 'm1', at, bindingHlc }),
      buildOutcome({ intentKey, transition: 'started', writer: 'ownership-machine', machine: 'm1', at, injectId: 'sample' }),
      buildBackgroundLiveEvent(key, bindingHlc, intentKey, false, at),
    ];
    const entries = builds.map((build, logical) => ({ data: build({ ...bindingHlc, logical }, 'm1')!, origin: 'm1' }));
    const observation = { state: 'stalled' as const, at: now, reason: 'No change' };
    const pacing = () => ({ s10GateOpen: true, observation });
    const loop = new ChiefOfStaffLoop({
      now: () => now, enabled: () => true, holdsLease: () => true, machineId: 'm1', config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      momentumOwnedLocally: () => true, momentumPacing: pacing, dashboardMomentumPacing: pacing,
      journal: { loadUnion: () => entries, loadUnionComplete: () => entries, loadMomentumEvidence: () => entries,
        readDashboard: async () => ({ complete: entries, recent: entries, momentumProjects: [key],
          localCount: entries.length, observations: new Map([[key, observation]]) }) },
    } as unknown as ConstructorParameters<typeof ChiefOfStaffLoop>[0]);
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), chiefOfStaffLoop: loop });
    await server.start();
    try {
      const nextActionAllowedAt = loop.actionGate(key).nextActionAllowedAt;
      expect(nextActionAllowedAt).toBe('2026-12-28T16:12:56.000Z');
      const r = await request(server.getApp()).get('/chief-of-staff').set(auth()).expect(200);
      expect(r.body.projects).toMatchObject([{ conversationKey: key, nextActionAllowedAt, nextCheckAt: nextActionAllowedAt, restartsWithoutProgress: 0 }]);
    } finally { await server.stop(); }
  });

  it('retries a failed park envelope on the next tick and never duplicates accepted or pending alerts', async () => {
    const { stateDir } = mkConfig();
    const store = new MessageStore(stateDir);
    await store.initialize();
    const subjects: string[] = [];
    const router = new MessageRouter(store, {
      deliverToSession: async () => ({ success: subjects.length === 2, shouldRetry: subjects.length > 2 }),
    } as never, { localAgent: 'garden', localMachine: 'm1', serverUrl: 'http://localhost' });
    const alert = (words: string, key: string, kind?: 'park') =>
      ChiefOfStaffLoop.sendProjectAlert(store, 'garden', 'm1', () => 'supervisor', (...args) => {
        subjects.push(args[4]);
        return router.send(...args);
      }, words, key, kind);

    let now = Date.now();
    const at = new Date(now - 60_000).toISOString();
    const entries: UnionEntry[] = [];
    const emit: ConstructorParameters<typeof ChiefOfStaffLoop>[0]['journal']['emit'] = (_, build) => {
      const data = build({ physical: now, logical: entries.length, node: 'm1' }, 'm1');
      if (!data) return { outcome: 'dropped' };
      entries.push({ data, origin: 'm1' });
      return { outcome: 'emitted', seq: entries.length };
    };
    const key = 'telegram:7';
    emit('binding', buildBindingPut({ conversationKey: key, goal: 'Plant flowers', checkCadenceHours: 24,
      doneDefinition: [{ id: 'pots', kind: 'deterministic', text: 'Fill pots' }], confirmedBy: 'owner',
      linked: { repos: [], branches: [], domains: [] }, confirmedAt: at } as never));
    emit('renewal', buildRenewal({ renewedAt: at, renewedVia: 'telegram', principal: 'owner:1', machine: 'm1', machineSignature: 'fixture' }));
    emit('intent', buildIntent({ conversationKey: key, action: 'restart-run', leaseEpoch: 1, sequence: 1, claimedAt: at, machine: 'm1', holderSignature: 's' }));
    for (const transition of ['executing', 'started'] as const) emit(transition, buildOutcome({
      intentKey: key + ':1:1', transition, writer: 'ownership-machine', machine: 'm1', at, runId: 'run',
    }));
    emit('check', buildCheckEvent({ conversationKey: key, verdict: 'stalled', evidenceHash: 'a'.repeat(64),
      evidenceIds: [], progressSeen: false, machine: 'm1', at }));
    const loop = new ChiefOfStaffLoop({
      now: () => now, machineId: 'm1', enabled: () => true, holdsLease: () => true,
      config: () => ({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS, maxRestartsWithoutProgress: 1 }),
      journal: { emit, loadUnion: () => entries.slice() }, verifyRenewal: () => true,
      gather: async () => { throw new Error('no check due'); }, judge: async () => null,
      protocol: { standDown: () => null } as never, mirrorInitiativeStatus: () => {},
      sendNote: async () => {}, sendImmediate: async () => {}, localHour: () => 7, statusUrl: () => null,
      sendStallToChief: alert,
    });
    for (let tick = 0; tick < 3; tick++) { await loop.tick(); now += 3_600_000; }
    expect(subjects).toEqual(['Automatic project restarts stopped', 'Automatic project restarts stopped']);
    const receipt = entries.find(e => e.data.kind === 'stall' && e.data.delivered === true);
    expect(receipt).toBeDefined();
    const parkKey = (receipt!.data.itemKeys as string[])[0]!;
    expect(await alert('Park', parkKey, 'park')).toBe(true);
    // Pending is not delivered: nothing is sent twice, and the answer turns only with the stored outcome.
    expect(await alert('Stall', 'older')).toBe(false);
    expect(await alert('Stall', 'older')).toBe(false);
    expect(subjects.slice(2)).toEqual(['Project stalled after three wakes']);
    const settle = async (phase: 'failed' | 'delivered') => {
      const id = (await store.getThread('cos-stall-older'))!.messageIds.at(-1)!;
      await store.updateDelivery(id, { ...(await store.get(id))!.delivery, phase, typingStartedAt: undefined, failureReason: undefined });
    };
    await settle('failed');
    expect(await alert('Stall', 'older')).toBe(false);
    expect(subjects.slice(2)).toHaveLength(2);
    await settle('delivered');
    expect(await alert('Stall', 'older')).toBe(true);
    expect(subjects.slice(2)).toHaveLength(2);
  });

  it('tells only the genuinely parked project apart during a brief gap in Momentum coverage, and asks the owner about none', async () => {
    const { stateDir } = mkConfig();
    const root = path.join(stateDir, 'state', 'coherence-journal');
    fs.mkdirSync(path.join(root, 'peers'), { recursive: true });
    const { ChiefOfStaffDashboardJournal } = await import('../../dist/core/ChiefOfStaffDashboardJournal.js');
    // @ts-expect-error — plain-JS console module
    const { chiefOfStaffNeedRows } = await import('../../dashboard/console/needs-model.js');
    const reader = new ChiefOfStaffDashboardJournal({ stateDir, machineId: 'm1' });
    const now = Date.now();
    const at = new Date(now - 60_000).toISOString();
    const key = 'telegram:701';
    const other = 'telegram:702';
    const builds = [key, other].flatMap(conversationKey => [
      buildBindingPut({ conversationKey, goal: 'Plant flowers', doneDefinition: [{ id: 'step', kind: 'judgment', text: 'Check the pots' }],
        checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: at } as never),
      buildIntent({ conversationKey, action: 'restart-run', leaseEpoch: 1, sequence: 1, claimedAt: at, machine: 'm1', holderSignature: 's' }),
      buildOutcome({ intentKey: conversationKey + ':1:1', transition: 'executing', writer: 'ownership-machine', machine: 'm1', at }),
      buildOutcome({ intentKey: conversationKey + ':1:1', transition: 'started', writer: 'ownership-machine', machine: 'm1', at, runId: conversationKey }),
    ]);
    const hlc = (logical: number) => ({ physical: now - 60_000, logical, node: 'm1' });
    fs.writeFileSync(path.join(root, 'm1.' + CHIEF_OF_STAFF_RECORD_KIND + '.jsonl'), builds.map((build, i) =>
      JSON.stringify({ seq: i + 1, kind: CHIEF_OF_STAFF_RECORD_KIND, machine: 'm1', data: build(hlc(i), 'm1') }) + '\n').join(''));
    const file = path.join(root, 'm1.project-momentum-record.jsonl');
    const records = [
      { recordType: 'milestone-node', writerRole: 'project-session', body: { conversationKey: key, nodeId: 'n1', parentId: 'root',
        title: 'Check pots', result: 'Ready', check: { type: 'command', spec: '["npx","vitest"]', artifact: 'a.ts' }, target: new Date(now + 86400000).toISOString(),
        forecast: 'soon', status: 'active', confidence: 'medium', dependsOn: [] } },
      { recordType: 'momentum-freshness', writerRole: 'server', body: { conversationKey: key, at: now - 1000, verdict: 'stalled', stalledNodes: ['n1'] } },
    ];
    fs.writeFileSync(file, records.map((record, i) => JSON.stringify({
      seq: i + 1, kind: 'project-momentum-record', machine: 'm1',
      data: { ...record, conversationKey: key, recordKey: 'entry' + i, hlc: hlc(i), op: 'put', origin: 'm1' },
    }) + '\n').join(''));
    const loop = new ChiefOfStaffLoop({
      now: () => Date.now(), machineId: 'm1', enabled: () => true, holdsLease: () => true,
      config: () => ({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS, maxRestartsWithoutProgress: 1 }),
      dashboardMomentumPacing: () => ({}), journal: { readDashboard: () => reader.read(true) },
    } as unknown as ConstructorParameters<typeof ChiefOfStaffLoop>[0]);
    const parked = async () => {
      const { projects } = await loop.dashboardSnapshot();
      expect(chiefOfStaffNeedRows({ ok: true, data: { lease: { live: true }, projects } }, Date.now())).toEqual([]);
      return projects.filter(p => p.parked).map(p => p.conversationKey).sort();
    };
    const visible = [other];
    expect(await parked()).toEqual(visible);
    fs.appendFileSync(file, 'incomplete\n');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 9 * 60_000);
    try {
      expect(await parked()).toEqual(visible);
      clock.mockReturnValue(now + 11 * 60_000);
      expect(await parked()).toEqual([key, ...visible]);
    } finally { clock.mockRestore(); }
  });

  it('measures cold and unchanged-stamp dashboard replies alongside health on a busy fixture', async () => {
    const { config, stateDir } = mkConfig();
    const root = path.join(stateDir, 'state', 'coherence-journal');
    const peerRoot = path.join(root, 'peers');
    fs.mkdirSync(peerRoot, { recursive: true });
    const at = new Date().toISOString();
    const keys = Array.from({ length: 12 }, (_, index) => `telegram:${40_000 + index}`);
    const ownRows = keys.map((key, index) => {
      const hlc = { physical: Date.parse(at), logical: index, node: 'm1' };
      const data = buildBindingPut({
        conversationKey: key, goal: `Fixture project ${index}`,
        doneDefinition: [{ id: 'd1', kind: 'judgment', text: 'Owner confirms' }],
        checkCadenceHours: 24, linked: { repos: [], branches: [], domains: [] },
        confirmedBy: 'owner', confirmedAt: at,
      } as never)(hlc, 'm1');
      return JSON.stringify({ seq: index + 1, ts: at, machine: 'm1', kind: CHIEF_OF_STAFF_RECORD_KIND, data });
    });
    const ownBytes = Buffer.byteLength(ownRows.join('\n') + '\n');
    fs.writeFileSync(path.join(root, `m1.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`), ownRows.join('\n') + '\n');
    let peerBytes = 0;
    for (const origin of ['peer-a', 'peer-b', 'peer-c']) {
      const rows = Array.from({ length: 1100 }, (_, index) => {
        const hlc = { physical: Date.parse(at) + 1, logical: index, node: origin };
        const data = buildCheckEvent({
          conversationKey: keys[index % keys.length], verdict: 'moving', evidenceHash: 'a'.repeat(64),
          evidenceIds: ['verified-fixture'], progressSeen: true, machine: origin, at,
          note: 'A known fixture receipt supports progress.',
        })(hlc, origin);
        return JSON.stringify({ seq: index + 1, ts: at, machine: origin, kind: CHIEF_OF_STAFF_RECORD_KIND, data });
      }).join('\n') + '\n';
      peerBytes += Buffer.byteLength(rows);
      fs.writeFileSync(path.join(peerRoot, `${origin}.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`), rows);
    }
    // Unrelated streams represent the much larger journal directory without adding
    // bytes to the Chief of Staff kind. Sparse files avoid actual fixture disk churn.
    const unrelated = path.join(peerRoot, 'peer-a.project-momentum-record.jsonl');
    fs.writeFileSync(unrelated, '');
    fs.truncateSync(unrelated, 200 * 1024 * 1024);

    const { ChiefOfStaffDashboardJournal } = await import('../../dist/core/ChiefOfStaffDashboardJournal.js');
    const journal = new ChiefOfStaffDashboardJournal({ stateDir, machineId: 'm1' });
    const loop = new ChiefOfStaffLoop({
      now: () => Date.now(), machineId: 'm1', enabled: () => true, holdsLease: () => true,
      config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      journal: { emit: () => { throw new Error('read-only fixture'); }, loadUnion: () => {
        throw new Error('the HTTP read must use the background reader');
      }, readDashboard: () => journal.read() },
      verifyRenewal: () => true, gather: async () => { throw new Error('unused'); }, judge: async () => null,
      protocol: {} as never, mirrorInitiativeStatus: () => {}, sendNote: async () => {},
      sendImmediate: async () => {}, statusUrl: () => 'http://localhost/chief-of-staff', localHour: () => 8,
    });
    config.developmentAgent = true;
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), chiefOfStaffLoop: loop });
    await server.start();
    try {
      const app = server.getApp();
      const readRound = async () => {
        const pending = (route: string, authenticated: boolean) => {
          const started = performance.now();
          const call = request(app).get(route);
          if (authenticated) call.set(auth());
          return call.expect(200).then((response) => ({ body: response.body, ms: performance.now() - started }));
        };
        const responses = await Promise.all([
          pending('/chief-of-staff', true), pending('/chief-of-staff', true),
          pending('/health', false), pending('/health', true),
        ]);
        expect(responses[0].body.projects).toHaveLength(keys.length);
        expect(responses[1].body.projects).toHaveLength(keys.length);
        expect(responses[0].body.projects).toEqual(responses[1].body.projects);
        return responses.map(({ ms }) => Number(ms.toFixed(3)));
      };
      const coldMs = await readRound();
      const warmMs = await readRound();
      console.info('[chief-dashboard-timing]', JSON.stringify({ ownBytes, peerBytes, coldMs, warmMs }));
    } finally { await server.stop(); }
  });

});
