/**
 * Feature-is-alive proof for the project roster shadow inventory (docs/specs/project-roster-shadow-inventory.md):
 * an AgentServer booted on its production path answers GET /projects/roster-inventory with a real join, and
 * reports the roster as off when no Chief of Staff loop is wired.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, type ChiefOfStaffLoopDeps } from '../../src/core/ChiefOfStaffLoop.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { PROJECTS_CACHE_MS } from '../../src/server/workProjectsRoutes.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { buildContextLayers } from '../../src/monitoring/contextLayers/contextLayersBoot.js';

const CK = 'telegram:144901';
const servers: AgentServer[] = [];
const dirs: string[] = [];
afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/project-roster-inventory-alive.test.ts' });
});

let folds = 0;
function loopWithOneProject(version: () => string | null = () => 'v1', restartProjects?: string[]): ChiefOfStaffLoop {
  const entries: UnionEntry[] = []; let clock = 1; let seq = 0;
  const emit = (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
    const hlc: HlcTimestamp = { physical: ++clock, logical: 0, node: 'm_e2e' };
    const data = build(hlc, 'm_e2e'); if (!data) return { outcome: 'dropped' };
    const v = chiefOfStaffRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never);
    if (!v) return { outcome: 'dropped:schema' };
    entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin: 'm_e2e' }, origin: 'm_e2e' }); return { outcome: 'emitted', seq: ++seq };
  };
  const cfg = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS, ...(restartProjects ? { restartProjects } : {}) });
  const deps: ChiefOfStaffLoopDeps = {
    now: () => Date.now(), machineId: 'm_e2e', enabled: () => true, holdsLease: () => true, config: () => cfg,
    journal: { emit, loadUnion: () => entries.slice(), loadUnionCompleteReadOnly: () => { folds++; return entries.slice(); }, creationSourceVersion: version, awaitDurable: async () => {} },
    verifyRenewal: () => true,
    gather: async () => ({ conversationKey: CK, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'x', unknown: false }], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: { pr: 'fail' }, liveSession: false, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: 0 }),
    judge: async () => ({ verdict: 'moving', citedIds: ['run'], reason: 'The PR is in review.' }),
    protocol: { claim: async () => ({ outcome: 'started', runId: 'r' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => true } as unknown as ChiefOfStaffLoopDeps['protocol'],
    mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 3,
    pauseAsk: {
      receivesCallbacks: () => true, asksEnabled: () => true, ownerName: () => 'Owner', olderMachines: () => [], conversationName: () => 'Project Momentum',
      store: { load: () => ({}), save: () => {} }, send: async () => { throw new Error('a clear word needs no button'); }, tell: async () => true,
    },
  };
  emit(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Rows that say something.', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'feel', kind: 'judgment', text: 'Feels right' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date().toISOString() } as never));
  return new ChiefOfStaffLoop(deps);
}

async function boot(chiefOfStaffLoop: ChiefOfStaffLoop | null, prepare?: (tracker: InitiativeTracker) => Promise<void>, telegram?: unknown, wire?: (stateDir: string, sessionManager: any) => Record<string, unknown>) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'roster-inv-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  const config = {
    projectName: 'roster-inv-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const initiativeTracker = new InitiativeTracker(stateDir);
  await initiativeTracker.create({ id: 'momentum', kind: 'project', title: 'Project Momentum', description: 'd', phases: [{ id: 'p', name: 'P' }] });
  await initiativeTracker.update('momentum', { telegramTopicId: CK.slice('telegram:'.length) });
  await prepare?.(initiativeTracker);
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), chiefOfStaffLoop, initiativeTracker, ...(telegram ? { telegram } : {}), ...(wire?.(stateDir, sessionManager) ?? {}) } as never);
  servers.push(server);
  return server.getApp();
}

describe('project roster inventory — production wiring', () => {
  it('is alive: the route is mounted before /projects/:id and answers a real join', async () => {
    const app = await boot(loopWithOneProject());
    const r = await request(app).get('/projects/roster-inventory').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'roster-inv-e2e');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.authority).toBe('none');
    expect(r.body.coverage.roster.state).toBe('current');
    expect(r.body.coverage.registry.state).toBe('current');
    expect(r.body.complete).toBe(true);
    expect(r.body.rows.some((x: { conversationKey: string; class: string }) => x.conversationKey === CK && x.class === 'both')).toBe(true);
  });

  it('the Work list shows a topic with an active project nobody tracks, once and without actions, and starts no tracking', async () => {
    const loop = loopWithOneProject(undefined, ['telegram:202@2026-01-15']);
    // The message log's own answer for a topic, newest entry only. Nobody knows the name of 303.
    const names: Record<string, string> = { [CK.slice('telegram:'.length)]: 'Compass room', 202: 'Lantern pier' };
    const log = { getTopicName: (id: number) => names[id] ?? null, latestTopicEntries: (ids: number[]) => new Map(ids.map((id) => [id, id === 202 ? { timestamp: new Date().toISOString() } : null])) };
    const app = await boot(loop, async (tracker) => {
      for (const id of ['lights-web', 'lights-app']) {
        await tracker.create({ id, kind: 'project', title: 'Harbour Lights', description: 'Keep the harbour lit.', phases: [{ id: 'p', name: 'P' }] });
        await tracker.update(id, { telegramTopicId: '202' });
      }
      await tracker.create({ id: 'kite', title: 'Kite Repair', description: 'Mend the kite.', phases: [{ id: 'p', name: 'P' }] });
      await tracker.update('kite', { telegramTopicId: '303', status: 'paused', pausedAt: '2026-01-15T18:00:00Z' });
    }, log);
    const r = await request(app).get('/work/projects').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'roster-inv-e2e');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const rows = r.body.projects as Array<Record<string, unknown>>;
    expect(rows.map((p) => p.key).sort()).toEqual([CK, 'telegram:202', 'telegram:303']);
    expect(rows.at(-1)).toMatchObject({ title: 'Kite Repair', conversationName: null, goal: 'Mend the kite.', state: 'paused', stateWords: 'Paused since Jan 15' });
    const tracked = rows.find((p) => p.key === CK)!;
    expect(tracked).toHaveProperty('actions');
    // The conversation goes by its own name; the project keeps its title beside it.
    expect(tracked).toMatchObject({ conversationName: 'Compass room' });
    expect(tracked.title).not.toBe('Compass room');
    const row = rows.find((p) => p.key === 'telegram:202')!;
    expect(row).toMatchObject({ title: 'Lantern pier', conversationName: 'Lantern pier', goal: 'Keep the harbour lit.', state: 'moving', stateWords: 'Moving · Restarted by you, Jan 15' });
    expect(row).not.toHaveProperty('actions');
    expect(loop.projectsOverview()!.map((p) => p.conversationKey)).toEqual([CK]);
  });

  it('a row says what its conversation last worked on, from the real summaries; never from a conversation that is not the owner\'s alone', async () => {
    const read = async (audience: string, goalFrom = 'message', basis?: string) => {
      const app = await boot(loopWithOneProject(), undefined, undefined, (stateDir, sessionManager) => {
        sessionManager.memoryAudienceKind = () => audience;
        const contextLayers = buildContextLayers({ stateDir, authToken: 'e2e-token', forceFileKey: true });
        const w = contextLayers.store.writeDerived(CK.slice('telegram:'.length), 'chunk', 'sa1-e2e', { attempted: 'Mended the kite.', entryRange: { lastTs: new Date().toISOString() } },
          { author: { kind: 'derived', machine: 'm_e2e' }, asOf: { at: Date.now(), lastMessageId: null }, status: 'closed', spanIds: [] });
        expect(w.written).toBe(true);
        expect(contextLayers.store.writeDerived(CK.slice('telegram:'.length), 'h1', 'current', { goal: 'Paint the kite.', origin: goalFrom, ...(basis ? { basis } : {}) },
          { author: { kind: 'derived', machine: 'm_e2e' }, asOf: { at: Date.now() + 1000, lastMessageId: null }, status: 'live' }).written).toBe(true);
        return { contextLayers };
      });
      const r = await request(app).get('/work/projects').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'roster-inv-e2e');
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      return (r.body.projects as Array<Record<string, unknown>>).find((p) => p.key === CK)!;
    };
    expect(await read('open')).toMatchObject({ lastWork: { text: 'Mended the kite.' } });
    expect(await read('open', 'tool')).toMatchObject({ lastWork: { text: 'Paint the kite.' } });
    // Recent work counts also without an owner message behind it: every row here is a project of the owner's list.
    expect(await read('open', 'tool', 'work-only')).toMatchObject({ lastWork: { text: 'Paint the kite.' } });
    for (const other of ['place', 'person', 'none']) expect(await read(other, 'tool')).not.toHaveProperty('lastWork');
  });

  it('looking at the list again reads no summary again until the conversation has a new one; who may see it is asked each time', async () => {
    const topic = CK.slice('telegram:'.length); const meta = () => ({ author: { kind: 'derived' as const, machine: 'm_e2e' }, asOf: { at: Date.now(), lastMessageId: null }, status: 'closed', spanIds: [] });
    let layers!: ReturnType<typeof buildContextLayers>; let audience = 'open';
    const write = (key: string, attempted: string) => expect(layers.store.writeDerived(topic, 'chunk', key, { attempted, entryRange: { lastTs: new Date().toISOString() } }, meta()).written).toBe(true);
    const app = await boot(loopWithOneProject(), undefined, undefined, (stateDir, sessionManager) => {
      sessionManager.memoryAudienceKind = () => audience;
      layers = buildContextLayers({ stateDir, authToken: 'e2e-token', forceFileKey: true });
      return { contextLayers: layers };
    });
    write('sa1-e2e', 'Mended the kite.');
    const folder = path.join(layers.store.root(), topic, 'chunk'); const before = new Date(Date.now() - 60_000);
    fs.utimesSync(folder, before, before);
    const realNow = Date.now.bind(Date); let ahead = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + ahead);
    const listing = vi.spyOn(fs, 'readdirSync'); const opening = vi.spyOn(fs, 'readFileSync');
    // The route keeps its answer for some seconds: each read here happens after that time.
    const look = async () => {
      ahead += PROJECTS_CACHE_MS + 1_000; listing.mockClear(); opening.mockClear();
      const r = await request(app).get('/work/projects').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'roster-inv-e2e');
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      const row = (r.body.projects as Array<Record<string, any>>).find((p) => p.key === CK)!;
      const inside = (calls: unknown[][]) => calls.filter(([p]) => path.resolve(String(p)).startsWith(path.resolve(folder))).length;
      return { said: row.lastWork?.text, listed: inside(listing.mock.calls), opened: inside(opening.mock.calls) };
    };
    try {
      expect(await look()).toEqual({ said: 'Mended the kite.', listed: 1, opened: 1 });
      expect(await look()).toEqual({ said: 'Mended the kite.', listed: 0, opened: 0 });
      audience = 'person';
      expect((await look()).said).toBeUndefined();
      audience = 'open';
      write('sa2-e2e', 'Painted the kite.');
      expect((await look()).said).toBe('Painted the kite.');
    } finally { listing.mockRestore(); opening.mockRestore(); clock.mockRestore(); }
  });

  it('a project the owner closes leaves the Work list although its registry record is still active, and comes back once when reopened', async () => {
    const loop = loopWithOneProject();
    let tracker!: InitiativeTracker;
    const app = await boot(loop, async (t) => { tracker = t; });
    const auth = { Authorization: 'Bearer e2e-token', 'X-Instar-AgentId': 'roster-inv-e2e', 'X-Instar-Request': '1' };
    // The route keeps its answer for some seconds: each read here happens after that time.
    const realNow = Date.now.bind(Date); let ahead = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + ahead);
    const list = async () => { ahead += PROJECTS_CACHE_MS + 1_000; const r = await request(app).get('/work/projects').set(auth); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body as { projects: Array<Record<string, unknown>>; couldNotCheck: string[] }; };
    // The owner's words as the message log would give them.
    const topic = CK.slice('telegram:'.length);
    const words = new Map<string, { at: string; text: string }>();
    loop.bindPauseSourceCheck(async (marker) => {
      const w = words.get(marker)!;
      return { ok: true, ref: { channel: 'telegram', conversation: topic, message: marker.split('/')[1].split(' ')[0], date: w.at.slice(0, 10) }, marker, at: w.at, ownerText: w.text };
    }, async () => []);
    const say = async (action: string, text: string) => {
      const at = new Date().toISOString(); const marker = `[source: telegram ${topic}/${words.size + 1} ${at.slice(0, 10)}]`;
      words.set(marker, { at, text });
      const r = await request(app).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/pause-ask`).set(auth).send({ action, marker });
      expect([r.status, r.body.decided], JSON.stringify(r.body)).toEqual([200, true]);
    };
    try {
      expect((await list()).projects.map((p) => [p.key, 'actions' in p])).toEqual([[CK, true]]);
      await say('close', 'close this because it is finished');
      expect(tracker.get('momentum')?.status).toBe('active');
      const closed = await list();
      expect(closed.projects.map((p) => [p.key, p.stateWords])).toEqual([]);
      expect(closed.couldNotCheck).not.toContain('which projects are closed');
      await say('reopen', 'reopen');
      expect((await list()).projects.map((p) => [p.key, 'actions' in p])).toEqual([[CK, true]]);
    } finally { clock.mockRestore(); }
  });

  it('reports the roster off when no Chief of Staff loop is wired', async () => {
    const app = await boot(null);
    const r = await request(app).get('/projects/roster-inventory').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'roster-inv-e2e');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.coverage.roster).toEqual({ state: 'off', reason: 'chief-of-staff-off' });
    expect(r.body.complete).toBe(false);
  });

  it('the roster read is unavailable while a write waits to become durable, or when the stream changes mid-read', () => {
    expect(loopWithOneProject(() => null).rosterBindingsComplete()).toBeNull();
    let n = 0;
    expect(loopWithOneProject(() => `v${n++}`).rosterBindingsComplete()).toBeNull();
    const steady = loopWithOneProject(() => 'v1');
    const start = folds;
    expect(steady.rosterBindingsComplete()).toHaveLength(1);
    expect(steady.rosterBindingsComplete()).toHaveLength(1);
    expect(folds - start).toBe(1); // the second read at the same version reuses the fold
    // A caller changing its copy never changes what the next caller reads from the cache.
    const mine = steady.rosterBindingsComplete()!;
    mine[0].goal = 'changed by a caller';
    expect(mine[0].bindingHlc).not.toBeNull();
    expect(mine[0].bindingHlc).toBeTypeOf('object'); // the fixture's binding carries an HLC object, so the deep copy is exercised
    (mine[0].bindingHlc as Record<string, unknown>).changed = true;
    const again = steady.rosterBindingsComplete()![0];
    expect(again.goal).not.toBe('changed by a caller');
    expect((again.bindingHlc as Record<string, unknown> | null)?.changed).toBeUndefined();
  });

  it('the daily-record history route is alive on the production path', async () => {
    const app = await boot(loopWithOneProject());
    const r = await request(app).get('/projects/roster-inventory/history?scope=local').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'roster-inv-e2e');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ authority: 'none', scope: 'local', runs: 0, machines: [] });
  });
});
