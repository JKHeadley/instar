import { describe, it, expect } from 'vitest';
import {
  RoleRestartDeferral,
  demoteDeferralBlocker,
  decideDeferralRecheck,
  clampDeferredGraceMs,
  DEFERRED_ROLE_RESTART_GRACE_DEFAULT_MS,
  DEFERRAL_EPISODE_QUIET_MS,
  type DeferralLeaseState,
  type DeferralEvent,
  type IngressGateSnapshot,
} from '../../src/core/roleFollowRestart.js';

const GATED: IngressGateSnapshot = { ok: true, entries: [{ id: 'scheduler', gated: true, gate: 'pause' }, { id: 'telegram-poll', gated: true, gate: 'lifeline' }] };
const UNGATED: IngressGateSnapshot = { ok: false, entries: [{ id: 'telegram-poll', gated: false, gate: 'server-owned polling (no role gate)' }] };

function lapsed(over: Partial<DeferralLeaseState> = {}): DeferralLeaseState {
  return {
    holds: false, verdict: 'suspended', epoch: 10, ownVerifiedLeaseAtEpoch: true, foreignVerifiedHolder: null,
    higherEpochEvidence: false, relinquishedSinceConfirm: false, ownEpochAcquisitions: 3, ownAcquiredEpochs: [8, 9, 10],
    lastRecoveryPath: null, ...over,
  };
}

describe('demoteDeferralBlocker (§2.1 eligibility)', () => {
  const base = { enabled: true, bootAwake: true, nowAwake: false, transitionReason: 'lease-tick', state: lapsed(), ingress: GATED };
  it('allows a pure self-lapse whose fence verdict is suspended (the commonest self-lapse)', () => {
    expect(demoteDeferralBlocker(base)).toBeNull();
  });
  it('allows renewal-lapsed too', () => {
    expect(demoteDeferralBlocker({ ...base, state: lapsed({ verdict: 'renewal-lapsed' }) })).toBeNull();
  });
  it.each([
    ['disabled', { enabled: false }],
    ['not-a-demote-from-boot-awake', { bootAwake: false }],
    ['not-a-demote-from-boot-awake', { nowAwake: true }],
    ['reason:lease-pull', { transitionReason: 'lease-pull' }],
    ['reason:demote:heartbeat', { transitionReason: 'demote:heartbeat' }],
    ['reason:none', { transitionReason: undefined }],
    ['no-lease-state', { state: null }],
    ['holding', { state: lapsed({ holds: true }) }],
    ['no-own-verified-lease', { state: lapsed({ ownVerifiedLeaseAtEpoch: false }) }],
    ['foreign-holder', { state: lapsed({ foreignVerifiedHolder: 'm_peer' }) }],
    ['higher-epoch', { state: lapsed({ higherEpochEvidence: true }) }],
    ['relinquished', { state: lapsed({ relinquishedSinceConfirm: true }) }],
    ['ingress-ungated', { ingress: UNGATED }],
  ])('blocks with %s', (expected, over) => {
    expect(demoteDeferralBlocker({ ...base, ...over } as Parameters<typeof demoteDeferralBlocker>[0])).toBe(expected);
  });
  it('higher-epoch evidence hidden behind a renewal-lapsed verdict still blocks (read separately, not from the verdict)', () => {
    expect(demoteDeferralBlocker({ ...base, state: lapsed({ verdict: 'renewal-lapsed', higherEpochEvidence: true }) })).toBe('higher-epoch');
  });
});

