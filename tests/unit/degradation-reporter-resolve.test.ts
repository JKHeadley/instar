/**
 * DegradationReporter.resolveFeature, as the description readiness check uses it (the description route spec): a feature that reported a degradation can say it recovered.
 * Its events stop counting toward current health at once, and history keeps them, stamped.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const event = (feature: string) => ({ feature, primary: 'p', fallback: 'f', reason: 'r', impact: 'i', internalOnly: true });

beforeEach(() => { DegradationReporter.resetForTesting(); });
afterEach(() => { DegradationReporter.resetForTesting(); });

describe('DegradationReporter.resolveFeature (readiness recovery)', () => {
  it('clears the named feature from current health and leaves others', () => {
    const r = DegradationReporter.getInstance();
    r.report(event('pr-description-readiness'));
    r.report(event('pr-description-readiness'));
    r.report(event('something-else'));
    expect(r.getRecentEvents().map((e) => e.feature)).toEqual(['pr-description-readiness', 'pr-description-readiness', 'something-else']);
    expect(r.resolveFeature('pr-description-readiness')).toBe(2);
    expect(r.getRecentEvents().map((e) => e.feature)).toEqual(['something-else']);
    expect(r.getEvents().filter((e) => e.feature === 'pr-description-readiness').every((e) => typeof e.resolvedAt === 'string')).toBe(true);
  });

  it('a new report after a resolve counts again', () => {
    const r = DegradationReporter.getInstance();
    r.report(event('pr-description-readiness'));
    r.resolveFeature('pr-description-readiness');
    expect(r.resolveFeature('pr-description-readiness')).toBe(0);
    r.report(event('pr-description-readiness'));
    expect(r.getRecentEvents()).toHaveLength(1);
  });
});
