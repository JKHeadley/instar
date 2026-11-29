/**
 * S11 quote verification and authorship (docs/specs/project-momentum-s11-purpose-review.md §4, F3).
 */
import { describe, it, expect } from 'vitest';
import {
  normalizeForMatch, quoteMatches, spanShapeOk, senderFromOrigin, attributionLevel, currencyOk, withholdFailing,
  QUOTE_WITHHELD_TEXT, freshRetryState, recordQuoteRun, shouldRetry, maybeReopen, QUOTE_BREAKER_RUNS,
} from '../../src/core/PurposeQuote.js';

const M150286 = 'It’s extremely troubling that this of all projects drifted out of alignment. We need to solve this!';

describe('S11 case 21: exact quote boundaries', () => {
  it('a straight-apostrophe copy of a curly source fails; the copied span passes', () => {
    expect(quoteMatches("It's extremely troubling that this of all projects drifted", M150286)).toBe(false);
    expect(quoteMatches('It’s extremely troubling that this of all projects drifted', M150286)).toBe(true);
  });
  it('NFC and whitespace runs are normalized, nothing else', () => {
    expect(normalizeForMatch('a\n\n  b\tc')).toBe('a b c');
    expect(quoteMatches('é is here', 'é is here')).toBe(true); // decomposed vs composed
    expect(quoteMatches('It’s  extremely\ntroubling that this', M150286)).toBe(true);
  });
  it('a changed word, a truncated-at-midword span, a mid-word start and a 3-word fragment fail', () => {
    expect(quoteMatches('It’s extremely worrying that this of all projects', M150286)).toBe(false);
    expect(spanShapeOk('t’s extremely troubling that this of all', M150286)).toEqual({ ok: false, reason: 'starts-mid-word' });
    expect(spanShapeOk('It’s extremely troubling that this of al', M150286)).toEqual({ ok: false, reason: 'ends-mid-word' });
    expect(spanShapeOk('We need to', M150286)).toEqual({ ok: false, reason: 'too-short' });
    expect(spanShapeOk('We need to solve this!', M150286)).toEqual({ ok: true });
  });
  it('a one-word whole message passes', () => {
    expect(spanShapeOk('Yes', 'Yes')).toEqual({ ok: true });
    expect(quoteMatches('Yes', 'Yes')).toBe(true);
  });
  it('a message edited after capture no longer matches the stored quote', () => {
    const span = 'It’s extremely troubling that this of all projects drifted';
    expect(quoteMatches(span, 'It is troubling that projects drifted.')).toBe(false);
    expect(spanShapeOk('nowhere in it at all', M150286)).toEqual({ ok: false, reason: 'not-in-message' });
  });
});

describe('S11 case 22: unknown authorship needs endorsement', () => {
  it('identical text in two owner messages: only the adopted one becomes direction', () => {
    const paste = {};
    expect(attributionLevel({ senderVerifiedOwner: true, paste, endorsement: { kind: 'adopted-explicitly', messageId: 'm2', reason: 'owner wrote "do this" right after' } })).toBe('owner-direction');
    expect(attributionLevel({ senderVerifiedOwner: true, paste, endorsement: null })).toBe('sent-by-owner');
  });
});

describe('S11 case 23: pasted text matching another person is only a candidate', () => {
  it('own-voice continuity is not enough when the span matches someone else', () => {
    expect(attributionLevel({ senderVerifiedOwner: true, paste: { matchesOtherSender: true }, endorsement: { kind: 'own-voice-continuous', messageId: 'm1', reason: 'continuous' } })).toBe('sent-by-owner');
    expect(attributionLevel({ senderVerifiedOwner: true, paste: { forwarded: true }, endorsement: { kind: 'adopted-explicitly', messageId: 'm3', reason: 'yes, that' } })).toBe('owner-direction');
    const r = withholdFailing([{ quoteId: 'q1', messageId: 'm1', text: 'x' }], [{ deliverableId: 'd1', quoteIds: ['q1'] }], () => false);
    expect(r.leftOut).toEqual(['d1']);
  });
  it('a non-owner sender is never attributed to the owner', () => {
    expect(attributionLevel({ senderVerifiedOwner: false, paste: {}, endorsement: null })).toBeNull();
  });
});

