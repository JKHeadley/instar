/**
 * Project Momentum S10 in the Chief of Staff (docs/specs/project-momentum-s10-continuation.md §4.2, §5, §7.2), C19.
 *
 * - foldProjectCheckState with the chain input (`cfg.momentum.chain`): the progress-chained continuation, `allowedBy`,
 *   the chain cap counting `admittedBy: chain`, `floorWakesInWindow` counting `admittedBy: floor`, attempts without
 *   `admittedBy` counted by S12's rule, background-live (and its void), and exact S12 equality with the chain input absent;
 * - the store validators for chain-link / background-live / background-live-void and the intent's `admittedBy`;
 * - the action protocol: the momentum-outstanding pre-check, `admittedBy` inside the signed canonical command, and an
 *   executor `refused: 'turn-running'` recorded as rejected (no attempt).
 * The store and folds are the real ones; the protocol's deps are fakes modelled on ChiefOfStaffActionProtocol.test.ts.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import {
  chiefOfStaffRecordStoreSchema, buildIntent, buildOutcome, buildCheckEvent, buildLinkedProgressEvent, buildChainLinkEvent, buildBackgroundLiveEvent,
  buildBindingPut, foldBindingState, foldProjectCheckState as foldRecordedProject, foldIntentState, foldChainLinks, foldBackgroundLive, chainLinkRecordKey, backgroundLiveRecordKey,
  deriveIntentKey, COS_LIFECYCLE_EVENTS, COS_ADMITTED_BY, LINKED_PROGRESS_WRITER,
  type UnionEntry, type CosAdmittedBy, type CheckStateConfig,
} from '../../src/core/ChiefOfStaffStore.js';
import { ChiefOfStaffActionProtocol, canonicalCommand, claimDeliveryId, type CosProtocolDeps, type CosActionCommand } from '../../src/core/ChiefOfStaffActionProtocol.js';

const hlc = (physical: number, logical = 0, node = 'm_a'): HlcTimestamp => ({ physical, logical, node });
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });
const CK = 'telegram:141014';
const T0 = Date.parse('2026-11-09T00:00:00Z');
const H = 3_600_000;
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
const BHLC = hlc(1);

function entry(build: (h: HlcTimestamp, o: string) => Record<string, unknown> | null, h: HlcTimestamp, origin = h.node): UnionEntry {
  const data = build(h, origin);
  if (!data) throw new Error('builder returned null');
  const validated = chiefOfStaffRecordStoreSchema.validate(data, ctx());
  if (!validated) throw new Error(`schema rejected: ${JSON.stringify(data)}`);
  return { data: { ...validated, recordKey: data.recordKey, hlc: data.hlc, op: data.op, origin: data.origin }, origin };
}

let clock = 10;
/** A started restart-inject attempt at T0 + ms, optionally recording which rule admitted it. */
function attempt(seq: number, ms: number, admittedBy?: CosAdmittedBy): { key: string; recs: UnionEntry[] } {
  const key = deriveIntentKey(CK, 1, seq)!;
  const recs = [
    entry(buildIntent({ conversationKey: CK, action: 'restart-inject', leaseEpoch: 1, sequence: seq, claimedAt: iso(T0 + ms), machine: 'm_a', holderSignature: 's', ...(admittedBy ? { admittedBy } : {}) }), hlc(++clock)),
    entry(buildOutcome({ intentKey: key, transition: 'executing', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + ms + 1), bindingHlc: BHLC }), hlc(++clock)),
    entry(buildOutcome({ intentKey: key, transition: 'started', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + ms + 2), injectId: `i${seq}` }), hlc(++clock)),
  ];
  return { key, recs };
}
const changeKey = (n: number) => n.toString(16).padStart(64, '0');
const chainLink = (attemptKey: string, turnEndMs: number, n = 1, bindingHlc = BHLC) =>
  entry(buildChainLinkEvent(CK, bindingHlc, { attemptKey, changeKey: changeKey(n), turnOpenedAt: iso(T0 + turnEndMs - 5 * MIN), turnEndAt: iso(T0 + turnEndMs) }, iso(T0 + turnEndMs + 1_000)), hlc(++clock));
