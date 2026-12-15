/**
 * Skill-driven sign-in repair, integration tier (spec skill-driven-signin-repair):
 *  - the production-shaped runtime drives an episode through the agent-session helper (a fake
 *    session that posts the code the way a real helper would) to server-verified success;
 *  - this path honors unattended mode for an opted-in identity (spec
 *    relogin-unattended-agent-session-and-slow-retry); a missing helper account hands off to the operator;
 *  - a failed repair retries itself slowly while the incident stays open, bounded per incident;
 *  - the code route through the REAL middleware stack (CORS + bearer auth + JSON parser):
 *    loopback + per-episode token, no bearer needed, strict body, no CORS.
 */
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PlaywrightSeatLease } from '../../src/core/PlaywrightSeatLease.js';
import { createSubscriptionReloginRuntime } from '../../src/core/SubscriptionReloginRuntime.js';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware, corsMiddleware } from '../../src/server/middleware.js';
import type { SubscriptionAccount, SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import type { SubscriptionLoginEpisode, SubscriptionLoginLedger } from '../../src/core/SubscriptionLoginLedger.js';
import type { EnrollmentWizard } from '../../src/core/EnrollmentWizard.js';
import type { QuotaPoller } from '../../src/core/QuotaPoller.js';
import type { IdentityOracle } from '../../src/core/CredentialLocationLedger.js';
import type { PlaywrightProfileRegistry } from '../../src/core/PlaywrightProfileRegistry.js';
import type { ClaudePasteBackController } from '../../src/core/ClaudePasteBackController.js';
import type { ReloginBrowserPort } from '../../src/core/AnthropicReloginBrowserDriver.js';

// The episode runtime runs real timers and a spawned helper; under a loaded verify
// machine the default 1 s vi.waitFor limit expires before the state lands (failed
// PR 3072's run at line 545 on 2026-11-15 while the product behaved correctly).
const WAIT = { timeout: 15_000, interval: 50 };

const dirs: string[] = [];
const servers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const close of servers.splice(0)) await close();
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'relogin-agent-session integration cleanup' });
});

const CODE = 'c'.repeat(30) + '#' + 'd'.repeat(30);