describe('S11 case 24: the origin machine adapter record wins', () => {
  it('picks the origin copy over a replica copy with a different sender', () => {
    const copies = [
      { messageId: 'm1', machineId: 'replica', senderId: 'someone-else', text: 't' },
      { messageId: 'm1', machineId: 'origin', senderId: 'owner', text: 't' },
    ];
    expect(senderFromOrigin(copies, 'origin')?.senderId).toBe('owner');
    expect(senderFromOrigin(copies.slice(0, 1), 'origin')).toBeNull();
  });
});

describe('S11 case 25: superseded positions and the origin', () => {
  it('a superseded position presented as current fails; the origin keeps its label and passes', () => {
    expect(currencyOk({ isOrigin: false, keepsQualifications: true, supersededLater: true, presentedAsCurrent: true })).toMatchObject({ ok: false, reason: 'superseded' });
    expect(currencyOk({ isOrigin: true, keepsQualifications: true, supersededLater: true, presentedAsCurrent: true })).toMatchObject({ ok: true, label: 'origin' });
    expect(currencyOk({ isOrigin: true, keepsQualifications: false, supersededLater: false, presentedAsCurrent: false })).toMatchObject({ ok: false, reason: 'lost-qualification' });
  });
});

describe('S11 case 26: a failing quote is withheld alone', () => {
  it('replaces one quote, keeps the rest, leaves out only the deliverable resting solely on it', () => {
    const quotes = [{ quoteId: 'a', messageId: 'm1', text: 'good one here and more' }, { quoteId: 'b', messageId: 'm2', text: 'bad' }];
    const r = withholdFailing(quotes, [{ deliverableId: 'd1', quoteIds: ['b'] }, { deliverableId: 'd2', quoteIds: ['a', 'b'] }], (q) => q.quoteId === 'a');
    expect(r.quotes[1]).toEqual({ quoteId: 'b', messageId: 'm2', text: QUOTE_WITHHELD_TEXT });
    expect(r.quotes[0].text).toBe('good one here and more');
    expect(r.withheld).toBe(1);
    expect(r.deliverables.map((d) => d.deliverableId)).toEqual(['d2']);
    expect(r.leftOut).toEqual(['d1']);
  });
});

describe('S11 case 28: retry backoff, the 5-run breaker and its reopening', () => {
  it('doubles the gap, stops after 5 failures, reopens when the replica catches up', () => {
    let s = freshRetryState({ fingerprint: 'f0', replicaReadThrough: 100, ref: 'r' });
    const runs: number[] = [];
    for (let run = 0; run < 40 && !s.open; run++) {
      if (!shouldRetry(s, run)) continue;
      runs.push(run);
      s = recordQuoteRun(s, run, false);
    }
    expect(runs).toEqual([0, 1, 3, 7, 15]);
    expect(s.failures).toBe(QUOTE_BREAKER_RUNS);
    expect(s.open).toBe(true);
    // Nothing changed: stays stopped.
    expect(maybeReopen(s, { fingerprint: 'f0', replicaReadThrough: 100, ref: 'r' }, 500, 41).reopened).toBeNull();
    // The replica's stream now reads complete past the message's time.
    const re = maybeReopen(s, { fingerprint: 'f0', replicaReadThrough: 600, ref: 'r' }, 500, 41);
    expect(re.reopened).toBe('replica-caught-up');
    expect(shouldRetry(re.state, 41)).toBe(true);
    expect(recordQuoteRun(re.state, 41, true)).toMatchObject({ failures: 0, open: false });
  });
  it('reopens on a changed source or a corrected reference', () => {
    let s = freshRetryState({ fingerprint: 'f0', replicaReadThrough: null, ref: 'r' });
    for (let i = 0; i < 5; i++) s = recordQuoteRun(s, i * 100, false);
    expect(maybeReopen(s, { fingerprint: 'f1', replicaReadThrough: null, ref: 'r' }, 1, 1).reopened).toBe('source-changed');
    expect(maybeReopen(s, { fingerprint: 'f0', replicaReadThrough: null, ref: 'r2' }, 1, 1).reopened).toBe('reference-corrected');
  });
});
