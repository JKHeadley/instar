/** Production-path proof for Project Momentum's routes (docs/specs/project-momentum-registry-additions.md §7):
 * AgentServer mounts the read route and the stopgap routes from the same options server.ts passes. With
 * `projectMomentum.enabled` true, the read route and the enrolled/coverage routes answer 200 and a wake request opens
 * an episode through the real capture runtime; with the flag false, the read route is 503, the enrolled list is empty
 * and the wake request is 503 (so the stopgap wakes directly). No network call runs. */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type express from 'express';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { buildCaptureRuntime } from '../../src/server/projectMomentumCaptureRuntime.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { projectMomentumStoreSchema } from '../../src/core/ProjectMomentumRecords.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { MomentumOwnerFixService } from '../../src/core/MomentumOwnerFixService.js';

const KEY = 'telegram:150870';
const PIN = 'invented-pin';
const servers: AgentServer[] = [];
const dirs: string[] = [];
const stops: Array<() => void> = [];

function boot(enabled: boolean, localOwner = true, s12b = false, routed?: string[], setup?: (tracker: InitiativeTracker, stateDir: string) => void, waitCheck?: import('../../src/core/MomentumWaitCheckService.js').MomentumWaitCheckService, capture: Partial<import('../../src/server/projectMomentumCaptureRuntime.js').CaptureRuntimeDeps> = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'momentum-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  const config = {
    projectName: 'momentum-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', dashboardPin: PIN, developmentAgent: true,
    projectMomentum: { enabled },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  sessionManager.memoryAudienceKind = () => 'open';
  sessionManager.listRunningSessions = () => [{ id: 'inc-1', tmuxSession: 'echo-project-momentum', telegramTopicId: 150870, framework: 'claude-code', startedAt: new Date(0).toISOString() }];
  sessionManager.checkSessionWorkState = async () => 'idle';
  // The momentum journal union, as the replicated store would serve it: one enrolled project whose newest
  // assessment is a stall.
  const now = Date.now();
  const entries: MomentumUnionEntry[] = [
    { origin: 'm1', data: { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'n', op: 'put', hlc: { physical: now - 3_600_000, logical: 0, node: 'm1' }, body: { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 'Ship S7', result: 'PR merged', doneItemId: 'hull', check: { type: 'pr-merged', spec: '4091' }, target: '2026-11-30T00:00:00Z', forecast: 'tonight', status: 'active', confidence: 'high', dependsOn: [] } } },
    { origin: 'm1', data: { recordType: 'momentum-freshness', writerRole: 'server', conversationKey: KEY, recordKey: 'f', op: 'put', hlc: { physical: now - 300_000, logical: 0, node: 'm1' }, body: { conversationKey: KEY, at: now - 300_000, lastTurnEndAt: now - 1_500_000, verdict: 'stalled', stalledNodes: ['n1'], nextAssessmentAt: now - 60_000 } } },
  ];
  const union = () => ({ complete: true, entries });
  let seq = 0;
  // The same capture runtime server.ts starts, so the wake request applies through the real record path.
  const rt = buildCaptureRuntime({
    stateDir, enabled: () => enabled, holdsLease: () => true, union,
    write: (r) => { entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: r.conversationKey, recordKey: `${r.type}:${r.keyParts.join('/')}`, op: 'put', hlc: { physical: now + ++seq, logical: 0, node: 'm1' }, body: r.body } }); return { outcome: 'emitted' }; },
    subscribeStop: null, runningSessions: sessionManager.listRunningSessions, readers: {}, scrub: (t) => ({ text: t }), checkpointRef: () => null,
    linkedProgressAttempt: () => localOwner ? { key: 'owner-local', attemptKey: null } : null,
    unread: { union, ownerOf: () => null, readable: (keys) => new Set(localOwner ? keys : []) },
    cosClaim: null, isOwnerPaused: () => false, isParked: () => false, intervalMs: 180_000, ...capture,
  });
  stops.push(rt.stop);
  // The bound session's write path: the real bind-token auth, the Chief of Staff's binding answer, and the replicated
  // emitter (here appending to the same union the read route serves, as a committed journal entry would).
  const bindAuth = createConversationBindAuth(stateDir);
  const emitter = { emit: (_store: string, _rk: string, build: (h: unknown, origin: string) => Record<string, unknown> | null) => {
    const data = build({ physical: now + ++seq, logical: 0, node: 'm1' }, 'm1');
    if (!data) return { outcome: 'dropped:invalid' };
    entries.push({ origin: 'm1', data } as MomentumUnionEntry);
    return { outcome: 'emitted', seq };
  } };
  // S12b (docs/specs/project-momentum-s12-states.md §2a, §3): the real pass, as the runtime builds it, on the same union.
  const ownerFix = s12b ? new MomentumOwnerFixService({
    enabled: () => enabled, gateOpen: () => true, holdsLease: () => true, leaseEpoch: () => 1, readUnion: union,
    write: (r) => { entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: r.conversationKey, recordKey: `${r.type}:${r.keyParts.join('/')}`, op: 'put', hlc: { physical: now + ++seq, logical: 0, node: 'm1' }, body: { ...r.body, at: Number(r.body.at ?? now) } } }); return { outcome: 'emitted' }; },
    resourcesConfig: () => [], resolveChiefOfStaff: async () => null, resolveConversation: async () => null,
    resolveAlarm: async route => ({ conversationKey: KEY, machineId: 'm1', session: route }),
    sendRequest: async (_to, msg) => { routed?.push(msg.body); return { delivered: true }; }, wake: async () => ({ sent: false }), isOwnerPaused: () => false, isParked: () => false,
  }) : undefined;
  if (s12b) entries.push({ origin: 'm1', data: { recordType: 'cos-request', writerRole: 'server', conversationKey: KEY, recordKey: 'cos-request:e2e', op: 'put', hlc: { physical: now, logical: 1, node: 'm1' }, body: { conversationKey: KEY, requestId: 'req.e2e', kind: 'approval', cause: 'owner-approval', lineage: 'a'.repeat(32), sendAttempts: 1, state: 'sent', sentTo: KEY, at: now } } });
  const tracker = new InitiativeTracker(stateDir);
  setup?.(tracker, stateDir);
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: tracker,
    projectMomentumWaitCheck: waitCheck,
    projectMomentumJudge: { getLast: () => ({ skipped: [{ what: 'wait ' + KEY + '/w1', why: 'no-spend-block', nextLookAt: '2026-11-30T00:00:00.000Z' }] }) },
    projectMomentumUnion: union, projectMomentumApplyWake: rt.applyWakeRequest, conversationBindAuth: bindAuth,
    ...(routed ? { messageRouter: { send: async (_from: unknown, _to: unknown, _type: string, _priority: string, _subject: string, body: string) => { routed.push(body); return { phase: 'delivered' }; } } } : {}),
    ...(ownerFix ? { projectMomentumOwnerFix: ownerFix, projectMomentumS12bGateOpen: () => true } : {}),
    chiefOfStaffLoop: { closedProjectTimes: () => new Map(), bindingSummary: (k: string) => (k === KEY ? { closed: false } : null), priorityRegister: () => ({ projects: [] }), projectsSummary: () => [], isOwnerPaused: () => false, on: () => undefined } as never,
    replicatedRecordEmitter: emitter as never } as never);
  servers.push(server);
  return { ownerFix, turnEnd: rt.capture, leasePass: rt.leasePass, app: server.getApp() as express.Express, config: config as { dashboardPin?: string }, entries, bindToken: bindAuth.mint('echo-project-momentum', [150870]), otherToken: bindAuth.mint('echo-project-momentum', [999]) };
}

