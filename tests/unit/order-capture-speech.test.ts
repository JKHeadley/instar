/**
 * Unit — notAnOrder (ledger row B14, 13 Dec 2026): which dated session-to-session sentences are
 * not orders on the receiver. Both sides of every case.
 */
import { describe, it, expect } from 'vitest';
import { notAnOrder } from '../../src/server/orderCaptureSpeech.js';

describe('notAnOrder', () => {
  it('a message marked report:true is never an order', () => {
    expect(notAnOrder({ report: true, sentence: 'Please have the bench refresh merged by 11:59 PM tomorrow.' })).toBe('report');
  });

  it('report:false or absent leaves an ask an order', () => {
    expect(notAnOrder({ report: false, sentence: 'Please have the bench refresh merged by 11:59 PM tomorrow.' })).toBeNull();
    expect(notAnOrder({ sentence: 'Send me the tree by 17:45.' })).toBeNull();
    expect(notAnOrder({ sentence: 'Can you have it screened by 18:00?' })).toBeNull();
  });

  it("the sender's own promise is not the receiver's order", () => {
    for (const s of [
      "I'll have the account fix to Turns by 17:45.",
      'I will send the result by 18:00.',
      'We will hand it over by noon.',
      "I'm going to finish the record by 17:30.",
    ]) expect(notAnOrder({ sentence: s })).toBe('senders-own-promise');
  });

  it('a first-person sentence that asks the receiver stays an order', () => {
    expect(notAnOrder({ sentence: "I'll need you to screen it by 18:00." })).toBeNull();
    expect(notAnOrder({ sentence: 'I will want the patch by noon.' })).toBeNull();
    expect(notAnOrder({ sentence: 'I need the patch by noon.' })).toBeNull();
    // A sentence that addresses the receiver is never excused, even with a first-person promise.
    expect(notAnOrder({ sentence: "I'll merge once you push the fix by 18:00." })).toBeNull();
    expect(notAnOrder({ sentence: "I’ll have it to you by 5 PM." })).toBeNull();
  });

  it('a quoted deadline someone else set is not an order on the receiver', () => {
    for (const s of [
      'The Chief ruled that part 1 goes to Turns by 16:45.',
      'Compass names one item per idle session, as the Chief said, by 17:15.',
      'The hand-over time set by the Chief is before 18:00.',
    ]) expect(notAnOrder({ sentence: s })).toBe('quoted-deadline');
  });

  it('a quoted ruling addressed to the receiver stays an order', () => {
    expect(notAnOrder({ sentence: 'The Chief ruled that you hand it to Turns by 16:45.' })).toBeNull();
    expect(notAnOrder({ sentence: 'Per the Chief, send your tree by 17:30.' })).toBeNull();
    // "please" is an ask even when the source is named; "per" alone is not an attribution.
    expect(notAnOrder({ sentence: 'Please screen it by 18:00, as the Chief asked.' })).toBeNull();
    expect(notAnOrder({ sentence: 'Per the ruling, hand part 1 to Turns by 16:45.' })).toBeNull();
  });

  it('a bad sentence value never throws', () => {
    expect(notAnOrder({ sentence: undefined as unknown as string })).toBeNull();
  });
});