const bgLive = (attemptKey: string, isVoid = false) => entry(buildBackgroundLiveEvent(CK, BHLC, attemptKey, isVoid, iso(T0 + H)), hlc(++clock));
const linked = (attemptKey: string | null, observedMs: number, n: number) => entry(buildLinkedProgressEvent(CK, BHLC, { changeKey: changeKey(n), firstObservedAt: iso(T0 + observedMs), attemptKey }, iso(T0 + observedMs)), hlc(++clock));
const check = (ms: number, progress: boolean) => entry(buildCheckEvent({ conversationKey: CK, verdict: progress ? 'moving' : 'stalled', evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: progress, machine: 'm_a', at: iso(T0 + ms) }), hlc(++clock));

const S12: CheckStateConfig = { checkCadenceHours: 24, maxRestartsWithoutProgress: 10, breakerRestartsPerWeek: 20, momentum: { floorHours: 1, floorWakesPerWeek: 10 } };
const foldProjectCheckState = (...args: Parameters<typeof foldRecordedProject>) =>
  foldRecordedProject(args[0], args[1], args[2], args[3], args[4] ?? {
    bindingHlc: BHLC,
  } as NonNullable<Parameters<typeof foldRecordedProject>[4]>);
const chainCfg = (perDay = 24): CheckStateConfig => ({ ...S12, momentum: { floorHours: 1, floorWakesPerWeek: 10, chain: { chainedWakesPerDay: perDay } } });

