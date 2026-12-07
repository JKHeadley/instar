/**
 * The Local Verify waiting list (fb-7fde7f49-8ee): the PRs refused because the queue was
 * full, in the order they were FIRST refused, so a freed slot goes to the PR that has
 * waited longest instead of to whichever PR happens to ask next.
 *
 * Keyed by PR (a moved head keeps the PR's place). Each waiter carries `firstRefusedAt`
 * (never reset while it waits; carried onto the queue entry when it is admitted, so the
 * wait outside the queue can be measured) and `lastOfferedAt` (the last time the PR was
 * offered to the queue and reached the capacity check).
 *
 * A waiter only holds its place while it keeps being offered: one not offered for
 * `staleAfterMs` of running, `main`-healthy time is STALE and reserves nothing, so a PR
 * that stops being eligible or stops being offered can never hold a slot empty. The
 * clock stops while `main` is unhealthy (the watcher offers nothing then) and across a
 * server stop (the saved file carries a heartbeat `savedAt`; downtime is added back on
 * load). A waiter idle for `dropAfterMs` is dropped; the list is bounded by `maxWaiters`.
 *
 * Machine-local, single writer (the LocalVerifyService of the lease holder), persisted
 * atomically at `state/local-verify/waiting.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { isValidBaseRef, isValidPr, isValidSha } from './record.js';

const MIN = 60_000;

export const WAITING_LIST_LIMITS = Object.freeze({
  /** Three default merge-watcher passes (10 min each): a waiter not offered for this long reserves nothing. */
  staleAfterMs: 30 * MIN,
  /** A waiter not offered for this long (running, healthy time) is removed. */
  dropAfterMs: 6 * 60 * MIN,
  /** Bounded accumulation: past this, the longest-idle waiters are removed. */
  maxWaiters: 200,
  /** Heartbeat write while the list is non-empty, so downtime can be told from idleness on load. */
  heartbeatMs: 5 * MIN,
  /** How often, and how many, waiters are checked for a closed or merged PR. */
  closedSweepEveryMs: 5 * MIN,
  closedSweepBatch: 5,
});

export interface WaiterIdentity {
  readonly headSha: string;
  readonly baseSha: string;
  readonly baseRefName: string;
}

export function readWaiterIdentity(value: unknown): WaiterIdentity | undefined {
  const identity = value as Partial<WaiterIdentity> | null | undefined;
  if (isValidSha(identity?.headSha) && isValidSha(identity?.baseSha) && isValidBaseRef(identity?.baseRefName)) {
    return { headSha: identity.headSha, baseSha: identity.baseSha, baseRefName: identity.baseRefName };
  }
  return undefined;
}

export interface Waiter {
  pr: number;
  /** First queue-full refusal of this PR in this wait. Never reset while it waits. */
  firstRefusedAt: number;
  /** Last time the PR was offered and reached the capacity check (refused or admitted). */
  lastOfferedAt: number;
  refusals: number;
  identity?: WaiterIdentity;
}

interface WaitingFile {
  v: 1;
  savedAt: number;
  pausedSince: number | null;
  waiters: Waiter[];
}

export type WaiterRemoval = 'admitted' | 'closed' | 'recorded' | 'untrusted-head' | 'release-fragment-missing' | 'idle' | 'over-cap' | 'held';

/** Oldest first: by firstRefusedAt, then PR number. */
export function waiterOrder(a: Waiter, b: Waiter): number {
  return (a.firstRefusedAt - b.firstRefusedAt) || (a.pr - b.pr);
}

export class WaitingList {
  private readonly waiters = new Map<number, Waiter>();
  private readonly admissionRequests = new Map<number, {
    pending: number;
    generation: number;
    lastStarted: number;
  }>();
  /** Set while `main` is unhealthy: the waiting clock is stopped at this time. */
  private pausedSince: number | null = null;
  private lastJson: string | null = null;
  private lastWriteAt = 0;
  private sweepAt = 0;
  private sweepCursor = 0;

  constructor(
    private readonly file: string,
    private readonly now: () => number,
    private readonly audit: (e: Record<string, unknown>) => void,
  ) {}

  /** The clock the staleness rule reads: stopped while paused. */
  private clock(): number {
    return this.pausedSince ?? this.now();
  }

  isLive(w: Waiter): boolean {
    return this.clock() - w.lastOfferedAt <= WAITING_LIST_LIMITS.staleAfterMs;
  }

  get(pr: number): Waiter | null {
    return this.waiters.get(pr) ?? null;
  }

  size(): number {
    return this.waiters.size;
  }

