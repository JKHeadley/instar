/**
 * The Chief of Staff loop's Project Momentum S12a seams (docs/specs/project-momentum-s12-states.md §1, §6, §7):
 * the wait facet applied before the judge call, the progress evidence ids on a check-event, Momentum's linked-change
 * entries, the repeat-wake floor through the one CheckStateConfig helper, and its clamped config keys.
 * Every seam is faked; the store and folds are the real ones.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, buildRenewal, buildIntent, buildOutcome, deriveIntentKey, foldBindingState, foldLinkedProgress, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import {
  ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, clampMomentumPacing, checkStateConfigFor, progressEvidenceIds, MOMENTUM_PACING_DEFAULTS,
  type ChiefOfStaffLoopDeps, type EvidenceBundle, type JudgeOutput, type MomentumFacetInput,
} from '../../src/core/ChiefOfStaffLoop.js';
import { readListMomentum } from '../../src/server/projectListMomentum.js';
import { chiefOfStaffNeedRows } from '../../dashboard/console/needs-model.js';
const inspections = (w: World) => w.j.entries.filter(e => e.data.recordType === 'project-inspection').map(e => e.data);
const CK = 'telegram:141014';
const T0 = Date.parse('2026-11-10T08:05:00Z');
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });

class FakeJournal {
  entries: UnionEntry[] = []; clock = 1; seq = 0;
  emit(origin: string) {
    return (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
      const hlc: HlcTimestamp = { physical: ++this.clock, logical: 0, node: origin };
      const data = build(hlc, origin); if (!data) return { outcome: 'dropped' };
      const v = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!v) return { outcome: 'dropped:schema' };
      this.entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin }, origin }); return { outcome: 'emitted', seq: ++this.seq };
    };
  }
}

interface World { j: FakeJournal; now: number; bundle: Partial<EvidenceBundle>; judge: JudgeOutput | null; judgeCalls: number; claims: string[] }
const world = (over: Partial<World> = {}): World => ({ j: new FakeJournal(), now: T0, bundle: {}, judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' }, judgeCalls: 0, claims: [], ...over });
function bundle(w: World): EvidenceBundle {
  return { conversationKey: CK, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: { pr: 'fail' }, liveSession: true, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: 0, ...w.bundle };
}
function loop(w: World, extra: Partial<ChiefOfStaffLoopDeps> = {}): ChiefOfStaffLoop {
  const config = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS });
  return new ChiefOfStaffLoop({
    now: () => w.now, machineId: 'm_a', enabled: () => true, holdsLease: () => true, config: () => config,
    journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), loadUnionComplete: () => w.j.entries.slice(), loadMomentumEvidence: () => w.j.entries.slice() },
    momentumOwnedLocally: () => true,
    verifyRenewal: (r) => String(r.machineSignature).startsWith('sig:'),
    gather: async () => bundle(w),
    judge: async () => { w.judgeCalls++; return w.judge; },
    protocol: {
      claim: async ({ action }: { action: string }) => { w.claims.push(action); return { outcome: 'started', runId: 'r' }; },
      standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => true,
    } as unknown as ChiefOfStaffLoopDeps['protocol'],
    mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 3,
    ...extra,
  });
}
function bind(w: World, on = 'm_a') {
  w.j.emit(on)(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Ship the thing', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: iso(T0 - H) } as never));
  w.j.emit('m_a')(`renewal:${T0}`, buildRenewal({ renewedAt: iso(T0 - H), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: 'sig:good' }));
}
function attempt(w: World, seq: number, at: number, on?: string): string {
  const k = deriveIntentKey(CK, 1, seq)!;
  w.j.emit(on ?? 'm_a')(k, buildIntent({ conversationKey: CK, action: 'restart-inject', leaseEpoch: 1, sequence: seq, claimedAt: iso(at), machine: 'm_a', holderSignature: 's' }));
  const bindingHlc = foldBindingState(w.j.entries).get(CK)?.bindingHlc;
  w.j.emit(on ?? 'm_b')(`${k}:outcome:executing`, buildOutcome({ intentKey: k, transition: 'executing', ...(bindingHlc ? { bindingHlc } : {}), writer: 'ownership-machine', machine: 'm_b', at: iso(at) }));
  w.j.emit(on ?? 'm_b')(`${k}:outcome:started`, buildOutcome({ intentKey: k, transition: 'started', writer: 'ownership-machine', machine: 'm_b', at: iso(at), runId: `r${seq}` }));
  return k;
}
/** The project's owner is m_a; what m_b wrote is known here only through the joined view. */
const twoMachines = (w: World, joined: () => UnionEntry[] | null = () => w.j.entries.slice()): Partial<ChiefOfStaffLoopDeps> => ({
  momentumPacing: () => ({}),
  journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), loadUnionComplete: joined, loadMomentumEvidence: () => w.j.entries.filter((e) => e.origin === 'm_a') },
});
const checkEvents = (w: World) => w.j.entries.filter((e) => e.data.recordType === 'check-event').map((e) => e.data);