describe('C19: foldProjectCheckState with the progress-chained continuation (§7.2)', () => {
  it('C19: a paired chain-link: nextActionAllowedAt is the receipt\'s turnEndAt and allowedBy is chain', () => {
    const a1 = attempt(1, H);
    const recs = [...a1.recs, chainLink(a1.key, H + 5 * MIN)];
    const st = foldProjectCheckState(recs, CK, chainCfg(), new Date(T0 + 2 * H));
    expect(st.nextActionAllowedAt).toBe(iso(T0 + H + 5 * MIN));
    expect(st.allowedBy).toBe('chain');
    expect(st.chainedInDay).toBe(0);
    // No earlier attempt: allowedBy none.
    expect(foldProjectCheckState([], CK, chainCfg(), new Date(T0)).allowedBy).toBe('none');
    // Without the link, the ordinary backoff stands.
    expect(foldProjectCheckState(a1.recs, CK, chainCfg(), new Date(T0 + 2 * H))).toMatchObject({ nextActionAllowedAt: iso(T0 + H + 24 * H), allowedBy: 'backoff' });
  });

  it('C19: the daily cap counts admittedBy: chain only, in the rolling 24 hours ending now', () => {
    const a1 = attempt(1, H, 'chain'); const a2 = attempt(2, 2 * H, 'chain'); const a3 = attempt(3, 3 * H, 'floor');
    const recs = [...a1.recs, ...a2.recs, ...a3.recs, chainLink(a3.key, 3 * H + 5 * MIN)];
    const capped = foldProjectCheckState(recs, CK, chainCfg(2), new Date(T0 + 4 * H));
    expect(capped.chainedInDay).toBe(2);
    expect(capped.allowedBy).toBe('backoff');
    expect(capped.nextActionAllowedAt).not.toBe(iso(T0 + 3 * H + 5 * MIN));
    // The floor-admitted attempt does not count toward the chain cap.
    const b1 = attempt(1, H, 'floor'); const b2 = attempt(2, 2 * H, 'chain'); const b3 = attempt(3, 3 * H, 'floor');
    const open = foldProjectCheckState([...b1.recs, ...b2.recs, ...b3.recs, chainLink(b3.key, 3 * H + 5 * MIN)], CK, chainCfg(2), new Date(T0 + 4 * H));
    expect(open).toMatchObject({ chainedInDay: 1, allowedBy: 'chain', nextActionAllowedAt: iso(T0 + 3 * H + 5 * MIN) });
    // A chained attempt older than 24 hours falls out of the cap.
    const late = foldProjectCheckState(recs, CK, chainCfg(2), new Date(T0 + 25 * H + MIN));
    expect(late.chainedInDay).toBe(1);
    expect(late.allowedBy).toBe('chain');
    // 0 turns the chain off.
    expect(foldProjectCheckState([...b1.recs, ...b2.recs, ...b3.recs, chainLink(b3.key, 3 * H + 5 * MIN)], CK, chainCfg(0), new Date(T0 + 4 * H)).allowedBy).toBe('backoff');
  });

  it('C19: floorWakesInWindow counts admittedBy: floor (and only that) once the chain input is on', () => {
    const a = [attempt(1, H, 'none'), attempt(2, 2 * H, 'floor'), attempt(3, 3 * H, 'chain'), attempt(4, 4 * H, 'backoff'), attempt(5, 5 * H, 'floor')];
    const st = foldProjectCheckState(a.flatMap((x) => x.recs), CK, chainCfg(), new Date(T0 + 6 * H));
    expect(st.floorWakesInWindow).toBe(2);
  });

  it('C19: an attempt without admittedBy (an older build) is counted by S12\'s rule', () => {
    const a1 = attempt(1, H); const a2 = attempt(2, 3 * H);
    const recs = [...a1.recs, ...a2.recs, linked(a1.key, 2 * H, 7)]; // a1 was progress-followed, a2 came inside the cadence
    expect(foldProjectCheckState(recs, CK, chainCfg(), new Date(T0 + 4 * H)).floorWakesInWindow).toBe(1);
    expect(foldProjectCheckState(recs, CK, S12, new Date(T0 + 4 * H)).floorWakesInWindow).toBe(1); // the same as S12
    const b2 = attempt(2, 3 * H, 'backoff');
    expect(foldProjectCheckState([...a1.recs, ...b2.recs, linked(a1.key, 2 * H, 7)], CK, chainCfg(), new Date(T0 + 4 * H)).floorWakesInWindow).toBe(0);
    // With the floor applied, allowedBy names it.
    const floored = foldProjectCheckState([...a1.recs, linked(a1.key, 2 * H, 8)], CK, chainCfg(), new Date(T0 + 3 * H));
    expect(floored).toMatchObject({ floorApplied: true, allowedBy: 'floor', nextActionAllowedAt: iso(T0 + 2 * H) });
  });

  it('C19: an unpaired chain-link changes nothing', () => {
    const a1 = attempt(1, H); const a2 = attempt(2, 2 * H);
    const base = [...a1.recs, ...a2.recs];
    const want = foldProjectCheckState(base, CK, chainCfg(), new Date(T0 + 3 * H));
    expect(foldProjectCheckState([...base, chainLink(a1.key, H + 5 * MIN)], CK, chainCfg(), new Date(T0 + 3 * H))).toEqual(want); // links an earlier attempt
    expect(foldProjectCheckState([...base, chainLink('telegram:141014:9:9', H + 5 * MIN)], CK, chainCfg(), new Date(T0 + 3 * H))).toEqual(want); // no such attempt
    // A link bound to another binding version is ignored when the binding state is given.
    const binding = entry(buildBindingPut({ conversationKey: CK, goal: 'Ship', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: iso(T0) } as never), hlc(2));
    const bs = foldBindingState([binding]).get(CK)!;
    const stale = foldProjectCheckState([binding, ...base, chainLink(a2.key, 2 * H + 5 * MIN, 1, hlc(999))], CK, chainCfg(), new Date(T0 + 3 * H), bs);
    expect(stale.allowedBy).toBe('backoff');
    const afterRebind = foldProjectCheckState([binding, ...base, chainLink(a2.key, 2 * H + 5 * MIN, 1, bs.bindingHlc!)],
      CK, chainCfg(), new Date(T0 + 3 * H), bs);
    expect(afterRebind.allowedBy).toBe('backoff');
    expect(foldChainLinks([...base, chainLink(a2.key, 2 * H + 5 * MIN, 1, hlc(999))], CK, bs.bindingHlc).size).toBe(0);
  });

  it('C19: foldChainLinks keeps the earliest turnEndAt per attempt', () => {
    const a1 = attempt(1, H);
    const links = foldChainLinks([chainLink(a1.key, H + 9 * MIN, 1), chainLink(a1.key, H + 4 * MIN, 2)], CK, null);
    expect(links.get(a1.key)).toMatchObject({ turnEndAt: iso(T0 + H + 4 * MIN), changeKey: changeKey(2) });
  });

  it('keeps the delivered wake at 15:42:56 on the clock after a refusal and a change of episode', () => {
    const delivered = 15 * H + 42 * MIN + 56_000;
    const first = attempt(1, delivered - 2);
    const refused = attempt(2, 15 * H + 47 * MIN + 29_000 - 2);
    refused.recs[2].data.injectId = 'sample:' + refused.key + ':turn-running';
    const background = entry(buildBackgroundLiveEvent(CK, BHLC, first.key, false, iso(T0 + delivered + MIN)), hlc(++clock));
    const events = [check(delivered - 28_000, false), ...first.recs, background, ...refused.recs];
    const now = T0 + 15 * H + 49 * MIN + 28_000;
    const cfg = { ...chainCfg(), momentumObservation: { state: 'stalled' as const, at: now, reason: 'No change' } };
    const due = iso(T0 + delivered + 30 * MIN);
    const st = foldProjectCheckState(events, CK, cfg, new Date(now));
    expect(st).toMatchObject({ restartsWithoutProgress: 0, breakerTripped: false, nextActionAllowedAt: due, nextCheckAt: due });
    expect(foldProjectCheckState(events, CK, { ...cfg, momentumObservation: { ...cfg.momentumObservation,
      quietUntil: now - 29_000 + 30 * MIN } }, new Date(now)).nextActionAllowedAt).toBe(iso(now - 29_000 + 30 * MIN));
    const progress = [...events, check(delivered + 8 * MIN, true), check(delivered + 9 * MIN, false)];
    expect(foldProjectCheckState(progress, CK, cfg, new Date(now + 10 * MIN)).nextActionAllowedAt).toBeNull();
    const credited = [...events.slice(0, 5), linked(first.key, delivered + MIN, 1), chainLink(first.key, delivered + 5 * MIN)];
    expect(foldProjectCheckState(credited, CK, cfg, new Date(now)).allowedBy).toBe('chain');
  });

  it('C19: background-live excludes its attempt from restartsWithoutProgress and the breaker; background-live-void undoes it', () => {
    const a = [attempt(1, H), attempt(2, 2 * H), attempt(3, 3 * H)];
    const cfg: CheckStateConfig = { ...chainCfg(), maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 2 };
    const recs = a.flatMap((x) => x.recs);
    const now = new Date(T0 + 4 * H);
    expect(foldProjectCheckState(recs, CK, cfg, now)).toMatchObject({ restartsWithoutProgress: 3, parked: true, breakerTripped: true });
    const excluded = foldProjectCheckState([...recs, bgLive(a[2].key)], CK, cfg, now);
    expect(excluded).toMatchObject({ restartsWithoutProgress: 2, breakerTripped: false, parked: false });
    expect(foldProjectCheckState([...recs, bgLive(a[2].key), bgLive(a[2].key, true)], CK, cfg, now)).toMatchObject({ restartsWithoutProgress: 3, parked: true });
    expect([...foldBackgroundLive([bgLive(a[0].key), bgLive(a[1].key), bgLive(a[1].key, true)], CK)]).toEqual([a[0].key]);
    // Without the chain input, background-live is ignored.
    const s12cfg: CheckStateConfig = { ...S12, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 2 };
    expect(foldProjectCheckState([...recs, bgLive(a[2].key)], CK, s12cfg, now).restartsWithoutProgress).toBe(3);
  });

  it('C19: with momentum.chain absent the result equals S12\'s, with no allowedBy field', () => {
    const a1 = attempt(1, H, 'chain'); const a2 = attempt(2, 3 * H, 'floor');
    const shared = [linked(null, 2 * H, 3), check(30 * MIN, false)]; // the same records (same HLCs) on both sides
    const plain = [...attempt(1, H).recs, ...attempt(2, 3 * H).recs, ...shared];
    const withS10 = [...a1.recs, ...a2.recs, ...shared, chainLink(a2.key, 3 * H + 5 * MIN), bgLive(a1.key)];
    for (const cfg of [S12, { ...S12, momentum: null }, { ...S12, momentum: { floorHours: 1, floorWakesPerWeek: 10, chain: null } }] as CheckStateConfig[]) {
      const now = new Date(T0 + 4 * H);
      const want = foldProjectCheckState(plain, CK, cfg, now);
      const got = foldProjectCheckState(withS10, CK, cfg, now);
      expect(got).toEqual(want);
      expect(got).not.toHaveProperty('allowedBy');
      expect(got).not.toHaveProperty('chainedInDay');
    }
  });
});

