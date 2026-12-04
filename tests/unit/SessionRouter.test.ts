/**
 * Tier-1 tests for SessionRouter (Multi-Machine Session Pool §L4 dispatch). Each
 * dispatch branch is covered with injected (real-shaped, deterministic) deps:
 * local-handle, remote-forward (+duplicate/+stale/+retry-then-fallback), owner-dead,
 * transient-queue, unowned-place-CAS (won/lost/blocked/queued), and the per-session
 * in-order / one-in-flight serialization guarantee.
 */
import { describe, it, expect, vi } from 'vitest';
import { SessionRouter, isRemotelyHandled, type SessionRouterDeps, type OwnershipView, type DeliverAck, type InboundMessage, type RouteOutcome } from '../../src/core/SessionRouter.js';
import { PlacementExecutor } from '../../src/core/PlacementExecutor.js';
import type { MachineCapacity } from '../../src/core/types.js';
import type { TelegramReplyAdmission } from '../../src/messaging/telegramReplyReference.js';

const SELF = 'm_self';
function cap(id: string, over: Partial<MachineCapacity> = {}): MachineCapacity {
  return { machineId: id, online: true, clockSkewStatus: 'ok', loadAvg: 1, activeSessionCount: 1, maxSessions: 10, memPressure: 'low', capabilities: ['sessions'], ...over };
}
function msg(over: Partial<InboundMessage> = {}): InboundMessage {
  return { sessionKey: 's1', messageId: 'evt-1', payload: { text: 'hi' }, ...over };
}

function makeRouter(over: Partial<SessionRouterDeps> = {}, registry: MachineCapacity[] = [cap(SELF), cap('m_remote', { loadAvg: 0 })]) {
  const deps: SessionRouterDeps = {
    selfMachineId: SELF,
    placement: new PlacementExecutor(),
    machineRegistry: () => registry,
    resolveOwnership: () => ({ owner: null, epoch: 0, status: null }) as OwnershipView,
    isMachineAlive: () => true,
    casClaimOwnership: vi.fn((_s: string, _m: string, e: number) => ({ ok: true, epoch: e + 1 })),
    deliverMessage: async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck,
    handleLocally: vi.fn(async () => {}),
    spawnOnMachine: vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' as const })),
    queueMessage: vi.fn(() => 'refused' as const),
    raiseAttention: vi.fn(),
    markOwnerSuspect: vi.fn(),
    sleep: vi.fn(async () => {}),
    ...over,
  };
  return { router: new SessionRouter(deps), deps };
}