describe('S12 pacing config keys (§7, F1)', () => {
  it('defaults: floor 1 h, 10 floor wakes and 14 fix wakes a week', () => {
    // S10 adds the chain's daily cap (projectMomentum.chainedWakesPerDay, default 24) beside the S12 keys.
    expect(clampMomentumPacing({}, 1)).toEqual({ repeatWakeFloorHours: 1, floorWakesPerWeek: 10, fixWakesPerWeek: 14, chainedWakesPerDay: 24 });
    expect(clampMomentumPacing(null, 1)).toEqual({ ...MOMENTUM_PACING_DEFAULTS, chainedWakesPerDay: 24 });
  });
  it('clamps the floor to [minCadenceHours, 24 h]', () => {
    expect(clampMomentumPacing({ repeatWakeFloorHours: 0.5 }, 1).repeatWakeFloorHours).toBe(1);
    expect(clampMomentumPacing({ repeatWakeFloorHours: 1 }, 2).repeatWakeFloorHours).toBe(2); // never below the minimum cadence
    expect(clampMomentumPacing({ repeatWakeFloorHours: 24 }, 1).repeatWakeFloorHours).toBe(24);
    expect(clampMomentumPacing({ repeatWakeFloorHours: 25 }, 1).repeatWakeFloorHours).toBe(24);
    expect(clampMomentumPacing({ repeatWakeFloorHours: 'two' }, 1).repeatWakeFloorHours).toBe(1);
  });
  it('clamps the weekly caps to [0, 28], and 0 is a real cap', () => {
    expect(clampMomentumPacing({ floorWakesPerWeek: 0, fixWakesPerWeek: 0 }, 1)).toMatchObject({ floorWakesPerWeek: 0, fixWakesPerWeek: 0 });
    expect(clampMomentumPacing({ floorWakesPerWeek: -1, fixWakesPerWeek: 29 }, 1)).toMatchObject({ floorWakesPerWeek: 0, fixWakesPerWeek: 28 });
    expect(clampMomentumPacing({ floorWakesPerWeek: 28 }, 1).floorWakesPerWeek).toBe(28);
  });
});

describe('checkStateConfigFor: the one CheckStateConfig builder (§7)', () => {
  const cfg = clampLoopConfig({});
  it('no Momentum input: no floor, exactly the Chief of Staff\'s own pacing, with the per-project jitter', () => {
    const c = checkStateConfigFor(cfg, { checkCadenceHours: 24 }, CK, null);
    expect(c).toMatchObject({ checkCadenceHours: 24, maxRestartsWithoutProgress: cfg.maxRestartsWithoutProgress, breakerRestartsPerWeek: cfg.breakerRestartsPerWeek, momentum: null });
    expect(typeof c.jitter).toBe('number');
    expect(checkStateConfigFor(cfg, { checkCadenceHours: 24 }, CK, null).jitter).toBe(c.jitter);
  });
  it('an enrolled project gets the clamped floor', () => {
    expect(checkStateConfigFor(cfg, { checkCadenceHours: 24 }, CK, { repeatWakeFloorHours: 30, floorWakesPerWeek: 40 }).momentum).toEqual({ floorHours: 24, floorWakesPerWeek: 28 });
    expect(checkStateConfigFor(cfg, { checkCadenceHours: 24 }, CK, {}).momentum).toEqual({ floorHours: 1, floorWakesPerWeek: 10 });
  });
  it('the cadence is floored at the minimum and falls back to the default', () => {
    expect(checkStateConfigFor(cfg, undefined, CK, null).checkCadenceHours).toBe(cfg.defaultCadenceHours);
    expect(checkStateConfigFor(clampLoopConfig({ minCadenceHours: 6 }), { checkCadenceHours: 2 }, CK, null).checkCadenceHours).toBe(6);
  });
});