describe('C19: the store validators for the S10 lifecycle events and the intent', () => {
  const v = (data: Record<string, unknown> | null) => (data ? chiefOfStaffRecordStoreSchema.validate(data, ctx()) : null);
  const k = deriveIntentKey(CK, 1, 1)!;
  const link = { attemptKey: k, changeKey: changeKey(1), turnOpenedAt: null, turnEndAt: iso(T0 + H) };

  it('C19: the three events are known lifecycle events, and the admitted-by values are exactly four', () => {
    for (const e of ['chain-link', 'background-live', 'background-live-void']) expect(COS_LIFECYCLE_EVENTS).toContain(e);
    expect(COS_ADMITTED_BY).toEqual(['none', 'chain', 'floor', 'backoff']);
    expect(LINKED_PROGRESS_WRITER).toBe('project-momentum');
  });

  it('C19: chain-link and background-live are accepted only with by project-momentum, bound to an attempt', () => {
    const cl = buildChainLinkEvent(CK, BHLC, link, iso(T0 + H))(hlc(5), 'm_a')!;
    expect(v(cl)).toMatchObject({ event: 'chain-link', by: 'project-momentum', attemptKey: k, changeKey: changeKey(1), turnEndAt: iso(T0 + H), turnOpenedAt: null });
    expect(cl.recordKey).toBe(chainLinkRecordKey(CK, k));
    expect(v({ ...cl, by: 'chief-of-staff' })).toBeNull();
    expect(v({ ...cl, by: 'owner-tap' })).toBeNull();
    expect(v({ ...cl, attemptKey: undefined })).toBeNull();
    expect(v({ ...cl, changeKey: 'not-a-hash' })).toBeNull();
    expect(v({ ...cl, turnEndAt: 'soon' })).toBeNull();
    expect(v({ ...cl, turnOpenedAt: 'yesterday' })).toBeNull();
    expect(v({ ...cl, extra: 'dropped' })).not.toHaveProperty('extra');
    for (const isVoid of [false, true]) {
      const bl = buildBackgroundLiveEvent(CK, BHLC, k, isVoid, iso(T0 + H))(hlc(6), 'm_a')!;
      expect(v(bl)).toMatchObject({ event: isVoid ? 'background-live-void' : 'background-live', by: 'project-momentum', attemptKey: k });
      expect(bl.recordKey).toBe(backgroundLiveRecordKey(CK, k, isVoid));
      expect(v({ ...bl, by: 'chief-of-staff' })).toBeNull();
      expect(v({ ...bl, attemptKey: 7 })).toBeNull();
    }
    expect(backgroundLiveRecordKey(CK, k, true)).not.toBe(backgroundLiveRecordKey(CK, k, false));
    // The builders refuse bad input outright.
    expect(buildChainLinkEvent(CK, BHLC, { ...link, changeKey: 'x' }, iso(T0))(hlc(7), 'm_a')).toBeNull();
    expect(buildChainLinkEvent('bogus', BHLC, link, iso(T0))(hlc(7), 'm_a')).toBeNull();
    expect(buildBackgroundLiveEvent(CK, BHLC, k, false, 'not-iso')(hlc(7), 'm_a')).toBeNull();
  });

  it('C19: the intent validator accepts admittedBy only as one of the four values; absent, no field', () => {
    const intent = (admittedBy?: unknown) => buildIntent({ conversationKey: CK, action: 'restart-inject', leaseEpoch: 1, sequence: 1, claimedAt: iso(T0), machine: 'm_a', holderSignature: 's', ...(admittedBy !== undefined ? { admittedBy: admittedBy as CosAdmittedBy } : {}) })(hlc(8), 'm_a');
    for (const a of COS_ADMITTED_BY) expect(v(intent(a))).toMatchObject({ admittedBy: a });
    expect(v(intent('bogus'))).toBeNull();
    expect(v(intent(3))).toBeNull();
    expect(v(intent())).not.toHaveProperty('admittedBy');
  });
});

