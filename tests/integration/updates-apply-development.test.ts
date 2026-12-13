/**
 * Integration test: the pool roll's two routes, POST /updates/apply-development and
 * GET /updates/running-version, through the full server stack with a real AutoUpdater and a real
 * UpdateChecker, so every refusal below is the installer's own and not a mock's.
 *
 * A roll installs code on every machine of the pool with nobody watching. What these tests pin:
 *   - a machine is never left half-installed: every refusal leaves the current install byte for byte as it was;
 *   - bytes that do not hash to the digest the lead verified are never installed;
 *   - the bearer token is never sent to a machine the pool does not know or the credential guard refuses.
 *
 * Nothing real is reached. The route downloads with the global `fetch`; it is replaced here the way
 * tests/unit/development-artifact-update.test.ts already does (vi.spyOn(globalThis, 'fetch')), and any
 * address other than the registry tarball throws. supertest talks to the app over node:http, so the stub does
 * not touch the test's own requests. The install pipeline (npm, validation, promotion) is never entered: it is
 * either refused before, or replaced at `applySelectedUpdate`, the seam the unit tests use.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { RestartHold } from '../../src/core/UpdateGate.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH_TOKEN = 'test-pool-roll-token';
const SELF = 'machine-self';
const OUTSIDE = 'machine-outside';
const OUTSIDE_HOST = 'pool-roll-test.example.com';
// A follower the pool knows at a private address the credential guard admits. Nothing listens there and
// nothing is dialled: the forward goes through the global `fetch`, which every test here replaces.
const FOLLOWER = 'machine-follower';
const FOLLOWER_URL = 'http://10.20.30.40:4042';
const INSTALLED = '1.3.1719-dev.48209000000001.abcdef123456';
const VERSION = '1.3.1719-dev.48209103234001.123456789abc';
const TARBALL_URL = `https://registry.npmjs.org/instar/-/instar-${VERSION}.tgz`;
const BYTES = Buffer.from('signed candidate bytes the lead verified');
const SHA512 = createHash('sha512').update(BYTES).digest('hex');
const CLI = '// the install that must survive every refusal';

describe('POST /updates/apply-development (integration)', () => {
  let project: TempProject;
  let app: ReturnType<AgentServer['getApp']>;
  let checker: UpdateChecker;
  let updater: AutoUpdater;
  let holds: RestartHold[] = [];
  let outsideCalls: string[] = [];

  const installDir = () => path.join(project.stateDir, 'shadow-install/node_modules/instar');
  const previousDir = () => path.join(project.stateDir, 'shadow-install.previous');
  const custodyRecord = () => `${previousDir()}.custody.json`;
  const floorFile = () => path.join(project.stateDir, 'state', 'codex-lifecycle-downgrade-floor.json');
  const restartFlag = () => path.join(project.stateDir, 'state', 'restart-requested.json');
  const rm = (target: string) => SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'tests/integration/updates-apply-development.test.ts' });

  function writeInstall(version: string) {
    fs.mkdirSync(path.join(installDir(), 'dist'), { recursive: true });
    fs.writeFileSync(path.join(installDir(), 'package.json'), JSON.stringify({ version }));
    fs.writeFileSync(path.join(installDir(), 'dist/cli.js'), CLI);
  }
  /** The current install is exactly what it was before the call. */
  function expectInstallUntouched(version = INSTALLED) {
    expect(fs.readFileSync(path.join(installDir(), 'package.json'), 'utf8')).toBe(JSON.stringify({ version }));
    expect(fs.readFileSync(path.join(installDir(), 'dist/cli.js'), 'utf8')).toBe(CLI);
    expect(checker.getShadowInstalledVersion()).toBe(version);
    expect(fs.existsSync(restartFlag())).toBe(false);
  }
  /** Replace the route's download. Every call made through `fetch` is recorded; only the tarball address answers. */
  function registry(answer: () => Response) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
      outsideCalls.push(url);
      if (url === TARBALL_URL) return answer();
      throw new Error(`the pool roll test reached an address it does not script: ${url}`);
    });
  }
  const tarballCalls = () => outsideCalls.filter((url) => url.startsWith('https://registry.npmjs.org/'));
  const pipeline = () => vi.spyOn(checker as unknown as { applySelectedUpdate(): Promise<unknown> }, 'applySelectedUpdate');
  const post = (body: Record<string, unknown>) => request(app).post('/updates/apply-development')
    .set('Authorization', `Bearer ${AUTH_TOKEN}`).send(body);

  beforeAll(() => {
    project = createTempProject();
    checker = new UpdateChecker(project.stateDir);
    updater = new AutoUpdater(checker, project.state, project.stateDir, { preRestartDelaySecs: 0, autoApply: false });
    updater.setSessionDeps({ listRunningSessions: () => [] });
    updater.setRestartHold('pool-roll-test', () => holds);

    const config: InstarConfig = {
      projectName: 'pool-roll-test',
      projectDir: project.dir,
      stateDir: project.stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      sessions: {
        tmuxPath: '/usr/bin/tmux',
        claudePath: '/usr/bin/claude',
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: [],
      },
      scheduler: {
        jobsFile: '',
        enabled: false,
        maxParallelJobs: 1,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      users: [],
      messaging: [],
      monitoring: {
        quotaTracking: false,
        memoryMonitoring: false,
        healthCheckIntervalMs: 30000,
      },
    };

    app = new AgentServer({
      config,
      sessionManager: createMockSessionManager() as any,
      state: project.state,
      updateChecker: checker,
      autoUpdater: updater,
      meshSelfId: SELF,
      // One machine the pool knows, at an address the credential guard refuses (not private, not allowlisted).
      resolvePeerUrls: () => [
        { machineId: OUTSIDE, url: `https://${OUTSIDE_HOST}`, kind: 'last-known-url' as const },
        { machineId: FOLLOWER, url: FOLLOWER_URL, kind: 'lan' as const },
      ],
    }).getApp();
  });

  beforeEach(() => {
    holds = [];
    outsideCalls = [];
    ProcessIntegrity.reset();
    rm(path.join(project.stateDir, 'shadow-install'));
    rm(previousDir());
    rm(custodyRecord());
    rm(floorFile());
    rm(restartFlag());
    writeInstall(INSTALLED);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ProcessIntegrity.reset();
  });

  afterAll(() => {
    updater.stop();
    project.cleanup();
  });

  it('requires the bearer token', async () => {
    const fetched = registry(() => new Response(BYTES));
    const res = await request(app).post('/updates/apply-development').send({ version: VERSION, sha512: SHA512 });
    expect(res.status).toBe(401);
    expect(fetched).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  it('refuses a release version, a malformed digest and an empty body before anything is downloaded', async () => {
    registry(() => new Response(BYTES));
    const apply = vi.spyOn(updater, 'applyExactVersion');
    for (const body of [{ version: '1.3.1720', sha512: SHA512 }, { version: VERSION, sha512: 'abc' }, { version: VERSION }, {}]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ ok: false, reason: 'bad-version-or-digest' });
    }
    expect(tarballCalls()).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  it('a machine the pool does not know is refused, and nothing is installed here in its place', async () => {
    registry(() => new Response(BYTES));
    const apply = vi.spyOn(updater, 'applyExactVersion');
    const res = await post({ version: VERSION, sha512: SHA512, machineId: 'machine-nobody-knows' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, reason: 'unknown-or-refused-machine' });
    expect(tarballCalls()).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  it('a known machine at an address the credential guard refuses gets no call at all, so the token does not leave', async () => {
    registry(() => new Response(BYTES));
    const apply = vi.spyOn(updater, 'applyExactVersion');
    const res = await post({ version: VERSION, sha512: SHA512, machineId: OUTSIDE });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, reason: 'unknown-or-refused-machine' });
    expect(outsideCalls.filter((url) => url.includes(OUTSIDE_HOST))).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
    expectInstallUntouched();

    const version = await request(app).get(`/updates/running-version?machineId=${OUTSIDE}`).set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(version.status).toBe(404);
    expect(outsideCalls.filter((url) => url.includes(OUTSIDE_HOST))).toEqual([]);
  });

  // The roll asks the lead to install on a follower. If that call were ever carried out on the lead itself,
  // the lead would take an unproven build before any follower had served it (harm: the pool's lead down).
  describe('a call that names a follower is passed on and never carried out here', () => {
    type Sent = { url: string; method: string; body: unknown; authorization: string | undefined };
    function follower(answer: () => Response) {
      const sent: Sent[] = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
        outsideCalls.push(url);
        if (!url.startsWith(FOLLOWER_URL)) throw new Error(`the pool roll test reached an address it does not script: ${url}`);
        sent.push({
          url, method: String(init?.method), body: JSON.parse(String(init?.body ?? 'null')),
          authorization: (init?.headers as Record<string, string> | undefined)?.Authorization,
        });
        return answer();
      });
      return sent;
    }

    it('sends the follower the version and digest with no machine id, and hands its answer back unchanged', async () => {
      const answer = { ok: true, previousVersion: INSTALLED, newVersion: VERSION, restartRequested: true, restartDeferred: null };
      const sent = follower(() => new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      const apply = vi.spyOn(updater, 'applyExactVersion');
      const res = await post({ version: VERSION, sha512: SHA512, machineId: FOLLOWER });
      expect(res.status).toBe(200);
      expect(res.body).toEqual(answer);
      // One call, to the follower only. No machine id in it, so the follower installs on itself and cannot pass it on.
      expect(sent).toEqual([{
        url: `${FOLLOWER_URL}/updates/apply-development`, method: 'POST',
        body: { version: VERSION, sha512: SHA512 }, authorization: `Bearer ${AUTH_TOKEN}`,
      }]);
      expect(tarballCalls()).toEqual([]);
      expect(apply).not.toHaveBeenCalled();
      expectInstallUntouched();
    });

    it('a refusal from the follower comes back with its status, and nothing is installed here', async () => {
      const refusal = { ok: false, reason: 'custody-hold', detail: 'the previous install is under custody' };
      const sent = follower(() => new Response(JSON.stringify(refusal), { status: 409, headers: { 'Content-Type': 'application/json' } }));
      const apply = vi.spyOn(updater, 'applyExactVersion');
      const res = await post({ version: VERSION, sha512: SHA512, machineId: FOLLOWER });
      expect(res.status).toBe(409);
      expect(res.body).toEqual(refusal);
      expect(sent).toHaveLength(1);
      expect(apply).not.toHaveBeenCalled();
      expectInstallUntouched();
    });

    it('a follower that cannot be reached is a 502: one attempt, no second address, no install here in its place', async () => {
      const sent = follower(() => { throw new TypeError('fetch failed'); });
      const apply = vi.spyOn(updater, 'applyExactVersion');
      const res = await post({ version: VERSION, sha512: SHA512, machineId: FOLLOWER });
      expect(res.status).toBe(502);
      expect(res.body).toEqual({ ok: false, reason: 'peer-unreachable', detail: 'TypeError' });
      expect(sent.map((call) => call.url)).toEqual([`${FOLLOWER_URL}/updates/apply-development`]);
      expect(tarballCalls()).toEqual([]);
      expect(apply).not.toHaveBeenCalled();
      expectInstallUntouched();
    });
  });

  it('downloaded bytes that do not hash to the given digest are refused and the current install is unchanged', async () => {
    registry(() => new Response(Buffer.from('bytes somebody swapped on the way')));
    const reached = pipeline();
    const res = await post({ version: VERSION, sha512: SHA512, machineId: SELF });
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ ok: false, reason: 'install-failed' });
    expect(res.body.detail).toContain('checksum mismatch');
    expect(tarballCalls()).toEqual([TARBALL_URL]);
    expect(reached).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  it('control for the refusal above: the same call with the true bytes reaches the install pipeline', async () => {
    registry(() => new Response(BYTES));
    const reached = pipeline().mockResolvedValue({ success: false, previousVersion: INSTALLED, newVersion: INSTALLED, message: 'pipeline reached', restartNeeded: false, healthCheck: 'skipped' });
    const res = await post({ version: VERSION, sha512: SHA512, machineId: SELF });
    expect(reached).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ ok: false, reason: 'install-failed', detail: 'pipeline reached' });
    expect(tarballCalls()).toEqual([TARBALL_URL]);
  });

  it('a build the registry does not serve is a failed call, not a partial install', async () => {
    registry(() => new Response('not found', { status: 404 }));
    const apply = vi.spyOn(updater, 'applyExactVersion');
    const res = await post({ version: VERSION, sha512: SHA512 });
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ ok: false, reason: 'install-failed' });
    expect(apply).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  it('answers 409 custody-hold while the previous install is under custody, and moves neither install', async () => {
    const held = path.join(previousDir(), 'node_modules/instar');
    fs.mkdirSync(path.join(held, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(held, 'package.json'), JSON.stringify({ version: '1.3.1700' }));
    fs.writeFileSync(path.join(held, 'dist/cli.js'), '// held by the console');
    fs.writeFileSync(custodyRecord(), JSON.stringify({ version: '1.3.1700', owner: 'pool-roll-test-console' }));
    registry(() => new Response(BYTES));
    // The custody refusal comes before any install command. If it ever did not, this keeps npm from running.
    const commands = vi.spyOn(checker as unknown as { execAsync(cmd: string, args: string[]): Promise<string> }, 'execAsync')
      .mockRejectedValue(new Error('no install command may run under custody'));
    const res = await post({ version: VERSION, sha512: SHA512, machineId: SELF });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ ok: false, reason: 'custody-hold', previousVersion: INSTALLED });
    expect(res.body.detail).toContain('under custody (owner: pool-roll-test-console)');
    expect(commands).not.toHaveBeenCalled();
    expectInstallUntouched();
    expect(fs.readFileSync(path.join(held, 'dist/cli.js'), 'utf8')).toBe('// held by the console');
    expect(fs.existsSync(custodyRecord())).toBe(true);
  });

  it('refuses an older build while the downgrade floor file exists, before the bytes are even checked', async () => {
    const newer = '1.3.1719-dev.48209199999001.abcdef123456';
    writeInstall(newer);
    fs.writeFileSync(floorFile(), JSON.stringify({ schemaVersion: 1, liveEvidence: 1, projectedAt: 1 }));
    registry(() => new Response(BYTES));
    const reached = pipeline();
    const res = await post({ version: VERSION, sha512: SHA512, machineId: SELF });
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ ok: false, reason: 'install-failed', previousVersion: newer });
    expect(res.body.detail).toContain('older than the installed');
    expect(reached).not.toHaveBeenCalled();
    expectInstallUntouched(newer);
  });

  it('a machine already serving the build answers at once, without downloading or installing', async () => {
    ProcessIntegrity.initialize(VERSION, null);
    registry(() => new Response(BYTES));
    const apply = vi.spyOn(updater, 'applyExactVersion');
    const res = await post({ version: VERSION, sha512: SHA512, machineId: SELF });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, alreadyRunning: true, newVersion: VERSION });
    expect(tarballCalls()).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
    expectInstallUntouched();
  });

  it('an install whose restart is held answers ok with the reason, and no restart is requested', async () => {
    holds = [{ name: 'pool-roll-test:hold', until: Date.now() + 60 * 60_000, reason: 'a pool roll test hold is active' }];
    registry(() => new Response(BYTES));
    pipeline().mockResolvedValue({ success: true, previousVersion: INSTALLED, newVersion: VERSION, message: 'installed', restartNeeded: true, healthCheck: 'skipped' });
    const res = await post({ version: VERSION, sha512: SHA512, machineId: SELF });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, previousVersion: INSTALLED, newVersion: VERSION, restartRequested: false });
    expect(res.body.restartDeferred).toContain('a pool roll test hold is active');
    expect(fs.existsSync(restartFlag())).toBe(false);
  });

  it('a second install while one is in flight answers 409 applier-busy', async () => {
    registry(() => new Response(BYTES));
    let finish: (value: unknown) => void = () => {};
    const reached = pipeline().mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const first = post({ version: VERSION, sha512: SHA512 }).then((res) => res);
    await vi.waitFor(() => expect(reached).toHaveBeenCalledTimes(1));
    const second = await post({ version: VERSION, sha512: SHA512 });
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ ok: false, reason: 'applier-busy' });
    finish({ success: false, previousVersion: INSTALLED, newVersion: INSTALLED, message: 'pipeline reached', restartNeeded: false, healthCheck: 'skipped' });
    expect((await first).body).toMatchObject({ ok: false, reason: 'install-failed', detail: 'pipeline reached' });
    expect(reached).toHaveBeenCalledTimes(1);
  });

  it('GET /updates/running-version reports the version this process runs, and null when it is not known', async () => {
    const auth = { Authorization: `Bearer ${AUTH_TOKEN}` };
    expect((await request(app).get('/updates/running-version')).status).toBe(401);
    const unknown = await request(app).get('/updates/running-version').set(auth);
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual({ version: null });
    ProcessIntegrity.initialize(VERSION, null);
    const own = await request(app).get(`/updates/running-version?machineId=${SELF}`).set(auth);
    expect(own.status).toBe(200);
    expect(own.body).toEqual({ version: VERSION });
  });
});