describe('a round over all projects', () => {
  it('reads the progress journal as often for eight projects as for two when none of them is due', async () => {
    const readsOf = async (projects: number) => {
      const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'steady' } }); let reads = 0; let synced = 0;
      const journal = () => { reads++; return { complete: true, entries: [] }; };
      bind(w);
      for (let i = 1; i < projects; i++) {
        w.j.emit('m_a')(`binding:telegram:${900 + i}`, buildBindingPut({ conversationKey: `telegram:${900 + i}`, goal: `Sample ${i}`, checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'Done' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: iso(T0 - H) } as never));
      }
      expect([...foldBindingState(w.j.entries).values()].filter((b) => b.confirmed)).toHaveLength(projects);
      const l = loop(w, {
        momentumPacing: () => { readListMomentum(journal as never); return {}; },
        waitCards: { sync: () => { synced++; } } as unknown as ChiefOfStaffLoopDeps['waitCards'],
      });
      await l.tick(); // the first round checks them
      w.now += 60_000; reads = 0; synced = 0; const judged = w.judgeCalls;
      await l.tick();
      expect(w.judgeCalls).toBe(judged);
      expect(synced).toBeGreaterThan(0);
      return reads;
    };
    const two = await readsOf(2);
    expect(two).toBeGreaterThan(0);
    expect(await readsOf(8)).toBe(two);
  });
});

describe('progressEvidenceIds (§6)', () => {
  const item = (id: string, source: EvidenceBundle['items'][number]['source'], value: unknown, conversation = false) => ({ id, source, ageMs: 0, value, unknown: value === null, ...(conversation ? { conversation: true } : {}) });
  const b = (over: Partial<EvidenceBundle>): EvidenceBundle => ({ conversationKey: CK, items: [], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: {}, liveSession: null, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: null, ...over });
  it('names a linked repo\'s merged PRs and a done item that flipped to pass', () => {
    expect(progressEvidenceIds(b({ items: [item('prs:o/r', 'prs', 2), item('prs:o/s', 'prs', 0)], doneItems: { a: 'pass', c: 'pass' } }), null, 20, { a: 'fail', c: 'pass' })).toEqual(['prs:o/r', 'done:a']);
  });
  it('names the diff items only when the net diff grew past its threshold', () => {
    const at = (net: number) => progressEvidenceIds(b({ items: [item('diff:o/r:b', 'diff', net)], netDiffLines: net }), { netDiffHighWater: 10 } as never, 20, null);
    expect(at(29)).toEqual([]);
    expect(at(30)).toEqual(['diff:o/r:b']);
  });
  it('S4: merged PRs whose numbers the read listed are named pr:<N>, the id a Momentum node names its PR by', () => {
    expect(progressEvidenceIds(b({ items: [item('prs:JKHeadley/instar', 'prs', 2)], mergedPrNumbers: [4078, 4100] }), null, 20, null)).toEqual(['pr:4078', 'pr:4100']);
  });
  it('never a conversation item, and no done-item credit without a durable baseline', () => {
    expect(progressEvidenceIds(b({ items: [item('tail', 'owner-message', 3, true)], doneItems: { a: 'pass' } }), null, 20, null)).toEqual([]);
  });
});

