/**
 * Project Momentum S10 — the feature-is-alive test (docs/specs/project-momentum-s10-continuation.md, Replay and test
 * cases: "E2E"). Paired with src/server/projectMomentumS10Runtime.ts (its E2E-PAIRING header names this file).
 *
 * On the production path as far as tests/e2e/project-momentum-alive.test.ts reaches it: AgentServer mounts the stopgap
 * routes and the read route from the same options server.ts passes, the S10 handles come from buildS10ServerHandles
 * (server.ts's one call), the S10 runtime and the capture runtime are built with the same deps startProjectMomentumRuntime
 * gives them, the S10 gate is the production composition (S12 && S12b && S10 on a single-machine pool), and the runtime is
 * published through setProjectMomentumS10 (startProjectMomentumForServer's hand-off) for routes.ts to read.
 *
 * Flag on, gate open: one Stop with a marked, delivered prompt (the stopgap's wake, reserved and typed by the intake)
 * produces a durable reservation that is consumed, a `wake-receipt`, and a stall-to-next-step value on the read route.
 * Flag off: startProjectMomentumForServer builds nothing, getProjectMomentumS10() is null, and the stopgap-wake route
 * falls back to the legacy executor (no reservation, no receipt). No network call runs.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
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
import { s10EpisodeKey } from '../../src/core/MomentumWakeReceipt.js';
import { buildCaptureRuntime } from '../../src/server/projectMomentumCaptureRuntime.js';
import { S10_LIMITS } from '../../src/core/MomentumDeliveryReservation.js';
import { buildS10Runtime, type S10Runtime } from '../../src/server/projectMomentumS10Runtime.js';
import { buildS10ServerHandles } from '../../src/server/projectMomentumS10Wiring.js';
import { getProjectMomentumS10, setProjectMomentumS10 } from '../../src/server/projectMomentumS10Handle.js';
import { startProjectMomentumForServer } from '../../src/server/projectMomentumRuntime.js';
import { clampS10Config } from '../../src/core/MomentumContinuation.js';
import { replicatedMode } from '../../src/core/MomentumS10.js';
import { openEpisode } from '../../src/core/MomentumCaptureService.js';
import { stopgapDeliveryId } from '../../src/core/MomentumWakeReceipt.js';
import {
  projectMomentumStoreSchema, momentumRecordKey, projectMomentumEnabled, s12GateOpen, s12bGateOpen, s10GateOpen,
  PROJECT_MOMENTUM_S12_CAPABILITY, PROJECT_MOMENTUM_S12B_CAPABILITY, PROJECT_MOMENTUM_S10_CAPABILITY, type MomentumRecordType,
} from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const TMUX = 'echo-project-momentum';
const SID = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';
const auth = { Authorization: 'Bearer e2e-token' };
const vctx = { countDroppedField: () => {}, countJailReject: () => {} };
const iso = (t: number) => new Date(t).toISOString();
const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
  setProjectMomentumS10(null);
});

function boot(enabled: boolean, workState: 'idle' | 'working' = 'idle') {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'momentum-s10-e2e-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/project-momentum-s10-alive.test.ts' }));
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  const cwd = path.join(dir, 'project');
  const configHome = path.join(dir, 'claude-account');
  const projDir = path.join(configHome, 'projects', path.resolve(cwd).replace(/[^a-zA-Z0-9]/g, '-'));
  fs.mkdirSync(projDir, { recursive: true });
  fs.mkdirSync(cwd, { recursive: true });
  const transcript = path.join(projDir, `${SID}.jsonl`);
  fs.writeFileSync(transcript, '');
  const config = {
    projectName: 'momentum-s10-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
    projectMomentum: { enabled },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;

  // The session layer: one bound Claude session; its keystrokes and typed text are recorded.
  const typed: string[] = []; const keys: string[] = []; const routed: unknown[][] = [];
  const pane = { text: '' };
  const sessions = [{ id: 'inc-1', tmuxSession: TMUX, telegramTopicId: 150870, framework: 'claude-code', startedAt: iso(Date.now() - 3_600_000), claudeSessionId: SID, subscriptionAccountId: 'acct-1', cwd }];
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  sessionManager.listRunningSessions = () => sessions;
  sessionManager.checkSessionWorkState = async () => workState;
  sessionManager.captureOutput = () => pane.text;
  sessionManager.captureCodexComposerFrame = () => null;
  sessionManager.sendKey = (_t: string, k: string) => { keys.push(k); return true; };
  sessionManager.submitMomentumWake = async (_t: string, _topic: number, text: string) => { typed.push(text); return true; };

  // The momentum journal union, every row through the real store validator; one enrolled project.
  const entries: MomentumUnionEntry[] = [];
  let logical = 0;
  const put = (type: string, writerRole: string, conversationKey: string, keyParts: string[], body: Record<string, unknown>) => {
    const raw = { recordType: type, writerRole, conversationKey, recordKey: momentumRecordKey(type as MomentumRecordType, conversationKey, keyParts), op: 'put', hlc: { physical: Date.now(), logical: ++logical, node: 'm1' }, body };
    const v = projectMomentumStoreSchema.validate(raw, vctx);
    if (!v) return { outcome: 'dropped:schema' };
    entries.push({ origin: 'm1', data: { ...raw, ...v } });
    return { outcome: 'emitted' };
  };
  const write = (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => put(r.type, 'server', r.conversationKey, r.keyParts, r.body);
  const union = () => ({ complete: true, entries });
  expect(put('milestone-node', 'project-session', KEY, ['n1'], { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 'Ship S10', result: 'PR merged', check: { type: 'pr-merged', spec: '4200' }, target: '2026-12-30T00:00:00Z', forecast: 'tonight', status: 'active', confidence: 'high', dependsOn: [] }).outcome).toBe('emitted');

  let s10: S10Runtime | null = null;
  let cap: ReturnType<typeof buildCaptureRuntime> | null = null;
  let stopCb: ((p: Record<string, unknown>) => void) | null = null;
  if (enabled) {
    // The S10 gate as startProjectMomentumForServer composes it, on a single-machine pool (this machine advertises all three).
    const self = { [PROJECT_MOMENTUM_S12_CAPABILITY]: true, [PROJECT_MOMENTUM_S12B_CAPABILITY]: true, [PROJECT_MOMENTUM_S10_CAPABILITY]: true };
    const machines = () => [{ machineId: 'm1', stateSyncReceive: self }];
    const g12 = () => s12GateOpen(machines(), { machineId: 'm1', advertises: true });
    const g12b = () => s12bGateOpen(machines(), { machineId: 'm1', advertises: true });
    const g10 = () => s10GateOpen(machines(), { machineId: 'm1', advertises: true });
    // server.ts's one call: the session-layer handles.
    const handles = buildS10ServerHandles({
      sessionManager, subscriptionPool: { get: (id: string) => (id === 'acct-1' ? { configHome } : null) }, projectName: config.projectName, selfMachineId: 'm1', projectDir: cwd,
      sessionRefresh: () => null, inboundQueue: () => null, ownerOf: () => 'm1', leaseHolder: () => null, meshSend: async () => null,
    });
    let qp: ((k: string) => boolean) | null = null;
    // startProjectMomentumRuntime's S10 build (the deps it adds to the handles).
    const rt = buildS10Runtime({
      ...handles, stateDir, machineId: 'm1', enabled: () => projectMomentumEnabled(config),
      gateOpen: () => g12() && g12b() && g10(), holdsLease: () => false, union, write,
      runningSessions: () => sessions, sessionWorkState: async (t) => sessionManager.checkSessionWorkState(t),
      cos: { isOwnerPaused: () => false, isParked: () => false }, config: () => clampS10Config({}),
      queuePending: (k) => (qp ? qp(k) : true),
    });
    s10 = rt;
    cap = buildCaptureRuntime({
      stateDir, enabled: () => projectMomentumEnabled(config), holdsLease: () => false, union, write,
      subscribeStop: (cb) => { stopCb = cb; }, runningSessions: () => sessions, sessionWorkState: async (t) => sessionManager.checkSessionWorkState(t),
      readers: {}, scrub: (t) => ({ text: t }), checkpointRef: () => null, cosClaim: null, isOwnerPaused: () => false, isParked: () => false, intervalMs: 180_000, machineId: 'm1',
      s10: {
        captureDeps: rt.captureDeps, claudeStop: rt.claudeStop, noteRollout: rt.noteRollout,
        wake: { gateOpen: rt.active, mode: (es, k) => (rt.ledger.mode(k) !== 's7' ? rt.ledger.mode(k) : replicatedMode(es, k)) },
        bindQueue: (f) => { qp = f; }, bindTickOne: () => {},
      },
    });
    cleanups.push(() => { cap!.stop(); rt.stop(); });
    setProjectMomentumS10(rt);
  }
  const messageRouter = { send: async (...a: unknown[]) => { routed.push(a); return { phase: 'delivered' }; } };
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir),
    projectMomentumUnion: union, ...(cap ? { projectMomentumApplyWake: cap.applyWakeRequest } : {}),
    chiefOfStaffLoop: { bindingSummary: (k: string) => (k === KEY ? { closed: false } : null), priorityRegister: () => ({ projects: [] }), projectsSummary: () => [], isOwnerPaused: () => false, on: () => undefined } as never,
    messageRouter: messageRouter as never } as never);
  cleanups.push(() => server.stop());
  return {
    app: server.getApp() as express.Express, entries, s10, cap, transcript, typed, keys, routed, pane, stateDir,
    stop: () => { expect(stopCb).not.toBeNull(); stopCb!({ instar_session: TMUX, instar_session_id: 'inc-1', session_id: SID, transcript_path: transcript, last_assistant_message: 'done' }); },
  };
}

const claudeUser = (promptId: string, text: string, at: number) => JSON.stringify({ type: 'user', sessionId: SID, promptId, timestamp: iso(at), message: { role: 'user', content: text } }) + '\n';

describe('Project Momentum S10 — production wiring', () => {
  it('keeps a working delivery out of repair on the project route while the queue is off', async () => {
    const b = boot(true, 'working');
    const rt = b.s10!;
    rt.ledger.setMode(KEY, 's10');
    b.pane.text = '❯ ';
    await rt.cosInject({ conversationKey: KEY, tmux: TMUX, idempotencyKey: 'fixture-work', text: 'Inspect the sample' });
    expect(rt.ledger.held(KEY)?.state).toBe('delivered');
    for (let i = 0; i <= S10_LIMITS.captureUnavailableSpacings; i++) await rt.guardPass();
    const view = await request(b.app).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(view.status).toBe(200);
    expect(view.body.continuation.held).toMatchObject({ state: 'delivered', heldUnresolved: null });
    expect(b.entries.filter(e => e.data.recordType === 'cos-request')).toHaveLength(0);
    expect(b.keys).toEqual([]);
  });

  it('a Stop without a prompt opens the episode for the queued event', async () => {
    const b = boot(true);
    b.stop();
    expect(await b.cap!.capture.drain()).toBe(1);
    const ep = openEpisode(b.entries, KEY)!;
    expect(ep.lastEventId).toBeTruthy();
    expect(ep.episodeKey).toBe(s10EpisodeKey(KEY, ep.lastEventId!));
    expect(b.typed).toHaveLength(0);
  });

  it('flag on, gate open: one Stop with a marked, delivered prompt gives a consumed durable reservation, a wake-receipt and a stall-to-next-step value', async () => {
    const b = boot(true);
    expect(getProjectMomentumS10()).toBe(b.s10);
    expect(b.s10!.active()).toBe(true);
    // Turn 1 ends with runnable work: the binding switches to S10 and an S10 episode opens with its stall.
    fs.appendFileSync(b.transcript, claudeUser('p1', 'start the work', Date.now() - 2_000));
    b.stop();
    expect(await b.cap!.capture.drain()).toBe(1);
    expect(b.s10!.ledger.mode(KEY)).toBe('s10');
    const ep = openEpisode(b.entries, KEY)!;
    expect(ep).not.toBeNull();
    // The stopgap's wake through the production route: reserved by the intake (source stopgap) and typed once.
    const w = await request(b.app).post(`/work/projects/${KEY}/momentum/stopgap-wake`).set(auth).send({ action: 'wake', seq: 1 });
    expect(w.status).toBe(200);
    const id = stopgapDeliveryId(ep.episodeKey, 1);
    expect(w.body).toEqual({ action: 'wake', mode: 's10', deliveryId: id });
    expect(b.typed).toHaveLength(1);
    expect(b.typed[0]).toContain(`[momentum-wake ${id}]`);
    // The key press is refused for an S10 binding (the route answers 409; no key reaches the pane).
    expect((await request(b.app).post(`/work/projects/${KEY}/momentum/stopgap-wake`).set(auth).send({ action: 'enter', seq: 2 })).status).toBe(409);
    expect(b.keys).toHaveLength(0);
    // The marked prompt lands in the transcript; its Stop is the receipt.
    fs.appendFileSync(b.transcript, claudeUser('p2', b.typed[0], Date.now() + 1_000));
    b.stop();
    expect(await b.cap!.capture.drain()).toBe(1);
    const receipts = b.entries.filter((e) => e.data.recordType === 'wake-receipt');
    expect(receipts).toHaveLength(1);
    expect(receipts[0].data.body).toMatchObject({ conversationKey: KEY, turnId: 'p2', scan: 'complete', deliveries: [{ id, source: 'stopgap' }], episodeKeys: [ep.episodeKey] });
    // The reservation is durable on disk, and consumed.
    const resDir = path.join(b.stateDir, 'project-momentum', 'reservations');
    const files = fs.readdirSync(resDir).filter((n) => n.endsWith('.json'));
    expect(files).toHaveLength(1);
    const onDisk = JSON.parse(fs.readFileSync(path.join(resDir, files[0]), 'utf8')) as { current: { deliveryId: string; state: string }; outcomes: Record<string, { outcome: string }> };
    expect(onDisk.current).toMatchObject({ deliveryId: id, state: 'consumed' });
    expect(onDisk.outcomes[id].outcome).toBe('consumed');
    // The stall-to-next-step value, on the S10 handle and on the read route.
    const m = b.s10!.stallsFor(KEY)!;
    expect(m.answered).toHaveLength(1);
    expect(m.answered[0].source).toBe('stopgap');
    expect(m.answered[0].latencyMs).toBeGreaterThanOrEqual(0);
    const view = await request(b.app).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(view.status).toBe(200);
    expect(view.body.continuation).toMatchObject({ mode: 's10', held: null });
    expect(view.body.continuation.stalls.answered).toEqual([expect.objectContaining({ source: 'stopgap', latencyMs: m.answered[0].latencyMs })]);
    // The enrolled list shows the binding's mode.
    expect((await request(b.app).get('/work/projects/momentum/enrolled').set(auth)).body).toEqual({ enabled: true, keys: [KEY], bindings: [{ key: KEY, mode: 's10' }] });
    expect(b.routed).toHaveLength(0); // the S10 wake never took the legacy agent-message path
  });

  it('keeps the project readable and marks a failed wait check as unknown', async () => {
    const b = boot(true);
    const stalls = vi.spyOn(b.s10!, 'stallsFor').mockImplementationOnce(() => { throw new Error('unreadable'); });
    try {
      const view = await request(b.app).get(`/work/projects/${KEY}/momentum`).set(auth);
      expect(stalls).toHaveBeenCalledWith(KEY);
      expect(view.status).toBe(200);
      expect(view.body.continuation).toEqual({ mode: 'unknown', held: null, stalls: null });
    } finally { stalls.mockRestore(); }
  });

  it('flag off: nothing is built, getProjectMomentumS10() is null, and stopgap-wake falls back to the legacy executor', async () => {
    const offConfig = { projectMomentum: { enabled: false }, stateDir: os.tmpdir() } as unknown as InstarConfig;
    const r = await startProjectMomentumForServer(() => ({ journal: {}, registry: null, selfMachineId: 'm1', s10Server: {} as never, deps: { config: offConfig } as never }));
    expect(r).toEqual({ freshAt: null, applyWakeRequest: undefined, ownerFix: null, s12bGateOpen: null });
    expect(getProjectMomentumS10()).toBeNull();
    const b = boot(false);
    expect(getProjectMomentumS10()).toBeNull();
    expect((await request(b.app).get(`/work/projects/${KEY}/momentum`).set(auth)).status).toBe(503);
    expect((await request(b.app).get('/work/projects/momentum/enrolled').set(auth)).body).toEqual({ enabled: false, keys: [] });
    const w = await request(b.app).post(`/work/projects/${KEY}/momentum/stopgap-wake`).set(auth).send({ action: 'wake', seq: 1, subject: 'Project Alignment check', body: 'idle with open work' });
    expect(w.status).toBe(200);
    expect(w.body).toEqual({ action: 'wake', mode: 's7' });
    expect(b.routed).toHaveLength(1);
    expect(b.typed).toHaveLength(0);
    b.pane.text = 'output\n\n› [telegram:150870] idle with open work\n';
    const e = await request(b.app).post(`/work/projects/${KEY}/momentum/stopgap-wake`).set(auth).send({ action: 'enter', seq: 2 });
    expect(e.body).toEqual({ action: 'enter', pressed: true, key: 'Enter', mode: 's7' });
    expect(b.keys).toEqual(['Enter']);
    expect(fs.existsSync(path.join(b.stateDir, 'project-momentum', 'reservations'))).toBe(false);
    expect(b.entries.some((x) => x.data.recordType === 'wake-receipt' || x.data.recordType === 'delivery-reservation')).toBe(false);
    expect((await request(b.app).post(`/work/projects/${KEY}/momentum/stopgap-wake`).send({ action: 'wake', seq: 3 })).status).toBe(401);
  });
});
