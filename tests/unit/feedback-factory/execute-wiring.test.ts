// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Wiring integrity for the feedback executor's production construction (buildFeedbackExecutor):
 * the dependencies are real (not null, not no-ops) — the execute store shares the drain database
 * and the triage owner fence, the default ports are the production classes (SafeAttemptGit,
 * GhGateway, SandboxRuntimeRunner, DepsCache), the session port delegates to the SessionManager's
 * confined spawn, the identity facts read the real registries, and the triage service sees it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { FeedbackDrainStore, DrainConflictError } from '../../../src/feedback-factory/drain/FeedbackDrainStore.js';
import { InitiativeTracker } from '../../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { buildFeedbackTriage } from '../../../src/feedback-factory/triage/buildFeedbackTriage.js';
import { installedSafeMergeScript, disarmExecutorPrsWithoutExecutor, readVaultNames, buildFeedbackExecutor, executorUpdatePending, UPDATE_PENDING_BRAKE_MAX_MS, isInstarSourceCheckout, readIdentityFacts } from '../../../src/feedback-factory/execute/buildFeedbackExecutor.js';
import { SafeAttemptGit, GhGateway } from '../../../src/feedback-factory/execute/executorPorts.js';
import { SandboxRuntimeRunner } from '../../../src/feedback-factory/execute/ConfinedRunner.js';
import { DepsCache } from '../../../src/feedback-factory/execute/depsCache.js';
import { DegradationReporter } from '../../../src/monitoring/DegradationReporter.js';
import type { InstarConfig } from '../../../src/core/types.js';
import type { FeedbackProcessingService } from '../../../src/feedback-factory/processing/FeedbackProcessingService.js';
import type { SessionManager } from '../../../src/core/SessionManager.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'execute-wiring.test.ts' }); });

function build(opts: { sessionManager?: SessionManager | null; execute?: Record<string, unknown>; localVerifyNeedsRestart?: () => boolean; canonicalOwner?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'execute-wiring-'));
  dirs.push(dir);
  const drain = new FeedbackDrainStore({ dbPath: ':memory:', db: new Database(':memory:'), tokenHmacKey: 'k'.repeat(32) });
  const processing = { activeClusters: () => [], feedbackByCluster: () => new Map() } as unknown as FeedbackProcessingService;
  const config = { stateDir: path.join(dir, '.instar'), projectDir: dir, port: 4999, authToken: 't', projectName: 'p', feedbackFactory: { triage: {}, execute: { actionTopicId: 99, ...(opts.execute ?? {}) } } } as unknown as InstarConfig;
  const tracker = new InitiativeTracker(dir);
  const triage = buildFeedbackTriage({
    config, drainStore: drain, processing, initiativeTracker: tracker, intelligence: { evaluate: async () => '' },
    dataDir: path.join(dir, 'store'), tokenKey: Buffer.alloc(32, 1), ownerHost: 'm1', ownerMachineId: () => 'm1', ownerEpoch: () => 3,
    isCanonicalOwner: () => true, codexLiveUsageReader: null, subscriptionPool: null, telegram: null, raiseAttention: async () => {}, tunnelUrl: () => null,
  });
  const ctx = buildFeedbackExecutor({
    config, drainStore: drain, triage, processing, initiativeTracker: tracker, sessionManager: opts.sessionManager ?? null, selfMachineId: 'm1',
    ownerMachineId: () => 'm1', ownerEpoch: () => 3, isCanonicalOwner: () => opts.canonicalOwner ?? true, enabled: () => true, quotaShedding: () => false, updatePending: () => false,
    raiseAttention: async () => {}, tunnelUrl: () => null,
    ...(opts.localVerifyNeedsRestart ? { localVerifyNeedsRestart: opts.localVerifyNeedsRestart } : {}),
  });
  triage.service.attachExecutor({ status: () => ctx.service.status(), executionStateFor: (id) => ctx.service.executionStateFor(id), actionItems: () => ctx.service.actionItems(), holdsItem: (id) => ctx.service.holdsItem(id) });
  return { ctx, drain, triage, dir };
}

