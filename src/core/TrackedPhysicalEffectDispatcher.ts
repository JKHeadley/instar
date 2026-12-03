import {
  PhysicalEffectLock,
  PhysicalEffectLockError,
  type PhysicalEffectLease,
} from './PhysicalEffectLock.js';
import type {
  AttemptState,
  DeliveryTransportState,
  InboundDeliveryStore,
} from './InboundDeliveryStore.js';

export type TrackedEffectRefusal =
  | 'lock-unavailable'
  | 'lock-timeout'
  | 'lock-failed'
  | 'reconciliation-required'
  | 'durable-arm-failed'
  | 'durable-start-failed'
  /** This process's own awaited effect tail still holds the lease for the scope. */
  | 'scope-busy';

export type TrackedEffectResult =
  | { ok: true; status: 'completed'; leaseEpoch: number }
  /** Synchronous part done; the awaited tail holds the lease until `settled` resolves (never rejects). */
  | { ok: true; status: 'submitting'; leaseEpoch: number; settled: Promise<TrackedEffectResult> }
  | { ok: false; status: 'refused'; reason: TrackedEffectRefusal }
  | { ok: false; status: 'effect-unknown'; reason: 'effect-threw' | 'terminal-write-failed'; leaseEpoch: number; error?: string };

export interface TrackedEffectStore {
  transition(
    conversationId: string,
    deliveryId: string,
    from: DeliveryTransportState,
    to: DeliveryTransportState,
  ): boolean;
  armAttempt(conversationId: string, deliveryId: string, attemptIndex: number): boolean;
  transitionAttempt(
    conversationId: string,
    deliveryId: string,
    attemptIndex: number,
    from: AttemptState,
    to: AttemptState,
  ): boolean;
}

export interface TrackedEffectCommon {
  scope: string;
  conversationId: string;
  deliveryId: string;
  deadlineMs: number;
  /** Required after unclean lock ownership. It must durably reconcile before returning true. */
  reconcile?: (lease: Omit<PhysicalEffectLease, 'release'>) => boolean | Promise<boolean>;
  /** Re-read ownership/stop/activity immediately after lock acquisition. */
  fence?: () => boolean;
  effect: (lease: Omit<PhysicalEffectLease, 'release'>) => void | Promise<void>;
}

export interface TrackedDispatchEffect extends TrackedEffectCommon {}

export interface TrackedKeyAttemptEffect extends TrackedEffectCommon {
  attemptIndex: number;
}

/**
 * A trusted control-plane mutation (for example Codex `/compact`) that must
 * serialize with delivery effects but is not itself an inbound delivery and
 * therefore has no delivery-state transitions to journal.
 */
export interface SerializedControlEffect extends Omit<TrackedEffectCommon, 'conversationId' | 'deliveryId'> {}

/**
 * The only composition permitted to execute a journaled physical effect.
 *
 * A lease is acquired before arming and remains held until a terminal durable
 * write (or the best available durable uncertainty write) has completed.
 */
export class TrackedPhysicalEffectDispatcher {
  constructor(
    private readonly lock: PhysicalEffectLock,
    private readonly store: TrackedEffectStore | InboundDeliveryStore,
  ) {}

  async dispatch(input: TrackedDispatchEffect): Promise<TrackedEffectResult> {
    return this.withLease(input, async (lease) => {
      if (!this.store.transition(input.conversationId, input.deliveryId, 'prepared', 'dispatch-armed')) {
        return { ok: false, status: 'refused', reason: 'durable-arm-failed' };
      }
      if (!this.store.transition(input.conversationId, input.deliveryId, 'dispatch-armed', 'dispatch-started')) {
        return { ok: false, status: 'refused', reason: 'durable-start-failed' };
      }
      try {
        lease.assertHeld();
        await input.effect(lease);
        lease.assertHeld();
      } catch (err) {
        this.store.transition(input.conversationId, input.deliveryId, 'dispatch-started', 'effect-unknown');
        return unknown('effect-threw', lease.epoch, err);
      }
      if (!this.store.transition(input.conversationId, input.deliveryId, 'dispatch-started', 'dispatched')) {
        // A successful physical call without its terminal CAS is ambiguous.
        this.store.transition(input.conversationId, input.deliveryId, 'dispatch-started', 'effect-unknown');
        return unknown('terminal-write-failed', lease.epoch);
      }
      return { ok: true, status: 'completed', leaseEpoch: lease.epoch };
    });
  }