// ── the action protocol (§4.2) ──

class FakeJournal {
  entries: UnionEntry[] = []; seq = 0; clock = 1000;
  seam(origin: string) {
    return {
      emit: (recordKey: string, build: (h: HlcTimestamp, o: string) => Record<string, unknown> | null) => {
        const h: HlcTimestamp = { physical: ++this.clock, logical: 0, node: origin };
        const data = build(h, origin); if (!data) return { outcome: 'dropped' };
        const validated = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!validated) return { outcome: 'dropped:schema' };
        this.entries.push({ data: { ...validated, recordKey, hlc: h, op: 'put', origin }, origin });
        return { outcome: 'emitted', seq: ++this.seq };
      },
      awaitDurable: async () => {},
      flush: () => {},
      loadUnion: () => this.entries.slice(),
    };
  }
}

interface PWorld {
  journal: FakeJournal; now: number; held: { deliveryId: string; aliases: string[] } | null | 'throw'; gateOpen: boolean | 'throw';
  allowedBy?: CosAdmittedBy; refused?: 'turn-running' | 'momentum-outstanding'; injected: string[];
}
const pworld = (over: Partial<PWorld> = {}): PWorld => ({ journal: new FakeJournal(), now: Date.parse('2026-11-09T12:00:00Z'), held: null, gateOpen: false, injected: [], ...over });