describe('buildFeedbackExecutor wiring', () => {
  it('shares the drain database and the triage owner fence; ports are the production implementations', () => {
    const { ctx, drain } = build();
    const opts = (ctx.service as unknown as { opts: Record<string, unknown> }).opts;
    expect(opts.git).toBeInstanceOf(SafeAttemptGit);
    expect(opts.github).toBeInstanceOf(GhGateway);
    expect(opts.runner).toBeInstanceOf(SandboxRuntimeRunner);
    expect(opts.deps).toBeInstanceOf(DepsCache);
    expect(drain.sharedDatabase().prepare("SELECT name FROM sqlite_master WHERE name='execution'").get()).toEqual({ name: 'execution' });
    const row = ctx.store.claim(3, { initiativeId: 'i1', clusterId: 'c1', needsSpec: false, userFacing: false, leaseMs: 1000, maxStartsPerDay: 6 });
    expect(row?.attempt).toBe(1);
    expect(() => ctx.store.claim(2, { initiativeId: 'i2', clusterId: 'c2', needsSpec: false, userFacing: false, leaseMs: 1000, maxStartsPerDay: 6 })).toThrow(DrainConflictError);
  });

  it('no source checkout → no-source-repo; the triage summary shows the executor', async () => {
    const { ctx, triage } = build();
    expect((await ctx.service.refreshAvailability()).reason).toBe('no-source-repo');
    expect(triage.service.summary().executor).toEqual({ available: false, reason: 'no-source-repo' });
    expect(isInstarSourceCheckout(os.tmpdir())).toBe(false);
  });

  it('passes Local Verify\'s restart need through to the attempt hold; absent, the hold never yields', () => {
    expect(build().ctx.service.restartHoldYields()).toBe(false);
    let needs = true;
    const { ctx } = build({ localVerifyNeedsRestart: () => needs });
    expect(ctx.service.restartHoldYields()).toBe(true);
    needs = false;
    expect(ctx.service.restartHoldYields()).toBe(false);
  });

  it('the reporter of this server feeds the record of own faults, whichever source of work is chosen', () => {
    const { ctx, drain } = build();
    const rows = () => drain.sharedDatabase().prepare('SELECT file, code FROM own_faults').all();
    expect((ctx.service as unknown as { opts: Record<string, unknown> }).opts.ownFaults).toBeDefined();
    expect(rows()).toEqual([]);
    const service = ctx.service as unknown as { rerouteSaturatedTicks: number; noteRerouteSaturated(): void };
    for (let i = 0; i < 20; i++) service.noteRerouteSaturated();
    DegradationReporter.getInstance().setOwnFaultSink(null);
    expect(rows()).toEqual([{ file: 'src/feedback-factory/execute/FeedbackExecutorService.ts', code: 'none' }]);
  });

  it('dry-run is the default: config without dryRun:false never starts work', () => {
    const { ctx } = build();
    expect(ctx.service.summary()).toMatchObject({ dryRun: true, limits: { maxConcurrent: 2, maxStartsPerDay: 6, maxOpenPrs: 4 } });
  });

  it('the session port delegates to the SessionManager confined spawn with omitAuthEnv and the claude-code adapter', async () => {
    const calls: Array<Record<string, unknown>> = [];
    const sm = {
      spawnSession: async (o: Record<string, unknown>) => { calls.push(o); return { id: 'uuid-1', tmuxSession: 'proj-feedback-x', ...(o.confinement ? { confinedConfigHome: '/claude-home' } : {}) }; },
      plannedTmuxSessionName: (n: string) => `proj-${n}`,
      isSessionAlive: (n: string) => n === 'proj-feedback-x',
      listRunningSessions: () => [{ id: 'uuid-1', tmuxSession: 'proj-feedback-x' }],
      killSession: () => true,
    } as unknown as SessionManager;
    const { ctx } = build({ sessionManager: sm });
    const sessions = (ctx.service as unknown as { opts: { sessions: { spawnConfined: (i: unknown) => Promise<unknown>; spawnTrusted: (i: unknown) => Promise<unknown>; isAlive: (n: string) => boolean; stop: (n: string) => Promise<boolean>; plannedSessionName: (n: string) => string } } }).opts.sessions;
    const spawned = await sessions.spawnConfined({ name: 'feedback-x', prompt: 'p', cwd: '/w', settingsPath: '/s.json', tmpDir: '/w-tmp', maxDurationMinutes: 60 }) as { sessionName: string; sessionId: string; transcript: { configHome: string; sessionUuid: string } };
    // A fixed --session-id, so the canary can read exactly this session's transcript.
    expect(spawned).toMatchObject({ sessionName: 'proj-feedback-x', sessionId: 'uuid-1', transcript: { configHome: '/claude-home' } });
    expect(calls[0].sessionId).toBe(spawned.transcript.sessionUuid);
    expect(spawned.transcript.sessionUuid).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[0]).toMatchObject({ cwd: '/w', omitAuthEnv: true, framework: 'claude-code', triggeredBy: 'feedback-executor', confinement: { framework: 'claude-code', settingsPath: '/s.json', tmpDir: '/w-tmp' } });
    // The planned name delegates to the SessionManager's own naming (recorded before spawning).
    expect(sessions.plannedSessionName('feedback-x')).toBe('proj-feedback-x');
    await sessions.spawnTrusted({ name: 'feedback-specconverge-x', prompt: 'p', maxDurationMinutes: 10 });
    expect(calls[1]).toMatchObject({ disableProjectMcp: true, triggeredBy: 'feedback-executor' });
    expect(calls[1].omitAuthEnv).toBeUndefined();
    expect(sessions.isAlive('proj-feedback-x')).toBe(true);
    expect(await sessions.stop('proj-feedback-x')).toBe(true);
  });

  it('identity facts read the real registries (names only)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'execute-ids-'));
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'state', 'playwright-profiles.json'), JSON.stringify({ profiles: [{ id: 'p', accounts: [{ service: 'github', identity: 'JK', owner: 'operator', vaultRefs: ['gh_jk'] }] }] }));
    fs.writeFileSync(path.join(dir, 'owned-identities.json'), JSON.stringify([{ service: 'github', identity: 'bot-test' }]));
    // No vault file: readable, no names.
    expect(readIdentityFacts(dir)).toEqual({ profileAccounts: [{ service: 'github', identity: 'JK', vaultRefs: ['gh_jk'] }], ownedIdentities: [{ service: 'github', identity: 'bot-test' }], vaultNames: [], unreadableSources: [] });
    expect(readIdentityFacts(path.join(dir, 'missing'))).toEqual({ profileAccounts: [], ownedIdentities: [], vaultNames: [], unreadableSources: [] });
    // The vault's key NAMES are read (values never leave the traversal); an undecryptable vault is null (→ not independent).
    fs.mkdirSync(path.join(dir, 'secrets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'secrets', 'config.secrets.enc'), 'ciphertext');
    expect(readVaultNames(dir, () => ({ github: { jk_token: 'value-never-returned' }, other: 'x' }))).toEqual(['github.jk_token', 'other']);
    fs.writeFileSync(path.join(dir, 'secrets', 'config.secrets.enc'), 'ciphertext-2');
    expect(readVaultNames(dir, () => { throw new Error('decrypt failed'); })).toBeNull();
    expect(readIdentityFacts(dir, () => null).vaultNames).toBeNull();
    // A registry that exists but cannot be parsed fails closed (reported, never "no accounts").
    fs.writeFileSync(path.join(dir, 'state', 'playwright-profiles.json'), '{ corrupt');
    expect(readIdentityFacts(dir).unreadableSources).toEqual(['playwright-profiles']);
  });

  it('with the executor not built, the draft of an own fault is left alone and nobody is told, unless its merge was ordered', async () => {
    const { ctx, drain, dir } = build();
    for (const [i, state] of (['pr-open', 'merge-armed'] as const).entries()) {
      const row = ctx.store.claim(3, { initiativeId: `i${i}`, clusterId: `own-fault-${i}`, needsSpec: false, userFacing: false, leaseMs: 1000, maxStartsPerDay: 6 })!;
      ctx.store.patch(3, row.attemptId, { state, prNumber: 200 + i });
    }
    const asked: number[] = [];
    const told: string[] = [];
    const git = { githubRemote: async () => ({ slug: 'owner/repo', url: 'https://github.com/owner/repo.git' }) };
    await disarmExecutorPrsWithoutExecutor({ drainStore: drain, sourceRepoPath: dir, git, github: { disableAuto: async (_s, pr) => { asked.push(pr); return false; } }, stateDir: dir, raiseAttention: async (a) => { told.push(a.title); } });
    expect([asked, told]).toEqual([[201], ['Could not disarm auto-merge on PR #201']]);
  });

  it('with the executor not built (triage dark), every open executor PR still gets auto-merge turned off; an unresolvable one raises Attention', async () => {
    const { ctx, drain, dir } = build();
    const store = ctx.store;
    for (const [i, state] of (['pr-open', 'merge-armed', 'merged'] as const).entries()) {
      const row = store.claim(3, { initiativeId: `i${i}`, clusterId: `c${i}`, needsSpec: false, userFacing: false, leaseMs: 1000, maxStartsPerDay: 6 })!;
      store.patch(3, row.attemptId, { state, prNumber: 200 + i });
    }
    const disarmed: number[] = [];
    const attention: string[] = [];
    const git = { githubRemote: async () => ({ slug: 'owner/repo', url: 'https://github.com/owner/repo.git' }) };
    const r = await disarmExecutorPrsWithoutExecutor({ drainStore: drain, sourceRepoPath: dir, git, github: { disableAuto: async (_s, pr) => { disarmed.push(pr); return true; } }, stateDir: dir, raiseAttention: async (a) => { attention.push(a.id); } });
    expect(r).toEqual({ checked: 2, disarmed: 2, failed: 0 });
    expect(disarmed.sort()).toEqual([200, 201]); // the merged PR is left alone
    const failed = await disarmExecutorPrsWithoutExecutor({ drainStore: drain, sourceRepoPath: dir, git: { githubRemote: async () => null }, github: { disableAuto: async () => true }, stateDir: dir, raiseAttention: async (a) => { attention.push(a.id); } });
    expect(failed).toMatchObject({ checked: 2, failed: 2 });
    expect(attention).toHaveLength(2);
    // No execution table at all (executor never ran): nothing to do.
    const empty = new FeedbackDrainStore({ dbPath: ':memory:', db: new Database(':memory:'), tokenHmacKey: 'k'.repeat(32) });
    expect(await disarmExecutorPrsWithoutExecutor({ drainStore: empty, sourceRepoPath: dir, stateDir: dir, raiseAttention: async () => {} })).toEqual({ checked: 0, disarmed: 0, failed: 0 });
  });
});