  async keyAttempt(input: TrackedKeyAttemptEffect): Promise<TrackedEffectResult> {
    return this.withLease(input, async (lease) => {
      if (!this.store.armAttempt(input.conversationId, input.deliveryId, input.attemptIndex)) {
        return { ok: false, status: 'refused', reason: 'durable-arm-failed' };
      }
      if (!this.store.transitionAttempt(
        input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-armed', 'attempt-started',
      )) {
        return { ok: false, status: 'refused', reason: 'durable-start-failed' };
      }
      try {
        lease.assertHeld();
        await input.effect(lease);
        lease.assertHeld();
      } catch (err) {
        this.store.transitionAttempt(
          input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-started', 'effect-unknown',
        );
        return unknown('effect-threw', lease.epoch, err);
      }
      if (!this.store.transitionAttempt(
        input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-started', 'attempted',
      )) {
        this.store.transitionAttempt(
          input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-started', 'effect-unknown',
        );
        return unknown('terminal-write-failed', lease.epoch);
      }
      return { ok: true, status: 'completed', leaseEpoch: lease.epoch };
    });
  }

  /**
   * Synchronous-acquire dispatch. The effect's synchronous part (the paste) runs
   * now; if the effect returns a promise (its awaited submit: post-paste wait
   * and Enter), the lease stays held until that promise settles, the terminal
   * state is written then, and the result is `{ ok: true, status: 'submitting',
   * settled }`. No synchronous sleep ever runs under the lease (CMT-2537).
   */
  dispatchSync(input: TrackedDispatchEffect): TrackedEffectResult {
    return this.withLeaseSync(input, (lease) => {
      if (!this.store.transition(input.conversationId, input.deliveryId, 'prepared', 'dispatch-armed'))
        return { ok: false, status: 'refused', reason: 'durable-arm-failed' };
      if (!this.store.transition(input.conversationId, input.deliveryId, 'dispatch-armed', 'dispatch-started'))
        return { ok: false, status: 'refused', reason: 'durable-start-failed' };
      const effectUnknown = (reason: 'effect-threw' | 'terminal-write-failed', err?: unknown): TrackedEffectResult => {
        this.store.transition(input.conversationId, input.deliveryId, 'dispatch-started', 'effect-unknown');
        return unknown(reason, lease.epoch, err);
      };
      const complete = (): TrackedEffectResult => {
        if (!this.store.transition(input.conversationId, input.deliveryId, 'dispatch-started', 'dispatched')) {
          return effectUnknown('terminal-write-failed');
        }
        return { ok: true, status: 'completed', leaseEpoch: lease.epoch };
      };
      return runStagedEffect(input, lease, effectUnknown, complete);
    });
  }

