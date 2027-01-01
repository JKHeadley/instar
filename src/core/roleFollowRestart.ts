/**
 * A machine whose role changed restarts once, so the normal boot path builds what the new role
 * needs: the scheduler exists only on a machine awake at boot, and nothing else starts or stops
 * it (docs/specs/lease-scheduler-role-continuity.eli16.md). One tested path instead of a second way to
 * start. A durable timestamp bounds it, so a flapping lease cannot become a restart loop.
 */

import { readRestartRequestFile, removeActiveRestartRequestFile, publishRestartRequestUnderLock, withRestartRequestFileAsync } from './restartRequestFile.js';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { announceRestartRequested, announceRestartWithdrawn } from './restartRequestSignal.js';

export const ROLE_RESTART_MIN_INTERVAL_MS = 15 * 60_000;

export type RoleRestartDecision = 'restart' | 'same-as-boot' | 'not-applicable' | 'too-soon';

export function decideRoleRestart(input: {
  applies: boolean;
  bootAwake: boolean;
  nowAwake: boolean;
  lastRestartAtMs: number | null;
  nowMs: number;
}): RoleRestartDecision {
  if (!input.applies) return 'not-applicable';
  if (input.bootAwake === input.nowAwake) return 'same-as-boot';
  if (input.lastRestartAtMs !== null && input.nowMs - input.lastRestartAtMs < ROLE_RESTART_MIN_INTERVAL_MS) return 'too-soon';
  return 'restart';
}

export interface RoleRestartFiles {
  stateDir: string;
  now?: () => number;
  leaseEpoch?: number;
  machineId?: string;
  /** The machine that led before this one, and since when; absent or null when not known. */
  previousLead?: { holder: string; since: number } | null;
  /** Re-checked after the lease wait, before the request is written: false means the role moved back and nothing is written. */
  stillNeeded?: () => boolean;
}

function stampPath(stateDir: string): string {
  return path.join(stateDir, 'state', 'role-restart.json');
}

export interface RecentPromotion {
  id: string;
  at: number;
  verified: boolean;
  leaseEpoch: number | null;
  previousLead: { holder: string; since: number } | null;
}

/** A recent awake role-change request, including legacy stamps with unknown identity. */
export function readRecentPromotion(stateDir: string, now = Date.now(), live?: { leaseEpoch: number; machineId: string; holdsLease: boolean }): RecentPromotion | null {
  try {
    const row = JSON.parse(fs.readFileSync(stampPath(stateDir), 'utf-8')) as
      { at?: unknown; toAwake?: unknown; promotionId?: unknown; leaseEpoch?: unknown; machineId?: unknown; sweepCompletedAt?: unknown; leaseObservedAt?: unknown; previousLead?: { holder?: unknown; since?: unknown } | null };
    if (row.toAwake !== true || typeof row.at !== 'number' || !Number.isFinite(row.at)
      || typeof row.sweepCompletedAt === 'number') return null;
    const hasId = typeof row.promotionId === 'string' && /^[a-f0-9-]{36}$/.test(row.promotionId);
    const epoch = typeof row.leaseEpoch === 'number' && Number.isSafeInteger(row.leaseEpoch) && row.leaseEpoch > 0
      ? row.leaseEpoch : null;
    const leaseObservedAt = typeof row.leaseObservedAt === 'number' && row.leaseObservedAt >= row.at
      ? row.leaseObservedAt
      : row.at;
    const verified = hasId && epoch !== null && !!live && live.holdsLease
      && live.leaseEpoch === epoch && row.machineId === live.machineId
      && now >= leaseObservedAt && now - leaseObservedAt <= 60 * 60_000;
    const lead = row.previousLead;
    const previousLead = lead && typeof lead.holder === 'string' && typeof lead.since === 'number' && Number.isFinite(lead.since)
      ? { holder: lead.holder, since: lead.since } : null;
    return { id: hasId ? row.promotionId as string : `legacy-${row.at}`, at: row.at, verified, leaseEpoch: epoch, previousLead };
  } catch {
    // @silent-fallback-ok: a missing or unreadable promotion stamp cannot confer catch-up authority.
    return null;
  }
}