describe('ChiefOfStaffLoop — the wait facet before the judge (§1)', () => {
  const facet = (f: MomentumFacetInput['facet']) => (): MomentumFacetInput => ({ facet: f, coveredNodes: ['n1'], uncoveredNodes: f ? [] : ['n2'] });
  it('every runnable node covered: the check records moving with the facet, costs no judge call and restarts nothing', async () => {
    const w = world(); bind(w);
    await loop(w, { momentumFacet: facet('all-held') }).tick();
    expect(w.judgeCalls).toBe(0); expect(w.claims).toEqual([]);
    expect(checkEvents(w)).toHaveLength(1);
    expect(checkEvents(w)[0]).toMatchObject({ verdict: 'moving', waitFacet: 'all-held', note: 'all steps waiting' });
  });
  it('an uncovered runnable node keeps the Chief of Staff\'s own assessment: the judge runs and may restart', async () => {
    const w = world(); bind(w);
    await loop(w, { momentumFacet: facet(null) }).tick();
    expect(w.judgeCalls).toBe(1); expect(w.claims).toEqual(['restart-inject']);
    expect(checkEvents(w)[0]).not.toHaveProperty('waitFacet');
  });
  it('S12b: the owner facet over a fully covered runnable set is applied before the judge too (no call, no restart)', async () => {
    const w = world(); bind(w);
    await loop(w, { momentumFacet: facet('owner') }).tick();
    expect(w.judgeCalls).toBe(0); expect(w.claims).toEqual([]);
    expect(checkEvents(w)[0]).toMatchObject({ verdict: 'moving', waitFacet: 'owner', note: 'waiting on you' });
  });
  it('a finished checklist still goes first: the done path, never the facet', async () => {
    const w = world({ bundle: { doneItems: { pr: 'pass' } } }); bind(w);
    await loop(w, { momentumFacet: facet('all-held') }).tick();
    expect(checkEvents(w)[0]).toMatchObject({ verdict: 'done-verified' });
    expect(checkEvents(w)[0]).not.toHaveProperty('waitFacet');
  });
  it('a throwing or absent facet read leaves the judge running as before', async () => {
    const w = world(); bind(w);
    await loop(w, { momentumFacet: () => { throw new Error('union'); } }).tick();
    expect(w.judgeCalls).toBe(1);
  });
  it('a progress check of an enrolled project records the ids it saw as progress', async () => {
    const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'pr merged' }, bundle: { mergedPrsSinceLastCheck: 1, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }, { id: 'prs:o/r', source: 'prs', ageMs: 0, value: 1, unknown: false }] } }); bind(w);
    await loop(w, { momentumPacing: () => ({}) }).tick();
    expect(checkEvents(w)[0]).toMatchObject({ progressSeen: true, progressEvidenceIds: ['prs:o/r'] });
    expect(checkEvents(w)[0]).not.toHaveProperty('progressEvidenceTruncated');
  });
  it('with Momentum off (or the project not enrolled) the check-event carries no progress ids: byte-identical to before', async () => {
    for (const extra of [{}, { momentumPacing: () => null }] as Array<Partial<ChiefOfStaffLoopDeps>>) {
      const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'pr merged' }, bundle: { mergedPrsSinceLastCheck: 1, mergedPrNumbers: [4078], items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }, { id: 'prs:o/r', source: 'prs', ageMs: 0, value: 1, unknown: false }] } }); bind(w);
      await loop(w, extra).tick();
      expect(checkEvents(w)[0]).toMatchObject({ progressSeen: true });
      expect(checkEvents(w)[0]).not.toHaveProperty('progressEvidenceIds');
      expect(checkEvents(w)[0]).not.toHaveProperty('progressEvidenceTruncated');
    }
  });
  it('B1: when the facet ends, the judge looks again even on unchanged evidence (the facet\'s moving is never carried forward)', async () => {
    const w = world(); bind(w);
    let f: MomentumFacetInput | null = { facet: 'all-held', coveredNodes: ['n1'], uncoveredNodes: [] };
    const l = loop(w, { momentumFacet: () => f });
    await l.tick();
    expect(w.judgeCalls).toBe(0);
    f = null; w.now += 27 * H; // the next check is due (past the cadence and its jitter); the evidence (and so its hash) is unchanged
    await l.tick();
    expect(w.judgeCalls).toBe(1);
    expect(checkEvents(w).map((e) => e.verdict)).toEqual(['moving', 'stalled']);
    expect(w.claims).toEqual(['restart-inject']);
  });
});