function protocol(w: PWorld, opts: { momentumHeld?: boolean; s10Gate?: boolean } = { momentumHeld: true, s10Gate: true }): ChiefOfStaffActionProtocol {
  const deps: CosProtocolDeps = {
    enabled: () => true, now: () => w.now, machineId: 'm_a', journal: w.journal.seam('m_a'),
    lease: { currentHolder: () => 'm_a', freshRenewalWithin: () => true, ttlMs: 30_000, currentEpoch: () => 7, holdsLease: () => true },
    ownerOf: () => 'm_a', sign: (c) => `sig(m_a:${c})`, verify: (c, sig, m) => sig === `sig(${m}:${c})`,
    runRegistry: { stateFor: () => 'none', findByIdempotencyKey: () => null, stopRun: () => {} },
    reconcilerCondition: () => 'healthy', resumeQueueHolds: () => false, moveInProgress: () => false, operatorStoppedSince: () => false, operatorLeaseLive: () => true,
    actionGate: () => ({ nextActionAllowedAt: null, newestCheckAgeMs: 1000, ...(w.allowedBy ? { allowedBy: w.allowedBy } : {}) }),
    laggingFoldMs: 30 * MIN, withConversationLock: async (_ck, fn) => fn(),
    executors: {
      startRun: async () => ({ runId: 'run-1' }),
      inject: async ({ idempotencyKey }) => { if (w.refused) return { injectId: '', refused: w.refused }; w.injected.push(idempotencyKey); return { injectId: `inj-${idempotencyKey}` }; },
      liveSession: () => true,
    },
    route: async () => { throw new Error('single machine'); },
    maxRunHours: 4,
    ...(opts.momentumHeld ? { momentumHeld: () => { if (w.held === 'throw') throw new Error('read model'); return w.held; } } : {}),
    ...(opts.s10Gate ? { s10GateOpen: () => { if (w.gateOpen === 'throw') throw new Error('pool'); return w.gateOpen; } } : {}),
  };
  return new ChiefOfStaffActionProtocol(deps);
}
const intents = (w: PWorld) => w.journal.entries.filter((e) => e.data.recordType === 'intent').map((e) => e.data);
const WA = 'a1b2c3d4e5f60718';
const WB = 'f0e1d2c3b4a59687';