describe('SessionRouter.dispatch (§L4)', () => {
  it('owned by SELF + active → handled locally (no MeshRpc hop)', async () => {
    const { router, deps } = makeRouter({ resolveOwnership: () => ({ owner: SELF, epoch: 4, status: 'active' }) });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'handled-locally', owner: SELF, acked: true });
    expect(deps.handleLocally).toHaveBeenCalledOnce();
  });

  it('owned by an alive remote → forwarded via deliverMessage; acked only on the queued ACK', async () => {
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: () => ({ owner: 'm_remote', epoch: 7, status: 'active' }), deliverMessage: deliver });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded', owner: 'm_remote', acked: true });
    expect(deliver).toHaveBeenCalledWith('m_remote', expect.objectContaining({ sessionKey: 's1', messageId: 'evt-1', ownershipEpoch: 7 }));
  });

  it('a duplicate deliverMessage ACK is acked but counts as duplicate (idempotent redelivery)', async () => {
    const { router } = makeRouter({ resolveOwnership: () => ({ owner: 'm_remote', epoch: 1, status: 'active' }), deliverMessage: async () => ({ messageId: 'evt-1', accepted: 'duplicate' }) });
    expect(await router.route(msg())).toMatchObject({ action: 'duplicate', acked: true });
  });

  it('stale-ownership ACK → re-resolve to the new live owner and forward there', async () => {
    let call = 0;
    const owners: OwnershipView[] = [
      { owner: 'm_remote', epoch: 1, status: 'active' },
      { owner: 'm_remote2', epoch: 2, status: 'active' },
    ];
    const deliver = vi.fn(async (target: string) => ({ messageId: 'evt-1', accepted: target === 'm_remote' ? 'stale-ownership' : 'queued' }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: () => owners[Math.min(call++, 1)], deliverMessage: deliver }, [cap(SELF), cap('m_remote'), cap('m_remote2')]);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded', owner: 'm_remote2', acked: true });
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('deliverMessage transport errors → retries with backoff, then owner-dead re-placement', async () => {
    const deliver = vi.fn(async () => { throw new Error('ECONNREFUSED'); });
    const sleep = vi.fn(async () => {});
    const { router, deps } = makeRouter({
      resolveOwnership: () => ({ owner: 'm_remote', epoch: 1, status: 'active' }),
      deliverMessage: deliver,
      sleep,
    });
    const out = await router.route(msg());
    expect(deliver).toHaveBeenCalledTimes(4); // initial + 3 retries
    expect(sleep).toHaveBeenCalledTimes(3);
    expect(deps.markOwnerSuspect).toHaveBeenCalledWith('m_remote');
    expect(out.action).toBe('owner-dead-replaced');
    expect(out.acked).toBe(true); // re-placed onto a live machine
  });

  it('refreshes reply admission after peer backoff and keeps a known denial if the next read fails', async () => {
    const admitted: TelegramReplyAdmission = {
      sourceChatId: -10042, topicId: 42, receiptMessageId: 601,
      replyTo: { messageId: '600', preview: { text: 'Earlier message' } },
    };
    let current: TelegramReplyAdmission | undefined = admitted;
    const deliver = vi.fn<SessionRouterDeps['deliverMessage']>()
      .mockRejectedValueOnce(new Error('fixture lost acknowledgment'))
      .mockRejectedValueOnce(new Error('fixture lost acknowledgment again'))
      .mockResolvedValueOnce({ messageId: 'tg-601', accepted: 'queued' });
    const { router } = makeRouter({
      resolveOwnership: () => ({ owner: 'm_remote', epoch: 1, status: 'active' }),
      deliverMessage: deliver,
      sleep: async () => { current = current?.replyTo ? { ...admitted, replyTo: null } : undefined; },
    });
    const out = await router.route(msg({
      sessionKey: '42', messageId: 'tg-601', payload: 'Please clarify',
      senderEnvelope: { userId: 42, telegramReplyAdmission: admitted },
      readTelegramReplyAdmission: () => current,
    }));
    expect(out).toMatchObject({ action: 'forwarded', acked: true });
    expect(deliver.mock.calls.map(([, attempt]) => ({
      messageId: attempt.messageId, payload: attempt.payload, senderEnvelope: attempt.senderEnvelope,
    }))).toEqual([
      { messageId: 'tg-601', payload: 'Please clarify', senderEnvelope: { userId: 42, telegramReplyAdmission: admitted } },
      { messageId: 'tg-601', payload: 'Please clarify', senderEnvelope: { userId: 42, telegramReplyAdmission: { ...admitted, replyTo: null } } },
      { messageId: 'tg-601', payload: 'Please clarify', senderEnvelope: { userId: 42, telegramReplyAdmission: { ...admitted, replyTo: null } } },
    ]);
  });

  it('stale-ownership for the SAME owner with an advanced epoch re-forwards at the new epoch (#7)', async () => {
    let call = 0;
    const owners: OwnershipView[] = [
      { owner: 'm_remote', epoch: 1, status: 'active' },
      { owner: 'm_remote', epoch: 5, status: 'active' }, // same owner, epoch advanced
    ];
    const epochs: number[] = [];
    const deliver = vi.fn(async (_t: string, env: { ownershipEpoch: number }) => {
      epochs.push(env.ownershipEpoch);
      return { messageId: 'evt-1', accepted: env.ownershipEpoch < 5 ? 'stale-ownership' : 'queued' } as DeliverAck;
    });
    const { router } = makeRouter({ resolveOwnership: () => owners[Math.min(call++, 1)], deliverMessage: deliver });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded', owner: 'm_remote', acked: true });
    expect(epochs).toEqual([1, 5]); // re-delivered to the same owner at the corrected epoch
  });

  it('a spurious same-owner same-epoch stale ACK falls through to re-place (no infinite loop)', async () => {
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'stale-ownership' }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: () => ({ owner: 'm_remote', epoch: 1, status: 'active' }), deliverMessage: deliver });
    const out = await router.route(msg());
    expect(['spawned', 'handled-locally', 'owner-dead-replaced', 'queued']).toContain(out.action);
  });

  it('owner not alive → owner-dead re-placement (marks suspect, re-places, claims)', async () => {
    const spawn = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' as const }));
    const { router, deps } = makeRouter({
      resolveOwnership: () => ({ owner: 'm_dead', epoch: 1, status: 'active' }),
      isMachineAlive: (m) => m !== 'm_dead',
      spawnOnMachine: spawn,
    });
    const out = await router.route(msg());
    expect(deps.markOwnerSuspect).toHaveBeenCalledWith('m_dead');
    expect(out.action).toBe('owner-dead-replaced');
  });

  it('transient (placing/transferring) ownership → queued, NOT acked', async () => {
    const { router, deps } = makeRouter({ resolveOwnership: () => ({ owner: null, epoch: 3, status: 'placing' }) });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'queued', detail: 'placing', acked: false });
    expect(deps.queueMessage).toHaveBeenCalledWith(expect.anything(), 'ownership-contention');
  });

  it('unowned → place → CAS won → spawn on the chosen remote machine + CONFIRM the owner (placing→active, bug #11)', async () => {
    const spawn = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' as const }));
    const confirmClaim = vi.fn();
    const { router } = makeRouter({ spawnOnMachine: spawn, confirmClaim }, [cap(SELF, { loadAvg: 9 }), cap('m_remote', { loadAvg: 0 })]);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'spawned', owner: 'm_remote', acked: true });
    expect(spawn).toHaveBeenCalledWith('m_remote', expect.objectContaining({ sessionKey: 's1' }), 1); // the CAS-landed epoch
    // bug #11: without this confirm the record stays 'placing' and later messages queue forever.
    expect(confirmClaim).toHaveBeenCalledWith('s1', 'm_remote');
  });

  it('unowned → place chooses SELF → handled locally, NO remote confirm', async () => {
    const confirmClaim = vi.fn();
    const { router, deps } = makeRouter({ confirmClaim }, [cap(SELF, { loadAvg: 0 }), cap('m_remote', { loadAvg: 9 })]);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'handled-locally', owner: SELF, acked: true });
    expect(deps.handleLocally).toHaveBeenCalledOnce();
    expect(confirmClaim).not.toHaveBeenCalled(); // self-placement handles locally; no placing→active confirm
  });

  it('unowned → corrupt topic metadata → placement-blocked, attention raised, NOT acked', async () => {
    const { router, deps } = makeRouter();
    const out = await router.route(msg({ topicMetadata: { pinned: 'yes' } as never }));
    expect(out).toMatchObject({ action: 'placement-blocked', acked: false });
    expect(deps.raiseAttention).toHaveBeenCalled();
    expect(deps.casClaimOwnership).not.toHaveBeenCalled();
  });

  it('unowned → no capable machine → queued + attention, NOT acked', async () => {
    const { router, deps } = makeRouter({}, [cap(SELF, { online: false }), cap('m_remote', { online: false })]);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'queued', acked: false });
    expect(deps.raiseAttention).toHaveBeenCalled();
  });

  it.each(['queued', 'already-queued', 'refused'] as const)(
    'reports an offline active owner only with durable custody (%s)',
    async custody => {
      const reportOfflineOwnerHold = vi.fn();
      const { router, deps } = makeRouter({
        resolveOwnership: () => ({ owner: 'm_remote', epoch: 7, status: 'active' }),
        isMachineAlive: machine => machine !== 'm_remote',
        queueMessage: () => custody,
        casClaimOwnership: () => ({ ok: false, epoch: 7 }),
        reportOfflineOwnerHold,
      });
      expect(await router.route(msg({ enqueuedAt: '2026-11-26T04:42:34.000Z' }))).toMatchObject({
        action: 'queued', detail: 'ownership-contention', acked: custody !== 'refused',
      });
      if (custody === 'refused') expect(reportOfflineOwnerHold).not.toHaveBeenCalled();
      else expect(reportOfflineOwnerHold).toHaveBeenCalledWith('s1', 'm_remote', 7, '2026-11-26T04:42:34.000Z');
      expect(deps.handleLocally).not.toHaveBeenCalled();
    },
  );

  it('unowned → CAS LOST → re-read → forward to the winning owner', async () => {
    let n = 0;
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck);
    const { router } = makeRouter({
      // first read: unowned; after a lost CAS, re-read shows m_remote won.
      resolveOwnership: () => (n++ === 0 ? { owner: null, epoch: 0, status: null } : { owner: 'm_remote', epoch: 1, status: 'active' }),
      casClaimOwnership: () => ({ ok: false, epoch: 1 }),
      deliverMessage: deliver,
    });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded', owner: 'm_remote', acked: true });
    expect(deliver).toHaveBeenCalledOnce();
  });

  it('unowned → CAS LOST → re-read transient → queued (ownership-contention)', async () => {
    let n = 0;
    const { router, deps } = makeRouter({
      resolveOwnership: () => (n++ === 0 ? { owner: null, epoch: 0, status: null } : { owner: null, epoch: 1, status: 'placing' }),
      casClaimOwnership: () => ({ ok: false, epoch: 1 }),
    });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'queued', detail: 'ownership-contention', acked: false });
    expect(deps.queueMessage).toHaveBeenCalled();
  });

  it('serializes messages per session: in-order, at-most-one-in-flight', async () => {
    const events: string[] = [];
    let releaseFirst!: () => void;
    const gate = new Promise<void>((r) => { releaseFirst = r; });
    let handleN = 0;
    const handleLocally = vi.fn(async (m: InboundMessage) => {
      events.push(`start:${m.messageId}`);
      if (handleN++ === 0) await gate; // first message blocks until released
      events.push(`end:${m.messageId}`);
    });
    const { router } = makeRouter({ resolveOwnership: () => ({ owner: SELF, epoch: 1, status: 'active' }), handleLocally });
    const p1 = router.route(msg({ messageId: 'm1' }));
    const p2 = router.route(msg({ messageId: 'm2' }));
    // m2 must NOT start until m1 ends — flush microtasks so m1 reaches the gate await.
    await new Promise((r) => setTimeout(r, 10));
    expect(events).toEqual(['start:m1']);
    releaseFirst();
    await Promise.all([p1, p2]);
    expect(events).toEqual(['start:m1', 'end:m1', 'start:m2', 'end:m2']);
  });

  it('different sessions dispatch concurrently (independent chains)', async () => {
    const order: string[] = [];
    const handleLocally = vi.fn(async (m: InboundMessage) => { order.push(m.sessionKey); });
    const { router } = makeRouter({ resolveOwnership: () => ({ owner: SELF, epoch: 1, status: 'active' }), handleLocally });
    await Promise.all([router.route(msg({ sessionKey: 'a' })), router.route(msg({ sessionKey: 'b' }))]);
    expect(order.sort()).toEqual(['a', 'b']);
  });
});

