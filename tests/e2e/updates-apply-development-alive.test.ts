/**
 * E2E test: the pool roll's routes are alive on a server built the way production builds it.
 *
 * Tests the PRODUCTION path:
 *   1. The updater is created the way src/commands/server.ts creates it (ProcessIntegrity.initialize with the
 *      config version, UpdateChecker from the config object, UpdateRestartHandshake, AutoUpdater with the
 *      same options) and handed to AgentServer under the same option names.
 *   2. POST /updates/apply-development and GET /updates/running-version answer 200, not 503 and not 404.
 *   3. The refusals that protect a machine hold through that wiring with the real installer: a wrong
 *      machine, bytes that do not match the digest, and a custody hold. After each the install on disk is
 *      byte for byte what it was.
 *
 * WHY THIS TEST EXISTS:
 * The integration test injects an updater by hand. That proves the route works IF the updater reaches it.
 * A roll installs on every machine of the pool with nobody watching; if server.ts stopped passing the
 * updater, every machine would answer 503 "updater-unavailable" and the roll would be dead in production
 * while the integration test stayed green. The last test builds a server without the updater to show that
 * the alive check can tell the difference.
 *
 * What is NOT mirrored: `autoUpdater.start()` (server.ts:16443) is not called, because it starts the
 * periodic `npm view` check, and the startup `updateChecker.check()` is not made for the same reason. The
 * route needs neither. The download uses the global `fetch`, replaced here with vi.spyOn as in
 * tests/unit/development-artifact-update.test.ts; no address is really reached and no install command runs.
 */