describe('decideDeferralRecheck (§2.2 ordered table)', () => {
  const base = { enabled: true, bootAwake: true, nowAwake: false, state: lapsed(), ingressOk: true, epochAtDefer: 10, ownAcquisitionsAtDefer: 3, pausedMs: 10_000, graceMs: 300_000, reconciledThisRun: false };
  it('row 1: foreign holder, higher epoch, relinquish, lost ingress or switch off → restart', () => {
    expect(decideDeferralRecheck({ ...base, state: lapsed({ foreignVerifiedHolder: 'm_peer' }) })).toEqual({ kind: 'end-restart', resolution: 'failover-restart' });
    expect(decideDeferralRecheck({ ...base, state: lapsed({ higherEpochEvidence: true }) })).toEqual({ kind: 'end-restart', resolution: 'failover-restart' });
    expect(decideDeferralRecheck({ ...base, state: lapsed({ relinquishedSinceConfirm: true }) })).toEqual({ kind: 'end-restart', resolution: 'relinquished' });
    expect(decideDeferralRecheck({ ...base, ingressOk: false })).toEqual({ kind: 'end-restart', resolution: 'ingress-ungated' });
    expect(decideDeferralRecheck({ ...base, enabled: false })).toEqual({ kind: 'end-restart', resolution: 'disabled' });
  });
  it('row 2: own re-acquire back at the boot role → no restart; same epoch reads as late confirmation', () => {
    expect(decideDeferralRecheck({ ...base, nowAwake: true, state: lapsed({ holds: true, epoch: 11, ownEpochAcquisitions: 4 }) }))
      .toEqual({ kind: 'end-no-restart', resolution: 'reacquired', missingEpochCount: 0 });
    expect(decideDeferralRecheck({ ...base, nowAwake: true, state: lapsed({ holds: true, lastRecoveryPath: 'late-confirmation' }) }))
      .toEqual({ kind: 'end-no-restart', resolution: 'late-confirmation', missingEpochCount: 0 });
    // A same-epoch renew through acquireIfEligible is labelled by its recorded path, not as a late confirmation.
    expect(decideDeferralRecheck({ ...base, nowAwake: true, state: lapsed({ holds: true, lastRecoveryPath: 'same-epoch-renew' }) }))
      .toEqual({ kind: 'end-no-restart', resolution: 'reacquired', missingEpochCount: 0 });
  });
  it('row 2: two own re-acquisitions between checks stay clean', () => {
    expect(decideDeferralRecheck({ ...base, nowAwake: true, state: lapsed({ holds: true, epoch: 12, ownEpochAcquisitions: 5 }) }))
      .toEqual({ kind: 'end-no-restart', resolution: 'reacquired', missingEpochCount: 0 });
  });
  it('row 3: epoch advanced beyond own acquisitions → epoch-gap-unexplained, still no restart', () => {
    expect(decideDeferralRecheck({ ...base, nowAwake: true, state: lapsed({ holds: true, epoch: 13, ownEpochAcquisitions: 4 }) }))
      .toEqual({ kind: 'end-no-restart', resolution: 'epoch-gap-unexplained', missingEpochCount: 2 });
  });
  it('row 5: holding while the role is still standby keeps deferring (the tick finishes the promotion)', () => {
    expect(decideDeferralRecheck({ ...base, state: lapsed({ holds: true }) })).toEqual({ kind: 'keep-deferring' });
  });
  it('row 4: budget spent while fenced → grace restart', () => {
    expect(decideDeferralRecheck({ ...base, pausedMs: 300_000 })).toEqual({ kind: 'end-restart', resolution: 'grace-restart' });
  });
  it('row 4: budget spent while holding but standby → reconcile once, then restart if still mismatched', () => {
    const holdingStandby = { ...base, pausedMs: 300_000, state: lapsed({ holds: true }) };
    expect(decideDeferralRecheck(holdingStandby)).toEqual({ kind: 'reconcile-then-recheck' });
    expect(decideDeferralRecheck({ ...holdingStandby, reconciledThisRun: true })).toEqual({ kind: 'end-restart', resolution: 'grace-restart' });
  });
  it('row 5: any other fenced state keeps deferring', () => {
    expect(decideDeferralRecheck(base)).toEqual({ kind: 'keep-deferring' });
    expect(decideDeferralRecheck({ ...base, state: lapsed({ verdict: 'not-current-holder' }) })).toEqual({ kind: 'keep-deferring' });
  });
});