/** Consume only the promotion whose missed-work sweep finished. Later ordinary boots resume normal scheduling. */
export function markPromotionSweepComplete(stateDir: string, promotionId: string, now = Date.now()): void {
  const file = stampPath(stateDir);
  const row = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  const rowId = typeof row.promotionId === 'string' ? row.promotionId : `legacy-${row.at}`;
  if (row.toAwake !== true || rowId !== promotionId || typeof row.sweepCompletedAt === 'number') return;
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...row, sweepCompletedAt: now }), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

interface RoleRestartStamp {
  at?: unknown;
  roleRequestedAt?: unknown;
  toAwake?: unknown;
  carriedBy?: unknown;
  leaseEpoch?: unknown;
  machineId?: unknown;
  leaseObservedAt?: unknown;
  promotionId?: unknown;
  previousLead?: unknown;
}

function readRoleRestartStamp(stateDir: string): RoleRestartStamp | null {
  try {
    return JSON.parse(fs.readFileSync(stampPath(stateDir), 'utf-8')) as RoleRestartStamp | null;
  } catch {
    return null; // @silent-fallback-ok: no stamp yet is the normal first case
  }
}

function lastPublishedRoleRestart(stamp: RoleRestartStamp | null): number | null {
  // Older stamps predate the distinction and only recorded published role requests.
  const at = stamp?.roleRequestedAt === undefined ? stamp?.at : stamp.roleRequestedAt;
  return typeof at === 'number' && Number.isFinite(at) ? at : null;
}

export function readLastRoleRestart(stateDir: string): number | null {
  return lastPublishedRoleRestart(readRoleRestartStamp(stateDir));
}

/**
 * Ask for the same planned restart an update uses. The request goes first: if the stamp then
 * fails, the worst case is one more restart, and after any restart the role matches boot, so
 * that cannot loop. The other order could record a restart that was never asked for.
 */
export async function requestRoleRestart(files: RoleRestartFiles, toAwake: boolean): Promise<void> {
  const now = (files.now ?? Date.now)();
  const requestedAt = new Date(now).toISOString();
  const reason = toAwake ? 'this machine took the lease' : 'this machine gave up the lease';
  // planned-restart-keeps-lead §1 step 1: the lease holder extends its lease over the coming boot
  // BEFORE the request is visible to either consumer. Resolves at once when nothing is signed.
  await announceRestartRequested({ requestedBy: 'role-change', reason, requestedAt });
  if (files.stillNeeded && !files.stillNeeded()) return; // the role moved back while the lease was secured
  const dir = path.join(files.stateDir, 'state');
  fs.mkdirSync(dir, { recursive: true });
  const flag = path.join(dir, 'restart-requested.json');
  const raw = JSON.stringify({
    requestedAt,
    requestedBy: 'role-change',
    reason,
    plannedRestart: true,
    expiresAt: new Date(now + 60 * 60_000).toISOString(),
    pid: process.pid,
  }, null, 2);
  await withRestartRequestFileAsync(flag, () => {
    if (files.stillNeeded && !files.stillNeeded()) return;
    const current = readRestartRequestFile(flag);
    const result = publishRestartRequestUnderLock(flag, raw, current);
    const carriedBy = !result.published && current !== null
      ? createHash('sha256').update(current).digest('hex')
      : null;
    const previous = readRoleRestartStamp(files.stateDir);
    const storeStamp = (stamp: RoleRestartStamp) => SafeFsExecutor.atomicWriteFileSync(
      stampPath(files.stateDir), JSON.stringify(stamp), { operation: 'roleFollowRestart:stamp', mode: 0o600 },
    );
    if (carriedBy && previous?.carriedBy === carriedBy && previous.toAwake === toAwake &&
        (!toAwake || (previous.leaseEpoch === (files.leaseEpoch ?? null) && previous.machineId === (files.machineId ?? null)))) {
      // Keep the promotion ID and original time while refreshing evidence of the same live epoch.
      const observedAt = typeof previous.leaseObservedAt === 'number' ? previous.leaseObservedAt : previous.at;
      if (toAwake && typeof observedAt === 'number' && now - observedAt >= 30 * 60_000) {
        storeStamp({ ...previous, leaseObservedAt: now });
      }
      return;
    }

    // A retained restart can carry promotion evidence, but if it disappears the
    // next role check must be free to publish. Only our own publication advances cooldown.
    const roleRequestedAt = result.published ? now : lastPublishedRoleRestart(previous);
    storeStamp({
      at: now, toAwake, roleRequestedAt, carriedBy,
      ...(toAwake ? { promotionId: randomUUID(), leaseEpoch: files.leaseEpoch ?? null, machineId: files.machineId ?? null, leaseObservedAt: now, previousLead: files.previousLead ?? null } : {}),
    });
  });
}