  keyAttemptSync(input: TrackedKeyAttemptEffect): TrackedEffectResult {
    return this.withLeaseSync(input, (lease) => {
      if (!this.store.armAttempt(input.conversationId, input.deliveryId, input.attemptIndex))
        return { ok: false, status: 'refused', reason: 'durable-arm-failed' };
      if (!this.store.transitionAttempt(input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-armed', 'attempt-started'))
        return { ok: false, status: 'refused', reason: 'durable-start-failed' };
      const effectUnknown = (reason: 'effect-threw' | 'terminal-write-failed', err?: unknown): TrackedEffectResult => {
        this.store.transitionAttempt(input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-started', 'effect-unknown');
        return unknown(reason, lease.epoch, err);
      };
      const complete = (): TrackedEffectResult => {
        if (!this.store.transitionAttempt(input.conversationId, input.deliveryId, input.attemptIndex, 'attempt-started', 'attempted')) {
          return effectUnknown('terminal-write-failed');
        }
        return { ok: true, status: 'completed', leaseEpoch: lease.epoch };
      };
      return runStagedEffect(input, lease, effectUnknown, complete);
    });
  }

  controlSync(input: SerializedControlEffect): TrackedEffectResult {
    return this.withLeaseSync({
      ...input,
      // withLeaseSync only uses these fields for the shared shape; a control
      // effect deliberately never calls the delivery store.
      conversationId: '',
      deliveryId: '',
    }, (lease) => runStagedEffect(
      input, lease,
      (reason, err) => unknown(reason, lease.epoch, err),
      () => ({ ok: true, status: 'completed', leaseEpoch: lease.epoch }),
    ));
  }

  /** True while this dispatcher holds the lease for `scope` across an await (a sync-lane
   *  tail, or the async lane). A synchronous acquire for that scope would block the thread
   *  the holder needs to release it, so the sync lanes refuse `scope-busy` instead. */
  hasTailInFlight(scope: string): boolean {
    return (this.awaitedHolds.get(scope) ?? 0) > 0;
  }

  private readonly awaitedHolds = new Map<string, number>();
  private readonly liveDeliveries = new Map<string, { conversationId: string; deliveryId: string; holds: number }>();

  /**
   * Deliveries whose effect THIS process is still running across an await (a sync-lane submit
   * tail or the async lane). Their `*-started` rows are live, not interrupted, so a journal
   * reconcile must leave them for the effect to terminalize (CMT-2537). Exact ids, never pane
   * names: a crashed earlier holder's row on the same pane must still be repaired.
   */
  liveEffects(): Array<{ conversationId: string; deliveryId: string }> {
    return [...this.liveDeliveries.values()].map(({ conversationId, deliveryId }) => ({ conversationId, deliveryId }));
  }

  /** Reserve `scope` while its lease is held across an await. Returns an idempotent release. */
  private holdAcrossAwait(scope: string, conversationId = '', deliveryId = ''): () => void {
    this.awaitedHolds.set(scope, (this.awaitedHolds.get(scope) ?? 0) + 1);
    const endLive = this.markLive(conversationId, deliveryId);
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const n = (this.awaitedHolds.get(scope) ?? 1) - 1;
      if (n <= 0) this.awaitedHolds.delete(scope); else this.awaitedHolds.set(scope, n);
      endLive();
    };
  }

  /** Register a delivery whose effect is running, for liveEffects(). Returns an idempotent release. */
  private markLive(conversationId: string, deliveryId: string): () => void {
    if (!conversationId || !deliveryId) return () => undefined;
    const liveKey = `${conversationId}\u0000${deliveryId}`;
    const row = this.liveDeliveries.get(liveKey);
    if (row) row.holds += 1; else this.liveDeliveries.set(liveKey, { conversationId, deliveryId, holds: 1 });
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const current = this.liveDeliveries.get(liveKey);
      if (current && --current.holds <= 0) this.liveDeliveries.delete(liveKey);
    };
  }

  private withLeaseSync(input: TrackedEffectCommon,
    run: (lease: ReturnType<PhysicalEffectLock['acquireSync']>) => TrackedEffectResult): TrackedEffectResult {
    // A synchronous acquire blocks the thread (Atomics.wait). If this process's
    // own awaited tail holds the lease for the scope, that tail can only resume
    // on this thread, so waiting would freeze the server until the deadline.
    // Refuse instead; callers sequence pane effects so this is a backstop.
    if (this.hasTailInFlight(input.scope)) return { ok: false, status: 'refused', reason: 'scope-busy' };
    let lease: ReturnType<PhysicalEffectLock['acquireSync']>;
    try { lease = this.lock.acquireSync(input.scope, input.deadlineMs); }
    catch (err) {
      const reason: TrackedEffectRefusal = err instanceof PhysicalEffectLockError
        ? err.code === 'provider-unavailable' ? 'lock-unavailable'
          : err.code === 'deadline-exceeded' ? 'lock-timeout' : 'lock-failed'
        : 'lock-failed';
      return { ok: false, status: 'refused', reason };
    }
    let handedToTail = false;
    try {
      if (lease.requiresReconciliation) {
        if (!input.reconcile) return { ok: false, status: 'refused', reason: 'reconciliation-required' };
        let reconciled: boolean | Promise<boolean> = false;
        try { reconciled = input.reconcile(lease); } catch { /* @silent-fallback-ok: reconciliation failure refuses mutation */ reconciled = false; }
        if (typeof (reconciled as Promise<boolean>)?.then === 'function' || reconciled !== true) {
          return { ok: false, status: 'refused', reason: 'reconciliation-required' };
        }
        lease.assertHeld();
      }
      if (input.fence?.() === false) return { ok: false, status: 'refused', reason: 'reconciliation-required' };
      const result = run(lease);
      if (result.ok && result.status === 'submitting') {
        // The lease is released only after the tail's terminal write.
        handedToTail = true;
        const endHold = this.holdAcrossAwait(input.scope, input.conversationId, input.deliveryId);
        const settled = result.settled.finally(() => {
          endHold();
          try { lease.release(); } catch { /* @silent-fallback-ok: the helper process exit releases the kernel lock */ }
        });
        return { ...result, settled };
      }
      return result;
    } finally { if (!handedToTail) lease.release(); }
  }

  private async withLease(
    input: TrackedEffectCommon,
    run: (lease: PhysicalEffectLease) => Promise<TrackedEffectResult>,
  ): Promise<TrackedEffectResult> {
    let lease: PhysicalEffectLease;
    try {
      lease = await this.lock.acquire(input.scope, input.deadlineMs);
    } catch (err) {
      if (err instanceof PhysicalEffectLockError) {
        const reason: TrackedEffectRefusal = err.code === 'provider-unavailable'
          ? 'lock-unavailable'
          : err.code === 'deadline-exceeded' ? 'lock-timeout' : 'lock-failed';
        return { ok: false, status: 'refused', reason };
      }
      return { ok: false, status: 'refused', reason: 'lock-failed' };
    }

    // Reserve the scope at once (deadlock guard); register the delivery as live only once its
    // effect actually runs, so a reconcile here can still repair that delivery's interrupted row.
    const endHold = this.holdAcrossAwait(input.scope);
    let endLive: (() => void) | null = null;
    try {
      if (lease.requiresReconciliation) {
        if (!input.reconcile) return { ok: false, status: 'refused', reason: 'reconciliation-required' };
        let reconciled = false;
        try { reconciled = await input.reconcile(lease); } catch { /* @silent-fallback-ok: reconciliation failure refuses mutation */ reconciled = false; }
        if (!reconciled) return { ok: false, status: 'refused', reason: 'reconciliation-required' };
        lease.assertHeld();
      }
      if (input.fence?.() === false) return { ok: false, status: 'refused', reason: 'reconciliation-required' };
      endLive = this.markLive(input.conversationId, input.deliveryId);
      return await run(lease);
    } finally {
      try { await lease.release(); } finally { endHold(); endLive?.(); }
    }
  }
}

/**
 * Run a sync-entry effect. A plain return completes now; a returned promise is
 * the effect's awaited tail, completed (or marked unknown) when it settles.
 */
function runStagedEffect(
  input: { effect: TrackedEffectCommon['effect'] },
  lease: Omit<PhysicalEffectLease, 'release'>,
  effectUnknown: (reason: 'effect-threw' | 'terminal-write-failed', err?: unknown) => TrackedEffectResult,
  complete: () => TrackedEffectResult,
): TrackedEffectResult {
  let returned: void | Promise<void>;
  try { lease.assertHeld(); returned = input.effect(lease); }
  catch (err) { return effectUnknown('effect-threw', err); }
  if (returned && typeof (returned as Promise<void>).then === 'function') {
    const settled = (returned as Promise<void>).then(
      () => {
        try { lease.assertHeld(); } catch (err) { return effectUnknown('effect-threw', err); }
        return complete();
      },
      (err) => effectUnknown('effect-threw', err),
    ).catch((err: unknown) => unknown('terminal-write-failed', lease.epoch, err)); // @silent-fallback-ok: a throwing durable write is reported as effect-unknown
    return { ok: true, status: 'submitting', leaseEpoch: lease.epoch, settled };
  }
  try { lease.assertHeld(); } catch (err) { return effectUnknown('effect-threw', err); }
  return complete();
}

function unknown(reason: 'effect-threw' | 'terminal-write-failed', leaseEpoch: number, err?: unknown): TrackedEffectResult {
  return {
    ok: false,
    status: 'effect-unknown',
    reason,
    leaseEpoch,
    ...(err === undefined ? {} : { error: err instanceof Error ? err.message : String(err) }),
  };
}