describe('clampDeferredGraceMs', () => {
  it('defaults and clamps to [240 s, 15 min]', () => {
    expect(clampDeferredGraceMs(undefined)).toBe(DEFERRED_ROLE_RESTART_GRACE_DEFAULT_MS);
    expect(clampDeferredGraceMs('x')).toBe(DEFERRED_ROLE_RESTART_GRACE_DEFAULT_MS);
    expect(clampDeferredGraceMs(1_000)).toBe(240_000);
    expect(clampDeferredGraceMs(10 * 3_600_000)).toBe(900_000);
    expect(clampDeferredGraceMs(400_000)).toBe(400_000);
  });
});

function harness(over: Partial<{ enabled: boolean; ingress: IngressGateSnapshot }> = {}) {
  let mono = 0;
  let awake = false;
  let state: DeferralLeaseState | null = lapsed();
  let reason: string | undefined = 'lease-tick';
  let enabled = over.enabled ?? true;
  let ingress = over.ingress ?? GATED;
  let reconcileCalls = 0;
  let onReconcile: (() => void) | null = null;
  const events: DeferralEvent[] = [];
  const d = new RoleRestartDeferral({
    bootAwake: true,
    isAwake: () => awake,
    enabled: () => enabled,
    graceMs: 300_000,
    readState: () => state,
    lastTransitionReason: () => reason,
    ingressGate: () => ingress,
    reconcileRoleNow: () => { reconcileCalls++; onReconcile?.(); },
    monoNow: () => mono,
    wallNow: () => 1_800_000_000_000 + mono,
    onEvent: (e) => events.push(e),
  });
  return {
    d, events,
    advance: (ms: number) => { mono += ms; },
    set: (s: Partial<{ awake: boolean; state: DeferralLeaseState | null; reason: string | undefined; enabled: boolean; ingress: IngressGateSnapshot }>) => {
      if ('awake' in s) awake = s.awake!;
      if ('state' in s) state = s.state!;
      if ('reason' in s) reason = s.reason;
      if ('enabled' in s) enabled = s.enabled!;
      if ('ingress' in s) ingress = s.ingress!;
    },
    reconcileCalls: () => reconcileCalls,
    onReconcile: (f: () => void) => { onReconcile = f; },
  };
}