describe('ChiefOfStaffLoop.recordLinkedProgress (§7)', () => {
  const change = (n = 1, at = T0 - H, attemptKey: string | null = null) => ({ attemptKey, changeKey: n.toString(16).padStart(64, '0'), firstObservedAt: iso(at) });
  it('no confirmed binding: nothing to pace, nothing written', () => {
    const w = world();
    expect(loop(w).recordLinkedProgress(CK, change())).toEqual({ outcome: 'no-project' });
    expect(w.j.entries).toEqual([]);
  });
  it('the feature off: disabled, nothing written', () => {
    const w = world(); bind(w); const before = w.j.entries.length;
    expect(loop(w, { enabled: () => false }).recordLinkedProgress(CK, change())).toEqual({ outcome: 'disabled' });
    expect(w.j.entries).toHaveLength(before);
  });
  it('writes once per change key, bound to the binding, attributed to the attempt it was first observed after', () => {
    const w = world(); bind(w);
    const k1 = attempt(w, 1, T0 - 3 * H); attempt(w, 2, T0); // the second attempt is after the change
    const l = loop(w);
    expect(l.recordLinkedProgress(CK, change(1, T0 + H, k1))).toEqual({ outcome: 'emitted' });
    expect(l.recordLinkedProgress(CK, change(1, T0 + H, k1))).toEqual({ outcome: 'emitted' });
    const recs = w.j.entries.filter((e) => e.data.event === 'linked-progress');
    expect(recs).toHaveLength(1);
    expect(recs[0].data).toMatchObject({ by: 'project-momentum', attemptKey: k1, firstObservedAt: iso(T0 + H) });
    expect(foldLinkedProgress(w.j.entries, CK, null)).toHaveLength(1);
  });
  it('a replacement binding cannot inherit the prior started attempt', () => {
    const w = world(); bind(w);
    const attemptKey = attempt(w, 1, T0);
    const l = loop(w);
    const old = l.linkedProgressAttempt(CK)!;
    expect(old.attemptKey).toBe(attemptKey);
    bind(w);
    const rebound = l.linkedProgressAttempt(CK)!;
    expect(rebound.key).not.toBe(old.key);
    expect(rebound.attemptKey).toBeNull();
    expect(l.recordLinkedProgress(CK, change(1, T0, attemptKey), old.key)).toEqual({ outcome: 'scope-changed' });
  });
  it('a change before any attempt is attributed to none', () => {
    const w = world(); bind(w);
    loop(w).recordLinkedProgress(CK, change(2, T0 - 5 * H));
    expect(w.j.entries.find((e) => e.data.event === 'linked-progress')!.data.attemptKey).toBeNull();
  });
});