describe('C19: the action protocol with S10 (§4.2, §7.2)', () => {
  it('C19: claimDeliveryId is the typed momentumWakeId, otherwise the intent key (never parsed from the text)', () => {
    expect(claimDeliveryId({ momentumWakeId: WA }, 'k')).toBe(WA);
    expect(claimDeliveryId({ text: `[Project Momentum] continue [momentum-wake ${WA}]` } as never, `${CK}:7:1`)).toBe(`${CK}:7:1`);
    expect(claimDeliveryId({ momentumWakeId: 'not hex!' }, 'k')).toBe('k');
    expect(claimDeliveryId(undefined, 'k')).toBe('k');
  });

  it('C19: a claim is refused momentum-outstanding when a different delivery is held, before any intent is written', async () => {
    const w = pworld({ held: { deliveryId: WB, aliases: [] } });
    const r = await protocol(w).claim({ conversationKey: CK, action: 'restart-inject', payload: { text: `continue [momentum-wake ${WA}]` } });
    expect(r).toEqual({ outcome: 'rejected', reason: 'momentum-outstanding' });
    expect(w.journal.entries).toEqual([]);
    expect(w.injected).toEqual([]);
    const redirect = await protocol(w).claim({ conversationKey: CK, action: 'redirect', payload: { text: 'back to the goal' } });
    expect(redirect).toEqual({ outcome: 'rejected', reason: 'momentum-outstanding' });
  });

  it('C19: the same W passes its own reservation (a declined W retried as the same attempt); an alias passes too', async () => {
    const w = pworld({ held: { deliveryId: WA, aliases: [] } });
    expect(await protocol(w).claim({ conversationKey: CK, action: 'restart-inject', payload: { text: `continue [momentum-wake ${WA}]`, momentumWakeId: WA } })).toMatchObject({ outcome: 'started' });
    expect(w.injected).toHaveLength(1);
    const w2 = pworld({ held: { deliveryId: WB, aliases: [WA] } });
    expect(await protocol(w2).claim({ conversationKey: CK, action: 'restart-inject', payload: { text: `continue [momentum-wake ${WA}]`, momentumWakeId: WA } })).toMatchObject({ outcome: 'started' });
  });

  it('C19: nothing held, an unreadable read model, a restart-run, or no momentumHeld dep: the claim proceeds', async () => {
    for (const w of [pworld({ held: null }), pworld({ held: 'throw' })]) {
      expect(await protocol(w).claim({ conversationKey: CK, action: 'redirect', payload: { text: 'go' } })).toMatchObject({ outcome: 'started' });
    }
    const run = pworld({ held: { deliveryId: WB, aliases: [] } });
    expect(await protocol(run).claim({ conversationKey: CK, action: 'restart-run', payload: { durationHours: 1 } })).toMatchObject({ outcome: 'started' });
    const noDep = pworld({ held: { deliveryId: WB, aliases: [] } });
    expect(await protocol(noDep, {}).claim({ conversationKey: CK, action: 'redirect', payload: { text: 'go' } })).toMatchObject({ outcome: 'started' });
  });

  it('C19: canonicalCommand carries admittedBy only when present; absent, the canonical form is unchanged', () => {
    const c = { conversationKey: CK, leaseEpoch: 7, sequence: 1, action: 'redirect', claimedAt: iso(T0), payload: { text: 'x' } };
    expect(canonicalCommand(c)).toBe(`cos:${CK}:7:1:redirect:${iso(T0)}:{"text":"x","durationHours":null}`);
    expect(canonicalCommand({ ...c, admittedBy: 'chain' })).toBe(`${canonicalCommand(c)}:admittedBy=chain`);
    expect(canonicalCommand({ ...c, admittedBy: undefined })).toBe(canonicalCommand(c));
  });

  it('C19: with the S10 gate open, the claim persists the fold\'s allowedBy as admittedBy, inside the signed command', async () => {
    const w = pworld({ gateOpen: true, allowedBy: 'chain' });
    expect(await protocol(w).claim({ conversationKey: CK, action: 'restart-inject', payload: { text: `go [momentum-wake ${WA}]` } })).toMatchObject({ outcome: 'started' });
    const [i] = intents(w);
    expect(i.admittedBy).toBe('chain');
    expect(String(i.holderSignature)).toMatch(/:admittedBy=chain\)$/);
    // Gate open with no allowedBy from the fold: none.
    const w2 = pworld({ gateOpen: true });
    await protocol(w2).claim({ conversationKey: CK, action: 'redirect', payload: { text: 'go' } });
    expect(intents(w2)[0].admittedBy).toBe('none');
    // Gate closed, or unreadable: no admittedBy anywhere (counted by S12's rule).
    for (const gateOpen of [false, 'throw'] as const) {
      const w3 = pworld({ gateOpen, allowedBy: 'chain' });
      await protocol(w3).claim({ conversationKey: CK, action: 'redirect', payload: { text: 'go' } });
      expect(intents(w3)[0]).not.toHaveProperty('admittedBy');
      expect(String(intents(w3)[0].holderSignature)).not.toContain('admittedBy');
    }
  });

  it('C19: an admittedBy altered after signing fails the owning machine\'s signature check', async () => {
    const w = pworld();
    const cmd: Omit<CosActionCommand, 'holderSignature'> = { type: 'cos-action', conversationKey: CK, action: 'redirect', leaseEpoch: 7, sequence: 42, holderMachineId: 'm_a', claimedAt: new Date(w.now).toISOString(), payload: { text: 'x' }, admittedBy: 'floor' };
    const sealed: CosActionCommand = { ...cmd, holderSignature: `sig(m_a:${canonicalCommand(cmd)})` };
    expect(await protocol(w).execute({ ...sealed, admittedBy: 'chain' })).toMatchObject({ outcome: 'rejected', reason: 'holder-signature-invalid' });
    expect(await protocol(w).execute(sealed)).toMatchObject({ outcome: 'started' });
    expect(intents(w)[0].admittedBy).toBe('floor'); // the materialised intent keeps the signed value
  });

  it('C19: an executor refused: turn-running is recorded rejected with reason turn-running, and is no attempt', async () => {
    const w = pworld({ refused: 'turn-running' });
    const r = await protocol(w).claim({ conversationKey: CK, action: 'restart-inject', payload: { text: `go [momentum-wake ${WA}]` } });
    expect(r).toEqual({ outcome: 'rejected', reason: 'turn-running' });
    const st = [...foldIntentState(w.journal.entries).values()][0];
    expect(st.state).toBe('rejected');
    const rejected = w.journal.entries.find((e) => e.data.recordType === 'outcome' && e.data.transition === 'rejected')!;
    expect(rejected.data.reason).toBe('turn-running');
    expect(w.journal.entries.some((e) => e.data.recordType === 'outcome' && e.data.transition === 'started')).toBe(false);
    const fold = foldProjectCheckState(w.journal.entries, CK, chainCfg(), new Date(w.now + MIN));
    expect(fold).toMatchObject({ restartsWithoutProgress: 0, nextActionAllowedAt: null, allowedBy: 'none' });
  });
});
