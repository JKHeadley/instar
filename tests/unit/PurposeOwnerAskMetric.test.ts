/** Project Momentum S11 owner-ask volume (Maturation plan, completion list). */
import { describe, it, expect } from 'vitest';
import { ownerAskVolume, isoWeek } from '../../src/core/PurposeOwnerAskMetric.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const rec = (type: string, body: Record<string, unknown>): MomentumUnionEntry => ({ origin: 'm1', data: { recordType: type, writerRole: 'server', conversationKey: String(body.conversationKey ?? 'momentum:purpose'), recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body } });
const T = Date.parse('2026-11-25T12:00:00Z');
const DAY = 86_400_000;

describe('S11 owner-ask volume', () => {
  it('counts each held-decision card once and each expired owner-approved plan card once per node, per week and project', () => {
    const entries = [
      rec('purpose-held-decision', { conversationKey: 'telegram:1', decisionId: 'hd-1', state: 'open', at: T }),
      rec('purpose-held-decision', { conversationKey: 'telegram:1', decisionId: 'hd-1', state: 'open', at: T + DAY }),
      rec('purpose-held-decision', { conversationKey: 'telegram:1', decisionId: 'hd-1', state: 'approved', at: T + 2 * DAY }),
      rec('purpose-held-decision', { conversationKey: 'telegram:2', decisionId: 'hd-2', state: 'open', at: T + 7 * DAY }),
    ];
    const v = ownerAskVolume(entries, T + 8 * DAY);
    expect(v.byProject['telegram:1']).toEqual({ heldDecisions: 1, expiredPlanCards: 0, total: 1 });
    expect(Object.keys(v.byWeek)).toEqual([isoWeek(T), isoWeek(T + 7 * DAY)]);
    expect(v.openNow).toBe(1);
  });
  it('S11 case 116 (metric half): a mismatch on an owner-approved plan item that expires and stays open for three cycles is one ask', () => {
    const m = (at: number, release: string) => rec('purpose-tree-mismatch', { conversationKey: 'telegram:1', nodeId: 'n1', ownerApprovedPlanItem: true, release, at });
    const v = ownerAskVolume([m(T, 'expiry'), m(T + DAY, 'expiry'), m(T + 2 * DAY, 'expiry')], T + 3 * DAY);
    expect(v.byProject['telegram:1']).toEqual({ heldDecisions: 0, expiredPlanCards: 1, total: 1 });
    expect(v.openNow).toBe(1);
    expect(ownerAskVolume([m(T, 'expiry'), m(T + DAY, 'owner-card')], T + 2 * DAY).openNow).toBe(0);
    // An ordinary node's expiry passes to the Chief of Staff: no owner ask.
    expect(ownerAskVolume([rec('purpose-tree-mismatch', { conversationKey: 'telegram:1', nodeId: 'n2', ownerApprovedPlanItem: false, release: 'expiry', at: T })], T).openNow).toBe(0);
  });
  it('names ISO weeks', () => {
    expect(isoWeek(Date.parse('2026-11-29T12:00:00Z'))).toBe('2026-W48');
    expect(isoWeek(Date.parse('2026-01-01T12:00:00Z'))).toBe('2026-W01');
  });
});