describe('isRemotelyHandled (inbound dispatch short-circuit — bug #8)', () => {
  const oc = (action: RouteOutcome['action'], owner?: string | null): RouteOutcome => ({ action, owner, acked: true });

  it('forwarded / duplicate are always remote (delivered to owner)', () => {
    expect(isRemotelyHandled(oc('forwarded', 'm_other'), SELF)).toBe(true);
    expect(isRemotelyHandled(oc('duplicate', 'm_other'), SELF)).toBe(true);
    // owner-agnostic: forwarded means it went to whoever owns it
    expect(isRemotelyHandled(oc('forwarded', null), SELF)).toBe(true);
  });

  it('spawned on a REMOTE machine short-circuits (the bug #8 case: was double-dispatched)', () => {
    expect(isRemotelyHandled(oc('spawned', 'm_mini'), SELF)).toBe(true);
  });

  it('spawned on SELF does NOT short-circuit (handled locally below)', () => {
    // (placeAndClaim actually returns 'handled-locally' for self, but defend the contract)
    expect(isRemotelyHandled(oc('spawned', SELF), SELF)).toBe(false);
  });

  it('owner-dead-replaced short-circuits only when the new owner is remote', () => {
    expect(isRemotelyHandled(oc('owner-dead-replaced', 'm_mini'), SELF)).toBe(true);
    expect(isRemotelyHandled(oc('owner-dead-replaced', SELF), SELF)).toBe(false);
  });

  it('local / no-op outcomes fall through to local dispatch', () => {
    expect(isRemotelyHandled(oc('handled-locally', SELF), SELF)).toBe(false);
    expect(isRemotelyHandled(oc('queued'), SELF)).toBe(false);
    expect(isRemotelyHandled(oc('placement-blocked'), SELF)).toBe(false);
  });

  it('a null selfMachineId treats any concrete owner as remote (fail-safe: do not double-dispatch)', () => {
    expect(isRemotelyHandled(oc('spawned', 'm_mini'), null)).toBe(true);
    // self unknown + owner unknown → not provably remote → fall through (local)
    expect(isRemotelyHandled(oc('spawned', null), null)).toBe(false);
  });
});

