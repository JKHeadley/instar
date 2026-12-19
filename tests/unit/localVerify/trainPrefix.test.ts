import { describe, expect, it, vi } from 'vitest';
import {
  planTrainPrefix, recomputeTrainPlan, sameTrainPlan, validateTrainAdvance,
  type TrainDeps, type TrainLanding, type TrainSnapshot,
} from '../../../src/localVerify/trainPrefix.js';

const sha = (digit: string) => digit.repeat(40);
const a = { pr: 101, headSha: sha('a') };
const b = { pr: 102, headSha: sha('b') };
const c = { pr: 103, headSha: sha('c') };
const snapshot: TrainSnapshot = {
  mainSha: sha('1'), cars: [a, b, c], leaseEpoch: 4, leaseHolder: 'studio',
  verifierVersion: 'vh3:' + 'a'.repeat(32), policyHash: 'd'.repeat(64),
};
const merges = [
  { commit: sha('2'), tree: sha('5') },
  { commit: sha('3'), tree: sha('6') },
  { commit: sha('4'), tree: sha('7') },
];
const landed: TrainLanding[] = [
  { ...a, commit: sha('8'), tree: merges[0].tree, parentSha: snapshot.mainSha },
  { ...b, commit: sha('9'), tree: merges[1].tree, parentSha: sha('8') },
];
const afterTwo = { ...snapshot, mainSha: sha('9'), cars: [c] };

function seams() {
  return {
    isCurrent: vi.fn((_pins: TrainSnapshot) => true),
    mergeTree: vi.fn(async (_base: string, head: string): Promise<typeof merges[number] | null> =>
      merges[snapshot.cars.findIndex(car => car.headSha === head)] ?? null),
  } satisfies TrainDeps;
}

