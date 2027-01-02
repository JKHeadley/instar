/**
 * Feature-is-alive proof for Projects on the Work door (docs/specs/work-front-doors.md stage 2a): an AgentServer
 * booted on its production path answers GET /work/projects for the owner with every source accounted for
 * (ok, off or named as could-not-check, never silently absent), refuses an unknown caller, and the console
 * page that draws it is served.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, type ChiefOfStaffLoopDeps } from '../../src/core/ChiefOfStaffLoop.js';
import { buildLifecycleEvent, foldBindingState, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { WorkBoardRuntime } from '../../src/core/WorkBoardRuntime.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import type { InstarConfig } from '../../src/core/types.js';

const servers: AgentServer[] = [];
const dirs: string[] = [];
afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/work-projects-alive.test.ts' });
});

function emptyBoard() {
  const board = new WorkBoardRuntime({
    machineId: 'm1', enabled: () => true, rawSettings: () => ({}), loadUnion: () => [],
    leaseHolder: () => 'm1', timezone: () => 'UTC', ownerPersonKey: () => 'owner',
    journalBytes: () => 0, conversation: { serves: () => true }, log: () => undefined,
  } as unknown as ConstructorParameters<typeof WorkBoardRuntime>[0]);
  board.svc.rebuild();
  return board;
}

describe('Projects on the Work door — production wiring', () => {
  it('offers a verified closing from the live loop and refuses the same result after reopening', async () => {
    const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'projects-e2e-'));
    dirs.push(dir);
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const config = {
      workBoard: { enabled: true }, mobilePairing: { multiRoute: { enabled: false } }, dashboardPin: '424242', projectName: 'projects-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any;
    sessionManager.on = () => undefined;
    const entries: UnionEntry[] = [];
    const journal: ChiefOfStaffLoopDeps['journal'] = {
      loadUnion: () => entries.slice(),
      emit: (_key, build) => {
        const data = build({ physical: Date.now(), logical: entries.length, node: 'm1' }, 'm1');
        if (!data) throw new Error('Invalid test record');
        entries.push({ data, origin: 'm1' });
        return { outcome: 'emitted', seq: entries.length };
      },
    };
    const loop = new ChiefOfStaffLoop({
      journal, enabled: () => true, holdsLease: () => true, machineId: 'm1', now: () => Date.now(),
      config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS, verifyRenewal: () => true,
      gather: async () => ({ doneItems: { pot: 'pass' }, items: [], conversationTail: [] }),
    } as unknown as ChiefOfStaffLoopDeps);
    const key = 'telegram:33';
    const bind = () => loop.bindProject({ conversationKey: key, goal: 'Choose a garden pot',
      doneDefinition: [{ id: 'pot', kind: 'deterministic', text: 'A pot is selected' }] });
    expect(bind().ok).toBe(true);
    expect(loop.recordRenewal({ renewedVia: 'console', principal: 'owner', sign: () => 'fixture' })).toBe(true);
    const board = emptyBoard();
    const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), chiefOfStaffLoop: loop,
      initiativeTracker: new InitiativeTracker(stateDir), workBoard: () => board });
    servers.push(server);
    const app = server.getApp();
    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: '424242' }).expect(200);
    const signed = { Authorization: 'Bearer ' + unlocked.body.token, 'X-Instar-Operator-Session': unlocked.body.operatorSessionToken };
    const read = async () => (await request(app).get('/work/projects').set('X-Instar-Inbox', '1').set(signed).expect(200)).body;
    const close = () => loop.ownerTap('cos:confirm-done:' + key, 'owner-tap');
    expect(await close()).toBe('ok');
    const after = await read();
    expect(after.couldNotCheck).toEqual([]);
    expect(after.complete).toBe(true);
    expect(after.projects).toEqual([]);
    expect(after.settlements).toMatchObject([{ key, by: 'owner-tap' }]);
    const choice = after.settlements[0];
    const throughMs = Date.parse(choice.closedAt) - 1000;
    await request(app).post('/work/projects/settle').set(signed).send({ ...choice, throughMs }).expect(200);
    // The owner's phone sees the browser's choice, takes it back and settles again; a second tap on the old state is refused.
    const dev = makeDevice();
    const paired = server.mobilePairing!.devices.createPending({ deviceName: 'e2e phone', label: null, publicKey: dev.publicKey, host: 'projects-e2e.example.dev' });
    if (!paired.ok) throw new Error('The test phone could not be paired');
    server.mobilePairing!.devices.applyConfirm(paired.device.id, { ok: true });
    let tick = Date.now();
    const phone = (method: 'GET' | 'POST', p: string, body?: unknown, time = String(++tick)) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const q = method === 'GET' ? request(app).get(p).set('X-Instar-Inbox', '1') : request(app).post(p).set('Content-Type', 'application/json');
      q.set('X-Instar-Device', paired.device.id).set('X-Instar-Device-Time', time)
        .set('X-Instar-Device-Sig', dev.sign(canonicalString(paired.device.id, 'projects-e2e.example.dev', method, p, time, raw)));
      return raw ? q.send(raw.toString()) : q;
    };
    const onPhone = (await phone('GET', '/mobile/work/projects').expect(200)).body.settlements[0];
    expect(onPhone.throughMs).toBe(throughMs);
    // The dashboard's own session neither sees the choices nor acts at the phone's addresses.
    expect((await request(app).get('/mobile/work/projects').set('X-Instar-Inbox', '1').set(signed)).body).not.toHaveProperty('settlements');
    for (const door of ['/mobile/work/projects/settle', '/mobile/needs/reminder', '/mobile/inbox/summary']) {
      const r = await request(app).post(door).set(signed).send({ ...onPhone, throughMs: null });
      expect([door, r.status, r.body.error]).toEqual([door, 403, 'owner-device-required']);
    }
    const at = String(++tick);
    const undone = await phone('POST', '/mobile/work/projects/settle', { ...onPhone, throughMs: null }, at).expect(200);
    // The same signed request once more is refused before the action; a new tap on the old state is stale.
    await phone('POST', '/mobile/work/projects/settle', { ...onPhone, throughMs: null }, at).expect(401);
    expect((await read()).settlements[0].throughMs).toBeNull();
    await phone('POST', '/mobile/work/projects/settle', { ...onPhone, throughMs: null }).expect(409);
    await request(app).post('/mobile/work/projects/settle').set('Authorization', 'Bearer e2e-token').send({ ...undone.body.settlement, throughMs }).expect(403);
    await phone('POST', '/mobile/work/projects/settle', { ...undone.body.settlement, throughMs }).expect(200);
    expect(server.mobilePairing!.devices.revoke(paired.device.id)).toBe(true);
    await phone('POST', '/mobile/work/projects/settle', { ...undone.body.settlement, throughMs: null }).expect(401);
    const saved = (await read()).settlements[0];
    expect(saved.throughMs).toBe(throughMs);
    const binding = foldBindingState(entries).get(key)!;
    journal.emit('again', buildLifecycleEvent(key, 'reopened', binding.bindingHlc!, 'owner-tap', new Date().toISOString()));
    await request(app).post('/work/projects/settle').set(signed).send({ ...saved, throughMs: null }).expect(409);
    // Advance only the page cache clock. A write above already refused the
    // reopened result while its old read was still cached.
    const realNow = Date.now;
    let offset = 11000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    try {
      expect((await read()).settlements).toEqual([]);
      expect(await close()).toBe('ok');
      offset += 11000;
      expect((await read()).settlements[0].ref).not.toBe(choice.ref);
      expect(bind().ok).toBe(true);
      offset += 11000;
      expect((await read()).settlements).toEqual([]);
    } finally { clock.mockRestore(); }
  }, 60_000);

  it('shows the home list after takeover without enrolling it, shared chats too', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projects-away-'));
    dirs.push(dir);
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const config = {
      projects: { home: 'oak' }, projectName: 'orchard', projectDir: dir, stateDir, port: 0, authToken: 'fixture-token',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any;
    sessionManager.on = () => undefined;
    sessionManager.memoryAudienceKind = () => 'owner';
    const tracker = new InitiativeTracker(stateDir);
    await tracker.create({ id: 'local', title: 'Local garden', description: '', kind: 'project', telegramTopicId: '37', phases: [{ id: 'a', name: 'A' }] });
    const at = Date.now() - 90_000_000;
    const time = new Date(at).toISOString();
    const plant = { id: 'plant', kind: 'project', status: 'paused', title: 'Plant row', description: 'Choose fruit',
      telegramTopicId: '38', links: [], createdAt: time, updatedAt: time, pausedAt: time };
    const machines = { oak: { status: 'active', name: 'Oak' }, elm: { status: 'active', name: 'Elm' } };
    const coordinator = { enabled: false, isLeaseObserveOnly: false, managers: { identityManager: { loadRegistry: () => ({ machines }) } } } as any;
    const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: tracker,
      meshSelfId: 'elm', coordinator, meshSignedRead: async () => ({ status: 200, ok: true, result: {
        home: 'oak', at, rows: [plant, { ...plant, id: 'second' }, { ...plant, id: 'ended', telegramTopicId: '39', status: 'completed' }],
      } }) });
    servers.push(server);
    const app = server.getApp();
    const auth = { Authorization: 'Bearer fixture-token', 'X-Instar-AgentId': 'orchard' };
    const read = async () => (await request(app).get('/work/projects').set(auth).expect(200)).body;
    const shown = await read();
    expect(shown.projects.map((p: any) => p.key)).toEqual(['telegram:38']);
    expect(shown.projects[0]).toMatchObject({ state: 'paused', goal: 'Choose fruit' });
    expect(shown.projects[0]).not.toHaveProperty('actions');
    expect(shown.projectsAsOf).toBe(at);
    expect(shown.projects[0].stopCause).toBe('Last known (' + new Date(at).toLocaleString('en-US') + '). This project was paused.');
    expect(shown.couldNotCheck).not.toContain('the project records of your other machines');
    expect(tracker.list().map(r => r.id)).toEqual(['local']);
    // What works by itself (the digest, the agent's own lists) never sees a copied record.
    for (const own of ['/initiatives', '/initiatives/digest', '/projects']) {
      expect(JSON.stringify((await request(app).get(own).set(auth).expect(200)).body), own).not.toMatch(/plant|Plant row/);
    }
    await request(app).post('/projects/plant/run-round').set(auth).send({}).expect(409);
    await request(app).patch('/initiatives/plant').set(auth).send({ title: 'Edited' }).expect(409);
    await request(app).post('/projects').set(auth).send({}).expect(409);
    await request(app).post('/initiatives').set(auth).send({ kind: 'project' }).expect(409);
    await request(app).post('/initiatives').set(auth).send({ kind: 'task' }).expect(400);
    // A chat with more readers than the owner keeps its place in the owner's list, as on the home itself.
    sessionManager.memoryAudienceKind = () => 'place';
    const realNow = Date.now;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 11_000); // past the page's own cache
    try { expect((await read()).projects.map((p: any) => p.key)).toEqual(['telegram:38']); } finally { clock.mockRestore(); }
    await request(app).get('/work/projects').expect(401);
  }, 60_000);

  it('is alive for the owner and honest about each source', async () => {
    const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'projects-e2e-'));
    dirs.push(dir);
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const config = {
      workBoard: { enabled: true }, dashboardPin: '424242', projectName: 'projects-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any;
    sessionManager.on = () => undefined;
    const initiativeTracker = new InitiativeTracker(stateDir);
    const topicProject = (id: string, title: string, telegramTopicId: string, links: Array<{ type: 'topic'; label: string; ref: string }> = []) =>
      initiativeTracker.create({ id, title, description: '', phases: [{ id: 'a', name: 'A' }], kind: 'project', telegramTopicId, links });
    await topicProject('garden', 'Garden', '101');
    await topicProject('pots', 'Pots', '102', [{ type: 'topic', label: 'Garden', ref: 'now-part-of:garden' }]);
    await topicProject('beds', 'Raised Beds', '103', [{ type: 'topic', label: 'Garden', ref: 'work-goes-on-in:garden' }]);
    sessionManager.memoryAudienceKind = ({ telegramTopicId }: { telegramTopicId: number }) => telegramTopicId === 103 ? 'place' : 'open';
    const at = Date.now() - 60_000;
    let recentDrainage = true;
    const contextLayers = { store: {
      keys: () => [],
      read: (topic: string, layer: string) => layer === 'h1' && (topic !== '103' || recentDrainage) ? {
        data: { goal: topic === '101' ? 'Counted seedlings.' : 'Checked drainage.', origin: 'tool', basis: 'work-only' }, asOf: { at },
      } : null,
    } } as unknown as import('../../src/monitoring/contextLayers/contextLayersBoot.js').ContextLayers;
    fs.mkdirSync(path.join(stateDir, 'project-metrics'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'project-metrics', 'milestones.json'), JSON.stringify({
      schemaVersion: 1, projects: { 'telegram:101': { origin: 'yours', steps: [{ words: 'Plant lilies' }] } },
    }));
    const base = { goal: 'Plant flowers', lastCheckAt: new Date().toISOString(), parked: false, doneDefinition: [], doneItems: {} };
    const chiefOfStaffLoop = {
      projectsOverview: () => [
        { ...base, conversationKey: 'telegram:101', title: 'Garden', lastVerdict: 'moving' },
        { ...base, conversationKey: 'telegram:102', title: 'Pots', lastVerdict: 'moving', pausedBy: { who: 'owner', at: '2026-11-13T16:52:00Z', quote: 'pause it', messageRef: 'telegram:102:1' },
          doneDefinition: [{ id: 'bloom', text: 'The pots bloom', kind: 'judgment', certify: 'owner-confirms' }], doneItems: { bloom: 'unknown' } },
        { ...base, conversationKey: 'telegram:103', title: 'Raised Beds', lastVerdict: 'unknown', lastEvidenceChangeAt: '2001-01-01T00:00:00Z' },
      ],
      closedProjectTimes: () => new Map(), verifiedClosings: () => [],
      checksHere: () => false, requestGapMs: () => 0, restartedOn: () => ({}),
    } as unknown as ChiefOfStaffLoop;
    const board = emptyBoard();
    const conversationKey = 'telegram:101', episodeKey = 'garden', atMs = Date.now() - 1000;
    const entry = (recordType: string, body: object) => ({ origin: 'garden', data: { recordType, conversationKey,
      writerRole: 'server', hlc: { physical: atMs, logical: 1, node: 'garden' }, body: { conversationKey, episodeKey, ...body } } });
    const projectMomentumUnion = () => ({ complete: true, entries: [
      entry('stop-record', { lastTurnEndMs: atMs - 1000, closedAtMs: null }),
      entry('wake-intent', { id: 'resume', attempt: 1, state: 'declined', reason: 'next-action-not-allowed', refusedAt: atMs }),
    ] });
    const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker, chiefOfStaffLoop, projectMomentumUnion, contextLayers, workBoard: () => board });
    servers.push(server);
    const app = server.getApp();

    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: '424242' }).expect(200);
    const signed = { Authorization: 'Bearer ' + unlocked.body.token, 'X-Instar-Operator-Session': unlocked.body.operatorSessionToken };
    const result = await request(app).get('/work/projects').set('X-Instar-Inbox', '1').set(signed).expect(200);
    expect(result.body.settlements).toEqual([]);
    expect(result.body.projects[0].nextStep).toEqual({ text: 'Plant lilies, no day yet' });
    await request(app).post('/work/projects/settle').set('Authorization', 'Bearer e2e-token').send({}).expect(403);
    await request(app).post('/work/projects/settle').set(signed)
      .send({ ref: 'settled:' + '0'.repeat(64), changedMs: 0, throughMs: null }).expect(409);
    expect((await request(app).get('/work/projects')).status).toBe(401);
    const r = await request(app).get('/work/projects').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'projects-e2e');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ schemaVersion: 1, viewer: { role: 'owner' } });
    expect(Array.isArray(r.body.projects)).toBe(true);
    expect(r.body.sources.map((s: { id: string }) => s.id)).toEqual(['chiefOfStaff', 'workBoard']);
    for (const s of r.body.sources) expect(['ok', 'off', 'failed']).toContain(s.state);
    expect(r.body.complete).toBe(r.body.couldNotCheck.length === 0);
    for (const s of r.body.sources.filter((x: { state: string }) => x.state === 'failed')) expect(r.body.couldNotCheck).toContain(s.label);
    expect(r.body.projects).toMatchObject([{ key: 'telegram:101', earlier: [{ key: 'telegram:102', title: 'Pots' }] },
      { key: 'telegram:103', state: 'quiet', workElsewhere: { project: 'Garden' } }]);
    expect(r.body.projects[1]).not.toHaveProperty('lastWork');
    expect(r.body.projects[0]).toMatchObject({ state: 'moving', stopCause: 'The automatic restart was deferred.' });
    expect(r.body.projects[1].stopCause).toBe('I couldn’t check the reason.');
    // Without recent work the row stays quiet even when the topic becomes visible.
    recentDrainage = false;
    sessionManager.memoryAudienceKind = () => 'open';
    const realNow = Date.now;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 11_000);
    try {
      const fresh = await request(app).get('/work/projects').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'projects-e2e').expect(200);
      const beds = fresh.body.projects.find((p: { key: string }) => p.key === 'telegram:103');
      expect(beds).toMatchObject({ state: 'quiet', workElsewhere: { project: 'Garden' } });
      expect(beds).not.toHaveProperty('stopCause');
    } finally { clock.mockRestore(); }
    expect(r.body.projects[0].lastWork).toEqual({ text: 'Counted seedlings.', at: new Date(at).toISOString() });
    // Every project row carries its state words and, for "Not known yet", the tracker's reason (null otherwise).
    for (const p of r.body.projects) { expect(typeof p.stateWords).toBe('string'); expect(p).toHaveProperty('why'); }

    const chats = await request(app).get('/dashboard/console/chats.js');
    const chatModel = await request(app).get('/dashboard/console/chats-model.js');
    expect(chats.status).toBe(200);
    expect(chatModel.status).toBe(200);
    expect(chats.text).toContain('inboxSections(');
    expect(chats.text).toContain('projectChatTree(');
    const strip = await request(app).get('/dashboard/console/needs-strip.js');
    expect(strip.status).toBe(200);
    expect(strip.text).toContain('export function chatRequestLinks(');
    expect(chatModel.text).toContain('export function inboxSections(');

    // The console page that draws it ships with the server.
    const js = await request(app).get('/dashboard/console/projects.js');
    expect(js.status).toBe(200);
    expect(js.text).toContain('projectsSection');
    const model = await request(app).get('/dashboard/console/projects-model.js');
    expect(model.status).toBe(200);
    expect(model.text).toContain('whyLine');
    expect(model.text).toContain('Work goes on in');
    expect(model.text).toContain('Last review');
  }, 60_000);
});
