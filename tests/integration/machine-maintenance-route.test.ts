/**
 * Integration: GET /machine-maintenance through the real Express route with the real
 * authMiddleware: 401 without a bearer, 503 when dark, and 200 with the watch-only
 * status when wired the way commands/server.ts wires it (the process-wide handle).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTempProject, type TempProject } from '../helpers/setup.js';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DrainRehearsal, setActiveDrainRehearsal } from '../../src/monitoring/machineMaintenance/DrainRehearsal.js';
import { HostMaintenanceStore } from '../../src/monitoring/machineMaintenance/HostMaintenanceStore.js';
import { DEFAULT_MACHINE_MAINTENANCE } from '../../src/monitoring/machineMaintenance/planner.js';
import { BrowserCareSweep, normalizeBrowserCare, setActiveBrowserCare } from '../../src/monitoring/machineMaintenance/BrowserCare.js';
import { MachineLockStateReader, setActiveMachineLockStateReader } from '../../src/core/MachineLockStateReader.js';
import { PostRestartProof, setActivePostRestartProof } from '../../src/monitoring/machineMaintenance/PostRestartProof.js';
import { EnrolmentStatusReader, setActiveEnrolmentStatusReader } from '../../src/monitoring/machineMaintenance/enrolmentReadiness.js';
import { EnrolmentController, setActiveEnrolmentController } from '../../src/monitoring/machineMaintenance/EnrolmentController.js';
import { RestartNowController, setActiveRestartNowController } from '../../src/monitoring/machineMaintenance/RestartNowController.js';
import { isMachineMaintenanceEnabled, machineCarePlan, machineCareControlsWritable } from '../../src/monitoring/machineMaintenance/fleetScope.js';

const routeProjects: TempProject[] = [];
afterEach(() => {
  for (const project of routeProjects.splice(0)) project.cleanup();
});

const AUTH = 'test-bearer-token';

function ctx(): RouteContext {
  const project = createTempProject();
  routeProjects.push(project);
  return {
    config: { projectName: 'test', projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH, sessions: {} as any, scheduler: {} as any } as any,
    sessionManager: { listRunningSessions: () => [] } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null,
    tokenLedger: null, featureMetricsLedger: null, resourceLedger: null,
    startTime: new Date(),
  } as unknown as RouteContext;
}

function app(): express.Express {
  const a = express();
  a.use(express.json());
  a.use(authMiddleware(() => AUTH, 'test'));
  a.use('/', createRoutes(ctx()));
  return a;
}

describe('GET /machine-maintenance (integration)', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-route-')); setActiveDrainRehearsal(null); setActiveBrowserCare(null); setActiveMachineLockStateReader(null); });
  afterEach(() => { setActiveDrainRehearsal(null); setActiveBrowserCare(null); setActiveMachineLockStateReader(null); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/machine-maintenance-route.test.ts' }); });

  it('401 without a bearer token', async () => {
    expect((await request(app()).get('/machine-maintenance')).status).toBe(401);
  });

  it('503 when dark, saying so', async () => {
    const res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(503);
    expect(res.body.enabled).toBe(false);
  });

  it('200 with the watch-only status, and a read runs no reading', async () => {
    let reads = 0;
    setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'echo', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }),
      enabled: () => true,
      settings: () => DEFAULT_MACHINE_MAINTENANCE,
      readSignals: async () => { reads += 1; throw new Error('a route must not read the machine'); },
      census: async () => { reads += 1; throw new Error('a route must not read the machine'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    const res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ enabled: true, mode: 'watch-only', canRestart: false, canStopWork: false, plan: null, lastRehearsal: null });
    expect(res.body.declaredKinds.length).toBeGreaterThan(5);
    expect(res.body.evidence).toMatchObject({ nights: 0, nightsNeeded: 14, met: false });
    expect(reads).toBe(0);
  });

  it('fleet rung: a fleet agent (no setting, no developmentAgent) answers 200 watch-only while enrolment and Restart now answer 503', async () => {
    const fleet: { developmentAgent?: boolean; machineMaintenance?: { enabled?: boolean } } = {};
    const enabled = () => isMachineMaintenanceEnabled(fleet.machineMaintenance?.enabled);
    expect(machineCarePlan({ enabledRaw: fleet.machineMaintenance?.enabled, developmentAgent: fleet.developmentAgent, throwaway: false })).toEqual({ watch: true, wedge: false, ownerParts: false });
    setActiveEnrolmentController(null);
    setActiveRestartNowController(null);
    setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'fleet-agent', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }), enabled, settings: () => DEFAULT_MACHINE_MAINTENANCE,
      readSignals: async () => { throw new Error('no read'); }, census: async () => { throw new Error('no read'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    const res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ enabled: true, mode: 'watch-only', canRestart: false, canStopWork: false, wedge: null });
    expect((await request(app()).post('/machine-maintenance/enrol/offer').set('Authorization', `Bearer ${AUTH}`)).status).toBe(503);
    expect((await request(app()).post('/machine-maintenance/restart-now/offer').set('Authorization', `Bearer ${AUTH}`)).status).toBe(503);
    // The rollback switch: an explicit false reads off.
    fleet.machineMaintenance = { enabled: false };
    expect(enabled()).toBe(false);
  });

  it('carries restartProof: null when not wired, then the proof record once wired (boot recorded, first-seen)', async () => {
    setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'echo', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }), enabled: () => true, settings: () => DEFAULT_MACHINE_MAINTENANCE,
      readSignals: async () => { throw new Error('no read'); }, census: async () => { throw new Error('no read'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    try {
      let res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
      expect(res.body.restartProof).toBeNull();
      const pass = async () => ({ state: 'pass' as const, reason: 'ok' });
      const proof = new PostRestartProof({
        agentName: 'echo', store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }), readBootAt: async () => 1_000_000_000,
        isMaintainer: () => true, enabled: () => true,
        baselinePath: path.join(dir, 'b.json'), proofPath: path.join(dir, 'p.json'), logPath: path.join(dir, 'l.jsonl'),
        readers: {
          serverHealth: pass, lifelineProofAt: () => null, relay: pass, tunnel: pass,
          desktop: async () => ({ ready: true, screenPermission: true }), signedOutLogins: async () => 0, coResidentAgents: async () => [],
        },
      });
      await proof.tick();
      setActivePostRestartProof(proof);
      res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(200);
      expect(res.body.restartProof).toMatchObject({ bootAt: 1_000_000_000, lastProof: { verdict: 'no-baseline', attribution: 'first-seen' }, unattributedLast7Days: 0 });
    } finally {
      setActivePostRestartProof(null);
    }
  });

  it('carries enrolment: null when not wired, then readiness, refusal and offerable from the reader', async () => {
    setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'echo', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }), enabled: () => true, settings: () => DEFAULT_MACHINE_MAINTENANCE,
      readSignals: async () => { throw new Error('no read'); }, census: async () => { throw new Error('no read'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    try {
      let res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
      expect(res.body.enrolment).toBeNull();
      setActiveEnrolmentStatusReader(new EnrolmentStatusReader({
        platform: 'wsl', user: 'me', agents: () => ['echo'], read: async () => null, readRecord: () => null,
        refusalInputs: async () => ({ throwaway: false, testProcess: false, doNotMaintainMarker: true, ownership: undefined, inContainer: false, otherUsers: [] }),
      }));
      res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(200);
      expect(res.body.enrolment).toMatchObject({ enrolled: false, refusal: 'not-owned', offerable: false, readiness: { mode: 'attended', platform: 'wsl' } });
    } finally {
      setActiveEnrolmentStatusReader(null);
    }
  });

  it('POST /machine-maintenance/enrol/offer: 401 without a bearer, 503 dark, and the offer outcome when wired', async () => {
    expect((await request(app()).post('/machine-maintenance/enrol/offer')).status).toBe(401);
    expect((await request(app()).post('/machine-maintenance/enrol/offer').set('Authorization', `Bearer ${AUTH}`)).status).toBe(503);
    const telegram = new TelegramAdapter({ token: '123:test', chatId: '-1001', ownerUserId: 555 }, dir, { suppressLifelineAutoCreate: true });
    const wire = vi.fn(async (_url: string, _options?: RequestInit) =>
      new Response(JSON.stringify({ ok: true, result: { message_id: 21 } })));
    vi.stubGlobal('fetch', wire);
    setActiveEnrolmentController(new EnrolmentController({
      hostDir: path.join(dir, 'host'), agent: 'echo', user: 'me', platform: 'darwin', machineId: () => 'm1', machineLabel: () => 'Mac',
      status: async () => ({ enrolled: false, record: null, refusal: null, offerable: true, readiness: { platform: 'darwin', mode: 'unattended', checks: [], ownerStep: null, readAt: 0 } }),
      ingressArmed: () => true, sendOffer: (text, buttons) => telegram.sendOfferList(42, text, buttons),
      openApps: async () => null, run: async () => ({ code: 1, stdout: '' }),
    }));
    try {
      const a = await request(app()).post('/machine-maintenance/enrol/offer').set('Authorization', `Bearer ${AUTH}`);
      expect(a.body).toEqual({ outcome: 'offered' });
      const b = await request(app()).post('/machine-maintenance/enrol/offer').set('Authorization', `Bearer ${AUTH}`);
      expect(b.body).toEqual({ outcome: 'already-offered' });
      const sends = wire.mock.calls.filter(([url]) => url.endsWith('/sendMessage'));
      expect(sends).toHaveLength(1);
      expect(JSON.parse(String(sends[0]?.[1]?.body))).toMatchObject({
        chat_id: '-1001',
        message_thread_id: 42,
        reply_markup: { inline_keyboard: [
          [{ text: 'Yes, keep it healthy', callback_data: expect.stringMatching(/^mc:enrol:[a-f0-9]{24}$/) }],
          [{ text: 'Not this machine', callback_data: expect.stringMatching(/^mc:dnm:[a-f0-9]{24}$/) }],
        ] },
      });
      expect(fs.existsSync(path.join(dir, 'host', 'enrolment.json'))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      setActiveEnrolmentController(null);
    }
  });

  it('POST /machine-maintenance/restart-now/offer: 401 without a bearer, 503 dark, a card when clear, 409 with the plain reason when held; nothing restarts from the route', async () => {
    expect((await request(app()).post('/machine-maintenance/restart-now/offer')).status).toBe(401);
    expect((await request(app()).post('/machine-maintenance/restart-now/offer').set('Authorization', `Bearer ${AUTH}`)).status).toBe(503);
    const sent: string[] = [];
    let dispatched = 0;
    let s1 = false;
    const store = new HostMaintenanceStore({ dir: path.join(dir, 'host') });
    setActiveRestartNowController(new RestartNowController({
      hostDir: path.join(dir, 'host'), agent: 'echo', machineLabel: () => 'Mac Studio', store,
      dispatch: async () => { dispatched += 1; return { dispatched: false, reason: 'test-process' }; },
      enrolled: async () => true, enabled: () => true, ingressArmed: () => true,
      readHolds: async () => [{ id: 'S1', active: s1, label: 'OS update installing', evidence: s1 ? 'softwareupdated' : null, provenLive: false }],
      readBootAt: async () => Date.now() - 3 * 24 * 3_600_000,
      sendOwner: async (text) => { sent.push(text); return 1; }, noticeSessions: async () => 0,
      setTimer: () => () => {},
    }));
    try {
      const a = await request(app()).post('/machine-maintenance/restart-now/offer').set('Authorization', `Bearer ${AUTH}`);
      expect(a.status).toBe(200);
      expect(a.body).toMatchObject({ result: 'offered', named: [], recentBoot: false });
      expect(sent[0]).toMatch(/Restart Mac Studio now\?/);
      s1 = true;
      const b = await request(app()).post('/machine-maintenance/restart-now/offer').set('Authorization', `Bearer ${AUTH}`);
      expect(b.status).toBe(409);
      expect(b.body.reason).toMatch(/OS update installing/);
      const status = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
      expect(status.status).toBe(503);
      expect(dispatched).toBe(0);
      expect(store.readLedger()).toEqual([]);
    } finally {
      setActiveRestartNowController(null);
    }
  });

  it('carries browserCare beside the drain status: watch-only, with the sweep\'s verdicts', async () => {
    setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'echo', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }), enabled: () => true, settings: () => DEFAULT_MACHINE_MAINTENANCE,
      readSignals: async () => { throw new Error('no'); }, census: async () => { throw new Error('no'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    const profile = path.join(dir, '.instar', 'state', 'playwright-profiles', 'acct');
    const sweep = new BrowserCareSweep({
      agentName: 'echo', agentHome: dir, operatorChromeDir: path.join(dir, 'Library', 'Chrome'),
      ledgerDir: path.join(dir, '.instar', 'state', 'browser-instances'), logPath: path.join(dir, 'logs', 'browser-care.jsonl'),
      settings: () => normalizeBrowserCare({}), listChrome: async () => [{ pid: 9, startTime: 's', userDataDir: profile }],
      tmuxSessions: async () => [], inputIdleMs: async () => 3_600_000, signInRepairOpen: () => false,
      downloadActive: async () => false, checkTabs: async () => ['no'], askToQuit: () => true,
    });
    await sweep.sweep();
    setActiveBrowserCare(sweep);
    const res = await request(app()).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    expect(res.body.browserCare).toMatchObject({ dryRun: true, canClose: false, owned: 1, adopted: 1 });
    expect(res.body.browserCare.instances[0]).toMatchObject({ profile: '.instar/state/playwright-profiles/acct', verdict: 'keep', reason: 'in-use' });
  });

  it('GET /machine-maintenance/lock-state: 401, 503 dark, and the honest verdict with its inputs', async () => {
    expect((await request(app()).get('/machine-maintenance/lock-state')).status).toBe(401);
    expect((await request(app()).get('/machine-maintenance/lock-state').set('Authorization', `Bearer ${AUTH}`)).status).toBe(503);
    const now = Date.now();
    setActiveMachineLockStateReader(new MachineLockStateReader({
      platform: 'darwin',
      runProbe: async () => JSON.stringify({ screenPermission: true, inputPermission: true, displayCount: 1, sessionActive: false, consoleSessionPresent: true, onConsole: true, loginDone: true, screenLocked: true,
        lockInputs: { shieldWindow: false, screensaver: true, displayAsleep: false, sampledAtMs: now } }),
      runPolicy: async () => 'screenLock is off',
    }));
    const res = await request(app()).get('/machine-maintenance/lock-state').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    // The 2026-11-01 case: the flag says locked, but no password is required and a keypress wakes it.
    expect(res.body).toMatchObject({ lockState: 'screensaver-or-display-sleep', screenLocked: true, row: 3 });
    expect(res.body.inputs).toMatchObject({ flagLocked: true, passwordRequired: 'off', screensaverRunning: true, lockShieldSeen: false });
  });
});

describe('POST /machine-maintenance/skip, /unskip, /window (integration, Part F)', () => {
  let dir: string;
  const SESSION = 'operator-session-ok';
  const appWith = (verify: boolean): express.Express => {
    const a = express();
    a.use(express.json());
    a.use(authMiddleware(() => AUTH, 'test'));
    a.use('/', createRoutes({ ...ctx(), verifyDashboardOperatorSession: verify ? (s?: string) => s === SESSION : undefined } as unknown as RouteContext));
    return a;
  };
  const wire = () => {
    const store = new HostMaintenanceStore({ dir: path.join(dir, 'host') });
    setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'echo', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store, controls: () => store.readControls(), enabled: () => true, settings: () => DEFAULT_MACHINE_MAINTENANCE,
      readSignals: async () => { throw new Error('no read'); }, census: async () => { throw new Error('no read'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    return store;
  };
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-controls-route-')); setActiveDrainRehearsal(null); });
  afterEach(() => { setActiveDrainRehearsal(null); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/machine-maintenance-route.test.ts' }); });

  const remote = (send: RouteContext['meshSignedRead']) => {
    const a = express();
    const url = 'http://127.0.0.1:42601';
    const deps = { ...ctx(), meshSelfId: 'here', meshSignedRead: send,
      verifyDashboardOperatorSession: (s?: string) => s === SESSION,
      listPoolMachines: () => [{ machineId: 'other', lastKnownUrl: url }],
      resolvePeerUrls: () => [{ machineId: 'other', url }] };
    a.use(express.json(), authMiddleware(() => AUTH, 'test'), createRoutes(deps as unknown as RouteContext));
    return (body: object, proof = SESSION) => request(a).post('/machine-maintenance/remote-control')
      .set('Authorization', 'Bearer ' + AUTH).set('X-Instar-Operator-Session', proof).send({ machineId: 'other', ...body });
  };

  it('saves skip, undo, window and reset only on the named test host through a signed call', async () => {
    const store = wire();
    const commands: unknown[] = [];
    const post = remote(async (id, cmd, ms) => {
      commands.push([id, cmd, ms]);
      const receiver = await import('../../src/monitoring/machineMaintenance/DrainRehearsal.js');
      return { status: 200, ok: true, result: receiver.applyRemoteCare(cmd, 'here') };
    });
    await post({ action: 'skip' }).expect(200);
    expect(store.readControls()?.skipUntil).toBeGreaterThan(Date.now());
    await post({ action: 'unskip' }).expect(200);
    expect(store.readControls()?.skipUntil).toBeNull();
    const window = { start: '23:00', end: '03:00' };
    await post({ action: 'window', window }).expect(200);
    expect(store.readControls()?.window).toEqual(window);
    await post({ action: 'window', reset: true }).expect(200);
    expect(store.readControls()?.window).toBeNull();
    expect(store.readControls()?.history.at(-1)?.by).toBe('dashboard:here');
    expect(commands).toEqual([{ action: 'skip' }, { action: 'unskip' }, { action: 'window', window }, { action: 'window', window: null }]
      .map(c => ['other', { type: 'machine-care-control', ...c }, 5000]));
  });

  it('refuses unsigned, misdirected or unsupported care changes without a call', async () => {
    let calls = 0;
    const send = async () => { calls++; return { status: 500, ok: false }; };
    const access = remote(send);
    await access({ action: 'skip' }, 'wrong').expect(401);
    await access({ action: 'skip', machineId: 'unknown' }).expect(404);
    // Give validation its own router so the ten-request limit cannot mask a refusal.
    const post = remote(send);
    for (const body of [{ action: 'skip', machineId: 'here' }, { action: 'skip', url: 'http://example.invalid' },
      { action: 'restart' }, { action: 'remove' }, { action: 'enrol' }, { action: 'by-itself' },
      { action: 'window', window: null }, { action: 'window', window: { start: '09:00', end: '09:30' } },
      { action: 'window', window: {}, reset: true }]) await post(body).expect(400);
    expect(calls).toBe(0);
  });

  it('does not repeat a remote care change or claim success without a matching answer', async () => {
    let calls = 0;
    const post = remote(async () => {
      if (++calls === 1) throw new Error('lost answer');
      return { status: 200, ok: true, result: { ok: true, action: 'unskip', controls: { skipUntil: null } } };
    });
    await post({ action: 'skip' }).expect(502);
    await post({ action: 'skip' }).expect(502);
    expect(calls).toBe(2);
  });

  it('refuses without a bearer, and without a recent PIN unlock, and changes nothing', async () => {
    const store = wire();
    expect((await request(appWith(true)).post('/machine-maintenance/skip')).status).toBe(401);
    const noPin = await request(appWith(true)).post('/machine-maintenance/skip').set('Authorization', `Bearer ${AUTH}`);
    expect(noPin.status).toBe(401);
    expect(noPin.body.error).toMatch(/sign-in required/);
    const wrong = await request(appWith(true)).post('/machine-maintenance/skip').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Operator-Session', 'nope');
    expect(wrong.status).toBe(401);
    expect((await request(appWith(false)).post('/machine-maintenance/skip').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Operator-Session', SESSION)).status).toBe(401);
    expect(store.readControls()).toBeNull();
  });

  it('fleet rung: an agent that only watches cannot write the shared controls; a development agent can until the master switch goes off (read live)', async () => {
    const store = new HostMaintenanceStore({ dir: path.join(dir, 'host') });
    const wireWith = (controlsWritable: () => boolean) => setActiveDrainRehearsal(new DrainRehearsal({
      agentName: 'echo', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store, controls: () => store.readControls(), enabled: () => true, settings: () => DEFAULT_MACHINE_MAINTENANCE, controlsWritable,
      readSignals: async () => { throw new Error('no read'); }, census: async () => { throw new Error('no read'); },
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: 'me',
    }));
    const op = (p: string) => request(appWith(true)).post(p).set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Operator-Session', SESSION);
    // Fleet agent: every write refused, nothing stored.
    wireWith(machineCareControlsWritable({ enabled: () => true, developmentAgent: undefined }));
    for (const route of ['/machine-maintenance/skip', '/machine-maintenance/unskip', '/machine-maintenance/window']) {
      const res = await op(route).send({ window: { start: '01:00', end: '04:00' } });
      expect(res.status, route).toBe(409);
      expect(res.body.error, route).toBe('controls-not-here');
    }
    expect(store.readControls()).toBeNull();
    // Development agent: writes, until the master switch is turned off live.
    let on = true;
    wireWith(machineCareControlsWritable({ enabled: () => on, developmentAgent: true }));
    expect((await op('/machine-maintenance/skip')).status).toBe(200);
    on = false;
    const off = await op('/machine-maintenance/unskip');
    expect(off.status).toBe(409);
    expect(off.body.error).toBe('controls-not-here');
    expect(store.readControls()).toMatchObject({ skipUntil: expect.any(Number) });
  });

  it('503 when dark', async () => {
    const res = await request(appWith(true)).post('/machine-maintenance/skip').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Operator-Session', SESSION);
    expect(res.status).toBe(503);
  });

  it('skip, unskip and window through the real route, shown in GET /machine-maintenance', async () => {
    wire();
    const op = (p: string) => request(appWith(true)).post(p).set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Operator-Session', SESSION);
    const skip = await op('/machine-maintenance/skip');
    expect(skip.status).toBe(200);
    expect(skip.body).toMatchObject({ ok: true, controls: { skipUntil: expect.any(Number) } });
    let status = await request(appWith(true)).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
    expect(status.body.controls).toMatchObject({ skipped: true });
    expect((await op('/machine-maintenance/unskip')).body).toMatchObject({ ok: true, controls: { skipUntil: null } });
    const bad = await op('/machine-maintenance/window').send({ window: { start: '01:00', end: '02:00' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('window-invalid');
    const good = await op('/machine-maintenance/window').send({ window: { start: '01:00', end: '04:00' } });
    expect(good.body).toMatchObject({ ok: true, effectiveWindow: { start: '01:00', end: '04:00' } });
    status = await request(appWith(true)).get('/machine-maintenance').set('Authorization', `Bearer ${AUTH}`);
    expect(status.body).toMatchObject({ controls: { skipped: false, window: { start: '01:00', end: '04:00' } }, settings: { window: { start: '01:00', end: '04:00' } } });
    expect((await op('/machine-maintenance/window').send({ reset: true })).body).toMatchObject({ ok: true, effectiveWindow: DEFAULT_MACHINE_MAINTENANCE.window });
  });

  it('POST /machine-maintenance/remove (Off): 401 without the PIN unlock, 503 dark, then the record is set aside and the rule taken out', async () => {
    const off = (session?: string) => { const r = request(appWith(true)).post('/machine-maintenance/remove').set('Authorization', `Bearer ${AUTH}`); return session ? r.set('X-Instar-Operator-Session', session) : r; };
    expect((await request(appWith(true)).post('/machine-maintenance/remove')).status).toBe(401);
    const noPin = await off();
    expect(noPin.status).toBe(401);
    expect(noPin.body.error).toMatch(/sign-in required/);
    expect((await off(SESSION)).status).toBe(503);
    const host = path.join(dir, 'host');
    fs.mkdirSync(host, { recursive: true });
    fs.writeFileSync(path.join(host, 'enrolment.json'), JSON.stringify({ machineId: 'm1', principal: 'telegram:7' }));
    const ran: string[][] = [];
    setActiveEnrolmentController(new EnrolmentController({
      hostDir: host, agent: 'echo', user: 'me', platform: 'darwin', machineId: () => 'm1', machineLabel: () => 'Mac',
      status: async () => { throw new Error('not read by remove'); },
      ingressArmed: () => true, sendOffer: async () => 1, openApps: async () => null,
      run: async (command, args) => { ran.push([command, ...args]); return { code: 0, stdout: '' }; },
    }));
    try {
      expect((await off('nope')).status).toBe(401);
      expect(fs.existsSync(path.join(host, 'enrolment.json'))).toBe(true);
      const res = await off(SESSION);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true, wasEnrolled: true, ruleRemoved: true });
      expect(fs.existsSync(path.join(host, 'enrolment.json'))).toBe(false);
      expect(JSON.parse(fs.readFileSync(path.join(host, 'enrolment.removed.json'), 'utf-8'))).toMatchObject({ by: 'dashboard', record: { principal: 'telegram:7' } });
      expect(ran.map((r) => r.join(' '))).toEqual(['sudo -n true', 'sudo -n rm -f /etc/sudoers.d/instar-reboot', 'sudo -k']);
    } finally {
      setActiveEnrolmentController(null);
    }
  });
});