// ── WS1.1 (MULTI-MACHINE-SEAMLESSNESS-SPEC invariant 5): the version-skew gate ──
// A LIVE owner that does not advertise the ws11DeliverReceive capability must
// never be forwarded to: the forward would 501 → retry → failover-STEAL from a
// live machine. The message waits in OUR durable queue instead.
describe('SessionRouter — ownerSupportsForward skew gate (WS1.1)', () => {
  const remoteOwned = () => ({ owner: 'm_remote', epoch: 7, status: 'active' }) as OwnershipView;

  it('owner advertises support (true) → forwards normally', async () => {
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: remoteOwned, deliverMessage: deliver, ownerSupportsForward: () => true });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded', acked: true });
    expect(deliver).toHaveBeenCalled();
  });

  it('owner does NOT advertise support (false) → message queues durably, NO forward, NO ownership steal', async () => {
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck);
    const queue = vi.fn(() => 'queued' as const);
    const cas = vi.fn((_s: string, _m: string, e: number) => ({ ok: true, epoch: e + 1 }));
    const { router } = makeRouter({
      resolveOwnership: remoteOwned, deliverMessage: deliver,
      ownerSupportsForward: () => false, queueMessage: queue, casClaimOwnership: cas,
    });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'queued', detail: 'owner-lacks-ws11-receive', acked: true });
    expect(deliver).not.toHaveBeenCalled(); // never a doomed forward
    expect(cas).not.toHaveBeenCalled();     // never a steal from a live owner
  });

  it('capability unknown (null) → proceeds to forward (back-compat)', async () => {
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: remoteOwned, deliverMessage: deliver, ownerSupportsForward: () => null });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded' });
    expect(deliver).toHaveBeenCalled();
  });

  it('dep absent → exactly today\'s behavior (forwards)', async () => {
    const deliver = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: remoteOwned, deliverMessage: deliver });
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'forwarded' });
  });
});

