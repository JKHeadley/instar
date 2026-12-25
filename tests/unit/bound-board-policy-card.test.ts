import { describe, it, expect } from 'vitest';
import { boundBoardPolicyCardText, boundBoardPolicyDetailsHeader, type BoundCardFacts } from '../../src/core/trustJourney/boundBoardPolicyCard.js';

const base: BoundCardFacts = {
  ownerQuote: { text: 'agent cards start', when: '22 November' },
  countWhenAsked: 118,
  startNow: 448,
  pausedOther: 28,
  record: { approvedUnchanged: 412, changed: 9, declined: 3 },
  ttlMinutes: 120,
};
const words = (t: string) => t.split(/\s+/).filter(Boolean).length + 3; // + the Approve, Decline and Details button labels (C13)

describe('boundBoardPolicyCardText', () => {
  it('quotes the owner and states the current count, with the earlier count when it grew (292545f9)', () => {
    const t = boundBoardPolicyCardText(base);
    expect(t).toContain('On 22 November you said "agent cards start". That now starts 448 waiting cards (it was 118)');
    expect(boundBoardPolicyCardText({ ...base, startNow: 118 })).not.toContain('(it was');
  });
  it('with no card waiting it speaks of new cards only, with and without the quote', () => {
    const t = boundBoardPolicyCardText({ ...base, startNow: 0, pausedOther: 0 });
    expect(t).toContain('On 22 November you said "agent cards start". That now starts every new agent-only card by itself. None is waiting today.');
    expect(t).toContain('Anything sent outside still asks you.');
    expect(t).not.toMatch(/\b0 |it was/);
    expect(words(t)).toBeLessThanOrEqual(60);
    expect(boundBoardPolicyCardText({ ...base, ownerQuote: undefined, startNow: 0 })).toContain('This starts every new agent-only card by itself.');
  });
  it('meets the card standard: at most 60 words (C13)', () => {
    expect(words(boundBoardPolicyCardText(base))).toBeLessThanOrEqual(60);
    expect(words(boundBoardPolicyCardText({ ...base, startNow: 100000, countWhenAsked: 99999, pausedOther: 99999 }))).toBeLessThanOrEqual(60);
  });
  it('keeps outward work on approval, the paused cards paused, and a reasoned decline', () => {
    const t = boundBoardPolicyCardText(base);
    expect(t).toContain('Anything sent outside still asks you.');
    expect(t).toContain('28 paused cards stay paused.');
    expect(boundBoardPolicyCardText({ ...base, pausedOther: 0 })).not.toContain('paused');
    expect(boundBoardPolicyCardText({ ...base, pausedOther: 1 })).toContain('1 paused card stays paused.');
    expect(t).toContain('you can say why');
  });
  it('is deterministic, so it can be hashed into the request', () => {
    expect(boundBoardPolicyCardText(base)).toBe(boundBoardPolicyCardText({ ...base }));
  });
});

describe('boundBoardPolicyDetailsHeader', () => {
  it('carries the record, the changed-card rule, the paused rule and the expiry', () => {
    const t = boundBoardPolicyDetailsHeader(base);
    expect(t).toContain('you approved 412 unchanged, changed 9 and declined 3');
    expect(t).toContain('nothing is approved and, when it can be, a card with the current list is sent');
    expect(t).toContain('The 28 cards paused for other reasons will still ask you when their pause is lifted.');
    expect(t).toContain('expires in 2 hours.');
    expect(boundBoardPolicyDetailsHeader({ ...base, ttlMinutes: 1 })).toContain('expires in 1 minute.');
  });
});
