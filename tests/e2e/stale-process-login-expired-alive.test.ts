// safe-fs-allow: test file — reads source and uses temp dirs via mkdtemp/rm only.
/**
 * e2e — spec stale-process-login-expired is ALIVE on the production path:
 *  1. server.ts builds the fresh-login probe scheduler and attaches it to the QuotaPoller, gated by the
 *     live switch, and passes each caller its wait (rerouted sink 20 s, recovery 20 s via the recovery,
 *     NeverSilent 0 s join-only, never marking while pending); the recovery gets real refresh,
 *     identity, screen and ownership hooks, and NeverSilent gets the recovery's inPlaceRefreshPossible.
 *  2. The production builder (buildFreshProbeScheduler) with the real runner and a stand-in CLI
 *     replaying real captured output persists a reservation and lets the poller release a hold.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { QuotaPoller } from '../../src/core/QuotaPoller.js';
import { buildFreshProbeScheduler, loadFreshProbeState } from '../../src/core/freshLoginProbeWiring.js';
import { runFreshLoginProbe } from '../../src/core/freshLoginProbe.js';
import { buildSetupTokenReader } from '../../src/core/accountSetupToken.js';

import { getHostSpawnSemaphore, _resetHostSpawnSemaphoreForTest } from '../../src/core/hostSpawnSemaphore.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER = fs.readFileSync(path.join(ROOT, 'src', 'commands', 'server.ts'), 'utf8');

describe('stale-process login expired — wired in server.ts', () => {
  it('builds the scheduler, attaches it to the poller, behind the live switch', () => {
    expect(SERVER).toContain("buildFreshProbeScheduler");
    expect(SERVER).toContain('quotaPoller.setFreshProbe(freshProbe)');
    expect(SERVER).toMatch(/subscriptionPool\.freshLoginProbe\.enabled/);
    expect(SERVER).toContain('applyVerdict: (id, verdict) => quotaPoller.applyFreshVerdict(id, verdict)');
  });
  it('gives each caller its wait, and NeverSilent never marks while pending', () => {
    expect(SERVER).toContain('observeCliLoginExpired(input, { awaitProbeMs: 20_000 })');
    expect(SERVER).toContain('observe: (input, opts) => quotaPoller.observeCliLoginExpired(input, opts ?? {})');
    expect(SERVER).toContain('{ awaitProbeMs: 0, markWhilePending: false }');
    expect(SERVER).toContain('inPlaceRefreshPossible: (tmux, accountId) => interactiveLoginExpiredRecovery.inPlaceRefreshPossible(tmux, accountId)');
  });
  it('asks about an unknown wording, and tests the stored login through the poller (D7)', () => {
    expect(SERVER).toContain('sessionManager.setLoginLineCheck({');
    expect(SERVER).toContain('saysSignedOut: (line) => loginLineJudge.saysSignedOut(line)');
    expect(SERVER).toContain('storedLoginRefusal: (configHome, currentOnly) => quotaPoller.storedLoginRefusal(configHome, currentOnly)');
  });
  it('gives the recovery real, non-null hooks (refresh on its own account, identity, screen, ownership)', () => {
    for (const hook of ['staleProcessEnabled: freshLoginProbeEnabled', 'refreshInPlace: async (session)', 'sessionIdentity: (session)', 'stillShowsExpired: (session)', 'ownsConversation: (session)', 'noteContrary: (accountId)']) {
      expect(SERVER).toContain(hook);
    }
    expect(SERVER).toMatch(/refreshSession\(\{ sessionName: session, reason: 'stale-login-token', fresh: false, configHome, accountId, callerClass: 'recovery' \}/);
  });
});

describe('stale-process login expired — production builder with the real runner', () => {
  let dir = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stale-e2e-'));
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    _resetHostSpawnSemaphoreForTest();
  });
  afterEach(() => {
    _resetHostSpawnSemaphoreForTest();
    vi.restoreAllMocks();
    if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'stale-process e2e cleanup' });
  });

  it('a pane hold is released by a real probe answering ok, and the spawn is persisted', async () => {
    expect(getHostSpawnSemaphore().status().holdersPath).toBe(path.join(dir, '.instar', 'host-spawn-holders.json'));
    const home = path.join(dir, 'login'); fs.mkdirSync(home);
    const bin = path.join(dir, 'claude');
    fs.writeFileSync(bin, `#!/bin/sh\ncat "${path.join(ROOT, 'tests', 'fixtures', 'fresh-login-probe', 'ok.stream.jsonl')}"\n`);
    fs.chmodSync(bin, 0o755);
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture({ id: 'sa', nickname: 'sa', email: 'sa@example.test', provider: 'anthropic', framework: 'claude-code', configHome: home });
    const poller = new QuotaPoller({ pool, tokenResolver: () => 'sk-ant-oat-stored', fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }), refresher: async () => { throw new Error('x'); } });
    // A hold from before the probe existed (as after this update installs).
    await poller.observeCliLoginExpired({ configHome: home, session: 'echo-topic-1' });
    expect(pool.get('sa')!.status).toBe('needs-reauth');
    poller.setFreshProbe(buildFreshProbeScheduler({
      stateDir: dir, enabled: () => true, claudePath: () => bin,
      routedConfigHome: (id) => poller.routedConfigHome(id), fingerprint: (id) => poller.lastCredentialFingerprint(id),
      applyVerdict: (id, v) => poller.applyFreshVerdict(id, v), onBreaker: () => {},
      readExpiresAt: async () => Date.now() + 60 * 60_000,
      run: (h, cwd) => runFreshLoginProbe({ claudePath: () => bin, cwd }, h),
    }));
    const r = await poller.observeCliLoginExpired({ configHome: home, session: 'echo-topic-1' }, { awaitProbeMs: 5_000 });
    expect(r.staleProcess).toBe(true);
    expect(pool.get('sa')!.status).toBe('active');
    expect(loadFreshProbeState(dir).sa.spawns).toHaveLength(1);
  });

  it('an account with its own token: the level is read under the spawn cap, and a dead stored sign-in stays dead', async () => {
    expect(SERVER).toContain('const setupTokenReader = buildSetupTokenReader({');
    expect(SERVER).toContain('sessionManager.setAccountTokenSource((accountId) => setupTokenReader.forSession(accountId));');
    expect(SERVER).toContain("rec?.credentialSource === 'account-token' ? rec.subscriptionAccountId ?? null : null");
    const bin = path.join(dir, 'claude');
    fs.writeFileSync(bin, `#!/bin/sh\nhead -1 "${path.join(ROOT, 'tests', 'fixtures', 'setup-token-level', 'events.jsonl')}"\necho '{"type":"result","is_error":false,"result":"OK"}'\n`);
    fs.chmodSync(bin, 0o755);
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture({ id: 'garden', nickname: 'garden', email: 'garden@example.test', provider: 'anthropic', framework: 'claude-code', configHome: path.join(dir, 'login') });
    let dead = true;
    const lines: string[] = [];
    const poller = new QuotaPoller({
      pool, tokenResolver: () => 'made-up-stored', refresher: async () => ({ ok: false, reason: 'no-refresh-token' }),
      fetchImpl: async () => (dead ? { ok: false, status: 401, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ seven_day: { utilization: 41, resets_at: '2030-01-01T09:00:00Z' } }) }),
      logger: { log: (m) => lines.push(m), warn: () => {} },
      setupTokenReader: buildSetupTokenReader({
        run: { claudePath: () => bin, cwd: path.join(dir, 'empty') }, log: () => {},
        pairs: () => [{ accountId: 'garden', vaultName: 'claude_oauth_token_garden' }], readSecret: () => 'made-up-token',
      }),
    });
    const compared = () => lines.filter((l) => l.includes('by its own token:'));
    await poller.pollAll();
    await vi.waitFor(() => expect(pool.get('garden')?.lastQuota).toMatchObject({ sevenDay: { utilizationPct: 37 } }), { timeout: 20_000 });
    // Sessions start with the stored sign-in: the good token must not call the account usable.
    expect(pool.get('garden')?.status).toBe('needs-reauth');
    dead = false;
    await poller.pollAll();
    await vi.waitFor(() => expect(compared()).toHaveLength(2), { timeout: 20_000 });
    expect(pool.get('garden')).toMatchObject({ status: 'active', lastQuota: { sevenDay: { utilizationPct: 41 } } });
    expect(compared()).toEqual([
      '[QuotaPoller] account garden by its own token: week 37 %, Fable 0 %; by the stored sign-in: no reading',
      '[QuotaPoller] account garden by its own token: week 37 %, Fable 0 %; by the stored sign-in: week 41 %, Fable ? %',
    ]);
  });

  it('a token reading that fails or hangs costs no account its stored level', async () => {
    const pool = new SubscriptionPool({ stateDir: dir });
    for (const id of ['garden', 'pond']) pool.addFixture({ id, nickname: id, email: `${id}@example.test`, provider: 'anthropic', framework: 'claude-code', configHome: path.join(dir, id) });
    const asked: string[] = [];
    const poller = new QuotaPoller({
      pool, tokenResolver: () => 'made-up-stored', refresher: async () => ({ ok: false, reason: 'no-refresh-token' }),
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ seven_day: { utilization: 41, resets_at: '2030-01-01T09:00:00Z' } }) }),
      logger: { log: () => {}, warn: () => {} },
      setupTokenReader: Object.assign((id: string) => { asked.push(id); if (id === 'garden') throw new Error('made-up fault'); return new Promise<null>(() => {}); }, { forSession: () => null }),
    });
    expect(await poller.pollAll()).toEqual({ polled: 2, failed: 0 });
    for (const id of ['garden', 'pond']) expect(pool.get(id)?.lastQuota?.sevenDay?.utilizationPct).toBe(41);
    await vi.waitFor(() => expect(asked).toEqual(['garden', 'pond']));
  });
});