describe('ChiefOfStaffLoop: a project confirmed on another machine', () => {
  it('its binding comes from the joined view, its attempts and progress from the machine that owns it', () => {
    const w = world(); bind(w, 'm_b');
    const own = attempt(w, 1, T0 - 2 * H, 'm_a'); attempt(w, 2, T0 - H, 'm_b');
    const l = loop(w, twoMachines(w));
    const scope = l.linkedProgressAttempt(CK);
    expect(scope?.attemptKey).toBe(own);
    expect(l.recordLinkedProgress(CK, { changeKey: 'e'.repeat(64), firstObservedAt: iso(T0 - H), attemptKey: own }, scope!.key)).toEqual({ outcome: 'emitted' });
    expect(l.actionGate(CK).nextActionAllowedAt).toBe(iso(T0 - H)); // the floor, no longer the whole cadence
  });
  it('the daily check judges it', async () => {
    const w = world(); bind(w, 'm_b');
    await loop(w, twoMachines(w)).tick();
    expect(checkEvents(w).map((c) => c.verdict)).toEqual(['stalled']);
  });
  it('a check that could not be made keeps its reason; a project that another machine owns leaves no record here', async () => {
    const notes = async (extra: Partial<ChiefOfStaffLoopDeps>) => { const w = world(); bind(w); await loop(w, { ...twoMachines(w, () => null), ...extra }).tick(); return checkEvents(w).map((c) => c.note); };
    expect(await notes({})).toEqual(['Momentum evidence is unknown here']);
    expect(await notes({ momentumOwnedLocally: undefined })).toEqual(['Momentum evidence is unknown here']); // nobody is known to own it
    expect(await notes({ momentumPacing: () => 'unknown' })).toEqual(['Momentum enrollment could not be checked']);
    expect(await notes({ momentumOwnedLocally: () => false })).toEqual([]);
  });
  it('records an inspection without granting a wake, even with a live lease and a stalled verdict', async () => {
    const w = world(); bind(w);
    const sent: string[] = [];
    const l = loop(w, { momentumPacing: () => 'inspect-only' as import('../../src/core/ChiefOfStaffLoop.js').MomentumEnrollment, momentumOwnedLocally: () => null,
      localHour: () => 12, sendNote: async text => { sent.push(text); }, sendImmediate: async () => { sent.push('immediate'); } });
    await l.tick();
    expect(w.judgeCalls).toBe(1);
    expect(inspections(w)).toMatchObject([{ verdict: 'stalled', note: expect.stringContaining('another computer') }]);
    expect(l.projectsSummary()[0].lastVerdict).toBe('stalled');
    expect(l.actionGate(CK).newestCheckAgeMs).toBe(Infinity);
    expect(w.claims).toEqual([]);
    expect(sent).toEqual([]);
    await l.tick();
    expect(inspections(w)).toHaveLength(1);
    expect(checkEvents(w)).toEqual([]);
    w.now += 30 * H;
    await l.tick();
    expect(inspections(w)).toHaveLength(2);
    expect(inspections(w)[1].note).toBe('no new evidence');
    expect(l.projectsOverview()![0].lastNote).toContain('quiet');
    expect(w.judgeCalls).toBe(1);
    w.now += 30 * H;
    await loop(w, { momentumPacing: () => null }).tick();
    expect(w.judgeCalls).toBe(2);
    expect(checkEvents(w)).toHaveLength(1);
  });
  it('retries an unread inspection after thirty minutes and preserves the finding and progress baseline', async () => {
    const w = world(); bind(w);
    w.bundle.netDiffLines = 10000;
    let reads = 0;
    const l = loop(w, {
      momentumPacing: () => 'inspect-only' as import('../../src/core/ChiefOfStaffLoop.js').MomentumEnrollment,
      gather: async () => {
        if (++reads === 2) throw new Error('offline');
        return bundle(w);
      },
    });
    await l.tick();
    expect(inspections(w)).toMatchObject([{ progressSeen: false }]);
    const first = l.projectsOverview()![0];
    expect(first.lastNote).toContain('quiet');
    w.now += H;
    expect(await l.checkNow(CK, 'owner-tap', { now: true })).toMatchObject({ ok: false, reason: 'unreadable' });
    expect(l.projectsOverview()![0]).toMatchObject({ lastVerdict: first.lastVerdict, lastNote: first.lastNote, lastCheckUnreadable: true });
    expect(checkEvents(w)).toMatchObject([{ note: 'gather-failed' }]);
    w.now += 29 * 60_000;
    await l.tick();
    expect(reads).toBe(2);
    w.now += 60_000;
    await l.tick();
    expect(reads).toBe(3);
    expect(inspections(w)).toHaveLength(2);
    w.now += 30 * H;
    await loop(w, { momentumPacing: () => null }).tick();
    expect(checkEvents(w)).toMatchObject([{ note: 'gather-failed' }, { progressSeen: true }]);
  });
  it('keeps inspection results out of owner questions and leaves remote owners alone', async () => {
    for (const local of [true, false]) {
      const w = world({ judge: { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'needs a decision' } }); bind(w);
      const sent: string[] = [];
      const l = loop(w, { momentumPacing: () => 'inspect-only' as import('../../src/core/ChiefOfStaffLoop.js').MomentumEnrollment, momentumOwnedLocally: () => local,
        localHour: () => 12, sendNote: async text => { sent.push(text); } });
      await l.tick();
      expect(inspections(w)).toHaveLength(local ? 1 : 0);
      if (local) {
        expect(inspections(w)[0].verdict).toBe('waiting-on-user');
        for (const projects of [l.projectsSummary(), l.projectsOverview()!]) {
          expect(projects[0].lastVerdict).not.toBe('waiting-on-user');
          expect(chiefOfStaffNeedRows({ ok: true, data: { projects, lease: { live: true } } }, w.now)).toEqual([]);
        }
      }
      expect(w.judgeCalls).toBe(local ? 1 : 0);
      expect(sent).toEqual([]);
      expect(w.claims).toEqual([]);
    }
  });
  it('a project edited on the other machine: the newest binding counts, as on the project page', () => {
    const w = world(); bind(w);
    const l = loop(w, twoMachines(w));
    const before = l.linkedProgressAttempt(CK)!;
    bind(w, 'm_b');
    expect(l.linkedProgressAttempt(CK)!.key).not.toBe(before.key);
  });
  it('answers which of many projects can be read on one read of the records', () => {
    const w = world(); bind(w);
    let reads = 0, whole = true;
    const other = 'telegram:9911';
    const l = loop(w, { ...twoMachines(w, () => { reads++; return whole ? w.j.entries.slice() : null; }), momentumOwnedLocally: (k) => k !== 'telegram:9912' });
    expect([...l.linkedProgressReadable([CK, other, 'telegram:9912'])]).toEqual([CK]);
    expect(reads).toBe(1);
    whole = false;
    expect(l.linkedProgressReadable([CK]).size).toBe(0);
    expect(l.linkedProgressReadable(['telegram:9912']).size).toBe(0);
    expect(reads).toBe(2);
  });
  it('one machine that cannot be read: could not check, even with a binding here', () => {
    const w = world(); bind(w);
    const l = loop(w, twoMachines(w, () => null));
    expect(l.linkedProgressAttempt(CK)).toBeNull();
    expect(l.recordLinkedProgress(CK, { changeKey: 'e'.repeat(64), firstObservedAt: iso(T0), attemptKey: null })).toEqual({ outcome: 'scope-changed' });
  });
});