describe('independent verification prefixes', () => {
  it('builds a pair from main and the first synthetic commit, never directly from the first head', async () => {
    const deps = seams();
    const plan = await planTrainPrefix({ ...snapshot, cars: [a, b] }, deps);
    expect(deps.mergeTree.mock.calls).toEqual([[snapshot.mainSha, a.headSha], [merges[0].commit, b.headSha]]);
    expect(plan?.prefix).toEqual([
      { ...a, baseSha: snapshot.mainSha, ...merges[0] },
      { ...b, baseSha: merges[0].commit, ...merges[1] },
    ]);
  });

  it('keeps the caller’s mutable queue out of the plan and passes frozen pins to every check', async () => {
    const cars = [{ ...a }, { ...b }, { ...c }];
    const deps = seams();
    const pending = planTrainPrefix({ ...snapshot, cars }, deps);
    cars[1].headSha = sha('f');
    const plan = await pending;
    expect(plan?.cars).toEqual(snapshot.cars);
    expect(plan?.prefix[2]).toEqual({ ...c, baseSha: merges[1].commit, ...merges[2] });
    expect(deps.isCurrent).toHaveBeenCalledTimes(4);
    for (const [pins] of deps.isCurrent.mock.calls) {
      expect(Object.isFrozen(pins) && Object.isFrozen(pins.cars) && pins.cars.every(Object.isFrozen)).toBe(true);
    }
  });

  it('rejects invalid pins and aliases before asking for a merge', async () => {
    const deps = seams();
    for (const bad of [
      { cars: [] }, { cars: [a] }, { cars: [a, { ...b, pr: a.pr }] }, { cars: [a, { ...b, headSha: a.headSha }] },
      { cars: [a, { ...b, headSha: snapshot.mainSha }] }, { cars: [a, { ...b, pr: 0 }] },
      { mainSha: sha('0') }, { leaseEpoch: -1 }, { leaseHolder: ' ' }, { policyHash: 'abc' }, { verifierVersion: '' },
    ]) expect(await planTrainPrefix({ ...snapshot, ...bad }, deps)).toBeNull();
    expect(deps.mergeTree).not.toHaveBeenCalled();
  });

  it('loses the whole chain on a conflict, missing object, duplicate result or unreadable worker', async () => {
    for (const bad of [null, { commit: 'short', tree: sha('e') }, { commit: sha('f'), tree: sha('0') },
      { commit: c.headSha, tree: sha('e') }, { commit: sha('f'), tree: merges[0].tree }, merges[0]]) {
      const deps = seams();
      deps.mergeTree.mockResolvedValueOnce(merges[0]).mockResolvedValueOnce(bad);
      expect(await planTrainPrefix(snapshot, deps)).toBeNull();
      expect(deps.mergeTree).toHaveBeenCalledTimes(2);
    }
    const deps = seams();
    deps.mergeTree.mockResolvedValueOnce(merges[0]).mockRejectedValueOnce(new Error('missing object'));
    expect(await planTrainPrefix(snapshot, deps)).toBeNull();
  });

  it('checks ownership before the first merge and after every await, including the last', async () => {
    for (let lostAt = 0; lostAt <= 3; lostAt++) {
      const deps = seams();
      deps.isCurrent.mockImplementation(() => deps.mergeTree.mock.calls.length < lostAt);
      expect(await planTrainPrefix(snapshot, deps)).toBeNull();
      expect(deps.mergeTree).toHaveBeenCalledTimes(lostAt);
    }
    const deps = seams();
    deps.isCurrent.mockImplementation(() => { throw new Error('lease unreadable'); });
    const onDegradation = vi.fn();
    expect(await planTrainPrefix(snapshot, { ...deps, onDegradation })).toBeNull();
    expect(onDegradation).toHaveBeenCalledOnce();
    expect(onDegradation.mock.calls[0][0].fallback).toBe('refuse the ordered result');
    expect(await planTrainPrefix(snapshot, deps)).toBeNull();
  });

  it('recomputes every synthetic commit and tree before trusting persisted evidence', async () => {
    const plan = (await planTrainPrefix(snapshot, seams()))!;
    const stored = JSON.parse(JSON.stringify(plan));
    const restored = await recomputeTrainPlan(snapshot, stored, seams());
    expect(restored).toEqual(plan);
    expect(restored).not.toBe(stored);
    for (const bad of [null, { ...stored, unknown: true }, { ...stored, prefix: stored.prefix.slice(0, 2) },
      { ...stored, leaseEpoch: 5 }, { ...stored, cars: [b, a, c] }]) expect(sameTrainPlan(plan, bad)).toBe(false);
    for (const drift of [{ commit: sha('e') }, { tree: sha('e') }]) {
      const deps = seams();
      deps.mergeTree.mockResolvedValueOnce({ ...merges[0], ...drift });
      expect(await recomputeTrainPlan(snapshot, stored, deps)).toBeNull();
    }
    const deps = seams();
    deps.isCurrent.mockImplementation(() => deps.isCurrent.mock.calls.length < 5);
    expect(await recomputeTrainPlan(snapshot, stored, deps)).toBeNull();
  });

  it('accepts only the actual ordered first-parent path with the exact tested trees and remaining heads', async () => {
    const plan = (await planTrainPrefix(snapshot, seams()))!;
    expect(validateTrainAdvance(plan, [], snapshot)).toBe(true);
    expect(validateTrainAdvance(plan, landed, afterTwo)).toBe(true);
    expect(validateTrainAdvance(plan, landed.slice(0, 1), afterTwo)).toBe(false);
    expect(validateTrainAdvance(plan, [...landed].reverse(), afterTwo)).toBe(false);
    for (const bad of [{ parentSha: merges[0].commit }, { tree: sha('e') }, { pr: 500 }, { headSha: a.headSha }]) {
      expect(validateTrainAdvance(plan, [landed[0], { ...landed[1], ...bad }], afterTwo)).toBe(false);
    }
    for (const bad of [{ mainSha: sha('e') }, { cars: [b] }, { leaseHolder: 'different' }, { leaseEpoch: 5 },
      { policyHash: 'b'.repeat(64) }, { verifierVersion: 'next' }]) {
      expect(validateTrainAdvance(plan, landed, { ...afterTwo, ...bad })).toBe(false);
    }
  });
});