describe('SessionRouter — channel-scope threading (placement-platform-workspace-aware, WIRING-INTEGRITY)', () => {
  it('threads msg.channel into decide() (the failover bug path: a Slack channel must carry its workspace into placement)', async () => {
    const decideSpy = vi.fn(() => ({ chosenMachine: SELF, score: 1, reason: 'least-loaded', outcome: 'placed' as const }));
    const { router } = makeRouter({
      placement: { decide: decideSpy } as unknown as PlacementExecutor,
      resolveOwnership: () => ({ owner: null, epoch: 0, status: null }) as OwnershipView,
    });
    await router.route(msg({ channel: { platform: 'slack', workspaceId: 'W-live', channelId: 'C1' } }));
    expect(decideSpy).toHaveBeenCalled();
    const req = decideSpy.mock.calls[0][0] as { channel?: unknown };
    expect(req.channel).toEqual({ platform: 'slack', workspaceId: 'W-live', channelId: 'C1' });
  });

  it('behavioral: a Slack channel places on the machine connected to its workspace, not the cheaper non-serving one (the live-test bug)', async () => {
    const registry = [
      cap(SELF, { servesChannels: { slack: { workspaceIds: ['W-other'] } }, loadAvg: 0 }),       // cheaper, WRONG workspace
      cap('m_remote', { servesChannels: { slack: { workspaceIds: ['W-live'] } }, loadAvg: 5 }),   // costlier, serves W-live
    ];
    const { deps, router } = makeRouter({ resolveOwnership: () => ({ owner: null, epoch: 0, status: null }) as OwnershipView }, registry);
    await router.route(msg({ channel: { platform: 'slack', workspaceId: 'W-live', channelId: 'C1' } }));
    // placement must choose m_remote (serves W-live) over the cheaper SELF (wrong workspace) → claimed there.
    expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', expect.any(Number));
  });

  describe('an unowned key with a live session on this machine', () => {
    const cheaperPeer = [cap(SELF, { loadAvg: 9 }), cap('m_remote', { loadAvg: 0 })];

    it('stays here even when a peer is cheaper, and the message is handled here', async () => {
      const { router, deps } = makeRouter({ liveLocalSession: () => true }, cheaperPeer);
      const out = await router.route(msg());
      expect(out).toMatchObject({ action: 'handled-locally', owner: SELF, acked: true });
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', SELF, 0);
      expect(deps.spawnOnMachine).not.toHaveBeenCalled();
    });
    it('confirms the claim at once, so a later Slack or drained message is not queued behind placing', async () => {
      const confirmClaim = vi.fn();
      const { router } = makeRouter({ liveLocalSession: () => true, confirmClaim }, cheaperPeer);
      await router.route(msg());
      expect(confirmClaim).toHaveBeenCalledWith('s1', SELF);
    });
    it('an ordinary self-placement is not confirmed early', async () => {
      const confirmClaim = vi.fn();
      const { router } = makeRouter({ liveLocalSession: () => false, confirmClaim }, [cap(SELF, { loadAvg: 0 }), cap('m_remote', { loadAvg: 9 })]);
      await router.route(msg());
      expect(confirmClaim).not.toHaveBeenCalled();
    });
    it('a machine that lost the workspace does not keep the session: mandatory checks still hold', async () => {
      const registry = [
        cap(SELF, { servesChannels: { slack: { workspaceIds: ['W-other'] } }, loadAvg: 0 }),
        cap('m_remote', { servesChannels: { slack: { workspaceIds: ['W-live'] } }, loadAvg: 5 }),
      ];
      const { deps, router } = makeRouter({ liveLocalSession: () => true }, registry);
      await router.route(msg({ channel: { platform: 'slack', workspaceId: 'W-live', channelId: 'C1' } }));
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 0);
    });
    it('a quota-blocked machine does not keep the session when a peer can take it', async () => {
      const registry = [cap(SELF, { quotaState: { blocked: true } as MachineCapacity['quotaState'] }), cap('m_remote', { loadAvg: 5 })];
      const { deps, router } = makeRouter({ liveLocalSession: () => true }, registry);
      await router.route(msg());
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 0);
    });
    it('with no live session, placement still chooses the cheaper peer', async () => {
      const { deps, router } = makeRouter({ liveLocalSession: () => false }, cheaperPeer);
      await router.route(msg());
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 0);
    });
    it('a preferred machine wins over the live session: that is a request to move', async () => {
      const { deps, router } = makeRouter({ liveLocalSession: () => true }, cheaperPeer);
      await router.route(msg({ topicMetadata: { preferredMachine: 'm_remote', pinned: true } }));
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 0);
    });
    it('does not apply to a dead-owner re-placement', async () => {
      const live = vi.fn(() => true);
      const { deps, router } = makeRouter({ liveLocalSession: live, resolveOwnership: () => ({ owner: 'm_dead', epoch: 3, status: 'active' }), isMachineAlive: (m) => m !== 'm_dead' }, cheaperPeer);
      await router.route(msg());
      expect(live).not.toHaveBeenCalled();
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 3);
    });
    it('a key that already has an owner is untouched', async () => {
      const live = vi.fn(() => true);
      const { router } = makeRouter({ liveLocalSession: live, resolveOwnership: () => ({ owner: 'm_remote', epoch: 1, status: 'active' }) }, cheaperPeer);
      expect(await router.route(msg())).toMatchObject({ action: 'forwarded', owner: 'm_remote' });
      expect(live).not.toHaveBeenCalled();
    });
    it('a read error leaves the decision to placement', async () => {
      const { deps, router } = makeRouter({ liveLocalSession: () => { throw new Error('tmux gone'); } }, cheaperPeer);
      await router.route(msg());
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 0);
    });
    it('without the dep, routing is unchanged', async () => {
      const { deps, router } = makeRouter({}, cheaperPeer);
      await router.route(msg());
      expect(deps.casClaimOwnership).toHaveBeenCalledWith('s1', 'm_remote', 0);
    });
  });

  it('no channel (telegram/shared or legacy) → decide() gets no channel → fail-open (unchanged routing)', async () => {
    const decideSpy = vi.fn(() => ({ chosenMachine: SELF, score: 1, reason: 'least-loaded', outcome: 'placed' as const }));
    const { router } = makeRouter({
      placement: { decide: decideSpy } as unknown as PlacementExecutor,
      resolveOwnership: () => ({ owner: null, epoch: 0, status: null }) as OwnershipView,
    });
    await router.route(msg()); // no channel
    const req = decideSpy.mock.calls[0][0] as { channel?: unknown };
    expect(req.channel).toBeUndefined();
  });
});