afterAll(async () => {
  for (const s of stops) s();
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/project-momentum-alive.test.ts' });
});

it('records an ordinary wait on the running server without enrolling a project or dispatching a wake', async () => {
  const { MomentumWaitCheckService } = await import('../../src/core/MomentumWaitCheckService.js');
  const service = new MomentumWaitCheckService({
    enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries }),
    isOwnerPaused: () => false, deterministicReaders: { pr: async () => ({ ok: true, fingerprint: 'open', state: 'open' }) },
    waitRepo: 'sample/orchard', readTelegramThread: () => null, smallModel: null, spend: null,
  });
  const routed: string[] = [];
  const { app, entries, otherToken } = boot(true, true, false, routed, undefined, service);
  const before = entries.length;
  const write = () => request(app).post('/work/projects/telegram:999/momentum/session-waits').set(auth)
    .set('X-Instar-Bind-Token', otherToken).send({ kind: 'pr', id: '37' });
  expect((await write()).status).toBe(201);
  expect((await write()).status).toBe(201);
  expect((await service.tick()).outcomes).toEqual([]);
  expect(entries.slice(before).map(e => e.data.recordType)).toEqual(['momentum-state']);
  expect((await request(app).get('/work/projects/momentum/enrolled').set(auth)).body.keys).toEqual([KEY]);
  expect(routed).toEqual([]);
});