function world(opts: { helperAccounts?: Array<Partial<SubscriptionAccount>>; mode?: 'approval' | 'unattended';
  codexCli?: 'signed-in' | 'signed-out'; codexSource?: 'codex-app-server' | 'codex-rollout'; helperPostsCode?: boolean;
  brokenFramework?: 'claude-code' | 'codex-cli'; codexLiveReadAvailable?: boolean; identities?: string[];
  offsetMs?: { value: number }; hardLine?: string; backupCodes?: string; sharedBackupName?: boolean;
  fixedPage?: 'success' | 'google-backup-code-entry';
  /** Quiet hours for approval re-offers. Tests default to OFF so they never depend on the wall-clock time of day. */
  quietHours?: { startHour: number; endHour: number } | null;
  /** Spec relogin-last-resort-model: a last-resort model port whose availability the test controls. */
  lastResort?: { available: boolean };
  /** codex-device-limit-tripwire §4: the runtime's device-limit callback. */
  onDeviceLimitStopped?: (accountId: string) => void;
  deviceLimitHold?: (accountId: string) => boolean;
  onTerminal?: (...args: unknown[]) => unknown } = {}) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relogin-agent-session-')); dirs.push(stateDir);
  const userDataDir = path.join(stateDir, 'browser-profile'); fs.mkdirSync(userDataDir);
  const accounts = new Map<string, SubscriptionAccount>();
  const broken: SubscriptionAccount = { id: 'acct-broken', nickname: 'Broken', email: 'person@example.com',
    provider: opts.brokenFramework === 'codex-cli' ? 'openai' : 'anthropic', framework: opts.brokenFramework ?? 'claude-code', configHome: path.join(stateDir, 'slot-broken'), status: 'needs-reauth', enrolledAt: '2026-01-01T00:00:00Z', version: 1 };
  accounts.set(broken.id, broken);
  for (const [i, extra] of (opts.helperAccounts ?? [{}]).entries()) {
    const acct: SubscriptionAccount = { id: `acct-helper-${i}`, nickname: `Helper ${i}`, email: `helper${i}@example.com`,
      provider: 'anthropic', framework: 'claude-code', configHome: path.join(stateDir, `slot-helper-${i}`), status: 'active',
      enrolledAt: '2026-01-01T00:00:00Z', version: 1, ...extra } as SubscriptionAccount;
    accounts.set(acct.id, acct);
  }
  let source: SubscriptionLoginEpisode = { id: 81, accountId: broken.id, machineId: 'machine-1', openedAt: '2026-09-25T00:00:00Z',
    closedAt: null, causeClass: 'exchange-failed', corroboration: 'exchange-corroborated', outcome: null, provenance: 'observed' };
  const pool = { getAvailability: () => ({ state: 'ready' }), get: (id: string) => accounts.has(id) ? { ...accounts.get(id)! } : null,
    list: () => [...accounts.values()].map((a) => ({ ...a })),
    update: vi.fn((id: string, patch: Partial<SubscriptionAccount>) => { const next = { ...accounts.get(id)!, ...patch }; accounts.set(id, next); return next; }),
  } as unknown as SubscriptionPool;
  const ledger = { listEpisodes: () => [{ ...source }], recordStatus: vi.fn(() => {
    source = { ...source, closedAt: '2026-09-25T01:00:00Z', outcome: 'resolved' }; return { changed: true, episodeId: source.id };
  }) } as unknown as SubscriptionLoginLedger;
  let pending: any = null;
  const enrollment = { getById: () => pending, abandon: vi.fn(() => { if (pending) pending = { ...pending, status: 'abandoned' }; return pending; }),
    refresh: vi.fn(), start: vi.fn(async () => (pending = {
    id: broken.id, label: broken.nickname, provider: 'anthropic', framework: 'claude-code', kind: 'url-code-paste',
    configHome: broken.configHome, verificationUrl: 'https://claude.ai/oauth/authorize?code=true', ttlExpiresAt: new Date(Date.now() + (opts.offsetMs?.value ?? 0) + 30 * 60_000).toISOString(),
    status: 'pending', reissueCount: 0, createdAt: new Date(Date.now() + (opts.offsetMs?.value ?? 0)).toISOString(), updatedAt: '', version: 1 })) } as unknown as EnrollmentWizard;
  const profiles = { resolve: () => ({ profile: { id: 'profile-1' }, dirExists: true }), listProfiles: () => [{
    id: 'profile-1', userDataDir, description: '', isDefault: false, createdAt: '', dirExists: true,
    accounts: [{ service: 'google', identity: broken.email, owner: 'operator', vaultRefs: ['google_password_person'],
      vaultBindings: { password: 'google_password_person', ...(opts.backupCodes !== undefined ? { backupCode: opts.sharedBackupName ? 'google_password_person' : 'google_backup_codes_person' } : {}) },
      loginMethod: 'password', lastAsserted: true, lastVerifiedAt: null, note: '', danglingRefs: [] }] }] } as unknown as PlaywrightProfileRegistry;
  const loginChecks = new Map<string, 'ok' | 'signed-out' | 'unavailable'>();
  const pollAccount = vi.fn(async (acct: SubscriptionAccount) => ({
    source: acct.framework === 'codex-cli' ? (opts.codexSource ?? 'codex-app-server') : 'oauth-usage-endpoint-fallback',
    measuredAt: new Date().toISOString(), fiveHour: { utilizationPct: 10, resetsAt: '' } }));
  const pasteBack = { finish: vi.fn(async () => 'complete') } as unknown as ClaudePasteBackController;
  const tmux = new Map<string, boolean>();
  let runtime!: ReturnType<typeof createSubscriptionReloginRuntime>;
  const spawn = vi.fn(async (input: { name: string; prompt: string }) => {
    const tmuxSession = `proj-${input.name}`;
    tmux.set(tmuxSession, true);
    if (opts.hardLine) {
      const token = /X-Relogin-Helper-Token: ([A-Za-z0-9_-]+)/.exec(input.prompt)![1]!;
      const episodeId = input.name.slice('relogin-'.length);
      setTimeout(() => { runtime.helper!.submit(episodeId, token, { notify: 'hard-line', line: opts.hardLine }); }, 20);
    } else if (opts.helperPostsCode !== false) {
      // The fake helper does what section 3 does at the end: post the code with its token.
      const token = /X-Relogin-Helper-Token: ([A-Za-z0-9_-]+)/.exec(input.prompt)![1]!;
      const episodeId = input.name.slice('relogin-'.length);
      setTimeout(() => { runtime.helper!.submit(episodeId, token, { code: CODE }); }, 20);
    } else {
      setTimeout(() => tmux.set(tmuxSession, false), 20); // exits without finishing
    }
    return tmuxSession;
  });
  const kill = vi.fn((tmuxSession: string) => { tmux.set(tmuxSession, false); });
  const navigateCalls: string[][] = [];
  // The server-side driver's browser for a last-resort drive: a page the fixed table cannot
  // read first (the agent must choose a control), then the success page.
  let fallbackClicked = false;
  const fallbackBrowser: ReloginBrowserPort = { open: vi.fn(async () => {}), snapshot: vi.fn(async () => ({
    origin: 'https://claude.ai', pageClass: fallbackClicked ? 'success' as const : 'unknown' as const, expectedAccountVisible: true,
    hasGoogleSignIn: false, hasNext: false, hasAuthorize: false, requestedScopes: [] as string[],
  })), chooseExpectedAccount: vi.fn(), fillPublic: vi.fn(), fillSecret: vi.fn(), click: vi.fn(),
  readPasteCode: vi.fn(async () => CODE), wait: vi.fn(), close: vi.fn(async () => {}),
  observeControls: vi.fn(async () => ({ title: 'Review our new terms', path: '/terms',
    controls: [{ n: 1, text: 'Review our new terms', identities: [] }, { n: 2, text: 'I agree and continue', identities: [] }], inputKinds: [] })),
  clickControl: vi.fn(async () => { fallbackClicked = true; }) };
  // The fixed driver's browser for an unattended backup-bound account: one fixed page.
  const fixedBrowser: ReloginBrowserPort = { open: vi.fn(async () => {}), snapshot: vi.fn(async () => ({
    origin: opts.fixedPage === 'google-backup-code-entry' ? 'https://accounts.google.com' : 'https://claude.ai',
    pageClass: opts.fixedPage ?? 'success', expectedAccountVisible: true,
    hasGoogleSignIn: false, hasNext: false, hasAuthorize: false, requestedScopes: [] as string[],
  })), chooseExpectedAccount: vi.fn(), fillPublic: vi.fn(), fillSecret: vi.fn(), click: vi.fn(),
  readPasteCode: vi.fn(async () => CODE), wait: vi.fn(), close: vi.fn(async () => {}) } as unknown as ReloginBrowserPort;
  const resolvedNames: string[] = [];
  const lastResortPort = { available: vi.fn(() => opts.lastResort?.available === true), beginDrive: vi.fn(), endDrive: vi.fn(),
    status: () => ({ available: true as const, keyName: 'relogin_last_resort_anthropic_api_key', model: 'fast' as const, callsToday: 0,
      maxCallsPerDay: 300, callsThisDrive: 0, maxCallsPerDrive: 60, driveEpisodeId: null, preferredThisDrive: false, lastUsedAt: null, lastError: null, capRefusals: 0 }) };
  runtime = createSubscriptionReloginRuntime({ stateDir, projectDir: stateDir, machineId: 'machine-1', mode: opts.mode ?? 'approval',
    unattendedPolicy: { identities: opts.identities ?? [broken.email], minimumSuccessfulRepairs: 0, minimumEvidenceDays: 0 },
    slowRetry: { quietHours: opts.quietHours === undefined ? null : opts.quietHours },
    ...(opts.offsetMs ? { now: () => Date.now() + opts.offsetMs!.value } : {}),
    pool, ledger, enrollment, profiles,
    quotaPoller: { pollAccount, loginCheck: (id: string) => loginChecks.get(id) ?? 'unavailable' } as unknown as QuotaPoller,
    identityOracle: { resolveSlotTenant: vi.fn(async () => ({ email: broken.email })) } as unknown as IdentityOracle,
    pasteBack,
    // The server-side driver's browser: opened ONLY by a last-resort drive (spec relogin-last-resort-model).
    createBrowser: () => {
      if (opts.fixedPage) return fixedBrowser;
      if (!opts.lastResort?.available) throw new Error('the driver browser must not open on the agent-session path');
      return fallbackBrowser;
    },
    resolveSecret: async (name: string) => { resolvedNames.push(name); return name === 'google_backup_codes_person' ? (opts.backupCodes ?? null) : null; },
    supervise: async ({ allowedActions }) => {
      if (!opts.lastResort?.available) throw new Error('no supervisor on this path');
      return allowedActions[0]!;
    },
    // The fake agent: takes the "I agree and continue" control when offered, else the first offer.
    navigate: async (input) => { navigateCalls.push(input.offered); return input.offered.includes('click:2') ? 'click:2' : (input.offered[0] ?? 'give-up'); },
    ...(opts.lastResort ? { lastResort: lastResortPort } : {}),
    ...(opts.codexLiveReadAvailable !== undefined ? { codexLiveReadAvailable: opts.codexLiveReadAvailable } : {}),
    ...(opts.onDeviceLimitStopped ? { onDeviceLimitStopped: opts.onDeviceLimitStopped } : {}),
    ...(opts.deviceLimitHold ? { deviceLimitHold: opts.deviceLimitHold } : {}),
    ...(opts.onTerminal ? { onTerminal: opts.onTerminal as never } : {}),
    navigation: 'agent-session', seatLease: new PlaywrightSeatLease({ filePath: path.join(stateDir, 'seat-lease.json') }),
    helperSession: { spawn, kill, isAlive: (t) => tmux.get(t) === true, listHelpers: () => [], hasCapacity: () => true, serverPort: 4042,
      codexLoginStatus: async () => opts.codexCli ?? 'signed-in', timing: { pollMs: 10, startGraceMs: 0, exitSettleMs: 0 } },
  });
  return { runtime, spawn, kill, pasteBack, pollAccount, accounts, broken, loginChecks, enrollment, fallbackBrowser, lastResortPort, navigateCalls, fixedBrowser, resolvedNames,
    replaceLogin: (patch: Record<string, unknown>) => { pending = { ...pending, ...patch }; } };
}