describe('RoleRestartDeferral lifecycle', () => {
  it('a clean self-lapse defers, then a re-acquire back at the boot role ends with no restart', () => {
    const h = harness();
    expect(h.d.step()).toBe('hold');
    expect(h.d.isActive()).toBe(true);
    expect(h.d.status()?.epochAtDefer).toBe(10);
    h.advance(120_000);
    expect(h.d.step()).toBe('hold'); // still fenced
    h.set({ awake: true, state: lapsed({ holds: true, epoch: 11, ownEpochAcquisitions: 4, lastRecoveryPath: 'new-epoch-acquire' }) });
    expect(h.d.step()).toBe('proceed'); // today's path sees same-as-boot: nothing to request
    expect(h.d.isActive()).toBe(false);
    const end = h.events.at(-1)!;
    expect(end).toMatchObject({ phase: 'end', resolution: 'reacquired', restart: false, recoveryPath: 'new-epoch-acquire' });
  });

  it('never starts for a non-fence demote, an ungated ingress or with the switch off', () => {
    expect(harness().d && (() => { const h = harness(); h.set({ reason: 'lease-pull' }); return h.d.step(); })()).toBe('proceed');
    expect(harness({ ingress: UNGATED }).d.step()).toBe('proceed');
    expect(harness({ enabled: false }).d.step()).toBe('proceed');
  });

  it('a takeover seen during the deferral ends it and hands back to the restart path', () => {
    const h = harness();
    h.d.step();
    h.set({ state: lapsed({ foreignVerifiedHolder: 'm_mini' }) });
    expect(h.d.step()).toBe('proceed');
    expect(h.events.at(-1)).toMatchObject({ phase: 'end', resolution: 'failover-restart', restart: true });
  });

  it('turning the switch off mid-deferral ends it at the next re-check with a restart', () => {
    const h = harness();
    h.d.step();
    h.set({ enabled: false });
    expect(h.d.step()).toBe('proceed');
    expect(h.events.at(-1)).toMatchObject({ resolution: 'disabled', restart: true });
  });

  it('losing ingress gating mid-deferral ends it with a restart', () => {
    const h = harness();
    h.d.step();
    h.set({ ingress: UNGATED });
    expect(h.d.step()).toBe('proceed');
    expect(h.events.at(-1)).toMatchObject({ resolution: 'ingress-ungated', restart: true });
  });

  it('the grace is a per-episode paused budget: a flap cannot reset it', () => {
    const h = harness();
    h.d.step(); // deferral 1 starts
    h.advance(200_000);
    h.set({ awake: true, state: lapsed({ holds: true, epoch: 11, ownEpochAcquisitions: 4 }) });
    expect(h.d.step()).toBe('proceed'); // ended, 200 s of budget spent
    h.advance(60_000); // re-lapse inside the 5-minute episode window
    h.set({ awake: false, state: lapsed({ epoch: 11, ownEpochAcquisitions: 4 }) });
    expect(h.d.step()).toBe('hold'); // deferral 2 continues the same budget
    h.advance(100_000); // 200 + 100 = budget spent
    expect(h.d.step()).toBe('proceed');
    expect(h.events.at(-1)).toMatchObject({ resolution: 'grace-restart', restart: true });
  });

  it('two separate stalls 400 s apart, each re-acquired at the next tick, both end with no restart', () => {
    const h = harness();
    h.d.step();
    h.advance(120_000);
    h.set({ awake: true, state: lapsed({ holds: true, epoch: 11, ownEpochAcquisitions: 4 }) });
    expect(h.d.step()).toBe('proceed');
    h.advance(280_000);
    h.set({ awake: false, state: lapsed({ epoch: 11, ownEpochAcquisitions: 4 }) });
    expect(h.d.step()).toBe('hold');
    h.advance(120_000); // paused total 240 s < 300 s
    h.set({ awake: true, state: lapsed({ holds: true, epoch: 12, ownEpochAcquisitions: 5 }) });
    expect(h.d.step()).toBe('proceed');
    expect(h.events.filter((e) => e.phase === 'end').map((e) => e.restart)).toEqual([false, false]);
  });

  it('a new episode after 5 quiet minutes starts with a fresh budget', () => {
    const h = harness();
    h.d.step();
    h.advance(280_000);
    h.set({ awake: true, state: lapsed({ holds: true, epoch: 11, ownEpochAcquisitions: 4 }) });
    h.d.step();
    h.advance(DEFERRAL_EPISODE_QUIET_MS + 1);
    h.set({ awake: false, state: lapsed({ epoch: 11, ownEpochAcquisitions: 4 }) });
    expect(h.d.step()).toBe('hold');
    h.advance(100_000);
    expect(h.d.step()).toBe('hold'); // 100 s of a fresh 300 s budget
  });

  it('grace while holding but standby reconciles once and settles in the outer run with exactly one outcome', () => {
    const h = harness();
    h.d.step();
    h.set({ state: lapsed({ holds: true, epoch: 11, ownEpochAcquisitions: 4 }) }); // holding, role still standby
    h.advance(300_000);
    // The reconcile promotes the role; the nested roleChange → reconcileRole → step() is re-entrant.
    h.onReconcile(() => { h.set({ awake: true }); expect(h.d.step()).toBe('hold'); });
    expect(h.d.step()).toBe('proceed');
    expect(h.reconcileCalls()).toBe(1);
    const ends = h.events.filter((e) => e.phase === 'end');
    expect(ends).toHaveLength(1);
    expect(ends[0]).toMatchObject({ resolution: 'reacquired', restart: false });
  });

  it('records the epoch gap without a restart', () => {
    const h = harness();
    h.d.step();
    h.set({ awake: true, state: lapsed({ holds: true, epoch: 13, ownEpochAcquisitions: 4, ownAcquiredEpochs: [9, 10, 13] }) });
    expect(h.d.step()).toBe('proceed');
    expect(h.events.at(-1)).toMatchObject({ resolution: 'epoch-gap-unexplained', restart: false, missingEpochCount: 2, ownAcquiredEpochs: [9, 10, 13] });
  });

  it('a relinquish during the deferral ends it with a restart', () => {
    const h = harness();
    h.d.step();
    h.set({ state: lapsed({ relinquishedSinceConfirm: true }) });
    expect(h.d.step()).toBe('proceed');
    expect(h.events.at(-1)).toMatchObject({ resolution: 'relinquished', restart: true });
  });

  it('holding already at decision time never defers', () => {
    const h = harness();
    h.set({ state: lapsed({ holds: true }) });
    expect(h.d.step()).toBe('proceed');
    expect(h.d.isActive()).toBe(false);
  });

  it('an unreadable lease state falls back to the restart path and ends an active deferral', () => {
    let throwOnRead = false;
    let awake = false;
    const events: DeferralEvent[] = [];
    const d = new RoleRestartDeferral({
      bootAwake: true, isAwake: () => awake, enabled: () => true, graceMs: 300_000,
      readState: () => { if (throwOnRead) throw new Error('lease read failed'); return lapsed(); },
      lastTransitionReason: () => 'lease-tick', ingressGate: () => GATED, reconcileRoleNow: () => {},
      monoNow: () => 0, onEvent: (e) => events.push(e),
    });
    expect(d.step()).toBe('hold');
    throwOnRead = true;
    expect(d.step()).toBe('proceed');
    expect(d.isActive()).toBe(false);
    expect(events.at(-1)).toMatchObject({ phase: 'end', resolution: 'failover-restart', restart: true });
    expect(d.step()).toBe('proceed'); // not deferring, still the restart path
  });

  it('the switch off is checked first: no state is read and the shipped path runs', () => {
    let reads = 0;
    const d = new RoleRestartDeferral({
      bootAwake: true, isAwake: () => false, enabled: () => false, graceMs: 300_000,
      readState: () => { reads++; throw new Error('must not be read'); },
      lastTransitionReason: () => 'lease-tick', ingressGate: () => GATED, reconcileRoleNow: () => {},
    });
    expect(d.step()).toBe('proceed');
    expect(reads).toBe(0);
  });

  it('no new deferral starts while a role restart request is already pending', () => {
    const d = new RoleRestartDeferral({
      bootAwake: true, isAwake: () => false, enabled: () => true, graceMs: 300_000,
      readState: () => lapsed(), lastTransitionReason: () => 'lease-tick', ingressGate: () => GATED,
      reconcileRoleNow: () => {}, restartRequestPending: () => true,
    });
    expect(d.step()).toBe('proceed');
    expect(d.isActive()).toBe(false);
  });

  it('ownRoleRestartPending sees only this process\'s own role-change request', async () => {
    const { ownRoleRestartPending } = await import('../../src/core/roleFollowRestart.js');
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-role-restart-'));
    expect(ownRoleRestartPending(dir, 4242)).toBe(false);
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'state', 'restart-requested.json'), JSON.stringify({ requestedBy: 'role-change', pid: 4242 }));
    expect(ownRoleRestartPending(dir, 4242)).toBe(true);
    expect(ownRoleRestartPending(dir, 1)).toBe(false);
    fs.writeFileSync(path.join(dir, 'state', 'restart-requested.json'), JSON.stringify({ requestedBy: 'update', pid: 4242 }));
    expect(ownRoleRestartPending(dir, 4242)).toBe(false);
    const { SafeFsExecutor } = await import('../../src/core/SafeFsExecutor.js');
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/role-restart-deferral.test.ts:cleanup' });
  });
});