const auth = { Authorization: 'Bearer e2e-token' };

describe('Project Momentum — production wiring', () => {
  it('on: the read route and the stopgap routes are alive, and a wake request opens an episode', async () => {
    const { app, entries } = boot(true);
    const view = await request(app).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(view.status).toBe(200);
    // S12a (docs/specs/project-momentum-s12-states.md §1, §4, §5): the wait states ride on the read, structural only for the bearer.
    expect(view.body.states).toMatchObject({ conversationKey: KEY, unknownSources: [] });
    expect(Array.isArray(view.body.states.waits)).toBe(true);
    expect((await request(app).get('/work/projects/momentum/enrolled').set(auth)).body).toEqual({ enabled: true, keys: [KEY] });
    const cov = await request(app).get('/work/projects/momentum/coverage').set(auth);
    expect(cov.status).toBe(200);
    expect(cov.body.projects[0]).toMatchObject({ key: KEY });
    const wake = await request(app).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() - 25 * 60_000 });
    expect(wake.status).toBe(200);
    expect(wake.body.action).toBe('open-episode');
    expect(entries.some((e) => e.data.recordType === 'stop-record')).toBe(true);
    // The priority register route is mounted and reads through the Chief of Staff this boot passes.
    expect((await request(app).get('/work/projects/momentum/priorities').set(auth)).status).toBe(200);
  });

  it('the live priority register and stalled journal alone provide no reason to change priority', async () => {
    const { app, entries } = boot(true, true);
    expect((await request(app).get('/work/projects/momentum/priorities').set(auth)).status).toBe(200);
    const { foldProjectMomentum } = await import('../../src/core/ProjectMomentumFold.js');
    const { priorityReasons } = await import('../../src/core/MomentumPrioritySuggestions.js');
    expect(priorityReasons([foldProjectMomentum(KEY, entries, Date.now())], Date.now()).size).toBe(0);
  });

  it('a frozen look: a fresh idle request is delivered once through the mounted routes', async () => {
    const routed: string[] = [];
    const { app, entries } = boot(true, true, false, routed);
    const look = entries.find((e) => e.data.recordType === 'momentum-freshness')!;
    look.data.body = { ...(look.data.body as Record<string, unknown>), verdict: 'progress', stalledNodes: [], nextAssessmentAt: Date.now() - 20 * 60_000 };
    // This server has just started: its first completed pass, which did not reach the project, ends the start-up pause.
    entries.push({ origin: 'm1', data: { recordType: 'momentum-state', writerRole: 'server', conversationKey: 'momentum:agent', recordKey: 'momentum-state:heartbeat', op: 'put', hlc: { physical: Date.now(), logical: 1, node: 'm1' }, body: { kind: 'heartbeat', at: new Date().toISOString(), passComplete: true } } });
    const ask = () => request(app).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() - 25 * 60_000, staleIdle: true });
    const first = await ask();
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ action: 'wake-delivered', mode: 's7', delivery: 'router-accepted', recorded: true });
    expect((await ask()).body).toEqual({ error: 'already-sent' });
    expect(routed).toHaveLength(1);
    expect(routed[0]).toContain(`[momentum-episode ${first.body.episodeKey}]`);
  });

  it('an enabled runtime with no local ownership proof refuses a wake without triggering fallback', async () => {
    const { app, entries } = boot(true, false);
    const out = await request(app).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth)
      .send({ idleStartMs: Date.now() - 25 * 60_000 });
    expect(out.status).toBe(409);
    expect(out.body.error).toBe('momentum-evidence-unknown');
    expect(entries.some((entry) => entry.data.recordType === 'stop-record')).toBe(false);
  });

  it('gives an active milestone no completion date in the agent and owner views', async () => {
    const { app } = boot(true);
    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: PIN }).expect(200);
    const proof = unlocked.body.operatorSessionToken as string;
    for (const view of ['neutral', 'full']) {
      const headers = view === 'full' ? { ...auth, 'X-Instar-Operator-Session': proof } : auth;
      const r = await request(app).get(`/work/projects/${KEY}/momentum`).set(headers).expect(200);
      expect(r.body.view).toBe(view);
      expect(r.body.momentum.nodes[0].completedAt).toBeNull();
    }
  });

  it('the PIN in the browser opens the forecasts without a short-lived dashboard token, until the PIN changes', async () => {
    const { app, config } = boot(true);
    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    // Without that feature the browser holds the ordinary token, which alone gives the agent's view.
    expect([unlocked.status, unlocked.body.token]).toEqual([200, 'e2e-token']);
    const read = async (proof?: string) => {
      const r = await request(app).get(`/work/projects/${KEY}/momentum`).set({ ...auth, ...(proof === undefined ? {} : { 'X-Instar-Operator-Session': proof }) });
      const n = r.body.momentum.nodes[0];
      return [r.status, r.body.view, n.title, n.forecast, n.doneItemId];
    };
    const proof = unlocked.body.operatorSessionToken as string;
    expect(await read(proof)).toEqual([200, 'full', 'Ship S7', 'tonight', 'hull']);
    for (const other of [undefined, '', 'an-invented-proof']) expect(await read(other)).toEqual([200, 'neutral', undefined, undefined, undefined]);
    // No bearer, no way in: refused before the route, as for every other read.
    expect((await request(app).get(`/work/projects/${KEY}/momentum`).set('X-Instar-Operator-Session', proof)).status).toBe(401);
    config.dashboardPin = 'another-invented-pin';
    expect(await read(proof)).toEqual([200, 'neutral', undefined, undefined, undefined]);
  });

  it('off: the read route is 503, the enrolled list is empty, and the wake request is 503', async () => {
    const { app } = boot(false);
    expect((await request(app).get(`/work/projects/${KEY}/momentum`).set(auth)).status).toBe(503);
    expect((await request(app).get('/work/projects/momentum/enrolled').set(auth)).body).toEqual({ enabled: false, keys: [] });
    expect((await request(app).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() })).status).toBe(503);
  });

  it('checks original messages for a milestone without granting a confirmed project binding', async () => {
    const { app, bindToken } = boot(true);
    const ctx = (servers.at(-1)! as unknown as { routeContext: Record<string, any> }).routeContext;
    const file = path.join(ctx.config.stateDir, 'state', 'written-project-choices');
    fs.mkdirSync(file, { recursive: true });
    const source = '[source: telegram 11/2 2026-01-02]';
    fs.writeFileSync(path.join(file, KEY.replace(':', '-') + '.json'), JSON.stringify({
      selection: source, goal: source, proposedChecks: ['Boat is dry'],
    }));
    const text = 'Please work on https://t.me/c/222/' + KEY.slice(9) + ' and dry the boat.';
    const at = '2026-01-02T12:00:00.000Z';
    const words = [{ id: 'telegram:11/2', conversation: 'telegram 11', before: null, at, text }];
    ctx.chiefOfStaffLoop.bindingSummary = () => null;
    ctx.chiefOfStaffLoop.closedForMilestone = () => false;
    ctx.telegram = { getChatId: () => '-100222', getOwnerUserId: () => 7 };
    ctx.meshSelfId = 'm1';
    ctx.attribution = {
      identity: { map: () => 'Owner' },
      resolve: async () => ({ outcome: 'found', authorship: 'human', failed: [], row: {
        topicId: 11, messageId: 2, timestamp: at, text, forwarded: false, provenance: 'user', fromUser: true, telegramUserId: 7,
      } }),
      ownerWordsSince: async () => ({ words, from: at, peers: [], lead: [] }),
    };
    ctx.intelligence = { evaluate: async (prompt: string) => prompt.includes('Stop the boat.') ? 'NO' : 'YES' };
    const node = { nodeId: 'n2', parentId: 'n1', title: 'Replay', result: 'the 51 cases pass', check: { type: 'pr-merged', spec: '4100' }, target: '2026-11-30T00:00:00Z', forecast: 'tonight', status: 'active', confidence: 'medium', dependsOn: [] };
    const post = () => request(app).post(`/work/projects/${KEY}/momentum/nodes`).set(auth).set('X-Instar-Bind-Token', bindToken).send(node);
    await post().expect(201);
    const url = `/work/projects/${KEY}/momentum`;
    expect((await request(app).get(url).set(auth)).body).not.toHaveProperty('writtenChoice');
    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    const read = () => request(app).get(url).set(auth).set('X-Instar-Operator-Session', unlocked.body.operatorSessionToken);
    expect((await read()).body.writtenChoice).toMatchObject({ goal: text, proposedChecks: ['Boat is dry'] });
    words.push({ id: 'telegram:11/3', conversation: 'telegram 11', before: null, at: '2026-01-03T12:00:00.000Z', text: 'Stop the boat.' });
    await post().expect(403);
    expect((await read()).body).not.toHaveProperty('writtenChoice');
    expect(ctx.chiefOfStaffLoop.bindingSummary(KEY)).toBeNull();
    ctx.attribution.ownerWordsSince = async () => null;
    await post().expect(503);
    const incomplete = await read();
    expect(incomplete.body).toMatchObject({ complete: false, couldNotCheck: ['written-choice-unavailable'] });
    expect(incomplete.body).not.toHaveProperty('writtenChoice');
  });

  it('on: the bound session writes a node through the real write route, and it reads back; a forged caller writes nothing', async () => {
    const { app, entries, bindToken } = boot(true);
    const node = { nodeId: 'n2', parentId: 'n1', title: 'Replay', result: 'the 51 cases pass', check: { type: 'pr-merged', spec: '4100' }, target: '2026-11-30T00:00:00Z', forecast: 'tonight', status: 'active', confidence: 'medium', dependsOn: [] };
    const before = entries.length;
    expect((await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set(auth).set('X-Instar-Session', 'echo-project-momentum').send(node)).status).toBe(401); // bearer alone is not the session
    expect(entries.length).toBe(before);
    const ok = await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set(auth).set('X-Instar-Bind-Token', bindToken).send(node);
    expect(ok.status).toBe(201);
    expect(entries.at(-1)!.data).toMatchObject({ recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY });
    const view = await request(app).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(view.body.momentum.nodes.map((n: { nodeId: string }) => n.nodeId)).toContain('n2');
  });

  it('off: the write route is 503 and writes nothing', async () => {
    const { app, entries, bindToken } = boot(false);
    const before = entries.length;
    expect((await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set(auth).set('X-Instar-Bind-Token', bindToken).send({ nodeId: 'x' })).status).toBe(503);
    expect(entries.length).toBe(before);
  });

  it('S12b on: the Chief of Staff\'s acknowledgement route is alive and idempotent; the read carries the fix view', async () => {
    const { app, entries, bindToken, otherToken } = boot(true, true, true);
    const post = (path: string, token?: string) => { const q = request(app).post(path).set(auth); return token ? q.set('X-Instar-Bind-Token', token) : q; };
    // S1: the bearer alone is not the receiving session; another session's token is not the recipient.
    expect((await post('/work/projects/momentum/requests/req.e2e/ack')).status).toBe(401);
    expect((await post('/work/projects/momentum/requests/req.e2e/ack', otherToken)).status).toBe(403);
    expect(entries.filter((e) => e.data.recordType === 'cos-request-ack')).toHaveLength(0);
    const ack = await post('/work/projects/momentum/requests/req.e2e/ack', bindToken);
    expect(ack.status).toBe(200);
    expect(ack.body).toEqual({ acknowledged: true, outcome: 'acked' });
    expect((await post('/work/projects/momentum/requests/req.e2e/ack', bindToken)).body).toEqual({ acknowledged: true, outcome: 'already' });
    const acks = entries.filter((e) => e.data.recordType === 'cos-request-ack');
    expect(acks).toHaveLength(1);
    expect((acks[0].data.body as Record<string, unknown>).byConversation).toBe(KEY);
    expect((await post('/work/projects/momentum/requests/req.nope/ack', bindToken)).status).toBe(404);
    expect((await post('/work/projects/momentum/handoffs/fix.nope/ack', bindToken)).status).toBe(404);
    expect((await request(app).post('/work/projects/momentum/requests/req.e2e/ack')).status).toBe(401);
    const view = await request(app).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(view.status).toBe(200);
    expect(view.body.fixes).toEqual([]);
  });

  it('S12b not built: the acknowledgement route is 503 and the read carries no fix view (S12a exactly)', async () => {
    const { app } = boot(true);
    expect((await request(app).post('/work/projects/momentum/requests/req.e2e/ack').set(auth)).status).toBe(503);
    expect((await request(app).get(`/work/projects/${KEY}/momentum`).set(auth)).body).not.toHaveProperty('fixes');
  });

  it('refuses a caller without the bearer token', async () => {
    const { app } = boot(true);
    expect((await request(app).get('/work/projects/momentum/enrolled')).status).toBe(401);
  });
});