  /** Oldest first, with liveness. */
  list(): Array<Waiter & { live: boolean }> {
    return [...this.waiters.values()].sort(waiterOrder).map((w) => ({ ...w, live: this.isLive(w) }));
  }

  /**
   * The live waiters ahead of `pr`: every live waiter refused before it (all live waiters
   * when `pr` is not waiting). Stale waiters are never ahead of anyone.
   */
  liveAhead(pr: number): Waiter[] {
    const mine = this.waiters.get(pr);
    return [...this.waiters.values()]
      .filter((w) => w.pr !== pr && this.isLive(w) && (!mine || waiterOrder(w, mine) < 0))
      .sort(waiterOrder);
  }

  /**
   * Only the latest overlapping request may change the PR's admission state.
   * Explicit placement or a hold can also supersede pending reads.
   */
  async withAdmissionRequest<T>(pr: number, run: (isCurrent: () => boolean) => Promise<T>): Promise<T> {
    const state = this.admissionRequests.get(pr) ?? { pending: 0, generation: 0, lastStarted: 0 };
    this.admissionRequests.set(pr, state);
    state.pending++;
    const generation = state.generation;
    const order = ++state.lastStarted;
    try {
      return await run(() => generation === state.generation && order === state.lastStarted);
    } finally {
      if (--state.pending === 0) this.admissionRequests.delete(pr);
    }
  }

  invalidateAdmissionRequests(pr: number): void {
    const state = this.admissionRequests.get(pr);
    if (state) state.generation++;
  }

  /** A queue-full refusal: add the PR (keeping its first refusal time) and mark it offered. */
  refused(pr: number, identity?: WaiterIdentity): Waiter {
    const now = this.now();
    const w = this.waiters.get(pr);
    // Replace the record on every offer so an older request can recognize a newer offer,
    // even when the identity and clock time are unchanged.
    this.waiters.set(pr, { pr, firstRefusedAt: w?.firstRefusedAt ?? now, lastOfferedAt: now,
      refusals: (w?.refusals ?? 0) + 1, identity });
    if (!w) this.enforceCap();
    this.persist(true);
    return this.waiters.get(pr)!;
  }

  /**
   * Put a PR on the list without a refusal (spec local-verify-queue-controls.md): an operator
   * release that found the queue and its overflow full, or a held waiter put back. A PR that is
   * already waiting keeps its place and nothing changes. `head` places it before every other
   * waiter, so it takes the next free place; otherwise it gets `firstRefusedAt` as given.
   */
  put(pr: number, firstRefusedAt: number, opts: { head?: boolean; refusals?: number; identity?: WaiterIdentity } = {}): Waiter {
    const existing = this.waiters.get(pr);
    if (existing) return existing;
    this.invalidateAdmissionRequests(pr);
    const now = this.now();
    let at = Math.min(firstRefusedAt, now);
    if (opts.head) for (const w of this.waiters.values()) at = Math.min(at, w.firstRefusedAt - 1);
    const waiter = { pr, firstRefusedAt: at, lastOfferedAt: now, refusals: Math.max(1, opts.refusals ?? 1), identity: readWaiterIdentity(opts.identity) };
    this.waiters.set(pr, waiter);
    this.enforceCap();
    this.persist(true);
    return this.waiters.get(pr) ?? waiter;
  }

  removeFragmentRefusal(pr: number, observed: Waiter | null, headSha: string, baseRefName: string): void {
    if (observed?.identity?.headSha === headSha && observed.identity.baseRefName === baseRefName
      && this.get(pr) === observed) {
      this.remove(pr, 'release-fragment-missing');
    }
  }

  remove(pr: number, reason: WaiterRemoval): Waiter | null {
    const w = this.waiters.get(pr);
    if (!w) return null;
    this.waiters.delete(pr);
    this.audit({ event: 'waiter-removed', pr, reason, firstRefusedAt: w.firstRefusedAt, refusals: w.refusals, waitedMs: this.now() - w.firstRefusedAt });
    this.persist(true);
    return w;
  }

  /**
   * `main` health, read on every service tick. Unhealthy stops the waiting clock (nothing is
   * offered then); healthy again moves every waiter's last offer forward by the pause.
   */
  setHealthy(healthy: boolean): void {
    const now = this.now();
    if (!healthy && this.pausedSince === null) {
      this.pausedSince = now;
      this.persist(true);
    } else if (healthy && this.pausedSince !== null) {
      const paused = Math.max(0, now - this.pausedSince);
      // A waiter offered during the pause is as fresh as now (never stamped in the future).
      for (const w of this.waiters.values()) w.lastOfferedAt = Math.min(now, w.lastOfferedAt + paused);
      this.pausedSince = null;
      this.persist(true);
    }
  }

