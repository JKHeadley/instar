/**
 * Spec stale-process-login-expired, integration: the real QuotaPoller, InteractiveLoginExpiredRecovery,
 * the server wiring builder (buildFreshProbeScheduler) and the real probe runner, against a stand-in
 * `claude` that replays the REAL captured CLI output. Replays the 2026-11-20 Mac Studio timeline.
 */
// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { QuotaPoller } from '../../src/core/QuotaPoller.js';
import type { SetupTokenReader, SetupTokenReading } from '../../src/core/accountSetupToken.js';
import { InteractiveLoginExpiredRecovery } from '../../src/core/InteractiveLoginExpiredRecovery.js';
import { buildFreshProbeScheduler, loadFreshProbeState } from '../../src/core/freshLoginProbeWiring.js';
import { runFreshLoginProbe } from '../../src/core/freshLoginProbe.js';

import { configureHostSpawnSemaphore, getHostSpawnSemaphore, _resetHostSpawnSemaphoreForTest } from '../../src/core/hostSpawnSemaphore.js';

const FIX = path.join(__dirname, '..', 'fixtures', 'fresh-login-probe');
const usageOk = async () => ({ ok: true, status: 200, json: async () => ({ five_hour: { utilization: 5, resets_at: '2099-01-01T00:00:00Z' } }) });

