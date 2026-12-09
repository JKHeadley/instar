/**
 * Project Momentum S12b pure folds and planners (docs/specs/project-momentum-s12-states.md §1, §2a, §2b, §3).
 * Both sides of each boundary: the registry and the bound target, the scope downgrade, the request and episode folds,
 * card planning (one per project, earliest horizon, the 24 h reopen, couldn't-check keeps a card), Done looks, the
 * facet (S12a exactly with no owner wait and no remedy), the remedy id, untrusted quoting and the audiences.
 */
import { describe, it, expect, vi } from 'vitest';
import { MomentumOwnerFixService } from '../../src/core/MomentumOwnerFixService.js';
import {
  clampOwnerFixLimits, OWNER_FIX_DEFAULTS, fixRecheckMs, remedyNodeId, isRemedyNodeId, rootIdleLineage, episodeIdOf, cosRequestId, momentumCardId, boardCardIdFor,
  resourcesFromConfig, registryDigest, registryShape, resolveResource, scopeDecision, resourceRefsIn, foldCosRequests, requestOpen, foldFixEpisodes, episodeDelivered,
  planOwnerCards, doneLookDecision, momentumFacet, activeOwnerWaits, quoteUntrusted, cosRequestMessage, handoffMessage, fixWakeBrief, releaseWakeBrief, FIX_KIND_TEXT,
  type OwnerWaitInfo, type OwnerCardState, type RemedyNode, type RegistryState,
} from '../../src/core/MomentumOwnerFix.js';
import type { ProjectWaitStates } from '../../src/core/MomentumWaitStates.js';
import { projectMomentumStoreSchema } from '../../src/core/ProjectMomentumRecords.js';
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