it('reads the active registry and the current shared file without writing momentum records', async () => {
  let tracker!: InitiativeTracker;
  let stateDir!: string;
  const { app, entries } = boot(true, true, false, undefined, (store, dir) => { tracker = store; stateDir = dir; });
  const key = 'telegram:717';
  await tracker.create({ id: 'beans', kind: 'project', title: 'Beans', description: 'Harvest beans',
    telegramTopicId: '717', phases: [{ id: 'plant', name: 'Plant' }] });
  const before = JSON.stringify(entries);
  const read = async () => (await request(app).get('/work/projects/momentum/coverage').set(auth).expect(200)).body.watch;
  expect(await read()).toMatchObject({ watched: 0, missing: null, couldNotCheck: ['the shared milestones'] });
  const dir = path.join(stateDir, 'project-metrics');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'milestones.json');
  fs.writeFileSync(file, JSON.stringify({ schemaVersion: 1, projects: { [key]: {
    goal: 'Harvest beans', goalOrigin: 'proposed-by-us', origin: 'proposed-by-us', steps: [{ words: 'Plant beans' }],
  } } }));
  expect(await read()).toMatchObject({ watched: 1, missing: 0, couldNotCheck: [],
    projects: [{ key, source: 'shared', step: { words: 'Plant beans', due: null, timing: 'undated' } }] });
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  const reviewedAt = '2024-03-14T09:00:00Z';
  const unlock = await request(app).post('/dashboard/unlock').send({ pin: PIN }).expect(200);
  const proof = unlock.body.operatorSessionToken;
  for (const [value, expected] of [[reviewedAt, Date.parse(reviewedAt)], ['bad date', null], [undefined, null]]) {
    record.projects[key].reviewedAt = value;
    fs.writeFileSync(file, JSON.stringify(record));
    expect((await read()).projects[0].lastAssessmentAt).toBe(expected);
    const result = await request(app).get('/work/projects/' + key + '/momentum?review=1')
      .set(auth).set('X-Instar-Operator-Session', proof).expect(200);
    expect(result.body).toEqual({ source: 'shared', words: 'Plant beans', lastAssessmentAt: expected });
  }
  fs.writeFileSync(file, '{"schemaVersion":2,"projects":{}}');
  expect(await read()).toMatchObject({ watched: 0, missing: null, couldNotCheck: ['the shared milestones'] });
  expect(JSON.stringify(entries)).toBe(before);
});