// 2026-11-01 (Echo Bugs topic 10000001183): a message arrived while its topic
// moved to another machine. The placement hop sent epoch 0 and ignored the
// reply; the receiver held an older record for the topic, NACKed it stale, and
// the router still reported `spawned` — so nothing handled the message.
describe('SessionRouter — remote placement reads the spawn ACK', () => {
  const remoteFirst = [cap(SELF, { loadAvg: 9 }), cap('m_remote', { loadAvg: 0 })];

  it('spawn carries the epoch the placement CAS landed (not 0)', async () => {
    const spawn = vi.fn(async () => ({ messageId: 'evt-1', accepted: 'queued' as const }));
    const { router } = makeRouter({
      resolveOwnership: () => ({ owner: null, epoch: 3, status: null }), // a released record at epoch 3
      spawnOnMachine: spawn,
    }, remoteFirst);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'spawned', owner: 'm_remote', acked: true });
    expect(spawn).toHaveBeenCalledWith('m_remote', expect.objectContaining({ sessionKey: 's1' }), 4);
  });

  it('the incident: a receiver holding an older record accepts the placement at the CAS epoch', async () => {
    const { createDeliverMessageHandler } = await import('../../src/core/DeliverMessageHandler.js');
    const receiver = createDeliverMessageHandler({ ownerEpochOf: () => 3, recordReceipt: () => true });
    const spawn = vi.fn(async (_m: string, m: InboundMessage, epoch: number) =>
      receiver({ type: 'deliverMessage', session: m.sessionKey, messageId: m.messageId, payload: m.payload, ownershipEpoch: epoch }) as DeliverAck);
    const { router } = makeRouter({ resolveOwnership: () => ({ owner: null, epoch: 3, status: null }), spawnOnMachine: spawn }, remoteFirst);
    expect(await router.route(msg())).toMatchObject({ action: 'spawned', owner: 'm_remote', acked: true });
    // The pre-fix hop (epoch 0) is exactly what this receiver refuses.
    expect(receiver({ type: 'deliverMessage', session: 's1', messageId: 'evt-2', payload: 'x', ownershipEpoch: 0 })).toMatchObject({ accepted: 'stale-ownership' });
  });

  it('stale-ownership spawn ACK → NOT spawned: placement taken back and handled locally, no remote confirm', async () => {
    const confirmClaim = vi.fn();
    const reclaimPlacement = vi.fn(() => true);
    const { router, deps } = makeRouter({
      spawnOnMachine: async () => ({ messageId: 'evt-1', accepted: 'stale-ownership' as const }),
      confirmClaim,
      reclaimPlacement,
    }, remoteFirst);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'handled-locally', owner: SELF, detail: 'spawn-stale-ownership', acked: true });
    expect(isRemotelyHandled(out, SELF)).toBe(false); // the caller dispatches locally
    expect(reclaimPlacement).toHaveBeenCalledWith('s1', 'm_remote');
    expect(deps.handleLocally).toHaveBeenCalledOnce();
    expect(confirmClaim).not.toHaveBeenCalled();
    expect(deps.markOwnerSuspect).not.toHaveBeenCalled(); // it answered; it is not dead
  });

  it('spawn transport failure → retries, marks the target suspect, then takes the placement back', async () => {
    const spawn = vi.fn(async () => { throw new Error('ETIMEDOUT'); });
    const reclaimPlacement = vi.fn(() => true);
    const { router, deps } = makeRouter({ spawnOnMachine: spawn, reclaimPlacement }, remoteFirst);
    const out = await router.route(msg());
    expect(spawn).toHaveBeenCalledTimes(4); // initial + 3 retries
    expect(deps.markOwnerSuspect).toHaveBeenCalledWith('m_remote');
    expect(out).toMatchObject({ action: 'handled-locally', detail: 'spawn-unreachable', acked: true });
  });

  it('a missing ACK is never read as success', async () => {
    const reclaimPlacement = vi.fn(() => true);
    const { router } = makeRouter({ spawnOnMachine: (async () => undefined) as never, reclaimPlacement }, remoteFirst);
    expect((await router.route(msg())).action).toBe('handled-locally');
  });

  it('placement cannot be taken back → durable custody (acked) when the queue takes it', async () => {
    const queueMessage = vi.fn(() => 'queued' as const);
    const { router } = makeRouter({
      spawnOnMachine: async () => ({ messageId: 'evt-1', accepted: 'stale-ownership' as const }),
      reclaimPlacement: () => false,
      queueMessage,
    }, remoteFirst);
    expect(await router.route(msg())).toMatchObject({ action: 'queued', detail: 'spawn-stale-ownership', acked: true });
    expect(queueMessage).toHaveBeenCalledWith(expect.anything(), 'spawn-stale-ownership');
  });

  it('no take-back and no queue → un-acked, so the caller falls through to local dispatch', async () => {
    const { router } = makeRouter({ spawnOnMachine: async () => ({ messageId: 'evt-1', accepted: 'stale-ownership' as const }) }, remoteFirst);
    const out = await router.route(msg());
    expect(out).toMatchObject({ action: 'queued', acked: false });
    expect(isRemotelyHandled(out, SELF)).toBe(false);
  });

  it('a duplicate spawn ACK counts as taken (the target already holds it)', async () => {
    const confirmClaim = vi.fn();
    const { router } = makeRouter({ spawnOnMachine: async () => ({ messageId: 'evt-1', accepted: 'duplicate' as const }), confirmClaim }, remoteFirst);
    expect(await router.route(msg())).toMatchObject({ action: 'spawned', owner: 'm_remote', acked: true });
    expect(confirmClaim).toHaveBeenCalledWith('s1', 'm_remote');
  });

  it('a sender-rejected spawn ACK is a terminal refusal, never spawned or re-placed', async () => {
    const reclaimPlacement = vi.fn(() => true);
    const { router } = makeRouter({ spawnOnMachine: async () => ({ messageId: 'evt-1', accepted: 'sender-rejected' as const }), reclaimPlacement }, remoteFirst);
    expect(await router.route(msg())).toMatchObject({ action: 'rejected', detail: 'sender-deauthorized', acked: true });
    expect(reclaimPlacement).not.toHaveBeenCalled();
  });
});