import * as mesh from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { MachineIdentityManager, generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { AutoUpdater, effectiveAutoApply } from '../../src/core/AutoUpdater.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { UpdateRestartHandshake } from '../../src/core/UpdateRestartHandshake.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH_TOKEN = 'test-e2e-pool-roll';
const RUNNING = '1.3.1719-dev.48209000000001.abcdef123456';
const VERSION = '1.3.1719-dev.48209103234001.123456789abc';
const TARBALL_URL = `https://registry.npmjs.org/instar/-/instar-${VERSION}.tgz`;
const BYTES = Buffer.from('signed candidate bytes the lead verified');
const SHA512 = createHash('sha512').update(BYTES).digest('hex');
const CLI = '// the install that must survive every refusal';

describe('Pool roll routes E2E: alive through the production wiring', () => {
  let tmpDir: string;
  let stateDir: string;
  let config: InstarConfig;
  let state: StateManager;
  let updateChecker: UpdateChecker;
  let autoUpdater: AutoUpdater;
  let app: ReturnType<AgentServer['getApp']>;
  let tarballCalls: string[] = [];

  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });
  const installDir = () => path.join(stateDir, 'shadow-install/node_modules/instar');
  const previousDir = () => path.join(stateDir, 'shadow-install.previous');
  const rm = (target: string) => SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'tests/e2e/updates-apply-development-alive.test.ts' });
  function expectInstallUntouched() {
    expect(fs.readFileSync(path.join(installDir(), 'package.json'), 'utf8')).toBe(JSON.stringify({ version: RUNNING }));
    expect(fs.readFileSync(path.join(installDir(), 'dist/cli.js'), 'utf8')).toBe(CLI);
    expect(fs.existsSync(path.join(stateDir, 'state', 'restart-requested.json'))).toBe(false);
  }
  function registry(bytes: Buffer) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
      if (url !== TARBALL_URL) throw new Error(`the pool roll test reached an address it does not script: ${url}`);
      tarballCalls.push(url);
      return new Response(bytes);
    });
  }

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-roll-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'pool-roll-e2e', agentName: 'E2E Test' }));

    config = {
      projectName: 'pool-roll-e2e', projectDir: tmpDir, stateDir, port: 0,
      authToken: AUTH_TOKEN, version: RUNNING,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, protectedSessions: [] },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      // The route-start record creates its file in the background, which can meet the removal of the folder at the end.
      users: [], messaging: [], monitoring: { routeStartRecord: false }, updates: { autoApply: false },
    } as InstarConfig;
    state = new StateManager(stateDir);
    const sessionManager = createMockSessionManager();

    // ━━━ Same as src/commands/server.ts ━━━
    // server.ts:5684-5685
    const startupVersion = config.version ?? '0.0.0';
    ProcessIntegrity.initialize(startupVersion, null);
    // server.ts:16344-16354
    updateChecker = new UpdateChecker({
      stateDir: config.stateDir,
      projectDir: config.projectDir,
      port: config.port,
      hasTelegram: config.messaging.some((m) => m.type === 'telegram'),
      projectName: config.projectName,
      claudeCodePath: config.sessions?.frameworkBinaryPaths?.['claude-code'] ?? config.sessions?.claudePath ?? null,
      host: config.host,
    });
    // server.ts:16374 and 16421-16442
    const restartHandshake = new UpdateRestartHandshake(config.stateDir);
    autoUpdater = new AutoUpdater(
      updateChecker,
      state,
      config.stateDir,
      {
        checkIntervalMinutes: 30,
        autoApply: effectiveAutoApply(config.updates),
        autoRestart: true,
        restartWindow: config.updates?.restartWindow ?? null,
        restartCascadeDampenerWindowMs: config.updates?.restartCascadeDampenerWindowMs,
        restartImmediately: config.updates?.restartImmediately ?? false,
        restartHandshake,
      },
    );
    autoUpdater.setSessionDeps(sessionManager as never);
    // server.ts:38068: `updateChecker, autoUpdater` under exactly these option names.
    app = new AgentServer({ config, sessionManager: sessionManager as never, state, updateChecker, autoUpdater }).getApp();
  });

  beforeEach(() => {
    tarballCalls = [];
    rm(path.join(stateDir, 'shadow-install'));
    rm(previousDir());
    rm(`${previousDir()}.custody.json`);
    fs.mkdirSync(path.join(installDir(), 'dist'), { recursive: true });
    fs.writeFileSync(path.join(installDir(), 'package.json'), JSON.stringify({ version: RUNNING }));
    fs.writeFileSync(path.join(installDir(), 'dist/cli.js'), CLI);
  });

  afterEach(() => { vi.restoreAllMocks(); });

  afterAll(() => {
    autoUpdater.stop();
    ProcessIntegrity.reset();
    rm(tmpDir);
  });

  it('distinguishes an uncertain peer update from a refusal without repeating the order', async () => {
    const version = '1.4.0';
    const send = vi.fn<NonNullable<ConstructorParameters<typeof AgentServer>[0]['meshSignedRead']>>();
    const leader = new AgentServer({
      config, sessionManager: createMockSessionManager() as never, state, updateChecker, autoUpdater,
      meshSelfId: 'lead', meshSignedRead: send,
      coordinator: { enabled: true, identity: { machineId: 'lead' }, holdsLease: () => true,
        managers: { identityManager: new MachineIdentityManager(stateDir) },
        getLeaseEpoch: () => 1, currentLeaseHolder: () => 'lead', isAwake: true,
        getSyncStatus: () => ({ holdsLease: true, leaseHolder: 'lead' }) } as never,
    }).getApp();
    const order = () => request(leader).post('/updates/apply/peer').set(auth()).set('X-Instar-Request', '1')
      .send({ machineId: 'peer', version });
    ProcessIntegrity.initialize(version, null);
    try {
      for (const reply of [
        { status: 504, ok: false, reason: 'gateway-timeout' },
        { status: 403, ok: false },
        { status: 403, ok: false, reason: '  ' },
        { status: 502, ok: false, reason: 'bad-gateway' },
        { status: 524, ok: false, reason: 'timeout' },
        { status: 200, ok: true, result: { ok: false, reason: ' ' } },
      ]) {
        send.mockClear().mockResolvedValueOnce(reply);
        const response = await order();
        expect(send).toHaveBeenCalledOnce();
        expect(response.status).toBe(502);
        expect(response.body).toMatchObject({ ok: false, reason: 'outcome-unknown',
          detail: expect.stringMatching(/check.*version.*before.*again/i) });
      }
      send.mockClear().mockResolvedValueOnce({ status: 403, ok: false, reason: 'claim-unauthorized' });
      const refused = await order();
      expect(send).toHaveBeenCalledOnce();
      expect(refused.status).toBe(403);
      expect(refused.body.reason).toBe('claim-unauthorized');
    } finally {
      ProcessIntegrity.initialize(RUNNING, null);
    }
  });

  it('keeps the installer custody hold on a signed order with self heal off', async () => {
    expect('createExactInstallHandler' in mesh).toBe(true);
    const version = '1.4.0';
    const held = path.join(previousDir(), 'node_modules/instar');
    fs.mkdirSync(path.join(held, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(held, 'package.json'), JSON.stringify({ version: '1.3.1700' }));
    fs.writeFileSync(path.join(held, 'dist/cli.js'), '// preserved');
    fs.writeFileSync(previousDir() + '.custody.json', JSON.stringify({ version: '1.3.1700', owner: 'pool-roll-e2e-console' }));
    const commands = vi.spyOn(updateChecker as unknown as { execAsync(cmd: string, args: string[]): Promise<string> }, 'execAsync')
      .mockRejectedValue(new Error('no install command may run under custody'));
    const key = generateSigningKeyPair();
    const audit = vi.fn();
    const signed = new mesh.MeshRpcDispatcher({
      verify: { selfMachineId: 'peer', verify: (c, s) => verify(c, s, key.publicKey), isRegisteredPeer: id => id === 'lead',
        seenNonce: () => false, now: Date.now },
      rbac: { routerHolder: () => 'lead', ownerOf: () => null, placementTargetOf: () => null },
      recordNonce: vi.fn(),
      handlers: { 'install-exact': mesh.createExactInstallHandler({
        holder: () => 'lead', advertised: () => version, installed: () => '1.3.1700',
        blocked: () => null, apply: v => autoUpdater.applyExactVersion(v, { reason: 'mesh-install-exact' }), audit,
      }) },
    });
    const receiver = new AgentServer({ config, sessionManager: createMockSessionManager() as never, state,
      updateChecker, autoUpdater, meshRpcDispatcher: signed }).getApp();
    const client = new MeshRpcClient({ selfMachineId: 'lead', sign: c => sign(c, key.privateKey), nonce: () => 'first-order' });
    const envelope = client.buildEnvelope({ machineId: 'peer', url: 'http://peer.invalid' }, { type: 'install-exact', version }, 0);
    const response = await request(receiver).post('/mesh/rpc').send(envelope);
    expect(response.status).toBe(200);
    expect(response.body.result).toMatchObject({ ok: false, reason: 'custody-hold' });
    expect(audit).toHaveBeenCalledOnce();
    expect(commands).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  describe('Phase 1: the routes are alive', () => {
    it('GET /updates/running-version returns 200 with the version this process booted', async () => {
      const res = await request(app).get('/updates/running-version').set(auth());
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ version: RUNNING });
    });

    it('POST /updates/apply-development returns 200, not 503: the updater reaches the route', async () => {
      const fetched = registry(BYTES);
      // The build this process already runs: the answer comes after the updater check and before any download.
      const res = await request(app).post('/updates/apply-development').set(auth())
        .send({ version: RUNNING, sha512: SHA512 });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true, alreadyRunning: true, newVersion: RUNNING });
      expect(fetched).not.toHaveBeenCalled();
      expectInstallUntouched();
    });

    it('both routes require the bearer token', async () => {
      expect((await request(app).post('/updates/apply-development').send({ version: VERSION, sha512: SHA512 })).status).toBe(401);
      expect((await request(app).get('/updates/running-version')).status).toBe(401);
    });
  });

  describe('Phase 2: the refusals hold through the production wiring', () => {
    it('a machine id that is not this machine is refused and nothing is installed here', async () => {
      const fetched = registry(BYTES);
      const res = await request(app).post('/updates/apply-development').set(auth())
        .send({ version: VERSION, sha512: SHA512, machineId: 'machine-somewhere-else' });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ ok: false, reason: 'unknown-or-refused-machine' });
      expect(fetched).not.toHaveBeenCalled();
      expectInstallUntouched();
    });

    it('bytes that do not match the digest are refused by the real installer and the install is unchanged', async () => {
      registry(Buffer.from('bytes somebody swapped on the way'));
      const commands = vi.spyOn(updateChecker as unknown as { execAsync(cmd: string, args: string[]): Promise<string> }, 'execAsync')
        .mockRejectedValue(new Error('no install command may run for refused bytes'));
      const res = await request(app).post('/updates/apply-development').set(auth())
        .send({ version: VERSION, sha512: SHA512 });
      expect(res.status).toBe(500);
      expect(res.body).toMatchObject({ ok: false, reason: 'install-failed' });
      expect(res.body.detail).toContain('checksum mismatch');
      expect(tarballCalls).toEqual([TARBALL_URL]);
      expect(commands).not.toHaveBeenCalled();
      expectInstallUntouched();
    });

    it('a custody hold answers 409 and neither install is moved', async () => {
      const held = path.join(previousDir(), 'node_modules/instar');
      fs.mkdirSync(path.join(held, 'dist'), { recursive: true });
      fs.writeFileSync(path.join(held, 'package.json'), JSON.stringify({ version: '1.3.1700' }));
      fs.writeFileSync(path.join(held, 'dist/cli.js'), '// held by the console');
      fs.writeFileSync(`${previousDir()}.custody.json`, JSON.stringify({ version: '1.3.1700', owner: 'pool-roll-e2e-console' }));
      registry(BYTES);
      const commands = vi.spyOn(updateChecker as unknown as { execAsync(cmd: string, args: string[]): Promise<string> }, 'execAsync')
        .mockRejectedValue(new Error('no install command may run under custody'));
      const res = await request(app).post('/updates/apply-development').set(auth())
        .send({ version: VERSION, sha512: SHA512 });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ ok: false, reason: 'custody-hold' });
      expect(commands).not.toHaveBeenCalled();
      expectInstallUntouched();
      expect(fs.readFileSync(path.join(held, 'dist/cli.js'), 'utf8')).toBe('// held by the console');
      expect(fs.existsSync(`${previousDir()}.custody.json`)).toBe(true);
    });
  });

  describe('Phase 3: the alive check can tell a dead route from a live one', () => {
    it('a server that was not handed the updater answers 503, which Phase 1 would catch', async () => {
      const dead = new AgentServer({ config, sessionManager: createMockSessionManager() as never, state, updateChecker }).getApp();
      const res = await request(dead).post('/updates/apply-development').set(auth())
        .send({ version: RUNNING, sha512: SHA512 });
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ ok: false, reason: 'updater-unavailable' });
    });
  });
});