describe('agent-session sign-in repair runtime', () => {
  it('drives an approved repair through a pinned helper session to SERVER-verified success', async () => {
    const w = world();
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    expect(episode.state).toBe('suggested');
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(w.spawn).toHaveBeenCalledTimes(1);
    expect(w.spawn.mock.calls[0]![0]).toMatchObject({ name: `relogin-${episode.id}`,
      seat: { accountId: 'acct-helper-0', framework: 'claude-code' } });
    expect(w.spawn.mock.calls[0]![0].prompt).toContain('google_password_person');
    expect(w.pasteBack.finish).toHaveBeenCalledWith(expect.anything(), CODE, expect.any(AbortSignal));
    expect(w.kill).toHaveBeenCalledWith(`proj-relogin-${episode.id}`);
    const events = w.runtime.store.listEvents(episode.id).map((e) => e.eventClass);
    expect(events).toContain('agent-session-drive-started');
    expect(events).toContain('authenticated-use-verified');
    expect(w.accounts.get('acct-broken')!.status).toBe('active');
    w.runtime.close();
  });

  it('an open repair on a cell later verified healthy by another path is closed as resolved-elsewhere, with an audit event', async () => {
    const w = world({ helperAccounts: [{ status: 'needs-reauth' }] as never }); // no helper ⇒ waits on the operator
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('waiting-operator-only'), WAIT);
    // The operator signs the account in by hand. Pool says active, but no verified read yet ⇒ stays open.
    w.accounts.set('acct-broken', { ...w.accounts.get('acct-broken')!, status: 'active' });
    await w.runtime.service.tick();
    expect(w.runtime.store.get(episode.id)?.state).toBe('waiting-operator-only');
    // The poller's authenticated read (identity reconciled, no drift) verifies the cell.
    w.loginChecks.set('acct-broken', 'ok');
    await w.runtime.service.tick();
    expect(w.runtime.store.get(episode.id)).toMatchObject({ state: 'cancelled', failureClass: 'resolved-elsewhere' });
    expect(w.runtime.store.listEvents(episode.id).map((e) => e.eventClass)).toContain('resolved-elsewhere');
    w.runtime.close();
  });

  it('unattended mode + an opted-in identity: the repair starts with NO tap and reaches server-verified success', async () => {
    const w = world({ mode: 'unattended' });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    expect(episode.mode).toBe('unattended');
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(w.spawn).toHaveBeenCalledTimes(1);
    const events = w.runtime.store.listEvents(episode.id).map((e) => e.eventClass);
    expect(events).toContain('unattended-policy-approved');
    expect(events).not.toContain('operator-approved');
    expect(w.accounts.get('acct-broken')!.status).toBe('active');
    w.runtime.close();
  });

  it('UPGRADE HEAL: a stuck approval-mode suggestion for a listed identity is re-admitted and runs with no tap', async () => {
    const w = world({ mode: 'unattended' });
    // The pre-upgrade row: same incident, forced-approval digest.
    const stale = w.runtime.store.suggest({ sourceEpisodeId: 81, accountId: 'acct-broken', machineId: 'machine-1', mode: 'approval',
      inputDigest: `sha256:${'f'.repeat(64)}`, profileId: 'profile-1', framework: 'claude-code', provider: 'anthropic', loginMethod: 'password' });
    await w.runtime.service.tick();
    await vi.waitFor(() => expect(w.runtime.store.get(stale.id)?.state).toBe('succeeded'), WAIT);
    expect(w.runtime.store.get(stale.id)!.mode).toBe('unattended');
    expect(w.runtime.store.listEvents(stale.id).map((e) => e.eventClass)).toEqual(
      expect.arrayContaining(['candidate-readmitted-inputs-changed', 'unattended-policy-approved']));
    w.runtime.close();
  });

  it('an operator tap on a suggestion whose inputs changed (before the scan healed it) re-admits and runs, never digest-mismatches', async () => {
    const w = world({ mode: 'approval', identities: [] });
    const stale = w.runtime.store.suggest({ sourceEpisodeId: 81, accountId: 'acct-broken', machineId: 'machine-1', mode: 'approval',
      inputDigest: `sha256:${'e'.repeat(64)}`, profileId: 'profile-1', framework: 'claude-code', provider: 'anthropic', loginMethod: 'password' });
    const approved = await w.runtime.service.approve(stale.id);
    expect(approved.state).toBe('approved');
    await vi.waitFor(() => expect(w.runtime.store.get(stale.id)?.state).toBe('succeeded'), WAIT);
    w.runtime.close();
  });

  it('unattended mode but the identity is NOT on the list: still waits for the one tap', async () => {
    const w = world({ mode: 'unattended', identities: ['someone-else@example.com'] });
    await w.runtime.service.tick();
    expect(w.runtime.store.list()[0]).toMatchObject({ state: 'suggested', mode: 'approval' });
    expect(w.spawn).not.toHaveBeenCalled();
    w.runtime.close();
  });

  it('a failed unattended repair retries itself slowly (6 h, then 24 h), at most 3 times per incident', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'unattended', helperPostsCode: false, offsetMs: clock });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
    expect(w.spawn).toHaveBeenCalledTimes(1);
    for (const [retry, hours] of [[1, 6], [2, 24], [3, 24]] as const) {
      await w.runtime.service.tick(); // records when the next try is due (visible on the dashboard)
      const scheduled = w.runtime.store.get(id)!;
      expect(scheduled.state).toBe('failed');
      expect(Date.parse(scheduled.nextAttemptAt!) - Date.parse(scheduled.finishedAt!)).toBe(hours * 60 * 60_000);
      await w.runtime.service.tick(); // not due yet: nothing happens
      expect(w.spawn).toHaveBeenCalledTimes(retry);
      clock.value = Date.parse(scheduled.nextAttemptAt!) - Date.now() + 1_000;
      await w.runtime.service.tick();
      await vi.waitFor(() => expect(w.spawn).toHaveBeenCalledTimes(retry + 1), WAIT);
      await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
      expect(w.runtime.store.get(id)!.slowRetryCount).toBe(retry);
      expect(w.runtime.store.listEvents(id).map((e) => e.eventClass)).toContain('slow-retry-approved');
    }
    // Cap reached: no further schedule, no further spawn, however long it waits.
    await w.runtime.service.tick();
    expect(w.runtime.store.get(id)!.nextAttemptAt).toBeNull();
    clock.value += 30 * 24 * 60 * 60_000;
    await w.runtime.service.tick();
    await w.runtime.service.tick();
    expect(w.spawn).toHaveBeenCalledTimes(4);
    w.runtime.close();
  });

  it('never releases a sign-in the operator started after the failure: the retry waits instead', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'unattended', helperPostsCode: false, offsetMs: clock });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
    expect(w.runtime.store.get(id)!.loginCreatedAt).not.toBeNull();
    await w.runtime.service.tick();
    const due = Date.parse(w.runtime.store.get(id)!.nextAttemptAt!);
    // The operator taps Sign in on the dashboard: a NEW login replaces the repair's own.
    w.replaceLogin({ createdAt: new Date(due - 60_000).toISOString(), status: 'pending' });
    clock.value = due - Date.now() + 1_000;
    await w.runtime.service.tick();
    expect((w.enrollment as unknown as { abandon: ReturnType<typeof vi.fn> }).abandon).not.toHaveBeenCalled();
    const ep = w.runtime.store.get(id)!;
    expect(ep).toMatchObject({ state: 'failed', slowRetryCount: 0 });
    expect(Date.parse(ep.nextAttemptAt!)).toBeGreaterThan(due); // pushed one delay later, not a tight loop
    expect(w.spawn).toHaveBeenCalledTimes(1);
    w.runtime.close();
  });

  it('a helper that reports a device-limit page ends the repair failed/device-limit: reported, not retried while suspected, no notice, not a hard line', async () => {
    const clock = { value: 0 };
    const onDeviceLimitStopped = vi.fn();
    const onTerminal = vi.fn(async () => undefined);
    const held = new Set<string>();
    const w = world({ mode: 'unattended', hardLine: 'device-limit', offsetMs: clock, onDeviceLimitStopped, onTerminal,
      deviceLimitHold: (accountId) => held.has(accountId) });
    onDeviceLimitStopped.mockImplementation((accountId: string) => { held.add(accountId); });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
    expect(w.runtime.store.get(id)!.failureClass).toBe('device-limit');
    expect(w.runtime.store.listEvents(id)[0]).toMatchObject({ eventClass: 'device-limit-stopped' });
    expect(onDeviceLimitStopped).toHaveBeenCalledTimes(1);
    expect(onDeviceLimitStopped).toHaveBeenCalledWith('acct-broken');
    for (let i = 0; i < 4; i++) { clock.value += 30 * 60 * 60_000; await w.runtime.service.tick(); }
    expect(w.runtime.store.get(id)).toMatchObject({ state: 'failed', slowRetryCount: 0, nextAttemptAt: null });
    expect(w.spawn).toHaveBeenCalledTimes(1);
    expect(onTerminal).not.toHaveBeenCalled();
    const evidence = w.runtime.store.getUnattendedEvidence('acct-broken', 'machine-1', 'anthropic', 'claude-code', 'password');
    expect(evidence.helperHardLines).toBe(0);
    w.runtime.close();
  });

  it('a helper that reports a CAPTCHA hands the repair to the operator, and no slow retry ever drives it again', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'unattended', hardLine: 'captcha', offsetMs: clock });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('waiting-operator-only'), WAIT);
    expect(w.runtime.store.get(id)!.failureClass).toBe('agent-hard-line');
    for (let i = 0; i < 4; i++) { clock.value += 30 * 60 * 60_000; await w.runtime.service.tick(); }
    expect(w.runtime.store.get(id)).toMatchObject({ state: 'waiting-operator-only', slowRetryCount: 0, nextAttemptAt: null });
    expect(w.spawn).toHaveBeenCalledTimes(1);
    // The NEXT incident for this account × machine is held at approval until a verified success.
    w.runtime.store.cancel(id);
    await w.runtime.service.tick();
    // The operator cancel is only ever followed by a re-offer that needs a tap (the hold changed the inputs).
    expect(w.runtime.store.list().find((e) => e.id === id)).toMatchObject({ state: 'suggested', mode: 'approval' });
    expect(w.spawn).toHaveBeenCalledTimes(1);
    const evidence = w.runtime.store.getUnattendedEvidence('acct-broken', 'machine-1', 'anthropic', 'claude-code', 'password');
    expect(evidence.helperHardLines).toBe(1);
    w.runtime.close();
  });

  it('unattended + a bound backup code: no helper session; the fixed driver repairs it with NO tap and never resolves the backup entry', async () => {
    const w = world({ mode: 'unattended', backupCodes: '11112222 33334444 55556666 77778888 99990000', fixedPage: 'success' });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    expect(episode.mode).toBe('unattended');
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(w.spawn).not.toHaveBeenCalled();
    expect(w.fixedBrowser.open).toHaveBeenCalled();
    expect(w.resolvedNames).not.toContain('google_backup_codes_person');
    const events = w.runtime.store.listEvents(episode.id).map((e) => e.eventClass);
    expect(events).toContain('browser-drive-started');
    expect(events).not.toContain('agent-session-drive-started');
    expect(events).not.toContain('operator-approved');
    w.runtime.close();
  });

  it('unattended + a bound backup code: a backup-code page stops the fixed driver, goes to the operator, and is never retried', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'unattended', backupCodes: '11112222 33334444 55556666 77778888 99990000', fixedPage: 'google-backup-code-entry', offsetMs: clock });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('waiting-operator-only'), WAIT);
    expect(w.runtime.store.get(id)).toMatchObject({ failureClass: 'agent-hard-line' });
    for (let i = 0; i < 2; i++) { clock.value += 30 * 60 * 60_000; await w.runtime.service.tick(); }
    expect(w.runtime.store.get(id)).toMatchObject({ state: 'waiting-operator-only', slowRetryCount: 0, nextAttemptAt: null });
    expect(w.spawn).not.toHaveBeenCalled();
    expect(w.fixedBrowser.fillSecret).not.toHaveBeenCalledWith('backup-code', expect.anything());
    expect(w.resolvedNames).not.toContain('google_backup_codes_person');
    w.runtime.close();
  });

  it('a backup entry that shares its vault name with another binding stays on explicit approval', async () => {
    const w = world({ mode: 'unattended', backupCodes: '11112222 33334444 55556666 77778888 99990000', sharedBackupName: true, fixedPage: 'success' });
    await w.runtime.service.tick();
    expect(w.runtime.store.list()[0]).toMatchObject({ state: 'suggested', mode: 'approval' });
    expect(w.spawn).not.toHaveBeenCalled();
    expect(w.fixedBrowser.open).not.toHaveBeenCalled();
    w.runtime.close();
  });

  it('a LEGACY failed row (no recorded login) is re-offered and the operator\'s approval then runs despite its own leftover login', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'approval', helperPostsCode: false, offsetMs: clock });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await w.runtime.service.approve(id);
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
    // Simulate a row from before the column existed.
    const { default: Database } = await import('better-sqlite3');
    const db = new Database(w.runtime.store.dbPath);
    db.prepare('UPDATE repair_episodes SET loginCreatedAt=NULL WHERE id=?').run(id);
    db.close();
    expect(w.runtime.store.get(id)!.loginCreatedAt).toBeNull();
    await w.runtime.service.tick();
    clock.value = Date.parse(w.runtime.store.get(id)!.nextAttemptAt!) - Date.now() + 1_000;
    await w.runtime.service.tick();
    expect(w.runtime.store.get(id)).toMatchObject({ state: 'suggested', slowRetryCount: 1 });
    expect(w.runtime.store.get(id)!.loginCreatedAt).not.toBeNull(); // pinned before the window was cleared
    await expect(w.runtime.service.approve(id)).resolves.toMatchObject({ state: 'approved' });
    w.runtime.close();
  });

  it('quiet hours (on purpose, pinned clock): a re-offer due at 01:00 local waits until 08:00 local', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'approval', helperPostsCode: false, offsetMs: clock, quietHours: { startHour: 23, endHour: 8 } });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await w.runtime.service.approve(id);
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
    await w.runtime.service.tick();
    const due = Date.parse(w.runtime.store.get(id)!.nextAttemptAt!);
    // Pin "now" to 01:00 local on the day after the due time (always past due, always inside the window).
    const night = new Date(due); night.setDate(night.getDate() + 1); night.setHours(1, 0, 0, 0);
    clock.value = night.getTime() - Date.now();
    await w.runtime.service.tick();
    const held = w.runtime.store.get(id)!;
    expect(held).toMatchObject({ state: 'failed', slowRetryCount: 0 });
    expect(new Date(held.nextAttemptAt!).getHours()).toBe(8);
    // At 08:00 + 1 min local it is re-offered.
    clock.value = Date.parse(held.nextAttemptAt!) + 60_000 - Date.now();
    await w.runtime.service.tick();
    expect(w.runtime.store.get(id)).toMatchObject({ state: 'suggested', slowRetryCount: 1 });
    w.runtime.close();
  });

  it('a failed approval-mode repair is re-offered for one tap after the delay, never started on its own', async () => {
    const clock = { value: 0 };
    const w = world({ mode: 'approval', helperPostsCode: false, offsetMs: clock });
    await w.runtime.service.tick();
    const id = w.runtime.store.list()[0]!.id;
    await w.runtime.service.approve(id);
    await vi.waitFor(() => expect(w.runtime.store.get(id)?.state).toBe('failed'), WAIT);
    await w.runtime.service.tick();
    const due = w.runtime.store.get(id)!.nextAttemptAt!;
    clock.value = Date.parse(due) - Date.now() + 1_000;
    await w.runtime.service.tick();
    expect(w.runtime.store.get(id)).toMatchObject({ state: 'suggested', mode: 'approval', slowRetryCount: 1, attemptCount: 0 });
    expect(w.spawn).toHaveBeenCalledTimes(1);
    w.runtime.close();
  });

  it('no other healthy account ⇒ waiting-operator-only / no-healthy-seat, never a helper on the repaired account', async () => {
    const w = world({ helperAccounts: [{ status: 'needs-reauth' }, { fiveHour: undefined, lastQuota: { sevenDay: { utilizationPct: 100, resetsAt: '' } } }] as never });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('waiting-operator-only'), WAIT);
    expect(w.runtime.store.get(episode.id)).toMatchObject({ failureClass: 'no-healthy-seat', attemptCount: 0 });
    expect(w.spawn).not.toHaveBeenCalled();
    w.runtime.close();
  });

  // Spec relogin-last-resort-model: the one-subscription case.
  it('no other healthy account + the last-resort model available ⇒ the server-side driver runs the repair to verified success; no helper, audit says last-resort-drive-started', async () => {
    const w = world({ helperAccounts: [{ status: 'needs-reauth' }] as never, lastResort: { available: true } });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(w.spawn).not.toHaveBeenCalled();
    expect(w.fallbackBrowser.open).toHaveBeenCalledWith('https://claude.ai/oauth/authorize?code=true');
    expect(w.lastResortPort.beginDrive).toHaveBeenCalledWith(episode.id);
    expect(w.lastResortPort.endDrive).toHaveBeenCalledWith(episode.id);
    const events = w.runtime.store.listEvents(episode.id).map((e) => e.eventClass);
    expect(events).toContain('last-resort-drive-started');
    expect(events).not.toContain('agent-session-drive-started');
    expect(events).toContain('authenticated-use-verified');
    expect(w.accounts.get('acct-broken')!.status).toBe('active');
    expect(w.pasteBack.finish).toHaveBeenCalledTimes(1); // the server-side driver's own code hand-off, unchanged
    // Agent navigation really ran: the first page is one the fixed table cannot read, the agent
    // chose a control from the offered list, and the driver clicked it.
    expect(w.navigateCalls.length).toBeGreaterThan(0);
    expect(w.navigateCalls[0]).toEqual(expect.arrayContaining(['click:1', 'click:2']));
    expect(w.fallbackBrowser.clickControl).toHaveBeenCalled();
    w.runtime.close();
  });

  it('no other healthy account + the last-resort model NOT available (no key) ⇒ no-healthy-seat exactly as before', async () => {
    const w = world({ helperAccounts: [{ status: 'needs-reauth' }] as never, lastResort: { available: false } });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('waiting-operator-only'), WAIT);
    expect(w.runtime.store.get(episode.id)).toMatchObject({ failureClass: 'no-healthy-seat', attemptCount: 0 });
    expect(w.spawn).not.toHaveBeenCalled();
    expect(w.fallbackBrowser.open).not.toHaveBeenCalled();
    expect(w.lastResortPort.beginDrive).not.toHaveBeenCalled();
    w.runtime.close();
  });

  it('with a healthy helper account the last-resort model is never used: the helper session runs the repair', async () => {
    const w = world({ lastResort: { available: true } });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(w.spawn).toHaveBeenCalledTimes(1);
    expect(w.fallbackBrowser.open).not.toHaveBeenCalled();
    expect(w.lastResortPort.beginDrive).not.toHaveBeenCalled();
    expect(w.runtime.store.listEvents(episode.id).map((e) => e.eventClass)).toContain('agent-session-drive-started');
    w.runtime.close();
  });

  it('the last-resort state is on GET /subscription-relogin (never a key); available:false when unconfigured', async () => {
    for (const available of [true, false]) {
      const w = world({ lastResort: { available } });
      const { subscriptionReloginRouteContext } = await import('../../src/core/SubscriptionReloginRuntime.js');
      const ctx = subscriptionReloginRouteContext(w.runtime);
      expect(ctx.lastResortStatus()).toMatchObject(available
        ? { available: true, model: 'fast', maxCallsPerDay: 300 }
        : { available: false });
      expect(JSON.stringify(ctx.lastResortStatus())).not.toMatch(/sk-ant/);
      w.runtime.close();
    }
  });

  // Two accounts, two providers: the other account runs the helper whichever provider it is.
  it('a CLAUDE repair with only a Codex account to spare runs its helper on the Codex seat', async () => {
    const w = world({ helperAccounts: [{ provider: 'openai', framework: 'codex-cli' }] as never, codexCli: 'signed-in', codexSource: 'codex-app-server' });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    expect(episode).toMatchObject({ provider: 'anthropic', framework: 'claude-code' });
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(w.spawn.mock.calls[0]![0].seat).toMatchObject({ accountId: 'acct-helper-0', framework: 'codex-cli' });
    expect(w.spawn.mock.calls[0]![0].seat.accountId).not.toBe('acct-broken');
    w.runtime.close();
  });

  it('a CODEX repair with only a Claude account to spare runs its helper on the Claude seat', async () => {
    const w = world({ brokenFramework: 'codex-cli', helperAccounts: [{}] as never });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    expect(episode).toMatchObject({ provider: 'openai', framework: 'codex-cli' });
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.spawn).toHaveBeenCalledTimes(1), WAIT);
    expect(w.spawn.mock.calls[0]![0].seat).toMatchObject({ accountId: 'acct-helper-0', framework: 'claude-code' });
    await vi.waitFor(() => expect(['succeeded', 'failed', 'waiting-operator-only']).toContain(w.runtime.store.get(episode.id)?.state), WAIT);
    w.runtime.close();
  });

  it('a Codex helper account counts only with a signed-in CLI check AND a live app-server read', async () => {
    const codex = [{ provider: 'openai', framework: 'codex-cli' }] as never;
    for (const [cli, src] of [['signed-out', 'codex-app-server'], ['signed-in', 'codex-rollout']] as const) {
      const w = world({ helperAccounts: codex, codexCli: cli, codexSource: src });
      await w.runtime.service.tick();
      const episode = w.runtime.store.list()[0]!;
      await w.runtime.service.approve(episode.id);
      await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('waiting-operator-only'), WAIT);
      w.runtime.close();
    }
    const ok = world({ helperAccounts: codex, codexCli: 'signed-in', codexSource: 'codex-app-server' });
    await ok.runtime.service.tick();
    const episode = ok.runtime.store.list()[0]!;
    await ok.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(ok.runtime.store.get(episode.id)?.state).toBe('succeeded'), WAIT);
    expect(ok.spawn.mock.calls[0]![0].seat).toMatchObject({ framework: 'codex-cli' });
    ok.runtime.close();
  });

  it('with the live Codex read turned off, a Codex repair is refused at admission by name (never burns attempts)', async () => {
    const w = world({ brokenFramework: 'codex-cli', codexLiveReadAvailable: false });
    await w.runtime.service.tick();
    expect(w.runtime.store.list()).toEqual([]);
    const on = world({ brokenFramework: 'codex-cli', codexLiveReadAvailable: true });
    await on.runtime.service.tick();
    expect(on.runtime.store.list()).toHaveLength(1);
    w.runtime.close(); on.runtime.close();
  });

  it('a helper that exits without the code ends failed / agent-sign-in-unfinished; nothing it said counts', async () => {
    const w = world({ helperPostsCode: false });
    await w.runtime.service.tick();
    const episode = w.runtime.store.list()[0]!;
    await w.runtime.service.approve(episode.id);
    await vi.waitFor(() => expect(w.runtime.store.get(episode.id)?.state).toBe('failed'), WAIT);
    expect(w.runtime.store.get(episode.id)?.failureClass).toBe('agent-sign-in-unfinished');
    expect(w.pasteBack.finish).not.toHaveBeenCalled();
    expect(w.accounts.get('acct-broken')!.status).toBe('needs-reauth');
    w.runtime.close();
  });
});

