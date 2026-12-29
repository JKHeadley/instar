/**
 * Project Momentum S12b pure folds and planners (docs/specs/project-momentum-s12-states.md §1, §2a, §2b, §3).
 * Both sides of each boundary: the registry and the bound target, the scope downgrade, the request and episode folds,
 * card planning (one per project, earliest horizon, the 24 h reopen, couldn't-check keeps a card), Done looks, the
 * facet (S12a exactly with no owner wait and no remedy), the remedy id, untrusted quoting and the audiences.
 */
import { describe, it, expect, vi } from 'vitest';
import { buildS12bDeps, type S12bServerHandles } from '../../src/server/projectMomentumS12bWiring.js';
import { MomentumOwnerFixService } from '../../src/core/MomentumOwnerFixService.js';
import {
  clampOwnerFixLimits, OWNER_FIX_DEFAULTS, fixRecheckMs, remedyNodeId, isRemedyNodeId, rootIdleLineage, episodeIdOf, cosRequestId, momentumCardId, boardCardIdFor,
  resourcesFromConfig, registryDigest, registryShape, resolveResource, scopeDecision, resourceRefsIn, foldCosRequests, requestOpen, foldFixEpisodes, episodeDelivered,
  planOwnerCards, doneLookDecision, momentumFacet, activeOwnerWaits, quoteUntrusted, cosRequestMessage, handoffMessage, fixWakeBrief, releaseWakeBrief, FIX_KIND_TEXT,
  type OwnerWaitInfo, type OwnerCardState, type RemedyNode, type RegistryState,
} from '../../src/core/MomentumOwnerFix.js';
import type { ProjectWaitStates } from '../../src/core/MomentumWaitStates.js';
import { acceptanceHash, deliveryStuckLineage, projectMomentumStoreSchema } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const MIN = 60_000; const H = 60 * MIN; const T0 = Date.parse('2026-11-29T08:00:00Z');
const L1 = 'a'.repeat(32); const L2 = 'b'.repeat(32);
let seq = 0;
function rec(type: string, body: Record<string, unknown>, at: number, key = KEY): MomentumUnionEntry {
  const data = { recordType: type, writerRole: 'server', conversationKey: key, recordKey: `${type}:${++seq}`, op: 'put', hlc: { physical: at, logical: seq, node: 'm' }, body: { conversationKey: key, ...body, at } };
  const ok = projectMomentumStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never);
  if (!ok) throw new Error(`refused ${type}`);
  return { origin: 'm', data: { ...data, ...(ok as Record<string, unknown>) } };
}

it('does not send a resolved request on a newer lease during an earlier pass', async () => {
  let epoch = 1;
  const entries = [rec('cos-request', {
    requestId: 'req.lease-test', kind: 'approval', cause: 'owner-approval', lineage: L1,
    sendAttempts: 0, state: 'pending',
  }, T0)];
  const recipient = { conversationKey: KEY, session: 'chief', machineId: 'peer' };
  const resolve = vi.fn().mockImplementationOnce(async () => {
    epoch++;
    return recipient;
  }).mockResolvedValue(recipient);
  const send = vi.fn().mockResolvedValue({ delivered: true });
  const svc = new MomentumOwnerFixService({
    enabled: () => true, gateOpen: () => true, holdsLease: () => true, leaseEpoch: () => epoch,
    readUnion: () => ({ complete: true, entries }), write: () => ({ outcome: 'emitted' }),
    resourcesConfig: () => [], resolveChiefOfStaff: resolve, resolveConversation: async () => null,
    sendRequest: send, wake: async () => ({ sent: false }), isOwnerPaused: () => false, isParked: () => false,
    now: () => T0,
  });
  await svc.tick();
  expect(resolve).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalled();
  expect(await svc.tick()).toMatchObject({ requestsSent: 1 });
  expect(send).toHaveBeenCalledOnce();
});

describe('limits (s12 Fixed limits)', () => {
  it('defaults and clamps; 0 fix wakes is a real cap', () => {
    expect(clampOwnerFixLimits(null)).toEqual(OWNER_FIX_DEFAULTS);
    expect(clampOwnerFixLimits({ awayHoldHours: 0, reopenHours: 100 }).awayHoldMs).toBe(H);
    expect(clampOwnerFixLimits({ reopenHours: 100 }).reopenMs).toBe(72 * H);
    expect(clampOwnerFixLimits({}, 0).fixWakesPerWeek).toBe(0);
    expect(clampOwnerFixLimits({}, 29).fixWakesPerWeek).toBe(28);
    expect(clampOwnerFixLimits({ sendRetries: 9 }).sendRetries).toBe(3);
  });
  it('the fix recheck is the expected minutes clamped to 5–30', () => {
    expect(fixRecheckMs(1)).toBe(5 * MIN);
    expect(fixRecheckMs(12)).toBe(12 * MIN);
    expect(fixRecheckMs(120)).toBe(30 * MIN);
  });
});

describe('ids', () => {
  it('remedy.<hash16> per lineage, reserved and stable', () => {
    expect(remedyNodeId(L1)).toMatch(/^remedy\.[0-9a-f]{16}$/);
    expect(remedyNodeId(L1)).toBe(remedyNodeId(L1));
    expect(remedyNodeId(L1)).not.toBe(remedyNodeId(L2));
    expect(isRemedyNodeId(remedyNodeId(L1))).toBe(true);
    expect(isRemedyNodeId('n1')).toBe(false);
  });
  it('a root-idle lineage is the conversation key, the root and the resources (order-free)', () => {
    expect(rootIdleLineage(KEY, 'root', ['b', 'a'])).toBe(rootIdleLineage(KEY, 'root', ['a', 'b']));
    expect(rootIdleLineage(KEY, 'root', ['a'])).not.toBe(rootIdleLineage(KEY, 'root', ['b']));
    expect(rootIdleLineage(KEY, 'root', ['a'])).toMatch(/^[0-9a-f]{32}$/);
  });
  it('episode, request and card ids are deterministic and within their caps', () => {
    expect(episodeIdOf(KEY, L1)).toMatch(/^fix\.[0-9a-f]{40}$/);
    expect(episodeIdOf(KEY, L1)).toBe(episodeIdOf(KEY, L1));
    expect(episodeIdOf('telegram:3001', L1)).not.toBe(episodeIdOf('telegram:3002', L1)); // a structural lineage can repeat across projects
    expect(cosRequestId([KEY, L1, 'approval'])).toBe(cosRequestId([KEY, L1, 'approval']));
    expect(cosRequestId([KEY, L1, 'approval']).length).toBeLessThanOrEqual(64);
    expect(momentumCardId(KEY, L1)).toBe(`momentum-owner:${KEY}:${L1}`);
    expect(boardCardIdFor('x', 1)).toMatch(/^wc_[0-9a-f]{16}$/);
    expect(boardCardIdFor('x', 1)).not.toBe(boardCardIdFor('x', 2)); // a reopen is a new card
  });
});

