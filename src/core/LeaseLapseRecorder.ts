/**
 * LeaseLapseRecorder — durable, evidence-only record of every serving-lease lapse
 * (docs/specs/lease-lapse-deferred-role-restart.md §2.3).
 *
 * One episode per holding → not-holding edge. Lines are append-only and immutable:
 *   - `boot`     once per server start (carries this process's fresh `processId`)
 *   - `open`     at the first lapse edge, with measurements taken at that moment
 *   - `edge`     each later lapse/hold edge inside the open episode (compact, < 200 B)
 *   - `resolved` exactly once, when holding has continued for 5 quiet minutes, or a restart is
 *                requested, or the deferral's paused budget runs out
 * An `open` with no `resolved` is `interrupted` when a later `boot` line carries a different
 * `processId` (or the open's `processId` differs from the current process); otherwise `active`.
 *
 * The record carries measurements and no cause label. It gates nothing: every write is wrapped so a
 * failure can never affect the lease or the role decision, and it runs after the decision is made.
 */

import { randomUUID } from 'node:crypto';
import os from 'node:os';
import { JsonlStore } from './storage/JsonlStore.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import type { DeferralEvent, IngressGateSnapshot } from './roleFollowRestart.js';
import type { LeaseLapseState } from './LeaseCoordinator.js';

export const LEASE_LAPSE_SCHEMA_VERSION = 1;
/** Segment size: under the files read route's 1 MiB cap (src/server/fileRoutes.ts) with an 8 KB check. */
export const LEASE_LAPSE_LOG_MAX_BYTES = 900 * 1024;
export const LEASE_LAPSE_LOG_CHECK_EVERY_BYTES = 8 * 1024;
/** Five segments cover the 7-day review window even at a worst-case flap. */
export const LEASE_LAPSE_LOG_KEEP_SEGMENTS = 5;
/** Holding this long without a lapse closes the episode. */
export const LEASE_LAPSE_QUIET_CLOSE_MS = 5 * 60_000;
const SAMPLE_HEAD = 10;
const SAMPLE_TAIL = 10;
const OUTCOME_HEAD = 5;
const OUTCOME_TAIL = 5;

export interface EventLoopWindow {
  status: 'ok' | 'not-covered';
  maxMs: number | null;
  maxWindowP99Ms: number | null;
  ringStartAt: number | null;
  lastWindowEndAt: number | null;
  unsampledFromMs: number | null;
}

export interface LeaseLapseMedia {
  peers: Array<{ peer: string; lastOkAt: number | null; consecutiveFailures: number; lastErrorClass: string | null }>;
  git: { lastOkAt: number | null; lastErrorClass: string | null } | null;
}

export interface LeaseLapseRecorderDeps {
  filePath: string;
  machineId: () => string | undefined;
  readState: () => LeaseLapseState | null;
  lastTransitionReason?: () => string | undefined;
  /** Late-bound: WriteAdmission is constructed after the coordinator. Null/absent → `{status:'disabled'}`. */
  eventLoopWindowSince?: () => ((sinceMs: number) => EventLoopWindow) | null;
  renewTimerMaxGapSince?: (sinceMono: number) => number | null;
  media?: () => LeaseLapseMedia;
  monoNow: () => number;
  now?: () => number;
  /** Injected for tests; production builds the JsonlStore from filePath. */
  store?: { appendObject(obj: unknown): void; checkRotationNow(): boolean };
  log?: (msg: string) => void;
}

/** Keeps the first and last N items plus an exact total, so memory and record size stay bounded. */
class HeadTail<T> {
  head: T[] = [];
  tail: T[] = [];
  total = 0;
  constructor(private readonly h: number, private readonly t: number) {}
  push(v: T): void {
    this.total++;
    if (this.head.length < this.h) { this.head.push(v); return; }
    this.tail.push(v);
    if (this.tail.length > this.t) this.tail.shift();
  }
  toJSON(): { first: T[]; last: T[]; total: number } { return { first: this.head, last: this.tail, total: this.total }; }
}

interface OpenEpisode {
  episodeId: string;
  openedAt: number;
  edgeCount: number;
  reopenCount: number;
  holding: boolean;
  lastHoldAt: number | null;
  acquireAttempts: HeadTail<{ at: number; outcome: 'acquired' | 'failed' }>;
  acquireOutcomeCounts: { acquired: number; failed: number };
  deferralOutcomeCounts: Record<string, number>;
  deferralOutcomes: HeadTail<{ at: number; resolution: string; restart: boolean }>;
  ingressGate: IngressGateSnapshot | null;
  restart: 'none' | 'deferred' | 'immediate' | 'throttled';
  lastDeferralEnd: DeferralEvent | null;
  episodePausedMs: number;
}