/**
 * Take back a role restart this process asked for and no longer needs. A planned restart can wait
 * a long time (a running Local Verify holds it). If the role returns to what it was at boot while
 * the request waits, the restart has nothing left to do: this process already has what its role
 * needs. Left in place, it ran anyway, ended the verify that started next, and left the lease
 * unrenewed for the length of a boot (seen on 2026-11-20: a machine that had the lease back ten
 * minutes was restarted for "this machine gave up the lease").
 *
 * Only a request written by this process for a role change is removed: an update's request, or
 * one from another writer, is never touched. Returns true when a request was withdrawn.
 */
export function withdrawRoleRestart(files: Pick<RoleRestartFiles, 'stateDir'>, pid: number = process.pid): boolean {
  const flag = path.join(files.stateDir, 'state', 'restart-requested.json');
  let raw: string;
  let row: { requestedBy?: unknown; pid?: unknown };
  try {
    raw = fs.readFileSync(flag, 'utf-8');
    row = JSON.parse(raw) as { requestedBy?: unknown; pid?: unknown };
  } catch {
    return false; // @silent-fallback-ok: no request (or one being written) means nothing to withdraw
  }
  if (!row || row.requestedBy !== 'role-change' || row.pid !== pid) return false;
  if (!removeActiveRestartRequestFile(flag, raw)) return false;
  announceRestartWithdrawn(); // the pending-restart renewal returns to the TTL at once
  return true;
}

/**
 * True when this process's own role-change restart request is on disk (published and not yet
 * consumed or withdrawn). The deferral never starts beside one (lease-lapse-deferred-role-restart).
 */
export function ownRoleRestartPending(stateDir: string, pid: number = process.pid): boolean {
  try {
    const row = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'restart-requested.json'), 'utf-8')) as { requestedBy?: unknown; pid?: unknown };
    return !!row && row.requestedBy === 'role-change' && row.pid === pid;
  } catch {
    return false; // @silent-fallback-ok: no request file means none is pending
  }
}

// ── lease-lapse-deferred-role-restart ────────────────────────────────────────
// docs/specs/lease-lapse-deferred-role-restart.md. After a pure self-lapse (this machine's own
// fence tripped, the lease still names it, nobody else holds it), the demote keeps every safety
// effect (role standby, read-only, scheduler paused) but the role restart is deferred within a
// bounded paused-time budget. A real takeover, a relinquish, lost ingress gating or an exhausted
// budget all return to today's restart path. The fence, not the restart, is what keeps two
// machines from acting; nothing here grants authority.

/** The shape the controller reads (LeaseCoordinator.leaseLapseState(), via the coordinator). */
export interface DeferralLeaseState {
  holds: boolean;
  verdict: string;
  epoch: number;
  ownVerifiedLeaseAtEpoch: boolean;
  foreignVerifiedHolder: string | null;
  higherEpochEvidence: boolean;
  relinquishedSinceConfirm: boolean;
  ownEpochAcquisitions: number;
  ownAcquiredEpochs: number[];
  lastRecoveryPath: string | null;
}