describe('the resource registry and the bound target (§3)', () => {
  const cfg = [
    { resourceId: 'windows-pc', kind: 'machine', probes: { 'handoff-to-owning-session': 'independent-stop-registered' }, owners: { 'handoff-to-owning-session': 'telegram:2001' }, bookingMarkers: ['[studio-turns cancelled windows-pc]'] },
    { resourceId: 'studio-slot', kind: 'queue', probes: { 'book-through-queue': 'booking-present', 'safeguard-in-own-scope': 'time-limit-set' }, owners: { 'book-through-queue': 'telegram:2002', 'handoff-to-owning-session': 'telegram:2002' }, scope: { repo: 'o/r' } },
    { resourceId: 'bad id!', kind: 'x', probes: {}, owners: {} },
    { resourceId: 'dup', kind: 'x', probes: { nope: 'p' }, owners: {} },
  ];
  const { entries, refused } = resourcesFromConfig(cfg);
  const reg: RegistryState = { entries: entries.map(registryShape), digest: registryDigest(entries), at: T0 };
  it('validates entry by entry and refuses a bad one by index', () => {
    expect(entries.map((e) => e.resourceId)).toEqual(['windows-pc', 'studio-slot']);
    expect(refused.map((r) => r.index)).toEqual([2, 3]);
    expect(registryShape(entries[0])).not.toHaveProperty('bookingMarkers');
  });
  it('the digest changes only when the list changes', () => {
    expect(registryDigest([...entries].reverse())).toBe(reg.digest);
    expect(registryDigest(entries.slice(0, 1))).not.toBe(reg.digest);
  });
  it('one listed resource binds; none, two, or an unlisted one is unresolved', () => {
    expect(resolveResource(reg, ['windows-pc'], 'handoff-to-owning-session')).toMatchObject({ ok: true, probe: 'independent-stop-registered', owner: 'telegram:2001' });
    expect(resolveResource(reg, [], 'handoff-to-owning-session')).toEqual({ ok: false, reason: 'no-typed-evidence' });
    expect(resolveResource(reg, ['windows-pc', 'studio-slot'], 'handoff-to-owning-session')).toEqual({ ok: false, reason: 'ambiguous-resource' });
    expect(resolveResource(reg, ['mac-mini'], 'handoff-to-owning-session')).toEqual({ ok: false, reason: 'unlisted-resource', resourceId: 'mac-mini' });
    expect(resolveResource(reg, ['windows-pc'], 'book-through-queue')).toMatchObject({ ok: false, reason: 'unlisted-resource' }); // no typed probe for the kind
    expect(resolveResource(null, ['windows-pc'], 'handoff-to-owning-session')).toMatchObject({ ok: false, reason: 'unlisted-resource' });
  });
  it('scope: in-scope only inside the linked repository with recorded write access; else a handoff', () => {
    const slot = entries[1];
    expect(scopeDecision('safeguard-in-own-scope', slot, { repos: ['o/r'], branches: [], writeAccess: ['o/r'] })).toBe('in-scope');
    expect(scopeDecision('safeguard-in-own-scope', slot, { repos: ['o/r'], branches: [], writeAccess: [] })).toBe('downgrade');
    expect(scopeDecision('safeguard-in-own-scope', slot, { repos: ['x/y'], branches: [], writeAccess: ['x/y'] })).toBe('downgrade');
    expect(scopeDecision('safeguard-in-own-scope', entries[0], { repos: ['o/r'], branches: [], writeAccess: ['o/r'] })).toBe('downgrade'); // no scope recorded
    expect(scopeDecision('handoff-to-owning-session', slot, null)).toBe('not-applicable');
  });
  it('a turn end references a registered resource by a booking marker or resource:<id>', () => {
    expect(resourceRefsIn('Cancelled. [studio-turns cancelled windows-pc] bye', entries)).toEqual(['windows-pc']);
    expect(resourceRefsIn('see resource:studio-slot', entries)).toEqual(['studio-slot']);
    expect(resourceRefsIn('nothing here about windows', entries)).toEqual([]);
  });
});