describe('routingOnly: a pool stepped down to dark never places', () => {
  const msg = (over: Partial<InboundMessage> = {}): InboundMessage => ({ sessionKey: '7', messageId: 'm1', payload: 'hi', routingOnly: true, ...over });
  const owned: OwnershipView = { status: 'active', owner: 'm_remote', epoch: 3 };

  it('reaches a live owner', async () => {
    const deliverMessage = vi.fn(async (): Promise<DeliverAck> => ({ messageId: 'm1', accepted: 'queued' }));
    const { router } = makeRouter({ resolveOwnership: () => owned, deliverMessage, isMachineAlive: () => true });
    expect((await router.route(msg())).action).toBe('forwarded');
    expect(deliverMessage).toHaveBeenCalledOnce();
  });
  it.each([
    ['a dead owner', { resolveOwnership: () => owned, isMachineAlive: () => false }],
    ['an unowned conversation', {}],
    ['an owner that stops answering', {
      resolveOwnership: () => owned, isMachineAlive: () => true,
      deliverMessage: async (): Promise<DeliverAck> => { throw new Error('down'); },
    }],
  ])('%s stays on this machine', async (_name, over) => {
    const { router, deps } = makeRouter(over as Partial<SessionRouterDeps>);
    const decide = vi.spyOn(deps.placement, 'decide');
    const out = await router.route(msg());
    expect(out.action).toBe('handled-locally');
    expect(out.detail).toBe('routing-only');
    expect(deps.handleLocally).toHaveBeenCalledOnce();
    expect(decide).not.toHaveBeenCalled();
    expect(deps.spawnOnMachine).not.toHaveBeenCalled();
  });
  it('takes the record for itself when the owner is gone, or the queue would refuse local delivery', async () => {
    const confirmClaim = vi.fn();
    const { router, deps } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => false, confirmClaim });
    await router.route(msg());
    expect(deps.casClaimOwnership).toHaveBeenCalledWith('7', SELF, 3);
    expect(confirmClaim).toHaveBeenCalledWith('7', SELF);
  });
  it('an unowned conversation claims nothing', async () => {
    const { router, deps } = makeRouter();
    await router.route(msg());
    expect(deps.casClaimOwnership).not.toHaveBeenCalled();
  });
  it('a lost claim keeps the message in custody, never delivered here', async () => {
    const { router, deps } = makeRouter({
      resolveOwnership: () => owned, isMachineAlive: () => false,
      casClaimOwnership: vi.fn(() => ({ ok: false, epoch: 4 })),
      queueMessage: vi.fn(() => 'queued' as const),
    });
    expect(await router.route(msg())).toMatchObject({ action: 'queued', acked: true });
    expect(deps.handleLocally).not.toHaveBeenCalled();
  });
});