describe('ChiefOfStaffLoop — the repeat-wake floor through every fold (§7)', () => {
  it('an enrolled project: the next attempt is allowed one hour after the previous one, once a linked change is in', () => {
    const w = world(); bind(w);
    const attemptKey = attempt(w, 1, T0 - 2 * H);
    const on = loop(w, { momentumPacing: () => ({}) });
    expect(on.actionGate(CK).nextActionAllowedAt).toBe(iso(T0 - 2 * H + 24 * H)); // no change yet
    on.recordLinkedProgress(CK, { changeKey: 'e'.repeat(64), firstObservedAt: iso(T0 - H), attemptKey });
    expect(on.actionGate(CK).nextActionAllowedAt).toBe(iso(T0 - H));
    expect(on.projectsSummary()[0].nextActionAllowedAt).toBe(iso(T0 - H));
  });
  it('not enrolled, or Momentum off (no pacing input): the full cadence, the change ignored', () => {
    const w = world(); bind(w);
    const attemptKey = attempt(w, 1, T0 - 2 * H);
    loop(w, { momentumPacing: () => ({}) }).recordLinkedProgress(CK, { changeKey: 'e'.repeat(64), firstObservedAt: iso(T0 - H), attemptKey });
    expect(loop(w, { momentumPacing: () => null }).actionGate(CK).nextActionAllowedAt).toBe(iso(T0 - 2 * H + 24 * H));
    expect(loop(w).actionGate(CK).nextActionAllowedAt).toBe(iso(T0 - 2 * H + 24 * H));
    expect(loop(w, { momentumPacing: () => 'unknown' }).actionGate(CK).newestCheckAgeMs).toBe(Infinity);
    expect(loop(w, { momentumPacing: () => ({}), momentumOwnedLocally: () => false }).actionGate(CK).newestCheckAgeMs).toBe(Infinity);
  });
});

describe('ChiefOfStaffLoop.progressActivity (§6)', () => {
  it('lists each check\'s recorded progress ids and truncation, oldest first; a check without them is left out', async () => {
    const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'pr merged' }, bundle: { mergedPrsSinceLastCheck: 1, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }, { id: 'prs:o/r', source: 'prs', ageMs: 0, value: 1, unknown: false }] } }); bind(w);
    const l = loop(w, { momentumPacing: () => ({}) });
    await l.tick();
    expect(l.progressActivity(CK)).toEqual([{ at: T0, ids: ['prs:o/r'], truncated: false }]);
    expect(l.progressActivity('telegram:999')).toEqual([]);
  });
  it('an unreadable journal is null (the drift label is then couldn\'t-check), never "no activity"', () => {
    const w = world();
    const l = loop(w, { journal: { emit: w.j.emit('m_a'), loadUnion: () => { throw new Error('disk'); } } });
    expect(l.progressActivity(CK)).toBeNull();
  });
});