describe('request and episode folds (§2a, §3)', () => {
  it('the newest request state stands; an acknowledgement closes it; a stale replica never rolls back', () => {
    const id = 'req.1';
    const e = [
      rec('cos-request', { requestId: id, kind: 'approval', cause: 'owner-approval', lineage: L1, sendAttempts: 0, state: 'pending', service: 'stripe', operation: 'spend', amountCents: 2500 }, T0),
      rec('cos-request', { requestId: id, kind: 'approval', cause: 'owner-approval', lineage: L1, sendAttempts: 1, state: 'sent' }, T0 + MIN),
    ];
    let r = foldCosRequests(e).get(id)!;
    expect(r).toMatchObject({ state: 'sent', sendAttempts: 1, sentAt: T0 + MIN, ackAt: null, sentTo: null });
    e.push(rec('cos-request', { requestId: id, kind: 'approval', cause: 'owner-approval', lineage: L1, sendAttempts: 1, state: 'sent', sentTo: 'telegram:141385' }, T0 + MIN + 1));
    expect(foldCosRequests(e).get(id)!).toMatchObject({ sentAt: T0 + MIN, sentTo: 'telegram:141385' }); // the first send time stands
    expect(requestOpen(r)).toBe(true);
    e.push(rec('cos-request', { requestId: id, kind: 'approval', lineage: L1, sendAttempts: 0, state: 'pending' }, T0 + 2 * MIN)); // a stale replica
    expect(foldCosRequests(e).get(id)!.state).toBe('sent');
    e.push(rec('cos-request-ack', { requestId: id, byConversation: 'telegram:141385', bySession: 'echo-chief-of-staff' }, T0 + 3 * MIN));
    e.push(rec('cos-request-ack', { requestId: id }, T0 + 4 * MIN)); // a resend after a restart
    r = foldCosRequests(e).get(id)!;
    expect(r.ackAt).toBe(T0 + 3 * MIN);
    expect(r.ackBy).toBe('telegram:141385');
    expect(requestOpen(r)).toBe(false);
  });
  it('an episode is delivered once its fix wake is recorded or its handoff (or the shared handoff) acknowledged', () => {
    const base = { lineage: L1, fixKind: 'handoff-to-owning-session', resourceId: 'windows-pc', deadline: T0 + 24 * H, probe: 'p', registryDigest: 'c'.repeat(64), affectedNodes: ['n1'] };
    const e = [rec('fix-episode', { episodeId: 'fix.1', ...base, stage: 'opened' }, T0), rec('fix-episode', { episodeId: 'fix.2', ...base, lineage: L2, stage: 'handoff-shared', sharedWith: 'fix.1' }, T0)];
    let eps = foldFixEpisodes(e);
    expect(episodeDelivered(eps.get('fix.1')!, eps)).toBe(false);
    expect(episodeDelivered(eps.get('fix.2')!, eps)).toBe(false);
    e.push(rec('handoff-ack', { episodeId: 'fix.1' }, T0 + MIN));
    eps = foldFixEpisodes(e);
    expect(episodeDelivered(eps.get('fix.1')!, eps)).toBe(true);
    expect(episodeDelivered(eps.get('fix.2')!, eps)).toBe(true);
    e.push(rec('fix-episode', { episodeId: 'fix.1', ...base, stage: 'recheck-unresolved' }, T0 + 20 * MIN));
    expect(foldFixEpisodes(e).get('fix.1')!.unresolvedAt).toBe(T0 + 20 * MIN);
  });
});

const owner = (over: Partial<OwnerWaitInfo>): OwnerWaitInfo => ({ waitId: 'w1', revision: '1.0.m', lineage: L1, status: 'card-eligible', why: null, action: { kind: 'instruction', service: 'apple-developer', instruction: 'Do it' }, correctedAccountableParty: null, horizonAt: T0 + 72 * H, blockedNodes: ['n1'], judgedAt: T0, provenance: null, ...over });
const card = (over: Partial<OwnerCardState>): OwnerCardState => ({ cardId: momentumCardId(KEY, L1), boardCardId: 'wc_0000000000000001', lineage: L1, waitId: 'w1', waitRevision: '1.0.m', service: 'apple-developer', instruction: 'Do it', open: true, openedAt: T0, closedAt: null, closeReason: null, ...over });
const L = clampOwnerFixLimits(null);

describe('card planning (§2b)', () => {
  it('opens one card, the eligible wait whose horizon expires first', () => {
    const p = planOwnerCards({ owner: [owner({ waitId: 'w1', lineage: L1, horizonAt: T0 + 50 * H }), owner({ waitId: 'w2', lineage: L2, horizonAt: T0 + 10 * H })], cards: [], closes: [], paused: false, parked: false, now: T0, limits: L });
    expect(p.open?.waitId).toBe('w2');
  });
  it('the next appears only when the open one ends', () => {
    const p = planOwnerCards({ owner: [owner({ lineage: L1 }), owner({ waitId: 'w2', lineage: L2, horizonAt: T0 })], cards: [card({ lineage: L1 })], closes: [], paused: false, parked: false, now: T0, limits: L });
    expect(p.open).toBeNull(); expect(p.keep?.lineage).toBe(L1); expect(p.close).toEqual([]);
  });
  it('a card stays open while the read is couldn\'t-check or the digest is stale; it closes on ineligibility for another reason', () => {
    for (const status of ['couldnt-check', 'stale'] as const) expect(planOwnerCards({ owner: [owner({ status })], cards: [card({})], closes: [], paused: false, parked: false, now: T0, limits: L }).close).toEqual([]);
    const p = planOwnerCards({ owner: [owner({ status: 'ineligible', why: 'horizon' })], cards: [card({})], closes: [], paused: false, parked: false, now: T0, limits: L });
    expect(p.close.map((c) => c.reason)).toEqual(['ineligible']);
  });
  it('closes on the wait\'s end, a park or an owner pause', () => {
    expect(planOwnerCards({ owner: [], cards: [card({})], closes: [], paused: false, parked: false, now: T0, limits: L }).close[0].reason).toBe('wait-ended');
    expect(planOwnerCards({ owner: [owner({})], cards: [card({})], closes: [], paused: false, parked: true, now: T0, limits: L }).close[0].reason).toBe('parked');
    expect(planOwnerCards({ owner: [owner({})], cards: [card({})], closes: [], paused: true, parked: false, now: T0, limits: L }).close[0].reason).toBe('owner-paused');
  });
  it('the 24 h reopen is per lineage: the same lineage waits; a different eligible wait opens at once', () => {
    const closes = [{ lineage: L1, at: T0, reason: 'ineligible' }]; // withdrawn at T0: the same lineage may reopen from T0 + 24 h
    expect(planOwnerCards({ owner: [owner({ lineage: L1 })], cards: [], closes, paused: false, parked: false, now: T0, limits: L }).open).toBeNull();
    expect(planOwnerCards({ owner: [owner({ lineage: L1 })], cards: [], closes, paused: false, parked: false, now: T0 + 24 * H - 1, limits: L }).open).toBeNull();
    expect(planOwnerCards({ owner: [owner({ lineage: L1 })], cards: [], closes, paused: false, parked: false, now: T0 + 24 * H, limits: L }).open?.lineage).toBe(L1);
    expect(planOwnerCards({ owner: [owner({ lineage: L2, waitId: 'w2' })], cards: [], closes, paused: false, parked: false, now: T0, limits: L }).open?.lineage).toBe(L2);
  });
  it('an approval, a credential or an agent-fixable wait never opens a card', () => {
    for (const status of ['routed', 'agent-fixable', 'not-confirmed', 'unanswered', 'couldnt-check'] as const) {
      expect(planOwnerCards({ owner: [owner({ status })], cards: [], closes: [], paused: false, parked: false, now: T0, limits: L }).open).toBeNull();
    }
  });
});