  /** Periodic upkeep: drop idle waiters; heartbeat the file while there are any. */
  tick(): void {
    const clock = this.clock();
    for (const w of [...this.waiters.values()]) {
      if (clock - w.lastOfferedAt > WAITING_LIST_LIMITS.dropAfterMs) this.remove(w.pr, 'idle');
    }
    this.persist(false);
  }

  /**
   * The next few waiters to check for a closed or merged PR (bounded, rotating), or [] when
   * a sweep ran within `closedSweepEveryMs`.
   */
  sweepBatch(): number[] {
    const now = this.now();
    if (this.waiters.size === 0 || now - this.sweepAt < WAITING_LIST_LIMITS.closedSweepEveryMs) return [];
    this.sweepAt = now;
    const all = [...this.waiters.values()].sort(waiterOrder).map((w) => w.pr);
    const count = Math.min(WAITING_LIST_LIMITS.closedSweepBatch, all.length);
    const start = this.sweepCursor % all.length;
    this.sweepCursor = (start + count) % all.length;
    return Array.from({ length: count }, (_, n) => all[(start + n) % all.length]);
  }

  private enforceCap(): void {
    if (this.waiters.size <= WAITING_LIST_LIMITS.maxWaiters) return;
    const byIdle = [...this.waiters.values()].sort((a, b) => (a.lastOfferedAt - b.lastOfferedAt) || (b.pr - a.pr));
    for (const w of byIdle.slice(0, this.waiters.size - WAITING_LIST_LIMITS.maxWaiters)) this.remove(w.pr, 'over-cap');
  }

  /** Atomic write. `changed` false = heartbeat only (written at most every heartbeatMs, and only while non-empty). */
  persist(changed: boolean): void {
    const now = this.now();
    if (!changed && (this.waiters.size === 0 || now - this.lastWriteAt < WAITING_LIST_LIMITS.heartbeatMs)) return;
    const body: WaitingFile = { v: 1, savedAt: now, pausedSince: this.pausedSince, waiters: [...this.waiters.values()].sort(waiterOrder) };
    const json = JSON.stringify(body);
    if (json === this.lastJson) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, json, { mode: 0o600 }); /* state-registry: local-verify-waiting */
      fs.renameSync(tmp, this.file);
      this.lastJson = json;
      this.lastWriteAt = now;
    } catch (e) {
      this.audit({ event: 'waiting-persist-failed', detail: e instanceof Error ? e.message : String(e) });
    }
  }

  /**
   * Boot: read the saved list. Downtime (now − savedAt) is added back to every waiter's
   * last offer, so a restart neither revives a stale waiter nor ages a live one. A file that
   * cannot be parsed is moved aside and audited; the list then starts empty (today's behaviour).
   */
  load(): void {
    let text: string;
    try { text = fs.readFileSync(this.file, 'utf-8'); } catch { return; } // @silent-fallback-ok: no saved list (first boot, or never full)
    let o: Partial<WaitingFile> | null = null;
    try { o = JSON.parse(text) as Partial<WaitingFile>; } catch { o = null; }
    if (!o || o.v !== 1 || !Array.isArray(o.waiters) || !Number.isFinite(o.savedAt)) {
      const aside = `${this.file}.corrupt-${this.now()}`;
      try { fs.renameSync(this.file, aside); } catch { /* @silent-fallback-ok: audited below either way */ }
      this.audit({ event: 'waiting-restore-unreadable', movedTo: path.basename(aside), bytes: text.length });
      return;
    }
    const now = this.now();
    const downtime = Math.max(0, now - (o.savedAt as number));
    const valid = o.waiters.filter((x): x is Waiter => !!x && isValidPr(x.pr) && Number.isFinite(x.firstRefusedAt)
      && Number.isFinite(x.lastOfferedAt) && Number.isSafeInteger(x.refusals) && x.refusals > 0);
    this.waiters.clear();
    for (const w of valid) {
      if (this.waiters.has(w.pr)) continue;
      this.waiters.set(w.pr, { pr: w.pr, firstRefusedAt: w.firstRefusedAt, lastOfferedAt: Math.min(now, w.lastOfferedAt + downtime), refusals: w.refusals, identity: readWaiterIdentity(w.identity) });
    }
    this.pausedSince = Number.isFinite(o.pausedSince) ? Math.min(now, (o.pausedSince as number) + downtime) : null;
    this.audit({ event: 'waiting-restored', waiters: this.waiters.size, skipped: o.waiters.length - valid.length, downtimeMs: downtime });
    this.enforceCap();
    this.tick();
    this.persist(true);
  }
}
