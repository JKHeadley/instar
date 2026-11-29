/** Project Momentum S11 replay cases that cut across modules (docs/specs/project-momentum-s11-purpose-review.md, Replay and test cases). */
import { describe, it, expect } from 'vitest';
import { mapRating } from '../../src/core/PurposeResultRenderer.js';
import { chooseVerdict } from '../../src/core/PurposeVerdict.js';
import { overdueMs, eligibleSet } from '../../src/core/PurposeSchedule.js';
import { isNotificationCategory, PROTECTED_DELIVERY_CATEGORIES, CONVERSATION_CATEGORIES, categoryForProducer } from '../../src/messaging/notificationCategories.js';
import { PurposeReviewService } from '../../src/core/PurposeReviewService.js';

const base = { registry: 'active' as const, mergedInto: null, stallStanding: false, blockerOnIntended: false, onPurposeInProgress: false, confirmedDeliverableNotPastDate: false };

describe('S11 cross-module replay cases', () => {
  it('S11 case 32: a blocked project working on unrelated things is drifting; one with no side quest is blocked', () => {
    const drifting = chooseVerdict({ couldntCheck: null, lifecycle: 'active', items: [{ ref: 'm1', kind: 'in-progress', source: 'message', class: 'side-quest' }], predicates: { substantialSideQuest: true, shippedSideQuestOutweighs: false, verifiedNotStarted: false } });
    expect(mapRating({ ...base, verdict: drifting.verdict, blockerOnIntended: true })).toBe('drifting');
    const quiet = chooseVerdict({ couldntCheck: null, lifecycle: 'active', items: [], predicates: { substantialSideQuest: false, shippedSideQuestOutweighs: false, verifiedNotStarted: false } });
    expect(mapRating({ ...base, verdict: quiet.verdict, blockerOnIntended: true })).toBe('blocked');
  });

  it('S11 case 54: a project waiting on the test line with a real Momentum wait rates blocked, not idle; the review never wakes it', () => {
    expect(mapRating({ ...base, verdict: 'no-delivery-observed', blockerOnIntended: true })).toBe('blocked');
    // The review has no wake path: its service exposes no wake, and Momentum's own stall verdict is only read.
    expect(Object.getOwnPropertyNames(PurposeReviewService.prototype)).not.toContain('wake');
    expect(mapRating({ ...base, verdict: 'no-delivery-observed', stallStanding: true })).toBe('stalled');
  });

  it('S11 case 61: the coverage measure reports how overdue the next slot is (one note above one slot interval)', () => {
    expect(overdueMs(10_000, 4_000)).toBe(6_000);
    expect(overdueMs(1_000, 4_000)).toBe(0);
    expect(overdueMs(1_000, null)).toBeNull();
  });

  it('S11 case 82 (eligible-set half): the standing project is never counted toward the zero-projects skip', () => {
    expect(eligibleSet('daily', [{ conversationKey: 'telegram:149855', title: 'Project Alignment', lifecycle: 'active', priority: 'normal' }], () => true, { standingKey: 'telegram:149855' }).skip).toBe(true);
  });

  it('S11 case 89: the purpose-review category exists, is quiet by default (feed) and is owner-configurable', () => {
    expect(isNotificationCategory('purpose-review')).toBe(true);
    expect(PROTECTED_DELIVERY_CATEGORIES.has('purpose-review')).toBe(false); // configurable through /notifications/categories/purpose-review/push
    expect(CONVERSATION_CATEGORIES.has('purpose-review')).toBe(false);
    expect(categoryForProducer('purpose-review')).toBe('purpose-review');
  });

  it('S11 case 2: the rating mapping applies its ten steps in order', () => {
    expect(mapRating({ ...base, verdict: 'drifted', registry: 'closed' })).toBe('closed');
    expect(mapRating({ ...base, verdict: 'drifted', mergedInto: 'telegram:2' })).toBe('merged');
    expect(mapRating({ ...base, verdict: 'aligned', registry: 'paused' })).toBe('paused');
    expect(mapRating({ ...base, verdict: 'drifted', stallStanding: true })).toBe('drifting');
    expect(mapRating({ ...base, verdict: 'no-delivery-observed', onPurposeInProgress: true, confirmedDeliverableNotPastDate: true })).toBe('on-goal');
    expect(mapRating({ ...base, verdict: 'not-started' })).toBe('unconfirmed');
    expect(mapRating({ ...base, verdict: 'couldnt-check' })).toBeNull();
  });
});