describe('Done looks (§2b)', () => {
  it('one per tap, at least 15 minutes apart, at most three a day', () => {
    expect(doneLookDecision([], T0, L)).toBe('triggered');
    expect(doneLookDecision([{ at: T0, look: 'triggered' }], T0 + 14 * MIN, L)).toBe('limited');
    expect(doneLookDecision([{ at: T0, look: 'triggered' }], T0 + 15 * MIN, L)).toBe('triggered');
    const three = [0, 1, 2].map((i) => ({ at: T0 + i * H, look: 'triggered' }));
    expect(doneLookDecision(three, T0 + 3 * H, L)).toBe('limited');
    expect(doneLookDecision(three, T0 + 24 * H, L)).toBe('triggered');
    expect(doneLookDecision([{ at: T0, look: 'limited' }], T0 + MIN, L)).toBe('triggered'); // a limited tap spent no look
  });
});

const states = (over: Partial<ProjectWaitStates>): ProjectWaitStates => ({ conversationKey: KEY, facet: null, runnable: [], covered: [], uncovered: [], unknownNodes: [], unknownSources: [], waits: [], ...over });
const remedy = (over: Partial<RemedyNode>): RemedyNode => ({ nodeId: remedyNodeId(L1), lineage: L1, episodeId: episodeIdOf(KEY, L1), delivered: true, notStarted: null, unresolved: false, ...over });

describe('the facet (§1, S12b)', () => {
  it('no owner wait and no remedy: exactly the S12a facet', () => {
    const st = states({ facet: 'all-held', runnable: ['n1'], covered: ['n1'] });
    expect(momentumFacet(st, [], [])).toEqual({ facet: 'all-held', covered: ['n1'], uncovered: [], ownerWait: false, ownerHeld: [], remedies: [] });
    expect(momentumFacet(states({ runnable: ['n1'], uncovered: ['n1'] }), [], []).facet).toBeNull();
  });
  it('nodes held by a Momentum owner wait are never restart targets; "waiting on you" only for a card or a routed request (N3)', () => {
    for (const status of ['card-eligible', 'routed'] as const) expect(momentumFacet(states({ runnable: ['n1'], uncovered: ['n1'] }), [owner({ status })], [])).toMatchObject({ facet: 'owner', uncovered: [], ownerWait: true, ownerHeld: ['n1'] });
    for (const status of ['couldnt-check', 'stale'] as const) expect(momentumFacet(states({ runnable: ['n1'], uncovered: ['n1'] }), [owner({ status })], [])).toMatchObject({ facet: 'all-held', uncovered: [], ownerWait: true, ownerHeld: ['n1'] });
  });
  it('an independent stalled node beside the owner wait stays uncovered (the Chief of Staff assesses it); ownerWait still set', () => {
    const f = momentumFacet(states({ runnable: ['n1', 'n2'], covered: ['n1'], uncovered: ['n2'] }), [owner({})], []);
    expect(f).toMatchObject({ facet: null, uncovered: ['n2'], ownerWait: true });
  });
  it('fix-in-progress only when the only uncovered work is delivered remedies; an undelivered or unresolved remedy is uncovered', () => {
    expect(momentumFacet(states({ runnable: ['n1'], covered: ['n1'] }), [], [remedy({})]).facet).toBe('fix-in-progress');
    expect(momentumFacet(states({ runnable: [] }), [], [remedy({})]).facet).toBe('fix-in-progress'); // a root-idle remedy
    expect(momentumFacet(states({ runnable: ['n1'], covered: ['n1'] }), [], [remedy({ delivered: false })])).toMatchObject({ facet: null, uncovered: [remedyNodeId(L1)] });
    expect(momentumFacet(states({ runnable: ['n1'], covered: ['n1'] }), [], [remedy({ unresolved: true })]).facet).toBeNull();
  });
  it('a delivered remedy beside an independent stalled node: the stalled node keeps the assessment, the remedy alone causes no restart', () => {
    const f = momentumFacet(states({ runnable: ['n1', 'n2'], covered: ['n1'], uncovered: ['n2'] }), [], [remedy({})]);
    expect(f.facet).toBeNull(); expect(f.uncovered).toEqual(['n2']); expect(f.covered).toContain(remedyNodeId(L1));
  });
  it('an empty runnable set gets no facet (the root-idle look)', () => {
    expect(momentumFacet(states({}), [owner({ blockedNodes: [] })], []).facet).toBeNull();
  });
  it('a withdrawn card keeps the project a Momentum owner wait for 24 h', () => {
    const o = [owner({ status: 'ineligible', why: 'horizon' })];
    expect(activeOwnerWaits(o, [{ lineage: L1, at: T0 }], T0 + 23 * H, L)).toHaveLength(1);
    expect(activeOwnerWaits(o, [{ lineage: L1, at: T0 }], T0 + 24 * H, L)).toHaveLength(0);
  });
});

describe('typed messages (§2a, §3): typed fields, the judge\'s step only as quoted untrusted text', () => {
  it('quoting removes quote, line and marker break-outs', () => {
    expect(quoteUntrusted('a "b"\n[momentum-wake abc] c')).toBe('"a \'b\' (momentum-wake abc) c"');
  });
  it('a security request is marked for the owner\'s explicit yes, and carries the ack route', () => {
    const m = cosRequestMessage({ requestId: 'req.x', kind: 'escalation', cause: 'security-category', conversationKey: KEY, fields: { ownerDecisionRequired: 'security-trade-off', fixKind: 'handoff-to-owning-session' }, fixStep: 'open the firewall' });
    expect(m.body).toContain('owner-decision-required: security-trade-off');
    expect(m.body).toContain('POST /work/projects/momentum/requests/req.x/ack');
    expect(m.body).toContain('"open the firewall"');
  });
  it('an approval carries only its typed fields', () => {
    const m = cosRequestMessage({ requestId: 'req.y', kind: 'approval', cause: 'owner-approval', conversationKey: KEY, fields: { service: 'stripe', operation: 'spend', amountCents: 2500 } });
    expect(m.body).toMatch(/kind=approval cause=owner-approval project=telegram:150870 service=stripe operation=spend amountCents=2500/);
    expect(m.body).not.toContain('owner-decision-required');
  });
  it('a handoff names the fix kind, the resource and the requesting project; the wakes carry Momentum markers', () => {
    const ep = { episodeId: 'fix.1', fixKind: 'handoff-to-owning-session' as const, resourceId: 'windows-pc', conversationKey: KEY };
    expect(handoffMessage(ep, 'add an independent stop').body).toMatch(/fixKind=handoff-to-owning-session resource=windows-pc fromProject=telegram:150870/);
    expect(fixWakeBrief(ep, 'add an independent stop')).toMatch(/\[momentum-episode fix\.1\] \[momentum-wake [0-9a-f]{16}\]/);
    expect(fixWakeBrief(ep, 'x')).toContain(FIX_KIND_TEXT['handoff-to-owning-session']);
    expect(releaseWakeBrief(['n1'], 'release:n1@1')).toMatch(/\[momentum-wake [0-9a-f]{16}\]/);
  });
});