export const DEFERRED_ROLE_RESTART_GRACE_DEFAULT_MS = 300_000;
export const DEFERRED_ROLE_RESTART_GRACE_MIN_MS = 240_000; // two lease ticks
export const DEFERRED_ROLE_RESTART_GRACE_MAX_MS = ROLE_RESTART_MIN_INTERVAL_MS; // 15 min
/** A deferral starting within this long of the previous one's end continues the same episode budget. */
export const DEFERRAL_EPISODE_QUIET_MS = 5 * 60_000;
/** The only demote reason that is this machine's own fence (MultiMachineCoordinator.reconcileRoleToLease). */
export const SELF_FENCE_DEMOTE_REASON = 'lease-tick';

export function clampDeferredGraceMs(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFERRED_ROLE_RESTART_GRACE_DEFAULT_MS;
  return Math.min(DEFERRED_ROLE_RESTART_GRACE_MAX_MS, Math.max(DEFERRED_ROLE_RESTART_GRACE_MIN_MS, Math.round(value)));
}

export type DeferralResolution =
  | 'reacquired' | 'late-confirmation' | 'failover-restart' | 'relinquished'
  | 'epoch-gap-unexplained' | 'grace-restart' | 'ingress-ungated' | 'disabled';

export interface IngressGateSnapshot { ok: boolean; entries: Array<{ id: string; gated: boolean; gate: string }> }

/**
 * Pure eligibility check (§2.1). Returns null when the demote may defer, or the reason it may not.
 */
export function demoteDeferralBlocker(input: {
  enabled: boolean;
  bootAwake: boolean;
  nowAwake: boolean;
  transitionReason: string | undefined;
  state: DeferralLeaseState | null;
  ingress: IngressGateSnapshot;
}): string | null {
  if (!input.enabled) return 'disabled';
  if (!input.bootAwake || input.nowAwake) return 'not-a-demote-from-boot-awake';
  if (input.transitionReason !== SELF_FENCE_DEMOTE_REASON) return `reason:${input.transitionReason ?? 'none'}`;
  const s = input.state;
  if (!s) return 'no-lease-state';
  if (s.holds) return 'holding';
  if (!s.ownVerifiedLeaseAtEpoch) return 'no-own-verified-lease';
  if (s.foreignVerifiedHolder) return 'foreign-holder';
  if (s.higherEpochEvidence) return 'higher-epoch';
  if (s.relinquishedSinceConfirm) return 'relinquished';
  if (!input.ingress.ok) return 'ingress-ungated';
  return null;
}

export type RecheckOutcome =
  | { kind: 'keep-deferring' }
  | { kind: 'end-no-restart'; resolution: DeferralResolution; missingEpochCount: number }
  | { kind: 'end-restart'; resolution: DeferralResolution }
  | { kind: 'reconcile-then-recheck' };

/**
 * Pure re-check table (§2.2), rows in order: takeover/relinquish/ingress/disabled → restart;
 * holding and back at the boot role → end without restart (labelled by the epoch accounting);
 * paused budget spent → restart (after one reconcile when holding but still standby);
 * anything else keeps deferring.
 */