it('the running server tells the diagnosis conversation once about a project nobody could read for 30 minutes', async () => {
  const routed: string[] = [];
  const { app, entries, ownerFix, leasePass } = boot(true, false, true, routed);
  const since = Date.now() - 31 * 60_000;
  entries.push({ origin: 'm1', data: { recordType: 'momentum-state', writerRole: 'server', conversationKey: KEY, recordKey: 'momentum-state:unread', op: 'put',
    hlc: { physical: since, logical: 0, node: 'm1' }, body: { kind: 'unread', since, at: since, readAt: 0 } } } as MomentumUnionEntry);
  const told = () => routed.filter((text) => text.includes('Nobody could read the progress of ' + KEY));
  await ownerFix!.tick();
  expect(told()).toHaveLength(0); // only one failed look so far
  await leasePass();
  await ownerFix!.tick();
  await ownerFix!.tick();
  expect(told()).toHaveLength(1);
  // What the pass wrote is what the real store accepts; the store of this server keeps everything.
  const refused = entries.filter((e) => String(e.data.recordType).startsWith('cos-request') && !projectMomentumStoreSchema.validate(e.data as never, { countDroppedField: () => undefined, countJailReject: () => undefined } as never));
  expect(refused).toEqual([]);
  expect((await request(app).get(`/work/projects/${KEY}/momentum`).set(auth)).status).toBe(200);
});

