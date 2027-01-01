import { MessageRouter, type CrossMachineDeps } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { deliverRepairLetter, type RepairReceipt } from '../../src/core/SubscriptionReloginApprovalReminder.js';
import { createPlacementExclusionGate, placementExclusionsPath } from '../../src/core/accountPlacementExclusions.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createSubscriptionReloginRuntime, subscriptionReloginRouteContext } from '../../src/core/SubscriptionReloginRuntime.js';
import { PlaywrightSeatLease } from '../../src/core/PlaywrightSeatLease.js';
import type { SubscriptionAccount, SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import type { SubscriptionLoginEpisode, SubscriptionLoginLedger } from '../../src/core/SubscriptionLoginLedger.js';
import type { EnrollmentWizard } from '../../src/core/EnrollmentWizard.js';
import type { QuotaPoller } from '../../src/core/QuotaPoller.js';
import type { IdentityOracle } from '../../src/core/CredentialLocationLedger.js';
import type { PlaywrightProfileRegistry } from '../../src/core/PlaywrightProfileRegistry.js';
import type { ClaudePasteBackController } from '../../src/core/ClaudePasteBackController.js';

// Registry First for the 2026-10-26 Mac Mini case: five accounts showed "Needs sign-in" and no
// repair ever started — four had no confirmed sign-in failure on that machine, and the fifth
// had no browser profile there. `blockers()` names each reason; it must never start or write anything.

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, {
  recursive: true, force: true, operation: 'subscription-relogin-blockers.test cleanup',
}); });

function account(id: string, email: string, status: SubscriptionAccount['status'],
  extra: Partial<SubscriptionAccount> = {}): SubscriptionAccount {
  return { id, nickname: id, email, provider: 'anthropic', framework: 'claude-code',
    configHome: `/tmp/${id}`, status, enrolledAt: '2026-01-01T00:00:00Z', version: 1, ...extra };
}
function incident(id: number, accountId: string): SubscriptionLoginEpisode {
  return { id, accountId, machineId: 'machine-1', openedAt: '2026-10-23T00:00:00Z', closedAt: null,
    causeClass: 'exchange-failed', corroboration: 'exchange-corroborated', outcome: null, provenance: 'observed' };
}

function build(accounts: SubscriptionAccount[], incidents: SubscriptionLoginEpisode[], method = 'password',
  hooks: Partial<Parameters<typeof createSubscriptionReloginRuntime>[0]> = {}) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relogin-blockers-')); dirs.push(stateDir);
  const userDataDir = path.join(stateDir, 'profile'); fs.mkdirSync(userDataDir);
  const pool = { getAvailability: () => ({ state: 'ready' }), list: () => accounts.map((a) => ({ ...a })),
    get: (id: string) => accounts.find((a) => a.id === id) ?? null, update: vi.fn() } as unknown as SubscriptionPool;
  const ledger = { listEpisodes: () => incidents.map((i) => ({ ...i })), recordStatus: vi.fn() } as unknown as SubscriptionLoginLedger;
  const enrollment = { getById: () => null, start: vi.fn(), refresh: vi.fn() } as unknown as EnrollmentWizard;
  // Only `has-profile@example.com` has a dedicated browser profile on this machine.
  const profiles = {
    resolve: (service: string, identity: string) => service === 'google' && identity === 'has-profile@example.com'
      ? { profile: { id: 'p1' }, dirExists: true } : { profile: null },
    listProfiles: () => [{ id: 'p1', userDataDir, description: '', isDefault: false, createdAt: '', dirExists: true,
      accounts: [{ service: 'google', identity: 'has-profile@example.com', owner: 'operator', vaultRefs: [],
        loginMethod: method, lastAsserted: true, lastVerifiedAt: null, note: '', danglingRefs: [] }] }],
  } as unknown as PlaywrightProfileRegistry;
  const runtime = createSubscriptionReloginRuntime({ stateDir, projectDir: stateDir, machineId: 'machine-1',
    seatLease: new PlaywrightSeatLease({ filePath: path.join(stateDir, 'seat-lease.json') }),
    mode: 'approval', pool, ledger, enrollment, profiles,
    quotaPoller: { pollAccount: vi.fn() } as unknown as QuotaPoller,
    identityOracle: { resolveSlotTenant: vi.fn() } as unknown as IdentityOracle,
    pasteBack: { finish: vi.fn() } as unknown as ClaudePasteBackController,
    createBrowser: () => { throw new Error('blockers must never open a browser'); },
    resolveSecret: async () => null, supervise: async ({ allowedActions }) => allowedActions[0], ...hooks,
  });
  return { runtime, ledger, enrollment };
}