export function decideDeferralRecheck(input: {
  enabled: boolean;
  bootAwake: boolean;
  nowAwake: boolean;
  state: DeferralLeaseState | null;
  ingressOk: boolean;
  epochAtDefer: number;
  ownAcquisitionsAtDefer: number;
  pausedMs: number;
  graceMs: number;
  reconciledThisRun: boolean;
}): RecheckOutcome {
  const s = input.state;
  if (!input.enabled) return { kind: 'end-restart', resolution: 'disabled' };
  if (!s) return { kind: 'end-restart', resolution: 'failover-restart' };
  if (s.foreignVerifiedHolder || s.higherEpochEvidence) return { kind: 'end-restart', resolution: 'failover-restart' };
  if (s.relinquishedSinceConfirm) return { kind: 'end-restart', resolution: 'relinquished' };
  if (!input.ingressOk) return { kind: 'end-restart', resolution: 'ingress-ungated' };
  if (s.holds && input.nowAwake === input.bootAwake) {
    const advance = Math.max(0, s.epoch - input.epochAtDefer);
    const own = Math.max(0, s.ownEpochAcquisitions - input.ownAcquisitionsAtDefer);
    if (advance > own) return { kind: 'end-no-restart', resolution: 'epoch-gap-unexplained', missingEpochCount: advance - own };
    // Same epoch: a late confirmation, or a same-epoch renew from acquireIfEligible (labelled by the recorded path).
    const sameEpochLate = advance === 0 && s.lastRecoveryPath === 'late-confirmation';
    return { kind: 'end-no-restart', resolution: sameEpochLate ? 'late-confirmation' : 'reacquired', missingEpochCount: 0 };
  }
  if (input.pausedMs >= input.graceMs) {
    if (s.holds && input.nowAwake !== input.bootAwake && !input.reconciledThisRun) return { kind: 'reconcile-then-recheck' };
    return { kind: 'end-restart', resolution: 'grace-restart' };
  }
  return { kind: 'keep-deferring' };
}

export interface DeferralEvent {
  phase: 'start' | 'end';
  at: number;
  epochAtDefer: number;
  resolution?: DeferralResolution;
  restart?: boolean;
  missingEpochCount?: number;
  pausedMs?: number;
  episodePausedMs?: number;
  ingress?: IngressGateSnapshot;
  recoveryPath?: string | null;
  ownAcquiredEpochs?: number[];
}

export interface RoleRestartDeferralDeps {
  bootAwake: boolean;
  isAwake: () => boolean;
  enabled: () => boolean;
  graceMs: number;
  readState: () => DeferralLeaseState | null;
  lastTransitionReason: () => string | undefined;
  ingressGate: () => IngressGateSnapshot;
  /** Runs the coordinator's role reconcile once (row 4, holding but still standby). */
  reconcileRoleNow: () => void;
  /** True while a role restart request from this process is being written or is pending (no new deferral then). */
  restartRequestPending?: () => boolean;
  monoNow?: () => number;
  wallNow?: () => number;
  onEvent?: (ev: DeferralEvent) => void;
  log?: (msg: string) => void;
}

export interface RoleRestartDeferralStatus { since: string; graceEndsAt: string; epochAtDefer: number }

/**
 * The deferral state machine. reconcileRole calls step() first on every run; 'hold' means return
 * without touching today's restart path, 'proceed' means run today's path unchanged. While a
 * deferral is active, step() never answers 'proceed' unless the deferral just ended, so a clean
 * re-acquire never reaches requestRoleRestart (no announcement, no lease-continuity episode).
 */
export class RoleRestartDeferral {
  private active: { startMono: number; startWall: number; epochAtDefer: number; ownAtDefer: number; budgetBeforeMs: number } | null = null;
  private episodeBudgetUsedMs = 0;
  private lastEndMono: number | null = null;
  private stepping = false;
  private readonly mono: () => number;
  private readonly wall: () => number;

  constructor(private readonly d: RoleRestartDeferralDeps) {
    this.mono = d.monoNow ?? (() => performance.now());
    this.wall = d.wallNow ?? (() => Date.now());
  }

  isActive(): boolean { return this.active !== null; }

  status(): RoleRestartDeferralStatus | null {
    if (!this.active) return null;
    const remaining = Math.max(0, this.d.graceMs - this.active.budgetBeforeMs);
    return {
      since: new Date(this.active.startWall).toISOString(),
      graceEndsAt: new Date(this.active.startWall + remaining).toISOString(),
      epochAtDefer: this.active.epochAtDefer,
    };
  }

  step(): 'hold' | 'proceed' {
    if (this.stepping) return this.active ? 'hold' : 'proceed'; // re-entrant roleChange during our own reconcile
    this.stepping = true;
    try {
      return this.active ? this.recheck() : this.maybeStart();
    } catch (err) {
      // Fail toward today's restart path: an unreadable lease state must never suppress a restart.
      this.d.log?.(`[lease] role restart deferral check failed (${err instanceof Error ? err.message : String(err)}); using the normal restart path`);
      if (this.active) {
        try { this.end('failover-restart', true, 0, null); } catch { this.active = null; } // @silent-fallback-ok: the restart path runs regardless
      }
      return 'proceed';
    } finally {
      this.stepping = false;
    }
  }

