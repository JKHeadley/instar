/** Project Momentum S11 schedule (docs/specs/project-momentum-s11-purpose-review.md §1, §2, F1). */
import { describe, it, expect } from 'vitest';
import {
  dueDailySlot, dueWindowSlot, dueSelfCheck, slotIdFor, localDate8, zonedInstant, zoneAt, plannedZoneChange, eligibleSet, inWakingHours,
  groupBySize, byUrgency, type PriorSlots, type RegistryProject,
} from '../../src/core/PurposeSchedule.js';

const LA = 'America/Los_Angeles';
const H = 3_600_000;
const cfg = { dailyAt: '21:00', windowsAt: ['09:00', '13:00', '17:00'], selfCheckHours: 3 };
const prior = (over: Partial<PriorSlots> = {}): PriorSlots => ({ lastDailyWindowEnd: null, lastWindowEnd: null, lastSelfCheckAt: null, ranSlotIds: new Set(), finalizedDates: new Set(), ...over });
const at = (d: number, hhmm: string) => zonedInstant(2026, 11, d, hhmm, LA);

describe('S11 daily slots and folder names (§2, §7)', () => {
  it('S11 case 17: the 21:00 reviews of 28 and 29 Nov name alignment-20261128 and alignment-20261129, even when one finishes after midnight', () => {
    const s28 = dueDailySlot(at(28, '21:05'), prior({ lastDailyWindowEnd: at(27, '21:00') }), cfg, LA)!;
    expect(s28.folderDate).toBe('20261128');
    const s29 = dueDailySlot(at(29, '21:01'), prior({ lastDailyWindowEnd: s28.windowEnd, ranSlotIds: new Set([s28.slotId]), finalizedDates: new Set(['20261128']) }), cfg, LA)!;
    expect(s29.folderDate).toBe('20261129');
    // Resumed at 00:40 on 30 Nov: still the 29 Nov slot and folder; the window endpoints are separate fields.
    const late = dueDailySlot(zonedInstant(2026, 11, 30, '00:40', LA), prior({ lastDailyWindowEnd: s28.windowEnd, ranSlotIds: new Set([s28.slotId]) }), cfg, LA)!;
    expect(late.slotId).toBe('daily-20261129');
    expect(late.folderDate).toBe('20261129');
    expect(late.windowStart).toBe(s28.windowEnd);
    expect(late.windowEnd).toBe(at(29, '21:00'));
  });

  it('S11 case 34 (window half): the daily window is the whole period since the previous full review, not since the 17:00 check', () => {
    const s = dueDailySlot(at(29, '21:00'), prior({ lastDailyWindowEnd: at(28, '21:00'), lastWindowEnd: at(29, '17:00') }), cfg, LA)!;
    expect(s.windowStart).toBe(at(28, '21:00'));
  });

  it('a slot is never run twice for the same window', () => {
    expect(dueDailySlot(at(29, '22:00'), prior({ ranSlotIds: new Set(['daily-20261129']) }), cfg, LA)).toBeNull();
  });

  it('missed daily slots are coalesced into one visible window', () => {
    const s = dueDailySlot(at(29, '21:30'), prior({ lastDailyWindowEnd: at(26, '21:00') }), cfg, LA)!;
    expect(s.coalesced).toBe('missed-slots');
    expect(s.coalescedSlotIds).toEqual(['daily-20261128', 'daily-20261127']);
    expect(s.windowStart).toBe(at(26, '21:00'));
  });

  it('S11 case 100: a slot whose date is already finalized publishes no folder and is coalesced as date-collision', () => {
    const s = dueDailySlot(at(29, '21:10'), prior({ lastDailyWindowEnd: at(28, '21:00'), finalizedDates: new Set(['20261129']) }), cfg, LA)!;
    expect(s.coalesced).toBe('date-collision');
    expect(s.collidingDate).toBe('20261129');
    expect(s.folderDate).toBeUndefined();
  });
});