describe('POST /subscription-relogin/:episodeId/code through the real middleware stack', () => {
  async function app(helperSubmit?: (id: string, token: string, body: unknown) => { status: number; body: Record<string, unknown> }) {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relogin-code-route-')); dirs.push(stateDir);
    const config = { authToken: 'api-token', dashboardPin: '123456', stateDir, port: 0 };
    const a = express();
    a.use(corsMiddleware);
    a.use(express.json());
    a.use(authMiddleware('api-token'));
    a.use(createRoutes({ config, startTime: new Date(), subscriptionRelogin: helperSubmit === undefined ? null : {
      store: {} as never, approve: vi.fn(), cancel: vi.fn(), helperSubmit } } as never));
    const url = await new Promise<string>((resolve) => {
      const server = a.listen(0, () => {
        servers.push(() => new Promise<void>((done) => server.close(() => done())));
        resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
      });
    });
    return url;
  }

  it('needs no bearer token — the per-episode token is the auth — and returns the helper verdict', async () => {
    const submit = vi.fn((_id: string, token: string) => token === 'tok' ? { status: 202, body: { accepted: true } } : { status: 403, body: { error: 'invalid-helper-token' } });
    const url = await app(submit);
    const ok = await fetch(`${url}/subscription-relogin/ep-1/code`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Relogin-Helper-Token': 'tok', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ code: CODE }) });
    expect(ok.status).toBe(202);
    expect(ok.headers.get('access-control-allow-origin')).toBeNull(); // no permissive CORS, even for localhost origins
    expect(submit).toHaveBeenCalledWith('ep-1', 'tok', { code: CODE });
    const bad = await fetch(`${url}/subscription-relogin/ep-1/code`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Relogin-Helper-Token': 'nope' }, body: JSON.stringify({ code: CODE }) });
    expect(bad.status).toBe(403);
    // Every OTHER relogin route still requires the bearer token.
    expect((await fetch(`${url}/subscription-relogin`)).status).toBe(401);
  });

  it('refuses a non-loopback Host, a non-JSON body, an oversize body, and a preflight', async () => {
    const submit = vi.fn(() => ({ status: 202, body: {} }));
    const url = await app(submit);
    const port = new URL(url).port;
    const { request } = await import('node:http');
    const status = await new Promise<number>((resolve) => {
      const req = request({ host: '127.0.0.1', port, path: '/subscription-relogin/ep-1/code', method: 'POST',
        headers: { Host: 'evil.example', 'Content-Type': 'application/json' } }, (res) => { res.resume(); resolve(res.statusCode ?? 0); });
      req.end(JSON.stringify({ code: CODE }));
    });
    expect(status).toBe(403);
    expect((await fetch(`${url}/subscription-relogin/ep-1/code`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'x' })).status).toBe(415);
    expect((await fetch(`${url}/subscription-relogin/ep-1/code`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'x'.repeat(2000) }) })).status).toBe(413);
    const preflight = await fetch(`${url}/subscription-relogin/ep-1/code`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:3000' } });
    expect(preflight.status).toBe(403);
    expect(preflight.headers.get('access-control-allow-origin')).toBeNull();
    expect(submit).not.toHaveBeenCalled();
  });

  it('answers 503 when the agent-session path is not active', async () => {
    const url = await app(undefined);
    const res = await fetch(`${url}/subscription-relogin/ep-1/code`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Relogin-Helper-Token': 'tok' }, body: JSON.stringify({ code: CODE }) });
    expect(res.status).toBe(503);
  });
});

