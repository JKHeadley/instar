/**
 * CMT-2537: the synchronous-acquire lanes accept an effect whose submit is an
 * awaited tail (post-paste wait + Enter on a timer instead of /bin/sleep). The
 * lease must stay held until that tail settles, the terminal journal write must
 * wait for it, and a second synchronous acquire for the same pane must refuse
 * instead of blocking the thread on a lease only this thread can release.
 */
import { describe, expect, it, vi } from 'vitest';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { PhysicalEffectLock, type PhysicalEffectLeaseSync, type PhysicalEffectLockProvider } from '../../src/core/PhysicalEffectLock.js';
import { TrackedPhysicalEffectDispatcher } from '../../src/core/TrackedPhysicalEffectDispatcher.js';

function deferred() {
  let resolve!: () => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function harness() {
  const releases: Array<ReturnType<typeof vi.fn>> = [];
  const state = { lost: false };
  const asyncGate = deferred();
  const provider: PhysicalEffectLockProvider = {
    name: 'fake', available: true,
    acquire: vi.fn(async (scope: string) => ({
      scope, ownerId: 'owner', epoch: 9, acquiredAt: 1, requiresReconciliation: false,
      assertHeld: () => undefined,
      release: vi.fn(async () => undefined),
    })),
    acquireSync: vi.fn((scope: string) => {
      let released = false;
      const release = vi.fn(() => { released = true; });
      releases.push(release);
      return {
        scope, ownerId: 'owner', epoch: 9, acquiredAt: 1, requiresReconciliation: false,
        assertHeld: () => { if (released || state.lost) throw new Error('lease lost'); },
        release,
      } as PhysicalEffectLeaseSync;
    }),
  };
  const store = InboundDeliveryStore.openMemory();
  const prepare = () => store.prepare({ conversationId: 'c', incarnation: 'pane', framework: 'codex-cli', envelope: 'body', hmacKey: 'k' });
  const dispatcher = new TrackedPhysicalEffectDispatcher(new PhysicalEffectLock(provider), store);
  return { provider, store, prepare, dispatcher, releases, state, asyncGate };
}

describe('TrackedPhysicalEffectDispatcher — awaited effect tails (CMT-2537)', () => {
  it('holds the lease through the awaited submit and journals dispatched only after it', async () => {
    const h = harness();
    const delivery = h.prepare();
    const submit = deferred();
    const result = h.dispatcher.dispatchSync({
      scope: 'pane', conversationId: 'c', deliveryId: delivery.deliveryId,
      deadlineMs: Date.now() + 2_000, fence: () => true, effect: () => submit.promise,
    });
    expect(result.ok).toBe(true);
    expect(result.status).toBe('submitting');
    expect(h.store.get('c', delivery.deliveryId)?.transportState).toBe('dispatch-started');
    expect(h.releases[0]).not.toHaveBeenCalled();
    expect(h.dispatcher.hasTailInFlight('pane')).toBe(true);

    submit.resolve();
    const settled = await (result as Extract<typeof result, { status: 'submitting' }>).settled;
    expect(settled).toEqual({ ok: true, status: 'completed', leaseEpoch: 9 });
    expect(h.store.get('c', delivery.deliveryId)?.transportState).toBe('dispatched');
    expect(h.releases[0]).toHaveBeenCalledOnce();
    expect(h.dispatcher.hasTailInFlight('pane')).toBe(false);
  });

  it('refuses a second synchronous acquire on the same pane instead of blocking the thread', async () => {
    const h = harness();
    const first = h.prepare();
    const submit = deferred();
    const r1 = h.dispatcher.dispatchSync({
      scope: 'pane', conversationId: 'c', deliveryId: first.deliveryId,
      deadlineMs: Date.now() + 2_000, effect: () => submit.promise,
    });
    const effect = vi.fn();
    const r2 = h.dispatcher.controlSync({ scope: 'pane', deadlineMs: Date.now() + 2_000, effect });
    expect(r2).toEqual({ ok: false, status: 'refused', reason: 'scope-busy' });
    expect(effect).not.toHaveBeenCalled();
    expect(h.provider.acquireSync).toHaveBeenCalledOnce();

    // Another pane is independent.
    const other = h.dispatcher.controlSync({ scope: 'other-pane', deadlineMs: Date.now() + 2_000, effect });
    expect(other.status).toBe('completed');

    submit.resolve();
    await (r1 as Extract<typeof r1, { status: 'submitting' }>).settled;
    const r3 = h.dispatcher.controlSync({ scope: 'pane', deadlineMs: Date.now() + 2_000, effect });
    expect(r3.status).toBe('completed');
  });

  it('marks a failed submit effect-unknown and still releases the lease', async () => {
    const h = harness();
    const delivery = h.prepare();
    const submit = deferred();
    const result = h.dispatcher.dispatchSync({
      scope: 'pane', conversationId: 'c', deliveryId: delivery.deliveryId,
      deadlineMs: Date.now() + 2_000, effect: () => submit.promise,
    });
    submit.reject(new Error('tmux: no such session'));
    const settled = await (result as Extract<typeof result, { status: 'submitting' }>).settled;
    expect(settled).toMatchObject({ ok: false, status: 'effect-unknown', reason: 'effect-threw' });
    expect(h.store.get('c', delivery.deliveryId)?.transportState).toBe('effect-unknown');
    expect(h.releases[0]).toHaveBeenCalledOnce();
    expect(h.dispatcher.hasTailInFlight('pane')).toBe(false);
  });

  it('a key attempt with an awaited second Enter is journaled attempted after the tail', async () => {
    const h = harness();
    const delivery = h.prepare();
    h.store.transition('c', delivery.deliveryId, 'prepared', 'dispatch-armed');
    h.store.transition('c', delivery.deliveryId, 'dispatch-armed', 'dispatch-started');
    h.store.transition('c', delivery.deliveryId, 'dispatch-started', 'dispatched');
    const submit = deferred();
    const result = h.dispatcher.keyAttemptSync({
      scope: 'pane', conversationId: 'c', deliveryId: delivery.deliveryId, attemptIndex: 0,
      deadlineMs: Date.now() + 2_000, effect: () => submit.promise,
    });
    expect(result.status).toBe('submitting');
    submit.resolve();
    const settled = await (result as Extract<typeof result, { status: 'submitting' }>).settled;
    expect(settled).toEqual({ ok: true, status: 'completed', leaseEpoch: 9 });
    expect(h.store.status().attemptsByState['attempted']).toBe(1);
    expect(h.releases[0]).toHaveBeenCalledOnce();
  });

  it('a plain synchronous effect still completes in the same call', () => {
    const h = harness();
    const delivery = h.prepare();
    const result = h.dispatcher.dispatchSync({
      scope: 'pane', conversationId: 'c', deliveryId: delivery.deliveryId,
      deadlineMs: Date.now() + 2_000, effect: () => undefined,
    });
    expect(result).toEqual({ ok: true, status: 'completed', leaseEpoch: 9 });
    expect(h.releases[0]).toHaveBeenCalledOnce();
  });

  it('a lease lost during the wait stops the next key and ends effect-unknown', async () => {
    const h = harness();
    const delivery = h.prepare();
    const wait = deferred();
    const keys: string[] = [];
    const result = h.dispatcher.dispatchSync({
      scope: 'pane', conversationId: 'c', deliveryId: delivery.deliveryId,
      deadlineMs: Date.now() + 2_000,
      // The shape SessionManager uses: paste now, then before each delayed key re-assert the lease.
      effect: (lease) => {
        keys.push('paste');
        return (async () => { await wait.promise; lease.assertHeld(); keys.push('Enter'); })();
      },
    });
    h.state.lost = true;
    wait.resolve();
    const settled = await (result as Extract<typeof result, { status: 'submitting' }>).settled;
    expect(keys).toEqual(['paste']);
    expect(settled).toMatchObject({ ok: false, status: 'effect-unknown', reason: 'effect-threw' });
    expect(h.store.get('c', delivery.deliveryId)?.transportState).toBe('effect-unknown');
  });

  it('an async-lane holder also makes a same-pane synchronous acquire refuse rather than block', async () => {
    const h = harness();
    const holder = h.dispatcher.dispatch({
      scope: 'pane', conversationId: 'c', deliveryId: h.prepare().deliveryId,
      deadlineMs: Date.now() + 2_000, effect: () => h.asyncGate.promise,
    });
    await vi.waitFor(() => expect(h.dispatcher.hasTailInFlight('pane')).toBe(true));
    const effect = vi.fn();
    expect(h.dispatcher.controlSync({ scope: 'pane', deadlineMs: Date.now() + 2_000, effect }))
      .toEqual({ ok: false, status: 'refused', reason: 'scope-busy' });
    expect(h.provider.acquireSync).not.toHaveBeenCalled();
    h.asyncGate.resolve();
    expect((await holder).status).toBe('completed');
    expect(h.dispatcher.hasTailInFlight('pane')).toBe(false);
  });

  it('the async lane does not hide a delivery from its own reconcile, only once its effect runs', async () => {
    const h = harness();
    const delivery = h.prepare();
    let liveDuringReconcile: unknown[] | null = null;
    let liveDuringEffect: unknown[] | null = null;
    // Force the reconcile path on the async lane.
    (h.provider.acquire as ReturnType<typeof vi.fn>).mockImplementationOnce(async (scope: string) => ({
      scope, ownerId: 'owner', epoch: 9, acquiredAt: 1, requiresReconciliation: true,
      assertHeld: () => undefined, release: vi.fn(async () => undefined),
    }));
    const result = await h.dispatcher.dispatch({
      scope: 'pane', conversationId: 'c', deliveryId: delivery.deliveryId, deadlineMs: Date.now() + 2_000,
      reconcile: () => { liveDuringReconcile = h.dispatcher.liveEffects(); return true; },
      effect: () => { liveDuringEffect = h.dispatcher.liveEffects(); },
    });
    expect(result.status).toBe('completed');
    expect(liveDuringReconcile).toEqual([]);
    expect(liveDuringEffect).toEqual([{ conversationId: 'c', deliveryId: delivery.deliveryId }]);
    expect(h.dispatcher.liveEffects()).toEqual([]);
  });
});