describe('the update-pending admission brake', () => {
  it('holds only while an update restart is actually coming (autoApply on and an update pending)', () => {
    expect(executorUpdatePending({ config: { autoApply: true }, pendingUpdate: '1.3.2' })).toBe(true);
    // The live failure (2026-10-23): auto-apply paused by an operator, a newer version detected,
    // and every executor tick refused as update-pending although no restart would ever come.
    expect(executorUpdatePending({ config: { autoApply: true }, pendingUpdate: null, restartDeferral: { active: true } })).toBe(true);
    expect(executorUpdatePending({ config: { autoApply: true }, pendingUpdate: null, restartDeferral: { active: false } })).toBe(false);
    expect(executorUpdatePending({ config: { autoApply: true }, pendingUpdate: null, updateActivationPendingSince: '2026-11-06T00:00:00.000Z' })).toBe(true);
    expect(executorUpdatePending({ config: { autoApply: false }, pendingUpdate: '1.3.2' })).toBe(false);
    expect(executorUpdatePending({ config: {}, pendingUpdate: '1.3.2' })).toBe(false);
    expect(executorUpdatePending({ config: { autoApply: true }, pendingUpdate: null })).toBe(false);
    expect(executorUpdatePending(undefined)).toBe(false);
  });

  it('stops holding once a pending update is too old to be an imminent restart (a failing install keeps it pending)', () => {
    const now = Date.parse('2026-10-24T16:00:00Z');
    const at = (msAgo: number) => new Date(now - msAgo).toISOString();
    const pending = (detectedAt: string | null) => ({ config: { autoApply: true }, pendingUpdate: '1.3.2', pendingUpdateDetectedAt: detectedAt });
    expect(executorUpdatePending(pending(at(60_000)), now)).toBe(true);
    expect(executorUpdatePending(pending(at(UPDATE_PENDING_BRAKE_MAX_MS - 1)), now)).toBe(true);
    expect(executorUpdatePending(pending(at(UPDATE_PENDING_BRAKE_MAX_MS)), now)).toBe(false);
    expect(executorUpdatePending(pending(at(3 * 24 * 3_600_000)), now)).toBe(false);
    // No (or an unparseable) detection time keeps the brake: the safe direction.
    expect(executorUpdatePending(pending(null), now)).toBe(true);
    expect(executorUpdatePending(pending('not a date'), now)).toBe(true);
  });

  it('a live executor asks the session manager to reserve a confined reroute slot, and only while enabled, not dry-run and owning the queue', () => {
    let reserve: (() => boolean) | null = null;
    const sm = { setConfinedRerouteReserve: (fn: () => boolean) => { reserve = fn; } } as unknown as SessionManager;
    build({ sessionManager: sm, execute: { dryRun: false } });
    expect(reserve).not.toBeNull();
    expect(reserve!()).toBe(true);
    let dry: (() => boolean) | null = null;
    build({ sessionManager: { setConfinedRerouteReserve: (fn: () => boolean) => { dry = fn; } } as unknown as SessionManager });
    expect(dry!()).toBe(false);
    let standby: (() => boolean) | null = null;
    build({ sessionManager: { setConfinedRerouteReserve: (fn: () => boolean) => { standby = fn; } } as unknown as SessionManager, execute: { dryRun: false }, canonicalOwner: false });
    expect(standby!()).toBe(false);
  });
});

describe('the executor merges with the running package\'s script', () => {
  it('resolves from both src and dist to the package scripts folder, never a checkout', () => {
    expect(installedSafeMergeScript('file:///pkg/dist/feedback-factory/execute/buildFeedbackExecutor.js')).toBe('/pkg/scripts/safe-merge.mjs');
    expect(installedSafeMergeScript('file:///pkg/src/feedback-factory/execute/buildFeedbackExecutor.ts')).toBe('/pkg/scripts/safe-merge.mjs');
    expect(fs.existsSync(installedSafeMergeScript())).toBe(true);
  });
  it('the production gateway is built with it, and the source path no longer picks the script', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/feedback-factory/execute/buildFeedbackExecutor.ts'), 'utf-8');
    expect(source).toContain('safeMergeScript: installedSafeMergeScript()');
    expect(source).not.toMatch(/safeMergeScript: path\.join/);
  });
});