export class LeaseLapseRecorder {
  readonly processId = randomUUID();
  private readonly store: { appendObject(obj: unknown): void; checkRotationNow(): boolean } | null;
  private episode: OpenEpisode | null = null;
  /** (wall, mono) pair while holding, for the wall-vs-monotonic clock delta at the next lapse. */
  private holdingClockPair: { wall: number; mono: number } | null = null;

  constructor(private readonly d: LeaseLapseRecorderDeps) {
    let store: LeaseLapseRecorder['store'] = null;
    try {
      store = d.store ?? new JsonlStore(d.filePath, {
        maxBytes: LEASE_LAPSE_LOG_MAX_BYTES,
        keepSegments: LEASE_LAPSE_LOG_KEEP_SEGMENTS,
        checkEveryBytes: LEASE_LAPSE_LOG_CHECK_EVERY_BYTES,
      });
      // A short-lived process writing under the check interval must not let a segment creep past the cap.
      store.checkRotationNow();
    } catch (err) {
      d.log?.(`[lease-lapse] attribution log unavailable: ${err instanceof Error ? err.message : String(err)}`); // @silent-fallback-ok: evidence only
      store = null;
    }
    this.store = store;
    this.write({ kind: 'boot' });
  }

  private now(): number { return (this.d.now ?? Date.now)(); }

  private write(line: Record<string, unknown>): void {
    if (!this.store) return;
    try {
      this.store.appendObject({ schemaVersion: LEASE_LAPSE_SCHEMA_VERSION, ts: new Date(this.now()).toISOString(), processId: this.processId, machineId: this.d.machineId() ?? null, ...line });
    } catch (err) {
      this.d.log?.(`[lease-lapse] attribution write failed: ${err instanceof Error ? err.message : String(err)}`); // @silent-fallback-ok: evidence only, never affects the lease
    }
  }

  /** True while an episode is open (tests and /health use). */
  hasOpenEpisode(): boolean { return this.episode !== null; }

  /** A holding/not-holding edge seen by the coordinator at a renew tick or lease tick. */
  onHoldingEdge(holds: boolean): void {
    try {
      const now = this.now();
      if (!holds) {
        if (!this.episode) { this.openEpisode(now); return; }
        const ep = this.episode;
        ep.edgeCount++;
        ep.reopenCount++;
        ep.holding = false;
        this.write({ kind: 'edge', episodeId: ep.episodeId, edge: 'lapse' });
        return;
      }
      this.holdingClockPair = { wall: now, mono: this.d.monoNow() };
      if (!this.episode) return;
      const ep = this.episode;
      ep.edgeCount++;
      ep.holding = true;
      ep.lastHoldAt = now;
      this.write({ kind: 'edge', episodeId: ep.episodeId, edge: 'hold' });
    } catch { /* @silent-fallback-ok: evidence only */ }
  }

  /** One acquireIfEligible outcome while not holding. */
  onAcquireAttempt(acquired: boolean): void {
    try {
      const ep = this.episode;
      if (!ep) return;
      const outcome = acquired ? 'acquired' : 'failed';
      ep.acquireAttempts.push({ at: this.now(), outcome });
      ep.acquireOutcomeCounts[outcome]++;
    } catch { /* @silent-fallback-ok: evidence only */ }
  }

  /** Deferral start/end from RoleRestartDeferral. */
  onDeferral(ev: DeferralEvent): void {
    try {
      if (!this.episode) this.openEpisode(this.now());
      const ep = this.episode!;
      if (ev.phase === 'start') {
        if (!ep.ingressGate && ev.ingress) ep.ingressGate = ev.ingress;
        if (ep.restart === 'none') ep.restart = 'deferred';
        return;
      }
      const resolution = ev.resolution ?? 'unknown';
      ep.deferralOutcomeCounts[resolution] = (ep.deferralOutcomeCounts[resolution] ?? 0) + 1;
      ep.deferralOutcomes.push({ at: ev.at, resolution, restart: ev.restart === true });
      ep.lastDeferralEnd = ev;
      ep.episodePausedMs = ev.episodePausedMs ?? ep.episodePausedMs;
      if (ev.restart) {
        ep.restart = 'immediate';
        this.closeEpisode(resolution);
      }
    } catch { /* @silent-fallback-ok: evidence only */ }
  }

  /** Today's restart decision for the open episode (reconcileRole): a throttled request is recorded as such. */
  noteRoleRestartDecision(decision: 'restart' | 'too-soon'): void {
    try {
      const ep = this.episode;
      if (!ep) return;
      ep.restart = decision === 'too-soon' ? 'throttled' : 'immediate';
      this.closeEpisode(ep.lastDeferralEnd?.resolution ?? (decision === 'too-soon' ? 'throttled' : 'failover-restart'));
    } catch { /* @silent-fallback-ok: evidence only, never delays the restart */ }
  }