describe('S11 window checks and the self-check (§2, §9)', () => {
  it('S11 case 62: the 13:00 check judges only what is new since the 09:00 check', () => {
    const s = dueWindowSlot(at(29, '13:02'), prior({ lastDailyWindowEnd: at(28, '21:00'), lastWindowEnd: at(29, '09:00'), ranSlotIds: new Set([slotIdFor('window', at(29, '09:00'), LA)]) }), cfg, LA)!;
    expect(s.slotId).toBe('window-20261129-1300');
    expect(s.windowStart).toBe(at(29, '09:00'));
    expect(s.windowEnd).toBe(at(29, '13:00'));
  });
  it('the 09:00 check starts from the previous evening\'s full review', () => {
    const s = dueWindowSlot(at(29, '09:01'), prior({ lastDailyWindowEnd: at(28, '21:00'), lastWindowEnd: at(28, '17:00') }), cfg, LA)!;
    expect(s.windowStart).toBe(at(28, '21:00'));
  });
  it('after 21:00 the full review is the newer slot, so no window check is due', () => {
    expect(dueWindowSlot(at(29, '21:30'), prior(), cfg, LA)).toBeNull();
  });
  it('the model-free self-check runs every 3 hours', () => {
    const s = dueSelfCheck(at(29, '10:10'), prior(), cfg, LA)!;
    expect(s.kind).toBe('self-check');
    expect(dueSelfCheck(at(29, '10:20'), prior({ ranSlotIds: new Set([s.slotId]), lastSelfCheckAt: s.scheduledAt }), cfg, LA)).toBeNull();
  });
  it('waking hours are 07:00 to 23:00 local by default', () => {
    expect(inWakingHours(at(29, '06:59'), LA, { start: 7, end: 23 })).toBe(false);
    expect(inWakingHours(at(29, '07:00'), LA, { start: 7, end: 23 })).toBe(true);
    expect(inWakingHours(at(29, '23:00'), LA, { start: 7, end: 23 })).toBe(false);
  });
});

describe('S11 time zone (§1)', () => {
  it('S11 case 20: a zone change at 14:00 takes effect at the next daily boundary as computed in the old zone', () => {
    const frozen = [{ zone: LA, effectiveFrom: 0 }];
    const change = plannedZoneChange(at(29, '14:00'), frozen, 'America/New_York', '21:00')!;
    expect(change.zone).toBe('America/New_York');
    expect(change.effectiveFrom).toBe(at(29, '21:00'));
    // That day's windows and folder still use the old zone throughout.
    expect(zoneAt(at(29, '20:59'), [...frozen, change], 'America/New_York')).toBe(LA);
    expect(localDate8(at(29, '20:59'), zoneAt(at(29, '20:59'), [...frozen, change], null))).toBe('20261129');
    expect(zoneAt(at(29, '21:00'), [...frozen, change], null)).toBe('America/New_York');
    expect(plannedZoneChange(at(29, '15:00'), [...frozen, change], 'America/New_York', '21:00')).toBeNull();
  });
});

describe('S11 eligible set (§1, F1)', () => {
  const p = (k: string, lifecycle: RegistryProject['lifecycle'] = 'active', priority: RegistryProject['priority'] = 'normal'): RegistryProject => ({ conversationKey: k, title: k, lifecycle, priority });
  it('S11 case 19: only the standing project, or none, and no closed project with new work: the slot is skipped', () => {
    expect(eligibleSet('daily', [p('telegram:149855')], () => false, { standingKey: 'telegram:149855' }).skip).toBe(true);
    expect(eligibleSet('daily', [], () => false, { standingKey: null }).skip).toBe(true);
  });
  it('S11 case 117: a closed project with a credited merge since closure is reviewed; a failing reader keeps the slot running', () => {
    const closed = [p('telegram:1', 'closed')];
    expect(eligibleSet('daily', closed, () => true, { standingKey: null })).toMatchObject({ projects: ['telegram:1'], skip: false });
    expect(eligibleSet('daily', closed, () => false, { standingKey: null }).skip).toBe(true);
    const failing = eligibleSet('daily', closed, () => { throw new Error('gh down'); }, { standingKey: null });
    expect(failing).toMatchObject({ projects: ['telegram:1'], unreadable: ['telegram:1'], skip: false });
  });
  it('S11 case 63: a Normal-priority project with new evidence is in the window scope; High and flagged ones always are', () => {
    const rows = [p('telegram:1'), p('telegram:2', 'active', 'high'), p('telegram:3'), p('telegram:4')];
    const s = eligibleSet('window', rows, (k) => k === 'telegram:1', { standingKey: null, flaggedByLastReview: new Set(['telegram:3']) });
    expect(s.projects).toEqual(['telegram:1', 'telegram:2', 'telegram:3']);
  });
  it('urgency order: owner priority, then the deliverable due soonest, then the previous verdict', () => {
    const o = byUrgency([
      { key: 'a', priority: 'normal' as const, nextDueAt: 5, previousVerdict: 'aligned' },
      { key: 'b', priority: 'high' as const, nextDueAt: null, previousVerdict: null },
      { key: 'c', priority: 'normal' as const, nextDueAt: 5, previousVerdict: 'drifted' },
      { key: 'd', priority: 'normal' as const, nextDueAt: 1, previousVerdict: 'aligned' },
    ]);
    expect(o.map((x) => x.key)).toEqual(['b', 'd', 'c', 'a']);
  });
  it('groups by measured input size, never a fixed count', () => {
    expect(groupBySize([40, 40, 40, 100], (n) => n, 100).map((g) => g.length)).toEqual([2, 1, 1]);
  });
});

void H;