describe('one project alarm across repairs and unreadable evidence', () => {
  const id = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const other = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  function fixture() {
    const entries: MomentumUnionEntry[] = [];
    let now = T0;
    const sent: string[] = [];
    const daily = vi.fn();
    const chief = { conversationKey: 'telegram:3', machineId: 'm', session: 'chief' };
    const diagnosis = { conversationKey: 'telegram:4', machineId: 'm', session: 'diagnosis' };
    const send = vi.fn(async (to: typeof chief) => { sent.push(to.session); return { delivered: true }; });
    const resolve = vi.fn(async (route: 'chief' | 'diagnosis'): Promise<typeof chief | null> => route === 'chief' ? chief : diagnosis);
    const state: { paused: () => boolean; parked: boolean; closed: boolean } = { paused: () => false, parked: false, closed: false };
    const service = (sendRequest: ReturnType<typeof buildS12bDeps>['sendRequest'] = send) => new MomentumOwnerFixService({
      enabled: () => true, gateOpen: () => true, holdsLease: () => true, leaseEpoch: () => 1, now: () => now,
      readUnion: () => ({ complete: true, entries }), resourcesConfig: () => [],
      write: r => { entries.push(rec(r.type, r.body, now, r.conversationKey)); return { outcome: 'emitted' }; },
      resolveChiefOfStaff: async () => chief, resolveAlarm: resolve, resolveConversation: async () => null,
      sendRequest, dailyNote: daily, wake: async () => ({ sent: false }), isOwnerPaused: () => state.paused(), isParked: () => state.parked, isClosed: () => state.closed,
    });
    const add = (requestId: string, fields: Record<string, unknown>) => entries.push(rec('cos-request',
      { requestId, kind: 'escalation', lineage: L1, sendAttempts: 0, state: 'pending', ...fields }, now));
    const repair = (requestId: string, deliveryId = id) => add(requestId,
      { cause: 'delivery-stuck', deliveryId, subCause: 'input-present', step: 'respawn' });
    const unknown = () => add('probe', { cause: 'unknown', lineage: L2, alarmSource: cosRequestId(['pr:1']) });
    const receipt = (deliveryId = id, scan = 'complete', key = KEY) => entries.push(rec('wake-receipt', {
      framework: 'claude-code', binding: { kind: 'claude-session', claudeSessionId: 'sample' }, captureMachineId: 'm',
      instarSessionId: 'session', turnId: 'turn', turnSeq: 1, turnEndAt: now, turnEndEventId: 'ended',
      deliveries: [{ id: deliveryId, source: 'momentum', markerAt: now, kind: 'new-turn' }], episodeKeys: [], linkedProgress: false, scan,
    }, now, key));
    const node = (dropped = false) => {
      const body = { conversationKey: KEY, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: dropped ? 'dropped' : 'active', confidence: 'medium', dependsOn: [] };
      const put = (recordType: string, writerRole: string, b: Record<string, unknown>) => entries.push({ origin: 'm', data: { recordType, writerRole, conversationKey: KEY, recordKey: recordType, op: 'put', hlc: { physical: now, logical: ++seq, node: 'm' }, body: b } });
      put('milestone-node', 'project-session', body);
      if (dropped) put('done-judgment', 'judge', { conversationKey: KEY, kind: 'drop', nodeId: 'n1', acceptanceHash: acceptanceHash(body as never), verdict: 'accepted' });
    };
    // What a machine notes about reading the project: a failed look says since when, a successful one ends it.
    let readAt = 0;
    const look = (since: number | null) => { if (since === null) readAt = now; entries.push(rec('momentum-state', { kind: 'unread', since, readAt }, now)); };
    return { service, entries, sent, resolve, daily, send, add, repair, unknown, receipt, chief, state, node, look, now: () => now,
      advance: (ms = MIN) => { now += ms; }, requests: () => foldCosRequests(entries) };
  }

  for (const first of ['repair', 'probe']) it('keeps one alarm after an acknowledgment and restart, starting with ' + first, async () => {
    const f = fixture();
    if (first === 'repair') f.repair('repair'); else f.unknown();
    const svc = f.service();
    await svc.tick();
    expect(svc.ackRequest(first, { conversationKeys: [first === 'repair' ? 'telegram:3' : 'telegram:4'], session: 'recipient' }).outcome).toBe('acked');
    f.advance(25 * H);
    if (first === 'repair') f.unknown(); else f.repair('repair');
    await f.service().tick();
    f.repair('repeat');
    await f.service().tick();
    expect(f.sent.sort()).toEqual(['chief', 'diagnosis']);
    const rows = [...f.requests().values()];
    expect(rows.map(r => r.fields.alarmId)).toEqual([first, first, first]);
    expect(rows.find(r => r.requestId === 'repeat')?.fields).toMatchObject({ deliveryId: id, step: 'respawn' });
    expect(f.daily).not.toHaveBeenCalled();
  });

  it('keeps the first dispatch uncertain when the router accepts then throws across restart', async () => {
    const f = fixture();
    const routerSend = vi.fn(async () => { f.sent.push('chief'); throw new Error('response lost'); });
    const wire = () => buildS12bDeps({ routerSend, projectName: 'garden', selfMachineId: 'm' } as unknown as S12bServerHandles);
    f.repair('one');
    await f.service(wire().sendRequest).tick();
    f.advance(10 * MIN);
    await f.service(wire().sendRequest).tick();
    expect(f.sent).toEqual(['chief']);
    expect(f.requests().get('one')?.fields.alarmSending).toBe(true);
  });

  it('joins a second cause before retiring the first across restart', async () => {
    const f = fixture();
    f.repair('one');
    const svc = f.service();
    await svc.tick();
    expect(svc.ackRequest('one', { conversationKeys: ['telegram:3'], session: 'recipient' }).outcome).toBe('acked');
    f.advance(); f.repair('two', other);
    f.advance(); f.receipt();
    await f.service().tick();
    expect(f.requests().get('one')?.state).toBe('withdrawn');
    expect(f.requests().get('two')?.fields.alarmId).toBe('one');
    expect(f.sent).toEqual(['chief']);
  });

  it('allows a new alarm when the receipt came before the next cause between passes', async () => {
    const f = fixture();
    f.repair('one');
    await f.service().tick();
    f.advance(); f.receipt();
    f.advance(); f.repair('two', other);
    await f.service().tick();
    expect(f.sent).toEqual(['chief', 'chief']);
    expect(f.requests().get('two')?.fields.alarmId).toBe('two');
  });

  it('ends only the cancelled delivery and allows a new cause', async () => {
    const f = fixture();
    f.repair('one');
    await f.service().tick();
    f.advance();
    f.entries.push(rec('delivery-reservation', { ownerMachineId: 'm', generation: 1, mode: 's10',
      deliveryId: id, source: 'momentum', state: 'cancelled' }, T0 + MIN));
    f.advance(); f.repair('two', other);
    await f.service().tick();
    expect(f.requests().get('one')?.state).toBe('withdrawn');
    expect(f.sent).toEqual(['chief', 'chief']);
  });

  it('requires a fence specific to each takeover of the same conversation', async () => {
    const f = fixture();
    const takeover = (name: string, lineage: string) => f.add(name, { cause: 'delivery-stuck',
      subCause: 'takeover-unfenced', step: 'fence-wait', lineage });
    takeover('one', L1);
    await f.service().tick();
    f.advance();
    f.entries.push(rec('delivery-reservation', { ownerMachineId: 'm', generation: 1, mode: 's10',
      deliveryId: id, source: 'momentum', state: 'consumed', fencedTakeover: L1 }, T0 + MIN));
    f.advance(); takeover('two', L2);
    await f.service().tick();
    expect(f.requests().get('one')?.state).toBe('withdrawn');
    expect(f.requests().get('two')?.state).toBe('sent');
    expect(f.sent).toEqual(['chief', 'chief']);
  });

  for (const kind of ['written', 'idle', 'dependency', 'owner', 'unsettled']) it('allows a fresh alarm after the ' + kind + ' wait ends', async () => {
    const f = fixture();
    let at = T0 - MIN;
    const project = (recordType: string, body: Record<string, unknown>) => f.entries.push({ origin: 'm', data: {
      recordType, conversationKey: KEY, recordKey: recordType + f.entries.length, writerRole: 'project-session', op: 'put',
      hlc: { physical: at, logical: f.entries.length, node: 'm' }, body: { conversationKey: KEY, ...body },
    } });
    const node = (nodeId: string, dependsOn: string[]) => project('milestone-node', { nodeId,
      parentId: nodeId === 'n1' ? null : 'n1', title: 'Plant herbs', result: 'Planted',
      check: { type: 'pr-merged', spec: '1' }, target: '2026-12-01T00:00:00Z', forecast: 'soon',
      status: 'active', confidence: 'medium', dependsOn });
    const wait = (ref: string, reviewDeadline: string, accountableParty = kind === 'owner' ? 'owner' : 'outside-party') => project('momentum-wait', { waitId: 'garden',
      objective: 'Check soil', accountableParty, reason: 'external', holds: ['n1'],
      evidence: [{ type: 'pr', ref }], reviewDeadline });
    const cyclic = kind === 'idle' || kind === 'unsettled';
    node('n1', cyclic ? ['n2'] : kind === 'dependency' ? ['telegram:456:n2'] : []);
    if (cyclic) node('n2', ['n1']);
    if (kind === 'written' || kind === 'owner') wait('1', '2026-12-01T00:00:00Z');
    const pr = f.service().readProject(f.entries, KEY, T0, null);
    const prev = pr.view.waits[0];
    const lineage = pr.states.waits.find(w => w.waitId === prev.waitId)!.lineage;
    f.add('old', { cause: kind === 'owner' ? 'owner-not-confirmed' : 'cap-reached', lineage, ...(kind === 'written' ? {} :
      { alarmWait: cosRequestId([prev.waitId]), alarmRevision: cosRequestId([prev.revision]) }) });
    f.repair('first');
    await f.service().tick();
    f.advance(); at += 2 * MIN;
    f.receipt();
    if (kind === 'unsettled') wait('1', '2026-12-02T00:00:00Z');
    if (kind === 'written' || kind === 'owner') wait('1', '2026-12-02T00:00:00Z');
    await f.service().tick();
    expect(f.requests().get('old')?.state).not.toBe('withdrawn');
    f.advance(); at += MIN;
    if (kind === 'unsettled') {
      const garden = f.service().readProject(f.entries, KEY, at, null).view.waits.find(w => w.waitId === 'garden')!;
      f.entries.push({ origin: 'm', data: { recordType: 'wait-judgment', writerRole: 'judge',
        recordKey: 'unavailable', conversationKey: KEY, op: 'put', hlc: { physical: at, logical: 0, node: 'm' },
        body: { conversationKey: KEY, waitId: 'garden', waitRevision: garden.revision, dispositions: { n1: 'couldnt-check' },
          category: 'external', reason: 'unavailable', recheckAt: null, couldNotCheck: 'evidence-unreadable' } } });
      await f.service().tick();
      expect(f.requests().get('old')?.state).not.toBe('withdrawn');
      f.advance(); at += MIN;
      node('n2', []);
    } else if (kind === 'written') wait('2', '2026-12-02T00:00:00Z');
    else if (kind === 'owner') wait('1', '2026-12-02T00:00:00Z', 'outside-party');
    else node('n1', []);
    await f.service().tick();
    expect(f.requests().get('old')?.state).toBe('withdrawn');
    f.advance(25 * H); f.repair('next', other);
    await f.service().tick();
    expect(f.sent.filter(target => target === 'chief')).toHaveLength(2);
  });

  it('leaves an unattributable legacy takeover in history', async () => {
    const f = fixture();
    f.add('legacy', { cause: 'delivery-stuck', subCause: 'takeover-unfenced',
      step: 'fence-wait', lineage: deliveryStuckLineage(KEY, 'takeover') });
    await f.service().tick();
    expect(f.sent).toEqual([]);
    f.advance(); f.repair('new');
    await f.service().tick();
    expect(f.requests().get('new')?.state).toBe('sent');
    expect(f.requests().get('legacy')?.fields.alarmId).toBeUndefined();
  });

  it('diagnoses new failed streaks on both sources after a legacy acknowledgment', async () => {
    const f = fixture();
    const project = (recordType: string, body: Record<string, unknown>) => f.entries.push({ origin: 'm', data: {
      recordType, conversationKey: KEY, recordKey: recordType, writerRole: 'project-session', op: 'put',
      hlc: { physical: T0 - MIN, logical: 0, node: 'm' }, body: { conversationKey: KEY, ...body },
    } });
    project('milestone-node', { nodeId: 'n1', parentId: null, title: 'Plant herbs', result: 'Planted',
      check: { type: 'pr-merged', spec: '1' }, target: '2026-12-01T00:00:00Z', forecast: 'soon',
      status: 'active', confidence: 'medium', dependsOn: [] });
    project('momentum-wait', { waitId: 'garden', objective: 'Check soil', accountableParty: 'outside-party',
      reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '1' }, { type: 'pr', ref: '2' }],
      reviewDeadline: '2026-12-01T00:00:00Z' });
    const wait = f.service().readProject(f.entries, KEY, T0, null).states.waits.find(w => w.waitId === 'garden')!;
    const lineage = wait.lineage;
    f.add('old', { cause: 'unknown', lineage, state: 'sent', sentTo: 'telegram:3', sendAttempts: 1 });
    f.entries.push(rec('cos-request-ack', { requestId: 'old', byConversation: 'telegram:3', bySession: 'reader' }, T0));
    let slot = 0;
    const probe = (sourceId: string, outcome: 'failed' | 'ok') => {
      f.advance();
      f.entries.push(rec('source-probe', { lineage, sourceId, slot: ++slot, outcome }, T0 + slot * MIN));
    };
    for (const source of wait.sourceIds) {
      probe(source, 'ok');
      for (let i = 0; i < 3; i++) probe(source, 'failed');
      await f.service().tick();
      await f.service().tick();
      probe(source, 'ok');
      await f.service().tick();
    }
    expect(f.sent).toEqual(['diagnosis', 'diagnosis']);
    expect(f.requests().get('old')?.fields.alarmId).toBeUndefined();
  });

  it('leaves unlinked acknowledged history outside the current alarm', async () => {
    const f = fixture();
    f.add('old', { cause: 'owner-not-confirmed', state: 'sent', sentTo: 'telegram:3', sendAttempts: 1 });
    f.entries.push(rec('cos-request-ack', { requestId: 'old', byConversation: 'telegram:3', bySession: 'reader' }, T0));
    f.advance(); f.repair('new');
    await f.service().tick();
    expect(f.requests().get('old')?.fields.alarmId).toBeUndefined();
    expect(f.sent).toEqual(['chief']);
  });

  it('tries a definite refusal again after an hour on the same request', async () => {
    const f = fixture();
    f.repair('one');
    for (let i = 0; i < 3; i++) {
      f.send.mockResolvedValueOnce({ delivered: false });
      await f.service().tick();
      f.advance(3 * MIN);
    }
    await f.service().tick();
    expect(f.send).toHaveBeenCalledTimes(3);
    f.advance(H);
    await f.service().tick();
    expect(f.sent).toEqual(['chief']);
    expect(f.requests().get('one')?.sendAttempts).toBe(3);
  });

  it('serializes simultaneous requests and retires only the proven delivery before a later recurrence', async () => {
    const f = fixture();
    f.repair('one'); f.repair('two', other);
    await Promise.all([f.service().tick(), f.service().tick()]);
    expect(f.sent).toEqual(['chief']);
    f.advance(); f.receipt();
    await f.service().tick();
    expect(f.requests().get('one')?.state).toBe('withdrawn');
    expect(f.requests().get('two')?.state).not.toBe('withdrawn');
    expect(f.sent).toEqual(['chief']);
    f.advance(); f.receipt(other);
    await f.service().tick();
    f.advance(); f.repair('three', 'new-delivery');
    await f.service().tick();
    expect(f.sent).toEqual(['chief', 'chief']);
    expect(f.requests().get('three')?.fields.alarmId).toBe('three');
  });

  it('suppresses an alarm after receipt, consumption and turn start for the same delivery', async () => {
    const f = fixture();
    f.repair('queuedSample');
    f.advance(); f.receipt();
    f.entries.push(rec('delivery-reservation', { ownerMachineId: 'm', generation: 1, mode: 's10',
      deliveryId: id, source: 'momentum', state: 'consumed' }, T0 + MIN + 1));
    f.entries.push(rec('wake-intent', { id, episodeKey: KEY + '@1', attempt: 1, mintedAt: T0, sentAt: T0,
      checkBackAt: T0 + 3 * MIN, state: 'turn-started' }, T0 + MIN + 2));
    f.advance(3 * MIN);
    await f.service().tick();
    expect(f.sent).toEqual([]);
    expect(f.requests().get('queuedSample')?.state).toBe('withdrawn');
  });

  it('rechecks a receipt before sending an alarm, preserving a different delivery and ignoring incomplete scans', async () => {
    const f = fixture();
    f.repair('queuedSample');
    f.advance(1); // Resolve queuedSample first. Equal timestamps would put other first by request ID.
    f.repair('other', other);
    f.receipt(other, 'unknown'); f.receipt(other, 'complete', 'telegram:99');
    f.resolve.mockImplementationOnce(async () => { f.receipt(); return f.chief; });
    await f.service().tick();
    expect(f.requests().get('queuedSample')?.state).toBe('withdrawn');
    expect(f.requests().get('other')?.state).toBe('sent');
    expect(f.sent).toEqual(['chief']);
  });

  it('checks consumption before retry and never forwards an unavailable diagnosis to the Chief or daily note', async () => {
    const f = fixture();
    f.repair('retry');
    f.send.mockResolvedValueOnce({ delivered: false });
    await f.service().tick();
    f.advance();
    f.entries.push(rec('delivery-reservation', { ownerMachineId: 'm', generation: 1, mode: 's10', deliveryId: id,
      source: 'momentum', state: 'consumed' }, T0 + MIN));
    f.unknown(); f.add('missing', {}); f.add('incomplete', { cause: 'delivery-stuck', subCause: 'input-present' });
    f.resolve.mockResolvedValue(null);
    await f.service().tick();
    expect(f.requests().get('retry')?.state).toBe('withdrawn');
    expect(f.requests().get('probe')?.state).toBe('pending');
    f.advance(25 * H);
    await f.service().tick();
    expect(f.requests().get('probe')?.state).toBe('pending');
    expect(f.send).toHaveBeenCalledTimes(1);
    expect(f.daily).not.toHaveBeenCalled();
  });

  it('sends one internal letter when a project could not be read for 30 minutes, and one more only after somebody read it', async () => {
    const f = fixture();
    f.node(); f.look(T0);
    f.advance(30 * MIN - 1); f.look(T0);
    await f.service().tick();
    expect(f.sent).toEqual([]);
    f.advance(1); f.look(T0);
    await f.service().tick();
    expect(f.sent).toEqual(['diagnosis']);
    expect(f.send.mock.calls[0]).toMatchObject([{ session: 'diagnosis' }, { subject: 'A tracked project could not be read for 30 minutes', body: expect.stringContaining(new Date(T0).toISOString()) }]);
    f.advance(5 * H); f.look(T0);
    await f.service().tick();
    expect(f.sent).toHaveLength(1);
    f.advance(); f.look(null);
    await f.service().tick();
    expect([...f.requests().values()].map(r => r.state)).toEqual(['withdrawn']);
    f.advance(); const again = f.now(); f.look(again);
    f.advance(30 * MIN); f.look(again);
    await f.service().tick();
    expect(f.sent).toEqual(['diagnosis', 'diagnosis']);
    expect(f.daily).not.toHaveBeenCalled();
  });

  it('an older end that arrives late gives no second letter; a new time after a real end does, also when both arrive together', async () => {
    const f = fixture();
    const note = (since: number | null, at: number, readAt: number) => f.entries.push({ origin: 'b', data: { recordType: 'momentum-state', writerRole: 'server', conversationKey: KEY, recordKey: 'late' + at, op: 'put',
      hlc: { physical: at, logical: 0, node: 'b' }, body: { kind: 'unread', since, at, readAt } } } as never);
    const at = (minute: number) => T0 + minute * MIN;
    f.node(); f.advance(40 * MIN);
    note(at(10), at(40), 0);
    await f.service().tick();
    f.advance(MIN);
    note(null, at(5), at(5)); note(at(8), at(8), at(5));
    await f.service().tick(); await f.service().tick();
    expect([...f.requests().values()].map(r => r.state)).toEqual(['sent']);
    expect(f.sent).toEqual(['diagnosis']);
    f.advance(40 * MIN);
    note(null, at(45), at(45)); note(at(50), at(80), at(45));
    await f.service().tick(); await f.service().tick();
    expect([...f.requests().values()].map(r => r.state)).toEqual(['withdrawn', 'sent']);
    expect(f.sent).toEqual(['diagnosis', 'diagnosis']);
  });

  it('sends that letter beside another open alarm, and also when the pause cannot be read', async () => {
    const f = fixture();
    f.unknown();
    await f.service().tick();
    expect(f.sent).toEqual(['diagnosis']);
    f.state.paused = () => { throw new Error('unreadable'); };
    f.node(); f.advance(30 * MIN); f.look(T0);
    await f.service().tick();
    expect(f.sent).toEqual(['diagnosis', 'diagnosis']);
  });

  for (const rest of ['paused', 'parked', 'closed', 'finished'] as const) it('sends no such letter for a project that is ' + rest, async () => {
    const f = fixture();
    if (rest === 'paused') f.state.paused = () => true; else if (rest !== 'finished') f.state[rest] = true;
    f.node(rest === 'finished'); f.advance(30 * MIN); f.look(T0);
    await f.service().tick();
    expect(f.sent).toEqual([]);
    expect(f.requests().size).toBe(0);
  });

  it('keeps that letter while it has no recipient and sends it only if the project still needs it then', async () => {
    const f = fixture();
    let rests = false;
    f.state.paused = () => rests;
    f.resolve.mockResolvedValue(null);
    f.node(); f.advance(30 * MIN); f.look(T0);
    await f.service().tick();
    expect([...f.requests().values()].map(r => r.state)).toEqual(['pending']);
    // The project is paused while the recipient is being looked up.
    f.resolve.mockImplementation(async () => { rests = true; return f.chief; });
    f.advance(25 * H); f.look(T0);
    await f.service().tick();
    expect(f.sent).toEqual([]);
    rests = false;
    f.resolve.mockResolvedValue({ conversationKey: 'telegram:4', machineId: 'm', session: 'diagnosis' });
    f.node(true);
    await f.service().tick();
    expect(f.sent).toEqual([]);
    f.advance(); f.node();
    await f.service().tick();
    await f.service().tick();
    expect(f.sent).toEqual(['diagnosis']);
  });

  it('requires a successful probe for the same source and leaves approval and credential requests separate', async () => {
    const f = fixture();
    f.unknown();
    f.add('approval', { kind: 'approval', cause: 'owner-approval' });
    f.add('credential', { kind: 'credential', cause: 'owner-credential' });
    await f.service().tick();
    expect(f.sent.sort()).toEqual(['chief', 'chief', 'diagnosis']);
    for (const sourceId of ['pr:2', 'pr:1']) {
      f.advance();
      f.entries.push(rec('source-probe', { lineage: L2, sourceId, slot: 1, outcome: 'ok' }, T0 + MIN));
      await f.service().tick();
      expect(f.requests().get('probe')?.state).toBe(sourceId === 'pr:1' ? 'withdrawn' : 'sent');
    }
  });
});