it('the running server retains an acknowledged delivery alarm when another repair arrives', async () => {
  const routed: string[] = [];
  const { app, entries, ownerFix, bindToken } = boot(true, true, true, routed);
  const alarm = (requestId: string, step: string) => entries.push({ origin: 'm1', data: { recordType: 'cos-request',
    writerRole: 'server', conversationKey: KEY, recordKey: 'cos-request:' + requestId, op: 'put',
    hlc: { physical: Date.now(), logical: entries.length, node: 'm1' }, body: { conversationKey: KEY,
      requestId, kind: 'escalation', cause: 'delivery-stuck', subCause: 'input-present', step,
      deliveryId: 'fixture-delivery', lineage: 'b'.repeat(32), sendAttempts: 0, state: 'pending', at: Date.now() } } });
  alarm('alarm1', 'clear');
  await ownerFix!.tick();
  await request(app).post('/work/projects/momentum/requests/alarm1/ack').set(auth).set('X-Instar-Bind-Token', bindToken).expect(200);
  alarm('alarm2', 'respawn');
  await ownerFix!.tick();
  expect(routed.filter(text => text.includes('delivery-stuck'))).toHaveLength(1);
  expect(entries.some(e => e.data.recordType === 'cos-request' &&
    (e.data.body as Record<string, unknown>).alarmId === 'alarm1' && (e.data.body as Record<string, unknown>).step === 'respawn')).toBe(true);
});

