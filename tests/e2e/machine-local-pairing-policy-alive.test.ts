/**
 * E2E test: machine-local pairing policy, server enforcement alive on the production path
 * (docs/specs/threadline-machine-local-pairing-policy.md; docs/E2E-TESTING-STANDARD.md).
 *
 * Tests the PRODUCTION initialization path, wired the way src/commands/server.ts wires it:
 *   1. UpdateChecker is built and the policy's version guard is registered with add* only.
 *   2. bootstrapThreadline gets the server's trust guard (assertPairingAllowedForServer).
 *   3. With the relay off, the MCP trust manager is built with the same guard.
 *   4. The 5 s PairingPolicyTick starts, outside the Threadline block, feeding a reporter.
 *   5. AgentServer serves the readback: 200, not 503 or 404 (the "dead on arrival" check).
 * Then: an enrolled fixture refuses (routes 403, trust raise refused, downgrade refused,
 * relayWithheld raised in plain words); a never-enrolled fixture behaves as today.
 *
 * WHY THIS TEST EXISTS:
 * The integration test builds AgentServer by hand. It proves the routes refuse IF the policy is
 * read; it does not prove server.ts registers the guard, starts the tick, or hands the guard to
 * the trust manager. This mirrors that wiring on a throwaway state dir.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { useHermeticHome } from '../setup/hermetic-home.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { HandshakeManager } from '../../src/threadline/HandshakeManager.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';
import { bootstrapThreadline } from '../../src/threadline/ThreadlineBootstrap.js';
import {
  assertPairingAllowedForServer,
  createPairingPolicyDowngradeGuard,
  createPairingPolicyBeforeDowngrade,
  PairingPolicyTick,
  setPairingPolicyServerReporter,
  RELAY_WITHHELD_FEATURE,
} from '../../src/threadline/pairingPolicyServer.js';
import {
  pairingPolicyPaths,
  isMachinePairingPolicyRefusal,
  _resetDefaultPairingPolicyEngineForTests,
  POLICY_MIN_VERSION,
} from '../../src/threadline/MachineLocalPairingPolicy.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

// bootstrapThreadline writes the user-scope ~/.claude.json: never the operator's real one.
useHermeticHome();

const AUTH = 'policy-e2e';

function writeJson(file: string, obj: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj));
}

interface Booted {
  url: string;
  updateChecker: UpdateChecker;
  trust: AgentTrustManager;
  tick: PairingPolicyTick;
  reports: Array<{ feature: string; reason: string; impact: string }>;
  resolved: Array<{ feature: string; reason?: string }>;
  shutdown: () => Promise<void>;
}

describe('machine-local pairing policy (production path, alive)', () => {
  let project: TempProject | null = null;
  let booted: Booted | null = null;

  afterEach(async () => {
    await booted?.shutdown();
    booted = null;
    project?.cleanup();
    project = null;
    setPairingPolicyServerReporter(undefined);
    _resetDefaultPairingPolicyEngineForTests();
  });

  /** What server.ts does, in its order, for the pieces this feature touches. */
  async function boot(enrolled: boolean): Promise<Booted> {
    _resetDefaultPairingPolicyEngineForTests();
    project = createTempProject();
    const config = {
      projectName: 'pp', projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 5000, version: '1.3.2216', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
      threadline: { relayEnabled: false, verifiedPairing: { enabled: true } },
    } as InstarConfig;
    fs.writeFileSync(path.join(project.stateDir, 'config.json'), JSON.stringify(config, null, 2));
    if (enrolled) {
      const p = pairingPolicyPaths(project.stateDir);
      writeJson(p.policy, { schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 'keyless host', setAt: '2026-12-08T00:00:00Z' });
      writeJson(p.marker, { schema: 1, generation: 'd'.repeat(32), enrolledAt: '2026-12-08T00:00:00Z', by: 'Stewardship GO-1' });
    }

    // 1. server.ts: UpdateChecker, then the policy's version guard via add* only.
    const updateChecker = new UpdateChecker({ stateDir: config.stateDir, projectDir: config.projectDir, port: 0, hasTelegram: false, projectName: config.projectName, claudeCodePath: null });
    updateChecker.addDowngradeGuard(createPairingPolicyDowngradeGuard(config.stateDir));
    updateChecker.addBeforeDowngrade(createPairingPolicyBeforeDowngrade(config.stateDir));

    // 2. server.ts: the server's trust guard, handed to bootstrapThreadline.
    const serverPairingPolicyGuard = (action: string): void => assertPairingAllowedForServer(config.stateDir, action);
    const threadline = await bootstrapThreadline({
      pairingPolicyGuard: serverPairingPolicyGuard,
      agentName: config.projectName, ownerName: 'pp-owner', stateDir: config.stateDir, projectDir: config.projectDir, port: 4091,
      relayEnabled: false,
    });

    // 3. server.ts: relay off ⇒ the MCP trust manager is built once, with the same guard.
    const trust = threadline.trustManager ?? new AgentTrustManager({ stateDir: config.stateDir, pairingPolicyGuard: serverPairingPolicyGuard });

    // 4. server.ts: the policy tick, outside the Threadline block.
    const reports: Booted['reports'] = [];
    const resolved: Booted['resolved'] = [];
    const tick = new PairingPolicyTick({
      stateDir: config.stateDir,
      machineId: () => 'm-test',
      agentName: () => config.projectName,
      preferredMachineName: () => 'Studio',
      holdsLease: () => true,
      relayWanted: () => true,
      sink: {
        report: (e) => { reports.push({ feature: e.feature, reason: e.reason, impact: e.impact }); },
        resolveFeature: (feature, reason) => { resolved.push({ feature, reason }); return 1; },
      },
      relayHeld: () => false,
    });
    tick.start();

    // 5. AgentServer, as production builds it.
    const server = new AgentServer({
      config, sessionManager: createMockSessionManager() as never, state: project.state,
      handshakeManager: new HandshakeManager(config.stateDir, config.projectName),
      updateChecker,
    } as never);
    await server.start();
    const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
    return {
      url: `http://127.0.0.1:${port}`, updateChecker, trust, tick, reports, resolved,
      shutdown: async () => { tick.stop(); await server.stop(); await threadline.shutdown(); },
    };
  }

  const call = async (method: string, p: string, body?: unknown) => {
    const r = await fetch(`${booted!.url}${p}`, {
      method, headers: { 'Content-Type': 'application/json', Connection: 'close', Authorization: `Bearer ${AUTH}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> };
  };

  const downgrade = (uc: UpdateChecker, target: string) =>
    (uc as unknown as { prepareDowngrade(t: string, c: string, r: string): { ok: boolean; code?: { code: string; httpStatus: number } } })
      .prepareDowngrade(target, POLICY_MIN_VERSION, 'rollback');

  it('the readback is alive: 200 with the policy shape (not 503, not 404)', async () => {
    booted = await boot(false);
    const r = await call('GET', '/threadline/pairing/policy');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ pairing: 'allow', relay: 'allow', source: 'none', requiredMode: false });
  });

  it('an enrolled host refuses: routes 403, trust raise refused, downgrade refused, relayWithheld raised', async () => {
    booted = await boot(true);

    // The tick's first read latched the enrollment (the server is the only writer).
    const read = await call('GET', '/threadline/pairing/policy');
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ requiredMode: true, pairing: 'refuse', relay: 'never-acquire', source: 'file', pendingTransition: null });
    expect(fs.existsSync(pairingPolicyPaths(project!.stateDir).localDir)).toBe(true);

    const enable = await call('POST', '/threadline/pairing/enable', {});
    expect(enable.status).toBe(403);
    expect(enable.body.error).toBe('machine-pairing-policy-refuses');
    const start = await call('POST', `/threadline/pairing/${'e'.repeat(32)}/start`, {});
    expect(start.status).toBe(403);

    // The trust manager server.ts builds refuses a raise and still allows a revoke.
    let thrown: unknown = null;
    try { booted.trust.setTrustLevelByFingerprint('f'.repeat(32), 'trusted', 'user-granted', 'test'); } catch (err) { thrown = err; }
    expect(isMachinePairingPolicyRefusal(thrown)).toBe(true);
    expect(booted.trust.getProfileByFingerprint('f'.repeat(32))).toBeNull();
    expect(booted.trust.setTrustLevelByFingerprint('f'.repeat(32), 'untrusted', 'user-granted', 'revoke')).toBe(true);

    // The registered version guard refuses a build older than the policy, with the typed code.
    const d = downgrade(booted.updateChecker, '1.3.2000');
    expect(d.ok).toBe(false);
    expect(d.code).toEqual({ code: 'machine-pairing-policy-refuses', httpStatus: 403 });

    // relayWithheld: raised once, in plain words from the config agent and machine names.
    const withheld = booted.reports.filter((r) => r.feature === RELAY_WITHHELD_FEATURE);
    expect(withheld).toHaveLength(1);
    expect(withheld[0].impact).toContain('Other agents cannot reach pp right now.');
    expect(withheld[0].impact).toContain('It reopens by itself when Studio is back in charge.');
    booted.tick.tick();
    expect(booted.reports.filter((r) => r.feature === RELAY_WITHHELD_FEATURE)).toHaveLength(1);
  });

  it('a never-enrolled host behaves as today: no refusal, no policy files written, no degradation', async () => {
    booted = await boot(false);
    const enable = await call('POST', '/threadline/pairing/enable', {});
    expect(enable.body?.error).not.toBe('machine-pairing-policy-refuses');
    expect(booted.trust.setTrustLevelByFingerprint('f'.repeat(32), 'trusted', 'user-granted', 'test')).toBe(true);
    expect(downgrade(booted.updateChecker, '1.3.2000').code).toBeUndefined();
    expect(booted.reports.filter((r) => r.feature.startsWith('Threadline.machinePolicy'))).toEqual([]);
    const p = pairingPolicyPaths(project!.stateDir);
    // .instar/machine/ is shared with machine key material (the secret store's master key lands there
    // at boot), so the check is that no POLICY file exists in it, and that the server-owned folder
    // was never created.
    for (const f of [p.policy, p.marker, p.unenroll]) expect(fs.existsSync(f), f).toBe(false);
    if (fs.existsSync(p.machineDir)) {
      expect(fs.readdirSync(p.machineDir).filter((n) => n.startsWith('threadline-pairing'))).toEqual([]);
    }
    expect(fs.existsSync(p.localDir)).toBe(false);
  });
});
