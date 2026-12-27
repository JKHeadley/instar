/**
 * E2E lifecycle: machine self-maintenance, watch-only (Tier 3).
 *
 * Mirrors the production init in commands/server.ts: the REAL OS readers feed a REAL
 * DrainRehearsal over a REAL host store, and a REAL AgentServer answers
 * GET /machine-maintenance with 200. The feature is alive after production-shaped
 * init: not a 503, and carrying real readings of this machine. Also runs the migrator
 * on an existing home and checks the fresh template, so both kinds of agent know.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DrainRehearsal, setActiveDrainRehearsal } from '../../src/monitoring/machineMaintenance/DrainRehearsal.js';
import { HostMaintenanceStore } from '../../src/monitoring/machineMaintenance/HostMaintenanceStore.js';
import { normalizeSettings } from '../../src/monitoring/machineMaintenance/planner.js';
import { makeReadOnlyRunner, parseHidIdleMs, readMachineSignals } from '../../src/monitoring/machineMaintenance/readings.js';
import { MACHINE_BROWSER_CARE_CLAUDEMD_SECTION, MACHINE_MAINTENANCE_CLAUDEMD_SECTION, MACHINE_MAINTENANCE_POOL_CLAUDEMD_SECTION, PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { BrowserCareSweep, DOWNLOAD_FRESH_MS, normalizeBrowserCare, parseChromeProcesses, setActiveBrowserCare } from '../../src/monitoring/machineMaintenance/BrowserCare.js';
import { makeDownloadCheck } from '../../src/core/BrowserCareProbes.js';
import { MachineLockStateReader, setActiveMachineLockStateReader } from '../../src/core/MachineLockStateReader.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { buildMachineCarePage } from '../../dashboard/console/machine-care-model.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { serverHealthFromResponse } from '../../src/monitoring/machineMaintenance/PostRestartProof.js';
import { isPeerBooting } from '../../src/server/BootReadiness.js';
import { isMachineMaintenanceEnabled, machineCarePlan, registerMachineCare } from '../../src/monitoring/machineMaintenance/fleetScope.js';

const AUTH = 'e2e-token';
const auth = { Authorization: `Bearer ${AUTH}` };

describe('machine maintenance lifecycle', () => {
  let dir: string;
  let rehearsal: DrainRehearsal;
  let server: AgentServer;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-e2e-'));
    rehearsal = new DrainRehearsal({
      agentName: 'e2e', version: '1', stateDir: dir, logPath: path.join(dir, 'logs', 'machine-drain.jsonl'),
      store: new HostMaintenanceStore({ dir: path.join(dir, 'host') }),
      enabled: () => true,
      settings: () => normalizeSettings(undefined),
      readSignals: () => readMachineSignals(),
      census: async () => ({ sessions: [], autonomousRuns: [], localVerifyRunning: [], localVerifyQueued: [], testRuns: [], scriptRuns: [] }),
      resumeQueue: () => null, coResidentAgents: () => [], holdsLease: () => null, ownUser: os.userInfo().username,
    });
    setActiveDrainRehearsal(rehearsal);
    server = new AgentServer({ config: { authToken: AUTH, stateDir: dir, port: 0 } as any, stateDir: dir } as any);
  });

  afterEach(() => {
    rehearsal.stop();
    setActiveDrainRehearsal(null);
    setActiveBrowserCare(null);
    setActiveMachineLockStateReader(null);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/machine-maintenance-lifecycle.test.ts' });
  });

  it('reports each missing reader even when only the lock reading is unavailable', async () => {
    const unavailable = {
      enabled: false,
      error: 'This maintenance reading is unavailable. Maintenance may be off (machineMaintenance.enabled is false), this may be a throwaway agent, or startup may be incomplete.',
    };
    const api = request(server.getApp());
    setActiveMachineLockStateReader(null);
    await api.get('/machine-maintenance').set(auth).expect(200);
    await api.get('/machine-maintenance/lock-state').set(auth).expect(503, unavailable);

    setActiveDrainRehearsal(null);
    await api.get('/machine-maintenance').set(auth).expect(503, unavailable);
  });

  it('answers 200 with real readings of this machine, and cannot act', async () => {
    await rehearsal.tick();
    const res = await request(server.getApp()).get('/machine-maintenance').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ enabled: true, mode: 'watch-only', canRestart: false, canStopWork: false, lastError: null });
    expect(res.body.lastBootAt).toBeLessThanOrEqual(Date.now());
    expect(res.body.uptimeDays).toBeGreaterThanOrEqual(0);
    expect(res.body.safetyHolds.map((h: { id: string }) => h.id)).toEqual(['S1', 'S2', 'S3', 'S4']);
    expect(res.body.delays.map((d: { id: string }) => d.id)).toEqual(['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7']);
    expect(res.body.nextWindow.restartAt).toBeGreaterThan(res.body.nextWindow.start);
  });

  it('is alive on a fleet agent (fleet rung): the production plan builds the watch-only parts only, and the routes show it', async () => {
    const plans = {
      fleet: machineCarePlan({ enabledRaw: undefined, developmentAgent: undefined, throwaway: false }),
      development: machineCarePlan({ enabledRaw: undefined, developmentAgent: true, throwaway: false }),
      off: machineCarePlan({ enabledRaw: false, developmentAgent: true, throwaway: false }),
      throwaway: machineCarePlan({ enabledRaw: undefined, developmentAgent: true, throwaway: true }),
    };
    expect(plans).toEqual({
      fleet: { watch: true, wedge: false, ownerParts: false },
      development: { watch: true, wedge: true, ownerParts: true },
      off: { watch: false, wedge: false, ownerParts: false },
      throwaway: { watch: false, wedge: false, ownerParts: false },
    });
    // Register what the fleet plan says through the production registration function, with the real rehearsal.
    const fleetConfig: { machineMaintenance?: { enabled?: boolean } } = {};
    const built: string[] = [];
    const parts = registerMachineCare(plans.fleet, {
      rehearsal: () => { built.push('rehearsal'); return new DrainRehearsal({ ...(rehearsal as unknown as { deps: ConstructorParameters<typeof DrainRehearsal>[0] }).deps, enabled: () => isMachineMaintenanceEnabled(fleetConfig.machineMaintenance?.enabled) }); },
      wedge: () => { built.push('wedge'); return { start: () => undefined }; },
      browserCare: null,
    }, { rehearsal: setActiveDrainRehearsal, wedge: () => { built.push('wedge registered'); }, browserCare: () => undefined });
    expect(built).toEqual(['rehearsal']);
    expect(parts.ownerParts).toBe(false);
    const fleet = parts.rehearsal!;
    await fleet.tick();
    const fleetServer = new AgentServer({ config: { authToken: AUTH, stateDir: dir, port: 0 } as any, stateDir: dir } as any);
    const res = await request(fleetServer.getApp()).get('/machine-maintenance').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ enabled: true, mode: 'watch-only', canRestart: false, canStopWork: false, wedge: null });
    // The parts the fleet plan leaves out answer as not built.
    expect((await request(fleetServer.getApp()).post('/machine-maintenance/enrol/offer').set(auth)).status).toBe(503);
    expect((await request(fleetServer.getApp()).post('/machine-maintenance/restart-now/offer').set(auth)).status).toBe(503);
    // The rollback switch is read live: GET reports it off on the next read.
    fleetConfig.machineMaintenance = { enabled: false };
    expect((await request(fleetServer.getApp()).get('/machine-maintenance').set(auth)).body.enabled).toBe(false);
    fleet.stop();
  });

  it('routes enrolment offers to the owner even without a lifeline topic', () => {
    const src = fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf-8');
    const enrolment = src.slice(src.indexOf('const controller = new ec.EnrolmentController('), src.indexOf('ec.setActiveEnrolmentController(controller)'));
    expect(enrolment).toContain('const topic = _cosTopicId() ?? tg.getLifelineTopicId();');
    expect(enrolment).toContain('tg.sendOfferList(topic, text, buttons)');
  });

  it('operator controls are alive on the production wiring: routes answer (PIN-gated), a skip shows in the status', async () => {
    const store = new HostMaintenanceStore({ dir: path.join(dir, 'host') });
    const wired = new DrainRehearsal({ ...(rehearsal as unknown as { deps: ConstructorParameters<typeof DrainRehearsal>[0] }).deps, store, controls: () => store.readControls() });
    setActiveDrainRehearsal(wired);
    for (const route of ['/machine-maintenance/skip', '/machine-maintenance/unskip', '/machine-maintenance/window', '/machine-maintenance/remove']) {
      const res = await request(server.getApp()).post(route).set(auth);
      expect(res.status, route).toBe(401);
      expect(res.body.error).toMatch(/sign-in required/);
    }
    expect(wired.skip('dashboard')).toMatchObject({ ok: true });
    const res = await request(server.getApp()).get('/machine-maintenance').set(auth);
    expect(res.body.controls).toMatchObject({ skipped: true });
    // server.ts hands the rehearsal the same host store's controls.
    const src = fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf-8');
    expect(src).toContain('controls: () => mmControlStore.readControls(),');
    expect(src).toContain('store: mmControlStore,');
    // Off (CMT-1203): a countdown already running is refused inside the lock once the record is gone.
    expect(src).toContain("if (!fs.existsSync(path.join(os.homedir(), '.instar', 'host-maintenance', 'enrolment.json'))) return 'machine not signed up';");
  });

  it('the Machine care page reads the real status through its model: one honest sentence, Skip and window for this machine, and a skip shows as Undo', async () => {
    const store = new HostMaintenanceStore({ dir: path.join(dir, 'host') });
    const wired = new DrainRehearsal({ ...(rehearsal as unknown as { deps: ConstructorParameters<typeof DrainRehearsal>[0] }).deps, store, controls: () => store.readControls() });
    setActiveDrainRehearsal(wired);
    await wired.tick();
    const read = async () => { const r = await request(server.getApp()).get('/machine-maintenance').set(auth); return { ok: r.status === 200, data: r.body }; };
    const first = buildMachineCarePage(await read());
    expect(first.ok).toBe(true);
    const row = first.ok ? first.rows[0] : null;
    expect(row).toMatchObject({ self: true, skipped: false, controls: { skip: true, unskip: false, window: true } });
    // No enrolment reader on this wiring: "can't tell", never a guessed "not signed up".
    expect(row!.sentence).toMatch(/^I can’t tell whether this machine is signed up\./);
    expect(row!.sentence).not.toContain('null');
    wired.skip('dashboard');
    const after = buildMachineCarePage(await read());
    expect(after.ok && after.rows[0]).toMatchObject({ skipped: true, controls: { skip: false, unskip: true } });
    expect(after.ok && after.rows[0].sentence).toMatch(/Skipped until /);
  });

  it('the restart proof\'s server row reads the real /health: 200 and finished starting passes; server.ts uses that judge', async () => {
    // A server with a full config, as server.ts builds it (the minimal one above has no /health body).
    const stateDir = path.join(dir, 'full', '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    const sm = createMockSessionManager() as any; sm.on = () => undefined;
    const full = new AgentServer({ config: { projectName: 'proof-e2e', projectDir: path.dirname(stateDir), stateDir, host: '127.0.0.1', port: 0, authToken: AUTH,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {} } as any, sessionManager: sm, state: new StateManager(stateDir) } as any);
    const res = await request(full.getApp()).get('/health');
    await full.stop();
    expect(res.status).toBe(200);
    expect(res.body.bootReadiness?.state).toBe('ready');
    expect(serverHealthFromResponse({ status: res.status, headers: { get: (n: string) => res.headers[n.toLowerCase()] ?? null }, body: res.body }, isPeerBooting))
      .toEqual({ state: 'pass', reason: 'health-200-ready' });
    const src = fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf-8');
    expect(src).toContain("serverHealth: async () => serverHealthFromResponse(await getJson('/health', false), isPeerBooting),");
  });

  it('reaches a fresh agent and an updated one through one shared section', () => {
    const section = MACHINE_MAINTENANCE_CLAUDEMD_SECTION(4042);
    expect(section).toContain('/machine-maintenance');
    expect(section).toMatch(/cannot restart a machine and it cannot stop any work/);
    expect(generateClaudeMd('p', 'a', 4042, false)).toContain('/machine-maintenance');
  });

  it('browser care and the lock reading are alive on the production wiring, and act on nothing', async () => {
    // As commands/server.ts wires it, with this temp dir as the agent home: the REAL process-table,
    // tmux and input readers run, so nothing on this machine is owned and nothing can be picked.
    const read = makeReadOnlyRunner();
    let tabChecks = 0;
    const sweep = new BrowserCareSweep({
      agentName: 'e2e', agentHome: dir, operatorChromeDir: path.join(os.homedir(), 'Library', 'Application Support', 'Google', 'Chrome'),
      ledgerDir: path.join(dir, 'state', 'browser-instances'), logPath: path.join(dir, 'logs', 'browser-care.jsonl'),
      settings: () => normalizeBrowserCare(undefined),
      askToQuit: () => { throw new Error('nothing may be asked to quit here'); },
      listChrome: async () => { const out = await read('chromeProcesses'); return out === null ? null : parseChromeProcesses(out); },
      tmuxSessions: async () => { const out = await read('tmuxSessions'); return out === null ? [] : out.split('\n').filter(Boolean); },
      inputIdleMs: async () => { const out = await read('inputIdle'); return out === null ? null : parseHidIdleMs(out); },
      signInRepairOpen: () => false,
      downloadActive: makeDownloadCheck(DOWNLOAD_FRESH_MS),
      checkTabs: async () => { tabChecks++; return 'unreadable'; },
    });
    setActiveBrowserCare(sweep);
    await sweep.sweep();
    // The helper probe is not run here: a missing helper must read as unknown, never locked.
    setActiveMachineLockStateReader(new MachineLockStateReader({ runProbe: async () => null, runPolicy: async () => null }));

    const res = await request(server.getApp()).get('/machine-maintenance').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.browserCare).toMatchObject({ enabled: true, dryRun: true, canClose: false, owned: 0, wouldClose: 0, lastError: null });
    expect(res.body.browserCare.lastSweepAt).not.toBeNull();
    expect(tabChecks).toBe(0);

    const lock = await request(server.getApp()).get('/machine-maintenance/lock-state').set(auth);
    expect(lock.status).toBe(200);
    expect(['unknown', 'not-applicable']).toContain(lock.body.lockState);
    expect(lock.body.lockState).not.toBe('locked');
  });

  it('an existing agent gets the browser care section once, and a fresh one has it', () => {
    const projectDir = path.join(dir, 'proj');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Agent\n' + MACHINE_MAINTENANCE_CLAUDEMD_SECTION(4321));
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4321, hasTelegram: false, projectName: 'mig' });
    type R = { upgraded: string[]; skipped: string[]; errors: string[] };
    const r1: R = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as { migrateClaudeMd(r: R): void }).migrateClaudeMd(r1);
    const r2: R = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as { migrateClaudeMd(r: R): void }).migrateClaudeMd(r2);
    expect(r1.upgraded).toContain('CLAUDE.md: added browser care and lock reading section');
    expect(r2.upgraded).not.toContain('CLAUDE.md: added browser care and lock reading section');
    const md = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8');
    // The browser care section lands once; the pool view section (added by the same migration) names the pool lock read too.
    const count = (t: string) => t.split('/machine-maintenance/lock-state').length - 1;
    expect(count(md)).toBe(count(MACHINE_BROWSER_CARE_CLAUDEMD_SECTION(4321)) + count(MACHINE_MAINTENANCE_POOL_CLAUDEMD_SECTION(4321)));
    expect(generateClaudeMd('p', 'a', 4042, false)).toContain('chrome-close.sh');
  });
});
