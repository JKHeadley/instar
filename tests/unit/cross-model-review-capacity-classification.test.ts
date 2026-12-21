/**
 * A cross-model review refused by the host-wide spawn cap never reached the reviewer.
 * Its error text says "acquire-timeout", and the word match read that as a review
 * timeout, so a busy machine reported "degraded: timeout" after about 6 s even with
 * --timeout-ms 600000 (CMT-5202). The class must say what happened.
 */
import { describe, it, expect } from 'vitest';
import { classifyReviewFailure } from '../../src/core/crossModelReviewer.js';
import { LlmCapacityUnavailableError } from '../../src/core/SpawnCapIntelligenceProvider.js';

describe('classifyReviewFailure: a full spawn cap is not a review timeout', () => {
  it('the typed capacity error from a slot wait that ran out is capacity-unavailable', () => {
    expect(classifyReviewFailure(new LlmCapacityUnavailableError('acquire-timeout', 5003))).toBe('capacity-unavailable');
  });

  it('a full waiters list is capacity-unavailable too', () => {
    expect(classifyReviewFailure(new LlmCapacityUnavailableError('waiters-full', 0))).toBe('capacity-unavailable');
  });

  it('the same message without its type (wrapped and re-thrown as text) still reads as capacity', () => {
    const err = new LlmCapacityUnavailableError('acquire-timeout', 5003);
    expect(classifyReviewFailure(new Error(`review failed: ${err.message}`))).toBe('capacity-unavailable');
  });

  it('CONTROL: a reviewer that really timed out is still a timeout', () => {
    expect(classifyReviewFailure(new Error('codex exec timed out after 600000ms'))).toBe('timeout');
  });
});