// fb-faa9d074-e09: a message waiting on an owner that cannot take it was left to expire unanswered.
describe('a waiting message whose owner cannot take it is answered here (fb-faa9d074-e09)', () => {
  const owned: OwnershipView = { status: 'active', owner: 'm_remote', epoch: 3 };

  it('the forced attempt takes over from a live owner without durable receive', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const { router, deps } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => false, takeOverFromPeer });
    expect(await router.forceReplace(msg({ sessionKey: '7' }))).toBe('local');
    expect(takeOverFromPeer).toHaveBeenCalledWith('7', 'm_remote');
    expect(deps.spawnOnMachine).not.toHaveBeenCalled();
  });

  it('a live owner WITH durable receive is never taken over (normal forced re-place)', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const { router } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => true, takeOverFromPeer });
    await router.forceReplace(msg({ sessionKey: '7' }));
    expect(takeOverFromPeer).not.toHaveBeenCalled();
  });

  it('an unknown receive capability is never taken over', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const { router } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => null, takeOverFromPeer });
    await router.forceReplace(msg({ sessionKey: '7' }));
    expect(takeOverFromPeer).not.toHaveBeenCalled();
  });

  it('a refused takeover falls back to the normal forced re-place', async () => {
    const { router, deps } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => false, takeOverFromPeer: () => false });
    const decide = vi.spyOn(deps.placement, 'decide');
    await router.forceReplace(msg({ sessionKey: '7' }));
    expect(decide).toHaveBeenCalled();
  });

  it('a live path message for a no-receive owner still waits in custody (no immediate steal)', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const { router } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => false, takeOverFromPeer, queueMessage: vi.fn(() => 'queued' as const) });
    expect(await router.route(msg({ sessionKey: '7' }))).toMatchObject({ action: 'queued', detail: 'owner-lacks-ws11-receive' });
    expect(takeOverFromPeer).not.toHaveBeenCalled();
  });

  it('routing-only: a gone owner whose record a plain claim cannot move is taken over, not left to expire', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const confirmClaim = vi.fn();
    const { router, deps } = makeRouter({
      resolveOwnership: () => owned, isMachineAlive: () => false,
      casClaimOwnership: vi.fn(() => ({ ok: false, epoch: 3 })), takeOverFromPeer, confirmClaim,
    });
    const out = await router.route(msg({ sessionKey: '7', routingOnly: true }));
    expect(out).toMatchObject({ action: 'handled-locally', detail: 'routing-only' });
    expect(takeOverFromPeer).toHaveBeenCalledWith('7', 'm_remote');
    expect(confirmClaim).not.toHaveBeenCalled();
    expect(deps.handleLocally).toHaveBeenCalledOnce();
  });

  it('a throwing takeover keeps the message in custody', async () => {
    const { router, deps } = makeRouter({
      resolveOwnership: () => owned, isMachineAlive: () => false,
      casClaimOwnership: vi.fn(() => ({ ok: false, epoch: 3 })),
      takeOverFromPeer: () => { throw new Error('registry down'); },
      queueMessage: vi.fn(() => 'queued' as const),
    });
    expect(await router.route(msg({ sessionKey: '7', routingOnly: true }))).toMatchObject({ action: 'queued', detail: 'routing-only-claim-lost' });
    expect(deps.handleLocally).not.toHaveBeenCalled();
  });
});

describe('the forced takeover keeps placement policy (fb-faa9d074-e09 second-pass)', () => {
  const owned: OwnershipView = { status: 'active', owner: 'm_remote', epoch: 3 };
  it('a hard pin to the owner is never overridden by the takeover', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const { router } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => false, takeOverFromPeer });
    await router.forceReplace(msg({ sessionKey: '7', topicMetadata: { preferredMachine: 'm_remote', pinned: true } }));
    expect(takeOverFromPeer).not.toHaveBeenCalled();
  });
  it('a machine that would refuse the session (offline here) never takes over', async () => {
    const takeOverFromPeer = vi.fn(() => true);
    const { router } = makeRouter({ resolveOwnership: () => owned, isMachineAlive: () => true, ownerSupportsForward: () => false, takeOverFromPeer },
      [cap(SELF, { online: false }), cap('m_remote')]);
    await router.forceReplace(msg({ sessionKey: '7' }));
    expect(takeOverFromPeer).not.toHaveBeenCalled();
  });
});