describe('GET /subscription-pool carries loginCheck next to each status (spec skill-driven-signin-repair)', () => {
  it('shows the poller verdict, and unavailable when there is no signal — never silent', async () => {
    const { SubscriptionPool } = await import('../../src/core/SubscriptionPool.js');
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relogin-pool-logincheck-')); dirs.push(stateDir);
    const pool = new SubscriptionPool({ stateDir });
    pool.addFixture({ id: 'codex-live', nickname: 'a', email: 'a@example.test', provider: 'openai', framework: 'codex-cli', configHome: '/h/a' });
    pool.addFixture({ id: 'codex-dark', nickname: 'b', email: 'b@example.test', provider: 'openai', framework: 'codex-cli', configHome: '/h/b' });
    const a = express();
    a.use(express.json());
    a.use(createRoutes({ config: { authToken: 'test', stateDir, port: 0, dashboardPin: '123456' }, startTime: new Date(),
      subscriptionPool: pool, quotaPoller: { loginCheck: (id: string) => id === 'codex-live' ? 'ok' : 'unavailable' } } as never));
    const url = await new Promise<string>((resolve) => {
      const server = a.listen(0, () => {
        servers.push(() => new Promise<void>((done) => server.close(() => done())));
        resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
      });
    });
    const body = await fetch(`${url}/subscription-pool`).then((r) => r.json() as Promise<{ accounts: Array<{ id: string; status: string; loginCheck: string }> }>);
    const byId = Object.fromEntries(body.accounts.map((acct) => [acct.id, acct]));
    expect(byId['codex-live']).toMatchObject({ status: 'active', loginCheck: 'ok' });
    expect(byId['codex-dark']).toMatchObject({ status: 'active', loginCheck: 'unavailable' });
    const pooled = await fetch(`${url}/subscription-pool?scope=pool`).then((r) => r.json() as Promise<{ accounts: Array<{ id: string; loginCheck: string }> }>);
    expect(pooled.accounts.find((acct) => acct.id === 'codex-dark')?.loginCheck).toBe('unavailable');
  });
});