it('a project number that moves toward its goal is progress for a step whose pull request cannot be read, and finishes nothing', async () => {
  const { stepMarkSources } = await import('../../src/server/projectMomentumMetricCheck.js');
  const { latestFreshness } = await import('../../src/core/MomentumCaptureService.js');
  let best = 3;
  const numbers = stepMarkSources(() => ({ stepMarks: () => [{ nodeId: 'n1', sourceId: 'metric:tastings/n1#start', best, better: 'up', at: Date.now(), fresh: true }] }) as never);
  const { app, entries, turnEnd } = boot(true, true, false, undefined, undefined, undefined, { stepMarks: numbers.stepMarks, readers: { metric: numbers.read } as never });
  const look = async (id: string) => {
    await turnEnd.handle({ id, conversationKey: KEY, tmuxSession: 'echo-project-momentum', framework: 'claude-code', at: Date.now() } as never);
    return latestFreshness(entries, KEY)?.verdict;
  };
  expect(await look('one')).toBe('couldnt-check');
  best = 4;
  expect(await look('two')).toBe('progress');
  expect(await look('three')).toBe('couldnt-check');
  const view = await request(app).get(`/work/projects/${KEY}/momentum`).set(auth);
  expect(view.status).toBe(200);
  expect(view.body.momentum.nodes).toMatchObject([{ nodeId: 'n1', status: 'active' }]);
});

it('carries the judge allowance through the running server to the wait status', async () => {
  const { MomentumWaitCheckService } = await import('../../src/core/MomentumWaitCheckService.js');
  const service = new MomentumWaitCheckService({
    enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries: [] }),
    isOwnerPaused: () => false, deterministicReaders: {}, readTelegramThread: () => null, smallModel: null, spend: null,
  });
  const { app } = boot(true, true, false, undefined, undefined, service);
  const r = await request(app).get('/work/projects/momentum/wait-check').set(auth);
  expect(r.status).toBe(200);
  expect(r.body.allowanceWaits).toMatchObject([{ wait: KEY + '/w1', nextLookAt: '2026-11-30T00:00:00.000Z' }]);
});

it('shows the consecutive unreadable assessments on the project without exposing letter details', async () => {
  const { app, entries } = boot(true);
  const now = Date.now();
  for (const at of [now, now, now + 1, now + 2]) entries.push({ origin: 'm1', data: {
    recordType: 'momentum-freshness', conversationKey: KEY, writerRole: 'server',
    hlc: { physical: at, logical: 0, node: 'm1' }, body: { at, assessment: { at, first: now, count: at - now + 1, owner: true, chief: false }, verdict: 'couldnt-check', eventId: 'one-turn' },
  } });
  entries.push({ origin: 'm2', data: { recordType: 'momentum-freshness', conversationKey: KEY,
    writerRole: 'server', hlc: { physical: now + 7, logical: 0, node: 'm2' },
    body: { at: now + 7, assessment: { at: now, first: now, count: 1, owner: false, chief: false }, verdict: 'couldnt-check' } } });
  const response = await request(app).get(`/work/projects/${KEY}/momentum`).set(auth);
  expect(response.status).toBe(200);
  expect(response.body.unreadableAssessments).toBe(3);
  expect(response.body).not.toHaveProperty('receipts');
});