describe('stale-process login expired (integration)', () => {
  let dir = '';
  let home = '';
  let pool: SubscriptionPool;
  let bin = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stale-int-'));
    // The real probe uses the host semaphore, not stateDir. Keep stand-in CLI
    // admissions independent of live agents and other verification workers.
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    _resetHostSpawnSemaphoreForTest();
    home = path.join(dir, 'login');
    fs.mkdirSync(home);
    pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture({ id: 'sa', nickname: 'sa', email: 'sa@example.test', provider: 'anthropic', framework: 'claude-code', configHome: home });
  });
  afterEach(() => {
    _resetHostSpawnSemaphoreForTest();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'stale-process integration cleanup' });
  });

  function standIn(fixture: string) {
    bin = path.join(dir, 'claude');
    fs.writeFileSync(bin, `#!/bin/sh\ncat "${path.join(FIX, fixture)}"\n${fixture.startsWith('ok') ? 'exit 0' : 'exit 1'}\n`);
    fs.chmodSync(bin, 0o755);
  }

  function build(fixture: string, more: Partial<ConstructorParameters<typeof QuotaPoller>[0]> = {}) {
    expect(getHostSpawnSemaphore().status().holdersPath).toBe(path.join(dir, '.instar', 'host-spawn-holders.json'));
    standIn(fixture);
    const poller = new QuotaPoller({ pool, tokenResolver: () => 'sk-ant-oat-stored', fetchImpl: usageOk, refresher: async () => { throw new Error('no refresh'); }, ...more });
    const sched = buildFreshProbeScheduler({
      stateDir: dir,
      enabled: () => true,
      claudePath: () => bin,
      routedConfigHome: (id) => poller.routedConfigHome(id),
      fingerprint: (id) => poller.lastCredentialFingerprint(id),
      applyVerdict: (id, v) => poller.applyFreshVerdict(id, v),
      onBreaker: () => {},
      readExpiresAt: async () => Date.now() + 60 * 60_000,
      run: (h, cwd) => runFreshLoginProbe({ claudePath: () => bin, cwd }, h),
    });
    poller.setFreshProbe(sched);
    const refreshed: string[] = [];
    const swapped: string[] = [];
    const recovery = new InteractiveLoginExpiredRecovery({
      observe: (input, opts) => poller.observeCliLoginExpired(input, opts ?? {}),
      swap: async (a) => { swapped.push(a.sessionName); return { swapped: true, toAccountId: 'other', reason: 'ok' }; },
      staleProcessEnabled: () => true,
      refreshInPlace: async (s) => { refreshed.push(s); return { ok: true }; },
      sessionIdentity: () => 'same',
      stillShowsExpired: () => true,
      ownsConversation: () => true,
      noteContrary: (id) => poller.noteFreshProbeContrary(id),
    });
    return { poller, recovery, refreshed, swapped };
  }

  const signal = { session: 'echo-topic-1', sessionName: 'echo-topic-1', configHome: '', accountId: 'sa', matchedLine: 'Login expired · Please run /login', protected: false };

  it.each([
    ['ok.stream.jsonl', false, 'not-confirmed', 'active', []],
    ['not-logged-in.stream.jsonl', true, 'swapped', 'needs-reauth', ['echo-topic-1']],
  ] as const)('D7, a judged wording with %s: refused=%s, %s', async (fixture, refused, outcome, status, moved) => {
    const { poller, recovery, refreshed, swapped } = build(fixture);
    expect(await poller.storedLoginRefusal(home) !== null).toBe(refused);
    const r = await recovery.handle({ ...signal, configHome: home, matchedLine: 'Your access has lapsed', onlyIfRefused: true });
    expect(r.outcome).toBe(outcome);
    expect(pool.get('sa')!.status).toBe(status);
    expect(refreshed).toEqual([]); // a working login never restarts a conversation on a judged wording
    expect(swapped).toEqual(moved);
    expect(loadFreshProbeState(dir).sa.spawns).toHaveLength(1);
  });

  it('the 2026-11-20 timeline: the stored login answers, the account stays usable, the session restarts on its own account', async () => {
    const { recovery, refreshed, swapped } = build('ok.stream.jsonl');
    const r = await recovery.handle({ ...signal, configHome: home });
    expect(r.outcome).toBe('refreshed-in-place');
    expect(pool.get('sa')!.status).toBe('active');
    expect(refreshed).toEqual(['echo-topic-1']);
    expect(swapped).toEqual([]);
    // The spawn was reserved and persisted.
    expect(loadFreshProbeState(dir).sa.spawns).toHaveLength(1);
  });

  it('a genuinely signed-out login (real not-logged-in output) keeps today\'s path: marked and swapped', async () => {
    const { recovery, refreshed, swapped } = build('not-logged-in.stream.jsonl');
    const r = await recovery.handle({ ...signal, configHome: home });
    expect(r.outcome).toBe('swapped');
    expect(pool.get('sa')!.status).toBe('needs-reauth');
    expect(refreshed).toEqual([]);
    expect(swapped).toEqual(['echo-topic-1']);
  });

  it('NeverSilent arriving first never marks; the recovery then finds the cached ok', async () => {
    const { poller, recovery } = build('ok.stream.jsonl');
    const ns = await poller.observeCliLoginExpired({ configHome: home, session: 'echo-topic-1' }, { awaitProbeMs: 0, markWhilePending: false });
    expect(ns.marked).toBe(false);
    expect(pool.get('sa')!.status).toBe('active');
    const r = await recovery.handle({ ...signal, configHome: home });
    expect(r.outcome).toBe('refreshed-in-place');
    expect(loadFreshProbeState(dir).sa.spawns).toHaveLength(1); // one shared spawn
  });

  it('a genuinely saturated fixture cap sheds the probe and keeps the conservative swap path', async () => {
    configureHostSpawnSemaphore({ maxConcurrent: 1, acquireMs: 0 });
    const cap = getHostSpawnSemaphore();
    expect(cap.acquire('other-fixture-work')).toBe(true);
    try {
      const { recovery, refreshed, swapped } = build('ok.stream.jsonl');
      const r = await recovery.handle({ ...signal, configHome: home });
      expect(r.outcome).toBe('swapped');
      expect(pool.get('sa')!.status).toBe('needs-reauth');
      expect(refreshed).toEqual([]);
      expect(swapped).toEqual(['echo-topic-1']);
      // The cap refused admission before the child and durable reservation.
      expect(loadFreshProbeState(dir).sa?.spawns ?? []).toEqual([]);
    } finally {
      cap.release('other-fixture-work');
    }
  });

  // A session that was started with the own token of its account. The stored sign-in says nothing about it.
  const onOwnToken = (answer: SetupTokenReading) => {
    let refused = false; let answered = false;
    const setupTokenReader: SetupTokenReader = Object.assign(async () => { refused = answer.kind === 'refused'; answered = answer.kind === 'level'; return answer; },
      { forSession: () => ({ token: refused ? null : 'made-up-token', answered }) });
    return { setupTokenReader, ownTokenAccountOf: () => 'sa' };
  };
  const LEVEL: SetupTokenReading = { kind: 'level', snap: { source: 'claude-code-usage-screen', measuredAt: '2029-12-30T00:00:00.000Z', sevenDay: { utilizationPct: 37, resetsAt: '2030-01-01T09:00:00.000Z' } } };

  it.each([
    ['good, stored sign-in dead', LEVEL, 'not-logged-in.stream.jsonl', 'refreshed-in-place', 'active', 0],
    ['refused, stored sign-in good', { kind: 'refused' }, 'ok.stream.jsonl', 'refreshed-in-place', 'active', 1],
    ['refused, stored sign-in dead', { kind: 'refused' }, 'not-logged-in.stream.jsonl', 'swapped', 'needs-reauth', 1],
    ['without an answer', { kind: 'no-level', reason: 'no-answer' }, 'ok.stream.jsonl', 'probe-pending', 'active', 0],
  ] as const)('a session on its own token, the token %s', async (_name, answer, fixture, outcome, status, storedAsked) => {
    const { poller, recovery } = build(fixture, onOwnToken(answer));
    // The two other watchers of the same screen come first and must not bench the account.
    expect((await poller.observeCliLoginExpired({ configHome: home, session: signal.session }, { awaitProbeMs: 0, markWhilePending: false })).probe).toBe('pending');
    expect((await recovery.handle({ ...signal, configHome: home })).outcome).toBe(outcome);
    expect(pool.get('sa')!.status).toBe(status);
    expect(loadFreshProbeState(dir).sa?.spawns ?? []).toHaveLength(storedAsked);
  });

  it('a refused token beside an unreadable stored sign-in: the session moves, it does not wait for a second one', async () => {
    const { recovery, swapped } = build('ok.stream.jsonl', { ...onOwnToken({ kind: 'refused' }), tokenResolver: () => null });
    expect((await recovery.handle({ ...signal, configHome: home })).outcome).toBe('swapped');
    expect(swapped).toEqual(['echo-topic-1']);
  });

  const DEAD = { fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }), refresher: async () => ({ ok: false, reason: 'no-refresh-token' }) } as const;

  it.each([{ kind: 'refused' }, { kind: 'no-level', reason: 'no-answer' }] as const)('a dead stored sign-in beside a token that never answered ($kind): the account is benched and stays so', async (answer) => {
    const { poller } = build('ok.stream.jsonl', { ...onOwnToken(answer), ...DEAD });
    await poller.pollAll();
    await vi.waitFor(() => expect(pool.get('sa')!.status).toBe('needs-reauth'));
    await poller.pollAll();
    await new Promise((resolve) => { setImmediate(resolve); }); // both stand-ins answer at once, so all that follows from this pass is done by now
    expect(pool.get('sa')!.status).toBe('needs-reauth');
  });

  it('a dead stored sign-in does not bench an account whose own token answers, and that token brings a benched one back', async () => {
    const { poller } = build('ok.stream.jsonl', { ...onOwnToken(LEVEL), ...DEAD });
    await poller.pollAll();
    await vi.waitFor(() => expect(pool.get('sa')!.lastQuota?.sevenDay?.utilizationPct).toBe(37));
    expect(pool.get('sa')!.status).toBe('active');
    pool.update('sa', { status: 'needs-reauth' });
    await poller.pollAll();
    await vi.waitFor(() => expect(pool.get('sa')!.status).toBe('active'));
  });
});