  /** Periodic check (the 60 s reconcile): closes an episode after 5 quiet minutes of holding. */
  tick(): void {
    try {
      const ep = this.episode;
      if (!ep) return;
      const state = this.d.readState();
      if (state?.holds) {
        this.holdingClockPair = { wall: this.now(), mono: this.d.monoNow() };
        if (!ep.holding) { ep.holding = true; ep.lastHoldAt = this.now(); }
      }
      if (ep.holding && ep.lastHoldAt !== null && this.now() - ep.lastHoldAt >= LEASE_LAPSE_QUIET_CLOSE_MS) {
        const resolution = ep.lastDeferralEnd?.resolution ?? 'no-demote';
        this.closeEpisode(resolution);
      }
    } catch { /* @silent-fallback-ok: evidence only */ }
  }

  private openEpisode(now: number): void {
    const state = this.d.readState();
    const ttl = state?.ttlMs ?? 60_000;
    const sinceConfirmed = state?.msSinceConfirmedRenewal ?? null;
    const lastConfirmedAt = sinceConfirmed !== null ? now - sinceConfirmed : null;
    const windowStart = lastConfirmedAt !== null ? lastConfirmedAt - ttl : now - 2 * ttl;
    const monoNow = this.d.monoNow();
    const monoWindowStart = sinceConfirmed !== null ? monoNow - sinceConfirmed - ttl : monoNow - 2 * ttl;
    let eventLoop: Record<string, unknown> = { status: 'disabled' };
    try {
      const reader = this.d.eventLoopWindowSince?.() ?? null;
      if (reader) eventLoop = { ...reader(windowStart) };
    } catch (err) {
      eventLoop = { status: 'disabled' };
      DegradationReporter.getInstance().report({
        feature: 'LeaseLapseRecorder.eventLoopWindow',
        primary: 'Event-loop stall window recorded with the lease-lapse episode',
        fallback: 'Episode recorded with eventLoop status disabled',
        reason: `event-loop window read failed: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'This lease loss cannot be attributed to a server stall from its own record.',
      });
    }
    let clockDeltaMs: number | null = null;
    if (this.holdingClockPair) {
      clockDeltaMs = Math.round((now - this.holdingClockPair.wall) - (monoNow - this.holdingClockPair.mono));
    }
    let media: LeaseLapseMedia | null = null;
    try { media = this.d.media?.() ?? null; } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'LeaseLapseRecorder.mediaHealth',
        primary: 'Lease medium health recorded with the lease-lapse episode',
        fallback: 'Episode recorded without medium health',
        reason: `medium health read failed: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'This lease loss cannot be attributed to a failing confirmation path from its own record.',
      });
    }
    const episodeId = randomUUID();
    this.episode = {
      episodeId, openedAt: now, edgeCount: 1, reopenCount: 0, holding: false, lastHoldAt: null,
      acquireAttempts: new HeadTail(SAMPLE_HEAD, SAMPLE_TAIL), acquireOutcomeCounts: { acquired: 0, failed: 0 },
      deferralOutcomeCounts: {}, deferralOutcomes: new HeadTail(OUTCOME_HEAD, OUTCOME_TAIL),
      ingressGate: null, restart: 'none', lastDeferralEnd: null, episodePausedMs: 0,
    };
    this.write({
      kind: 'open', episodeId,
      epoch: state?.epoch ?? null,
      verdict: state?.verdict ?? null,
      transitionReason: this.d.lastTransitionReason?.() ?? null,
      msSinceConfirmedRenewal: sinceConfirmed,
      ttlMs: ttl,
      foreignVerifiedHolder: state?.foreignVerifiedHolder ?? null,
      higherEpochEvidence: state?.higherEpochEvidence ?? null,
      eventLoop,
      renewTimer: { maxGapMs: this.d.renewTimerMaxGapSince?.(monoWindowStart) ?? null },
      media,
      load: { loadavg: os.loadavg(), cpus: os.cpus().length },
      clockDeltaMs,
    });
  }

  private closeEpisode(resolution: string): void {
    const ep = this.episode;
    if (!ep) return;
    this.episode = null;
    const state = this.d.readState();
    const last = ep.lastDeferralEnd;
    this.write({
      kind: 'resolved', episodeId: ep.episodeId,
      restart: ep.restart,
      resolution,
      recoveryPath: last?.recoveryPath ?? state?.lastRecoveryPath ?? null,
      missingEpochCount: last?.missingEpochCount ?? 0,
      ownAcquiredEpochs: (last?.ownAcquiredEpochs ?? state?.ownAcquiredEpochs ?? []).slice(-10),
      elapsedMs: this.now() - ep.openedAt,
      episodePausedMs: ep.episodePausedMs,
      edgeCount: ep.edgeCount,
      reopenCount: ep.reopenCount,
      acquireAttempts: ep.acquireAttempts.toJSON(),
      acquireAttemptOutcomeCounts: ep.acquireOutcomeCounts,
      deferralOutcomeCounts: ep.deferralOutcomeCounts,
      deferralOutcomeSamples: ep.deferralOutcomes.toJSON(),
      ingressGate: ep.ingressGate,
    });
  }
}