function mailbox(deliver: (line: string) => Promise<string | null>) {
  const receipts = new Map<string, RepairReceipt>();
  return { read: (key: string) => receipts.get(key) ?? null,
    save: (key: string, value: RepairReceipt) => { receipts.set(key, value); },
    phase: async (_id: string) => 'delivered', deliver };
}

describe('subscription re-login blockers (why a needs-sign-in account has no repair)', () => {
  it('requires a later refusal of the same stored credential to schedule an uncertain wait', async () => {
    let now = Date.UTC(2026, 10, 1);
    let at = now - 1;
    let fingerprint = 'first';
    const acct = account('sample', 'has-profile@example.com', 'needs-reauth');
    const accounts = [acct];
    let replaceDuringRead = false;
    const { runtime } = build(accounts, [incident(42, 'sample')], 'password', {
      now: () => now,
      cachedLoginVerdict: () => ({ at, fingerprint, verdict: 'refused' }),
      quotaPoller: { loginCheck: () => 'signed-out', storedLoginRefusal: async () => {
        if (replaceDuringRead) accounts[0] = { ...acct, enrolledAt: new Date(now).toISOString() };
        return 'sample|first';
      } } as unknown as QuotaPoller,
    });
    const { store, service } = runtime;
    await service.tick();
    const row = store.list()[0]!;
    const ep = store.approve(row.id, { inputDigest: row.inputDigest });
    store.transition(ep.id, { expectedVersion: ep.version, to: 'waiting-operator-only',
      failureClass: 'uncertain-external-outcome', eventClass: 'uncertain-external-outcome' });
    await service.tick();
    expect(store.get(ep.id)?.nextAttemptAt).toBeNull();
    at = ++now;
    fingerprint = 'other';
    await service.tick();
    expect(store.get(ep.id)?.nextAttemptAt).toBeNull();
    fingerprint = 'first';
    accounts[0] = { ...acct, enrolledAt: new Date(now).toISOString() };
    await service.tick();
    expect(store.get(ep.id)?.nextAttemptAt).toBeNull();
    accounts[0] = acct;
    replaceDuringRead = true;
    await service.tick();
    expect(accounts[0]).not.toBe(acct);
    expect(store.get(ep.id)?.nextAttemptAt).toBeNull();
    replaceDuringRead = false;
    accounts[0] = acct;
    await service.tick();
    expect(store.get(ep.id)?.nextAttemptAt).toBeTruthy();
    runtime.close();
  });

  it('accepts a fresh token answer only for the enrollment that began the uncertain repair', async () => {
    let now = Date.UTC(2026, 10, 1);
    let answer: number | null = null;
    const deliver = vi.fn(async () => 'letter');
    const acct = account('sample', 'has-profile@example.com', 'needs-reauth');
    const { runtime } = build([acct], [incident(42, 'sample')], 'password', {
      now: () => now, ownTokenAnswerAt: () => answer, handover: mailbox(deliver),
      quotaPoller: { loginCheck: () => 'unavailable', pollInterval: () => 60_000 } as unknown as QuotaPoller,
    });
    const { store, service } = runtime;
    await service.tick();
    const row = store.list()[0]!;
    const ep = store.approve(row.id, { inputDigest: row.inputDigest });
    store.transition(ep.id, { expectedVersion: ep.version, to: 'waiting-operator-only',
      failureClass: 'uncertain-external-outcome', eventClass: 'uncertain-external-outcome' });
    answer = ++now;
    for (const enrolledAt of [new Date(now).toISOString(), '']) {
      acct.enrolledAt = enrolledAt;
      await service.tick();
      expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    }
    expect(deliver).toHaveBeenCalledOnce();
    acct.enrolledAt = ep.createdAt;
    answer = ++now;
    await service.tick();
    expect(store.get(ep.id)?.state).toBe('cancelled');
    runtime.close();
  });

  it('hands over a delayed token refusal once across restarts without reopening the closure', async () => {
    let now = Date.UTC(2026, 10, 1);
    let answer: number | null = null;
    let refused: number | null = null;
    const deliver = vi.fn(async (_line: string) => 'letter');
    const handover = mailbox(deliver);
    const acct = account('sample', 'has-profile@example.com', 'needs-reauth');
    const start = (stateDir?: string) => build([acct], [incident(42, 'sample')], 'password',
      { ...(stateDir ? { stateDir } : {}), now: () => now, handover,
        ownTokenAnswerAt: () => answer, ownTokenRefusalAt: () => refused,
        quotaPoller: { loginCheck: () => 'unavailable', pollInterval: () => 60_000 } as unknown as QuotaPoller }).runtime;
    const first = start();
    const dir = dirs[dirs.length - 1]!;
    await first.service.tick();
    const row = first.store.list()[0]!;
    answer = ++now;
    await first.service.tick();
    expect(first.store.get(row.id)?.state).toBe('cancelled');
    first.close();
    const second = start(dir);
    answer = null;
    refused = now - 1;
    await second.service.tick();
    refused = ++now;
    answer = ++now;
    await second.service.tick();
    expect(deliver).not.toHaveBeenCalled();
    answer = null;
    acct.enrolledAt = new Date(++now).toISOString();
    refused = ++now;
    now += 120_001;
    await second.service.tick();
    expect(deliver).toHaveBeenCalledOnce();
    expect(deliver.mock.calls[0]![0]).toContain('token was refused');
    refused = ++now;
    await second.service.tick();
    expect(second.store.get(row.id)?.state).toBe('cancelled');
    second.close();
    now += 86_400_000;
    const third = start(dir);
    await third.service.tick();
    expect(deliver).toHaveBeenCalledOnce();
    expect(third.store.get(row.id)?.state).toBe('cancelled');
    third.close();
  });

  it('settles an uncertain wait only on a later matching stored login without a pending attempt', async () => {
    let now = Date.UTC(2026, 10, 1);
    let at = now - 1, pending = false;
    let fingerprint = 'first';
    const acct = account('sample', 'has-profile@example.com', 'active', { provider: 'openai', framework: 'codex-cli' });
    const { runtime } = build([acct], [incident(42, 'sample')], 'password', {
      now: () => now, cachedLoginVerdict: () => ({ at, fingerprint, verdict: 'ok' }),
      enrollment: { getById: () => pending ? { status: 'pending' } : null } as unknown as EnrollmentWizard,
      quotaPoller: { loginCheck: () => 'unavailable', lastCredentialFingerprint: () => 'first' } as unknown as QuotaPoller,
    });
    const { store, service } = runtime;
    let ep = store.suggest({ sourceEpisodeId: 42, accountId: 'sample', machineId: 'machine-1', mode: 'approval',
      inputDigest: `sha256:${'a'.repeat(64)}`, profileId: 'p1', framework: 'codex-cli', provider: 'openai' });
    ep = store.approve(ep.id, { inputDigest: ep.inputDigest });
    store.transition(ep.id, { expectedVersion: ep.version, to: 'waiting-operator-only',
      failureClass: 'uncertain-external-outcome', eventClass: 'uncertain-external-outcome' });
    await service.tick();
    expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    at = ++now;
    fingerprint = 'other';
    await service.tick();
    expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    fingerprint = 'first';
    const original = acct.enrolledAt;
    acct.enrolledAt = new Date(now).toISOString();
    await service.tick();
    expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    acct.enrolledAt = original;
    pending = true;
    await service.tick();
    expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    pending = false;
    expect(runtime.cellVerifiedHealthy(acct.id, 'machine-1')).toBe(true);
    await service.tick();
    expect(store.listEvents(ep.id)[0]?.eventClass).toBe('resolved-elsewhere');
    runtime.close();
  });

  it('keeps a pending stop open, then closes it by local token without crediting a browser success', async () => {
    const accounts = [account('sample', 'has-profile@example.com', 'needs-reauth')];
    let now = Date.UTC(2026, 10, 1);
    let pending = true;
    let answer: number | null = null;
    const deliver = vi.fn(async () => 'letter');
    const { runtime } = build(accounts, [incident(42, 'sample')], 'password', {
      now: () => now, ownTokenAnswerAt: () => answer,
      enrollment: { getById: () => pending ? { status: 'pending' } : null } as unknown as EnrollmentWizard,
      quotaPoller: { loginCheck: () => 'unavailable', pollInterval: () => 60_000 } as unknown as QuotaPoller,
      handover: mailbox(deliver),
    });
    const store = runtime.store;
    let ep = store.suggest({ sourceEpisodeId: 42, accountId: 'sample', machineId: 'machine-1', mode: 'approval',
      inputDigest: `sha256:${'a'.repeat(64)}`, profileId: 'p1', framework: 'claude-code', provider: 'anthropic' });
    ep = store.approve(ep.id, { inputDigest: ep.inputDigest });
    ep = store.transition(ep.id, { expectedVersion: ep.version, to: 'waiting-operator-only',
      failureClass: 'uncertain-external-outcome', eventClass: 'uncertain-external-outcome' });
    answer = ++now;
    expect(runtime.cellVerifiedHealthy('sample', 'machine-1')).toBe(false);
    await runtime.service.tick();
    expect(deliver).toHaveBeenCalledOnce();
    expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    pending = false;
    answer = now - 2;
    await runtime.service.tick();
    expect(store.get(ep.id)?.state).toBe('waiting-operator-only');
    answer = ++now;
    await runtime.service.tick();
    expect(store.get(ep.id)?.failureClass).toBe('resolved-elsewhere');
    expect(store.listEvents(ep.id)[0]?.eventClass).toBe('account-works-by-own-token');
    expect(store.getUnattendedEvidence('sample', 'machine-1', 'anthropic', 'claude-code').successfulRepairs).toBe(0);
    expect(deliver).toHaveBeenCalledOnce();
    runtime.close();
  });

  it('records one real relay and paces replacement of a failed letter across restarts', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-relay-'));
    dirs.push(dir);
    const disk = new MessageStore(dir);
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    vi.stubEnv('INSTAR_TEST_REGISTRY_DIR', path.join(dir, '.instar'));
    try {
      await disk.initialize();
      // The relay queue stays stopped. No address, signing key or live session is involved.
      const router = new MessageRouter(disk, {} as never,
        { localAgent: 'sample', localMachine: 'machine-1', serverUrl: 'http://localhost' },
        { identityManager: { isMachineActive: () => true } } as unknown as CrossMachineDeps);
      const send = vi.fn((target: { machine: string; session: string }, body: string) => router.send(
        { agent: 'sample', session: 'server', machine: 'machine-1' }, { agent: 'sample', ...target },
        'handoff', 'medium', 'Review sign-in', body));
      const handover = mailbox(line => deliverRepairLetter(line, {
        reader: { machine: 'machine-2', session: 'review' }, sessions: () => [], main: () => null, alive: () => false, send,
      }));
      handover.phase = async id => (await router.getMessage(id))?.delivery.phase ?? 'unknown';
      let now = Date.UTC(2026, 10, 1);
      const pass = async () => {
        const { runtime } = build([account('sample', 'missing@example.com', 'needs-reauth')], [incident(42, 'sample')],
          'password', { now: () => now, handover });
        await runtime.service.tick();
        runtime.close();
      };
      await pass();
      expect(send).toHaveBeenCalledOnce();
      const result = await send.mock.results[0]!.value;
      expect(result.phase).toBe('relaying');
      now += 15 * 60_000;
      await pass();
      expect(send).toHaveBeenCalledOnce();
      const envelope = (await router.getMessage(result.messageId))!;
      envelope.delivery.phase = 'failed';
      await disk.updateEnvelope(envelope);
      await pass();
      expect(send).toHaveBeenCalledTimes(2);
      const replacement = await send.mock.results[1]!.value;
      const failed = (await router.getMessage(replacement.messageId))!;
      failed.delivery.phase = 'failed';
      await disk.updateEnvelope(failed);
      now += 15 * 60_000 - 1;
      await pass();
      expect(send).toHaveBeenCalledTimes(2);
      now++;
      await pass();
      expect(send).toHaveBeenCalledTimes(3);
      const dead = (await router.getMessage((await send.mock.results[2]!.value).messageId))!;
      dead.delivery.phase = 'dead-lettered';
      await disk.updateEnvelope(dead);
      now += 15 * 60_000 - 1;
      await pass();
      expect(send).toHaveBeenCalledTimes(3);
      now++;
      await pass();
      expect(send).toHaveBeenCalledTimes(4);
      const expired = (await router.getMessage((await send.mock.results[3]!.value).messageId))!;
      expired.delivery.phase = 'expired';
      await disk.updateEnvelope(expired);
      now += 15 * 60_000;
      await pass();
      expect(send).toHaveBeenCalledTimes(4);
    } finally {
      await disk.destroy();
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  });

  it('routes a remote blocker once per pass and falls back locally by terminal name', async () => {
    const send = vi.fn(async (_target: { machine: string; session: string }, _body: string) => ({ phase: 'read', messageId: 'accepted' }))
      .mockResolvedValueOnce({ phase: 'refused', messageId: 'failed' });
    const watcher = { name: '🎛️ Pacing', tmuxSession: 'sample-token-pacing' };
    let reader: unknown = { machine: 'machine-2', session: 'review' };
    let alive = true;
    const deliver = (line: string) => deliverRepairLetter(line, { reader, sessions: () => [watcher],
      alive: name => name === 'main' || alive, main: () => 'main', send });
    let now = Date.UTC(2026, 10, 1);
    const { runtime } = build([account('sample', 'missing@example.com', 'needs-reauth')], [incident(42, 'sample')],
      'password', { now: () => now, handover: { ...mailbox(deliver), machineName: () => 'Workshop' } });
    await Promise.all([runtime.service.tick(), runtime.service.tick()]);
    expect(send).toHaveBeenCalledOnce();
    await runtime.service.tick();
    expect(send).toHaveBeenCalledOnce();
    now += 15 * 60_000;
    await runtime.service.tick();
    now += 15 * 60_000;
    await runtime.service.tick();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toEqual(reader);
    const line = send.mock.calls[1]![1];
    expect(line).toContain('sample on Workshop');
    expect(line).toContain('profile-unresolved');
    expect(line).toContain('subscription-signin');
    expect(line).not.toContain('@');
    reader = null;
    await deliver(line);
    expect(send.mock.calls[2]![0].session).toBe(watcher.tmuxSession);
    alive = false;
    await deliver(line);
    expect(send.mock.calls[3]![0].session).toBe('main');
    runtime.close();
  });

  it('separates a hands-off order from placement and an unreadable record', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-orders-'));
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, 'state'));
    const file = placementExclusionsPath(dir);
    fs.writeFileSync(file, '{');
    const onState = vi.fn();
    const gate = createPlacementExclusionGate(dir, { onState });
    const source = { by: 'operator', messageId: '42', quote: 'reserve the test account' };
    const held = JSON.stringify({ entries: [
      { accountId: 'sample', scope: 'hands-off', source }, { accountId: 'other', scope: 'session-placement', source },
    ] });
    const deliver = vi.fn(async (_line: string) => 'letter');
    const acct = account('sample', 'has-profile@example.com', 'needs-reauth');
    const { runtime, enrollment } = build([acct], [incident(42, 'sample')], 'password', {
      repairHold: gate.repairHold, handover: mailbox(deliver),
      quotaPoller: { loginCheck: () => 'ok' } as unknown as QuotaPoller,
    });
    await runtime.service.tick();
    expect(runtime.store.list()).toHaveLength(0);
    expect(onState).toHaveBeenCalledWith(expect.objectContaining({ state: 'unreadable', usingLastGood: false }));
    fs.writeFileSync(file, held);
    await runtime.service.tick();
    expect(runtime.store.list()).toHaveLength(0);
    expect(gate.current().excluded).toEqual(new Set(['other']));
    expect(deliver.mock.calls[0]![0]).toContain('not touched by us');
    fs.writeFileSync(file, '{');
    await runtime.service.tick();
    expect(runtime.store.list()).toHaveLength(0);
    expect(gate.current().usingLastGood).toBe(true);
    fs.writeFileSync(file, held);
    gate.current();
    const before = onState.mock.calls.length;
    fs.writeFileSync(file, JSON.stringify({ entries: [{ accountId: 'other', scope: 'session-placement', source }] }));
    await runtime.service.tick();
    expect(onState).toHaveBeenCalledTimes(before + 1);
    const row = runtime.store.list()[0]!;
    fs.writeFileSync(file, held);
    expect(await runtime.blockers()).toMatchObject([{ accountId: 'sample', reason: 'hands-off' }]);
    await expect(runtime.service.approve(row.id)).rejects.toThrow('hands-off');
    expect(enrollment.start).not.toHaveBeenCalled();
    acct.status = 'active';
    await runtime.service.tick();
    expect(runtime.store.get(row.id)?.failureClass).toBe('resolved-elsewhere');
    expect(await runtime.blockers()).toEqual([]);
    runtime.close();
  });

  it('defers an existing offer and its tap on an unreadable first record until recovery', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-unreadable-'));
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, 'state'));
    const gate = createPlacementExclusionGate(dir);
    const file = placementExclusionsPath(dir);
    const { runtime, enrollment } = build([account('sample', 'has-profile@example.com', 'needs-reauth')],
      [incident(42, 'sample')], 'password', { repairHold: gate.repairHold });
    await runtime.service.tick();
    const row = runtime.store.list()[0]!;
    expect(row.state).toBe('suggested');
    fs.writeFileSync(file, '{');
    await expect(runtime.service.approve(row.id)).rejects.toThrow('exclusions-unreadable');
    expect(enrollment.start).not.toHaveBeenCalled();
    fs.writeFileSync(file, JSON.stringify({ entries: [] }));
    expect((await runtime.service.approve(row.id)).state).toBe('approved');
    expect(enrollment.start).toHaveBeenCalledOnce();
    await runtime.service.tick();
    runtime.close();
  });

  it('hands over the current admission problem on postponement and skips a passing login', async () => {
    for (const busy of [true, false]) {
      let now = Date.UTC(2026, 10, 1);
      const deliver = vi.fn(async (_line: string): Promise<string | null> => null);
      const { runtime } = build([account('sample', busy ? 'has-profile@example.com' : 'missing@example.com', 'needs-reauth')],
        [incident(42, 'sample')], 'password', { now: () => now, handover: mailbox(deliver),
          enrollment: { getById: () => busy ? { status: 'pending', createdAt: new Date(now).toISOString() } : null } as unknown as EnrollmentWizard });
      const { store, service } = runtime;
      let ep = store.suggest({ sourceEpisodeId: 42, accountId: 'sample', machineId: 'machine-1', mode: 'approval',
        inputDigest: `sha256:${'a'.repeat(64)}`, profileId: 'p1', framework: 'claude-code', provider: 'anthropic' });
      ep = store.approve(ep.id, { inputDigest: ep.inputDigest });
      store.transition(ep.id, { expectedVersion: ep.version, to: 'waiting-operator-only',
        failureClass: 'no-healthy-seat', eventClass: 'no-healthy-seat' });
      await service.tick();
      now += 7 * 3_600_000;
      await service.tick();
      expect(store.get(ep.id)?.slowRetryCount).toBe(0);
      now += 15 * 60_000;
      await service.tick();
      if (busy) expect(deliver).not.toHaveBeenCalled();
      else {
        expect(deliver).toHaveBeenCalledTimes(2);
        expect(deliver.mock.calls[1]![0]).toContain('profile-unresolved');
      }
      runtime.close();
    }
  });

  it('requires a tap for drift or placement exclusion and accepts that tap', async () => {
    for (const drift of [false, true]) {
      const acct = account('sample', 'has-profile@example.com', 'needs-reauth', { identityDrifted: drift });
      const { runtime, enrollment } = build([acct], [incident(42, 'sample')], 'password', {
        mode: 'unattended', placementExcluded: () => !drift,
        unattendedPolicy: { identities: [acct.email], minimumEvidenceDays: 0, minimumSuccessfulRepairs: 0 },
      });
      await runtime.service.tick();
      const row = runtime.store.list()[0]!;
      expect(row).toMatchObject({ state: 'suggested', mode: 'approval' });
      expect(enrollment.start).not.toHaveBeenCalled();
      expect((await runtime.service.approve(row.id)).state).toBe('approved');
      expect(enrollment.start).toHaveBeenCalledOnce();
      await runtime.service.tick();
      runtime.close();
    }
  });

  it('allows joining the unattended list but never upgrades an offer by age alone', async () => {
    for (const warning of [false, true]) {
      let now = Date.UTC(2025, 3, 1);
      const acct = account('sample', 'has-profile@example.com', 'needs-reauth');
      const identities: string[] = warning ? [acct.email] : [];
      const { runtime, enrollment } = build([acct], [incident(42, 'sample')], 'password', {
        now: () => now, mode: 'unattended', unattendedPolicy: { identities, minimumEvidenceDays: 0, minimumSuccessfulRepairs: 0 },
      });
      const { store, service } = runtime;
      if (warning) {
        const old = store.suggest({ sourceEpisodeId: 41, accountId: acct.id, machineId: 'machine-1', mode: 'approval',
          inputDigest: `sha256:${'a'.repeat(64)}`, profileId: 'p1', framework: acct.framework, provider: acct.provider });
        const ep = store.approve(old.id, { inputDigest: old.inputDigest });
        store.transition(old.id, { expectedVersion: ep.version, to: 'refused', failureClass: 'wrong-identity', eventClass: 'wrong-identity' });
        now += 2 * 86_400_000;
      }
      await service.tick();
      expect(store.list()[0]?.state).toBe('suggested');
      if (warning) now += 31 * 86_400_000;
      else identities.push(acct.email);
      await service.tick();
      expect(enrollment.start).toHaveBeenCalledTimes(warning ? 0 : 1);
      if (warning) expect(store.list()[0]?.state).toBe('suggested');
      runtime.close();
    }
  });

  it('retries refused internal delivery and reminds once for a missing method across restarts', async () => {
    const accounts = [account('sample', 'has-profile@example.com', 'needs-reauth')];
    const incidents = [incident(42, 'sample')];
    let now = Date.UTC(2025, 3, 1);
    const deliver = vi.fn(async (_line: string): Promise<string | null> => 'letter').mockResolvedValueOnce(null);
    const handover = mailbox(deliver);
    const pass = async () => {
      const { runtime } = build(accounts, incidents, 'unregistered', { now: () => now, handover });
      await runtime.service.tick();
      expect(runtime.store.list()).toEqual([]);
      runtime.close();
    };
    await pass();
    now += 15 * 60_000 - 1;
    await pass();
    expect(deliver).toHaveBeenCalledOnce();
    now++;
    await pass();
    await pass();
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(deliver.mock.calls[1]![0]).toContain('No sign-in method');
    expect(deliver.mock.calls[1]![0]).not.toContain('@');
    now += 86_400_000;
    await pass();
    expect(deliver.mock.calls[2]![0]).toContain('name a day');
    now += 86_400_000;
    await pass();
    expect(deliver).toHaveBeenCalledTimes(3);
  });

  it('names no-open-incident and profile-unresolved, and lists nothing for active or admissible accounts', async () => {
    const accounts = [
      account('no-incident', 'dawn@example.com', 'needs-reauth'),
      account('no-profile', 'luna@example.com', 'needs-reauth'),
      account('admissible', 'has-profile@example.com', 'needs-reauth'),
      account('healthy', 'ok@example.com', 'active'),
      account('codex-unsupported-provider', 'x@example.com', 'needs-reauth', { provider: 'google', framework: 'gemini-cli' } as Partial<SubscriptionAccount>),
    ];
    const { runtime, ledger, enrollment } = build(accounts, [incident(11, 'no-profile'), incident(12, 'admissible')]);
    const blockers = await runtime.blockers();
    expect(blockers).toEqual([
      { accountId: 'no-incident', machineId: 'machine-1', framework: 'claude-code', reason: 'no-open-incident' },
      { accountId: 'no-profile', machineId: 'machine-1', framework: 'claude-code', reason: 'profile-unresolved' },
    ]);
    // Read-only: no repair row, no ledger write, no login started.
    expect(runtime.store.list()).toEqual([]);
    expect(ledger.recordStatus).not.toHaveBeenCalled();
    expect(enrollment.start).not.toHaveBeenCalled();
    // The admissible account really is admitted by the same tick the blockers read mirrors.
    await runtime.service.tick();
    expect(runtime.store.list().map((e) => e.accountId)).toEqual(['admissible']);
    // Once its repair row exists, the episode itself carries the state: no duplicate blocker.
    expect((await runtime.blockers()).map((b) => b.accountId)).toEqual(['no-incident', 'no-profile']);
    runtime.close();
  });

  it('names device-limit-benched for a benched account, with or without an open incident (codex-device-limit-tripwire §8)', async () => {
    const benched = { statusCause: 'codex-device-limit' as const, deviceLimitSince: '2026-10-31T12:00:00Z' };
    const accounts = [
      account('benched-no-incident', 'dawn@example.com', 'needs-reauth', benched),
      // Would otherwise be admissible (incident + dedicated profile): the bench still names the reason.
      account('benched-admissible', 'has-profile@example.com', 'needs-reauth', benched),
      account('benched-codex', 'codex@example.com', 'needs-reauth', { ...benched, provider: 'openai', framework: 'codex-cli' }),
      // A restored account with a stale cause is not needs-reauth: not listed.
      account('restored', 'ok@example.com', 'active', benched),
    ];
    const { runtime, ledger, enrollment } = build(accounts, [incident(21, 'benched-admissible'), incident(22, 'benched-codex')]);
    expect(await runtime.blockers()).toEqual([
      { accountId: 'benched-no-incident', machineId: 'machine-1', framework: 'claude-code', reason: 'device-limit-benched' },
      { accountId: 'benched-admissible', machineId: 'machine-1', framework: 'claude-code', reason: 'device-limit-benched' },
      { accountId: 'benched-codex', machineId: 'machine-1', framework: 'codex-cli', reason: 'device-limit-benched' },
    ]);
    // Admission agrees: the tick starts no repair for any benched account.
    await runtime.service.tick();
    expect(runtime.store.list()).toEqual([]);
    expect(ledger.recordStatus).not.toHaveBeenCalled();
    expect(enrollment.start).not.toHaveBeenCalled();
    runtime.close();
  });

  it('endForDeviceLimit ends this machine\'s live repair for the account (runtime wiring)', async () => {
    const { runtime } = build([account('admissible', 'has-profile@example.com', 'needs-reauth')], [incident(31, 'admissible')]);
    await runtime.service.tick();
    const [ep] = runtime.store.list();
    expect(ep).toMatchObject({ accountId: 'admissible', state: 'suggested' });
    expect(await runtime.endForDeviceLimit('admissible')).toEqual([{ id: ep!.id, ended: true }]);
    expect(runtime.store.get(ep!.id)).toMatchObject({ state: 'refused', failureClass: 'device-limit' });
    expect(await runtime.endForDeviceLimit('admissible')).toEqual([]);
    runtime.close();
  });

  it('is exposed on the route context the server wires (wiring integrity)', async () => {
    const { runtime } = build([account('no-incident', 'dawn@example.com', 'needs-reauth')], []);
    const ctx = subscriptionReloginRouteContext(runtime);
    expect(typeof ctx.blockers).toBe('function');
    expect((await ctx.blockers()).map((b) => b.reason)).toEqual(['no-open-incident']);
    runtime.close();
  });
});
