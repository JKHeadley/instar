/**
 * The Chief of Staff status read folds the union once per pass and once per unchanged union
 * (GET /chief-of-staff held the server's main thread for 1.5 s per poll). Both shortcuts must give
 * the answer the long way gives.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import {
  chiefOfStaffRecordStoreSchema, buildCheckEvent, buildIntent, buildOutcome,
  foldProjectCheckState, projectCheckFolds, type UnionEntry,
} from '../../src/core/ChiefOfStaffStore.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';

const hlc = (physical: number, logical = 0, node = 'm_a'): HlcTimestamp => ({ physical, logical, node });
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });
const A = 'telegram:141014';
const B = 'telegram:141015';
const T0 = Date.parse('2026-11-09T00:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const H = 3_600_000;

function entry(build: (h: HlcTimestamp, o: string) => Record<string, unknown> | null, h: HlcTimestamp, origin = h.node): UnionEntry {
  const data = build(h, origin);
  if (!data) throw new Error('builder returned null');
  const validated = chiefOfStaffRecordStoreSchema.validate(data, ctx());
  if (!validated) throw new Error(`schema rejected: ${JSON.stringify(data)}`);
  return { data: { ...validated, recordKey: data.recordKey, hlc: data.hlc, op: data.op, origin: data.origin }, origin };
}
const check = (ck: string, h: number, progress: boolean) => entry(buildCheckEvent({ conversationKey: ck, verdict: progress ? 'moving' : 'stalled', evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: progress, machine: 'm_a', at: iso(T0 + h) }), hlc(h));
const attempt = (ck: string, seq: number, h: number, settled: 'started' | 'lost') => {
  const k = `${ck}:1:${seq}`;
  return [
    entry(buildIntent({ conversationKey: ck, action: 'restart-run', leaseEpoch: 1, sequence: seq, claimedAt: iso(T0 + h), machine: 'm_a', holderSignature: 's' }), hlc(h)),
    ...(settled === 'started'
      ? [entry(buildOutcome({ intentKey: k, transition: 'executing', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 1) }), hlc(h + 1)), entry(buildOutcome({ intentKey: k, transition: 'started', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 2), runId: `r${seq}` }), hlc(h + 2))]
      : [entry(buildOutcome({ intentKey: k, transition: 'rejected', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 1) }), hlc(h + 1)), entry(buildOutcome({ intentKey: k, transition: 'lost', writer: 'holder', machine: 'm_a', at: iso(T0 + h + 2) }), hlc(h + 2))]),
  ];
};

describe('foldProjectCheckState with the whole-union folds handed in', () => {
  const union = [
    ...attempt(A, 1, 1 * H, 'started'), ...attempt(A, 2, 2 * H, 'lost'), check(A, 3 * H, false), ...attempt(A, 3, 5 * H, 'started'),
    check(B, 1 * H, true), ...attempt(B, 1, 4 * H, 'started'),
  ];
  const cfg = { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 };
  const now = new Date(T0 + 2 * 24 * H);

  it('gives the same state as folding them itself, for every project, with and without the Momentum floor', () => {
    const shared = projectCheckFolds(union);
    for (const key of [A, B, 'telegram:none']) {
      for (const c of [cfg, { ...cfg, momentum: { floorHours: 1, floorWakesPerWeek: 3 } }]) {
        expect(foldProjectCheckState(union, key, c, now, undefined, shared)).toEqual(foldProjectCheckState(union, key, c, now));
      }
    }
    // The fixture is not trivially empty: project A has three attempts and no progress, B one attempt after its progress.
    expect(foldProjectCheckState(union, A, cfg, now, undefined, shared).restartsWithoutProgress).toBe(3);
    expect(foldProjectCheckState(union, B, cfg, now, undefined, shared).restartsWithoutProgress).toBe(1);
  });

  it('leaves the shared folds untouched, so the next project reads the same ones', () => {
    const shared = projectCheckFolds(union);
    const before = JSON.stringify([[...shared.intents], [...shared.claims]]);
    foldProjectCheckState(union, A, cfg, now, undefined, shared);
    expect(JSON.stringify([[...shared.intents], [...shared.claims]])).toBe(before);
  });
});

describe('ChiefOfStaffLoop.dashboardSnapshot', () => {
  function loop() {
    let clock = T0;
    let union = { complete: [] as UnionEntry[], recent: [] as UnionEntry[] };
    const l = new ChiefOfStaffLoop({
      now: () => clock, machineId: 'm1', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      // A new promise per read, the same union object while nothing changed: what the real journal does.
      journal: { readDashboard: async () => union },
    } as unknown as ConstructorParameters<typeof ChiefOfStaffLoop>[0]);
    return { l, tick: (ms: number) => { clock += ms; }, change: () => { union = { complete: [], recent: [] }; } };
  }

  it('reuses the projection while the journal hands back the same union', async () => {
    const { l, tick } = loop();
    const first = await l.dashboardSnapshot();
    tick(9_999);
    expect(await l.dashboardSnapshot()).toBe(first);
  });

  it('projects again after 10 seconds, and at once for a changed union', async () => {
    const { l, tick, change } = loop();
    const first = await l.dashboardSnapshot();
    tick(10_000);
    const second = await l.dashboardSnapshot();
    expect(second).not.toBe(first);
    change();
    expect(await l.dashboardSnapshot()).not.toBe(second);
  });
});