  private maybeStart(): 'hold' | 'proceed' {
    if (!this.d.enabled()) return 'proceed'; // checked first: the switch off is the shipped path, byte for byte
    const nowAwake = this.d.isAwake();
    if (!this.d.bootAwake || nowAwake) return 'proceed';
    if (this.d.restartRequestPending?.()) return 'proceed';
    const state = this.d.readState();
    const ingress = this.d.ingressGate();
    const blocker = demoteDeferralBlocker({
      enabled: this.d.enabled(), bootAwake: this.d.bootAwake, nowAwake,
      transitionReason: this.d.lastTransitionReason(), state, ingress,
    });
    if (blocker) return 'proceed';
    const now = this.mono();
    if (this.lastEndMono === null || now - this.lastEndMono > DEFERRAL_EPISODE_QUIET_MS) this.episodeBudgetUsedMs = 0;
    if (this.episodeBudgetUsedMs >= this.d.graceMs) return 'proceed'; // this episode's paused budget is already spent
    this.active = { startMono: now, startWall: this.wall(), epochAtDefer: state!.epoch, ownAtDefer: state!.ownEpochAcquisitions, budgetBeforeMs: this.episodeBudgetUsedMs };
    this.d.log?.(`[lease] self-lapse at epoch ${state!.epoch} with no other holder: role restart deferred (paused budget ${Math.round((this.d.graceMs - this.episodeBudgetUsedMs) / 1000)}s)`);
    this.d.onEvent?.({ phase: 'start', at: this.active.startWall, epochAtDefer: state!.epoch, ingress, episodePausedMs: this.episodeBudgetUsedMs });
    return 'hold';
  }

  private recheck(): 'hold' | 'proceed' {
    const a = this.active!;
    let reconciled = false;
    for (;;) {
      const state = this.d.readState();
      const pausedMs = a.budgetBeforeMs + (this.mono() - a.startMono);
      const outcome = decideDeferralRecheck({
        enabled: this.d.enabled(), bootAwake: this.d.bootAwake, nowAwake: this.d.isAwake(), state,
        ingressOk: this.d.ingressGate().ok, epochAtDefer: a.epochAtDefer, ownAcquisitionsAtDefer: a.ownAtDefer,
        pausedMs, graceMs: this.d.graceMs, reconciledThisRun: reconciled,
      });
      if (outcome.kind === 'keep-deferring') return 'hold';
      if (outcome.kind === 'reconcile-then-recheck') {
        reconciled = true;
        try { this.d.reconcileRoleNow(); } catch { /* @silent-fallback-ok: the next row restarts */ }
        continue;
      }
      this.end(outcome.resolution, outcome.kind === 'end-restart', outcome.kind === 'end-no-restart' ? outcome.missingEpochCount : 0, state);
      return 'proceed';
    }
  }

  private end(resolution: DeferralResolution, restart: boolean, missingEpochCount: number, state: DeferralLeaseState | null): void {
    const a = this.active!;
    const now = this.mono();
    const pausedMs = now - a.startMono;
    this.episodeBudgetUsedMs = a.budgetBeforeMs + pausedMs;
    this.lastEndMono = now;
    this.active = null;
    this.d.log?.(`[lease] role restart deferral ended: ${resolution}${restart ? ' (restart requested through the normal path)' : ' (no restart)'}`);
    this.d.onEvent?.({
      phase: 'end', at: this.wall(), epochAtDefer: a.epochAtDefer, resolution, restart, missingEpochCount,
      pausedMs, episodePausedMs: this.episodeBudgetUsedMs, recoveryPath: state?.lastRecoveryPath ?? null,
      ownAcquiredEpochs: state?.ownAcquiredEpochs ?? [],
    });
  }
}
