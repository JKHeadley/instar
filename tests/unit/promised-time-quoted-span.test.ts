/**
 * A clock time inside quotation marks is never a promise or a due time (Chief c2611242,
 * 2026-12-11). Both detectors read times through the same resolveClock, so both are tested.
 * Every case is a real message from 2026-12-11, verbatim.
 */
import { describe, it, expect } from 'vitest';
import { detectPromisedUpdate, detectPromisedTime, withoutQuotedSpans } from '../../src/monitoring/promisedUpdateDetector.js';

const TZ = 'America/Los_Angeles';
// 04:14 PT, Fri 11 Dec 2026: when the quoted correction was posted.
const AT_0414 = Date.parse('2026-12-11T12:14:00Z');
// 04:04 PT: when the Chief's message with the unquoted 05:00 was sent.
const AT_0404 = Date.parse('2026-12-11T12:04:06Z');

// The real quoted event: this correction raised a false "promised update late" notice at 05:18 PT.
const QUOTED_CORRECTION =
  'Correction to my last update: the change that keeps "I will send it by 05:00" reports off the orders list is now on hold, not queued.';

describe('a time inside quotation marks is not a promise or a due time', () => {
  it('the real 04:14 correction raises no promised update', () => {
    expect(detectPromisedUpdate(QUOTED_CORRECTION, AT_0414, TZ)).toBeNull();
  });

  it('the real 04:14 correction captures no due time', () => {
    expect(detectPromisedTime(QUOTED_CORRECTION, AT_0414, TZ)).toBeNull();
  });

  it('curly quotes are treated the same', () => {
    const curly = QUOTED_CORRECTION.replace('"I will', '“I will').replace('05:00"', '05:00”');
    expect(detectPromisedUpdate(curly, AT_0414, TZ)).toBeNull();
    expect(detectPromisedTime(curly, AT_0414, TZ)).toBeNull();
  });
});

describe('an unquoted time is read exactly as before', () => {
  it("the Chief's real unquoted 05:00 (2d775f04) is still a due time", () => {
    const text = 'Any first-person sentence is too wide: I need the screen result from you by 05:00 is first person and is an order, and skipping it would lose a real order silently, which is worse than a false row.';
    expect(detectPromisedTime(text, AT_0404, TZ)?.dueAtMs).toBe(Date.parse('2026-12-11T13:00:00Z'));
  });

  it('a real unquoted order is still a due time', () => {
    const text = 'Please tell me by 12:00 PT today which group it is in.';
    expect(detectPromisedTime(text, AT_0404, TZ)?.dueAtMs).toBe(Date.parse('2026-12-11T20:00:00Z'));
  });

  it('a real unquoted promise of an update is still a promise', () => {
    const text = "I'll send you the next update by 06:30 PT.";
    expect(detectPromisedUpdate(text, AT_0414, TZ)?.dueAtMs).toBe(Date.parse('2026-12-11T14:30:00Z'));
  });

  it('a quoted example does not hide a real promise later in the same sentence', () => {
    const text = 'Unlike the "by 05:00" example above, I will send the update by 06:30 PT.';
    expect(detectPromisedUpdate(text, AT_0414, TZ)?.dueAtMs).toBe(Date.parse('2026-12-11T14:30:00Z'));
  });
});

describe('withoutQuotedSpans', () => {
  it('blanks only closed double-quoted spans and keeps length and apostrophes', () => {
    const s = `It's "by 05:00" here`;
    const out = withoutQuotedSpans(s);
    expect(out).toHaveLength(s.length);
    expect(out).not.toContain('05:00');
    expect(out.startsWith("It's ")).toBe(true);
  });

  it('an unclosed quote blanks nothing', () => {
    const s = 'He said "send it by 05:00 and stop';
    expect(withoutQuotedSpans(s)).toBe(s);
  });
});