describe('ChiefOfStaffLoop — S12b Momentum owner waits (§1 "Meeting the Chief of Staff\'s verdict")', () => {
  it('a project with a Momentum owner wait: the judge is told to omit waiting-on-user, and a returned waiting-on-user is recorded moving with the owner facet', async () => {
    const w = world(); bind(w);
    const seen: Array<Record<string, unknown>> = [];
    await loop(w, {
      momentumFacet: () => ({ facet: null, coveredNodes: [], uncoveredNodes: ['n2'], ownerWait: true }),
      judge: async (i) => { seen.push(i as unknown as Record<string, unknown>); w.judgeCalls++; return { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'the owner must sign' }; },
    }).tick();
    expect(seen[0]?.omitWaitingOnUser).toBe(true);
    expect(checkEvents(w)[0]).toMatchObject({ verdict: 'moving', waitFacet: 'owner' });
    expect(w.claims).toEqual([]); // never remapped to stalled, so never restarted for the owner wait
  });
  it('an independent node stalls beside the owner wait: the Chief of Staff\'s own stalled verdict stands and restarts it', async () => {
    const w = world(); bind(w);
    await loop(w, { momentumFacet: () => ({ facet: null, coveredNodes: ['n1'], uncoveredNodes: ['n2'], ownerWait: true }) }).tick();
    expect(w.judgeCalls).toBe(1);
    expect(checkEvents(w)[0]).toMatchObject({ verdict: 'stalled' });
    expect(checkEvents(w)[0]).not.toHaveProperty('waitFacet');
    expect(w.claims).toEqual(['restart-inject']);
  });
  it('no Momentum owner wait: the judge input and a waiting-on-user verdict are exactly as before', async () => {
    const w = world(); bind(w);
    const seen: Array<Record<string, unknown>> = [];
    await loop(w, {
      momentumFacet: () => ({ facet: null, coveredNodes: [], uncoveredNodes: ['n2'] }),
      judge: async (i) => { seen.push(i as unknown as Record<string, unknown>); return { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'the owner must sign' }; },
    }).tick();
    expect(seen[0]).not.toHaveProperty('omitWaitingOnUser');
    expect(checkEvents(w)[0]).toMatchObject({ verdict: 'waiting-on-user' });
    expect(checkEvents(w)[0]).not.toHaveProperty('waitFacet');
  });
  it('the judge prompt omits the waiting-on-user verdict only when told; otherwise it is byte-identical', async () => {
    const { buildJudgePrompt } = await import('../../src/core/ChiefOfStaffEvidence.js');
    const base = { conversationKey: CK, goal: 'g', doneDefinition: [], bundle: bundle(world()), tailBoundBytes: 4000 };
    const plain = buildJudgePrompt(base);
    expect(plain).toContain('waiting-on-user (a decision only the owner can make)');
    const omitted = buildJudgePrompt({ ...base, omitWaitingOnUser: true });
    expect(omitted).not.toContain('waiting-on-user');
    expect(omitted.replace(/\| claims-done/, '| waiting-on-user (a decision only the owner can make) | claims-done')).toBe(plain);
    expect(buildJudgePrompt({ ...base, omitWaitingOnUser: false })).toBe(plain);
  });
  it('noteFromMomentum holds a fallback line for the next note, once', async () => {
    const w = world(); bind(w);
    const l = loop(w);
    l.noteFromMomentum(CK, 'Project Momentum asked the Chief of Staff and has no answer yet.');
    l.noteFromMomentum(CK, 'Project Momentum asked the Chief of Staff and has no answer yet.');
    expect((l as unknown as { pendingNote: Array<{ text: string }> }).pendingNote.filter((n) => n.text.startsWith('Project Momentum asked'))).toHaveLength(1);
  });
  it('a request nobody answered reaches the owner in the note, once, with the link to its conversation', async () => {
    const w = world(); bind(w); const notes: string[] = [];
    const l = loop(w, { localHour: () => 8, sendNote: async (text) => { notes.push(text); }, projectUrl: () => 'https://cos.example/garden' });
    l.noteFromMomentum(CK, 'Project Momentum asked the Chief of Staff about an approval for Garden and has no answer yet.');
    await l.tick();
    const line = 'Project Momentum asked the Chief of Staff about an approval for Garden and has no answer yet. https://cos.example/garden';
    const sent = notes.join('\n');
    expect(sent.startsWith('Needs you')).toBe(true);
    expect(sent.split(line)).toHaveLength(2);
  });
});
