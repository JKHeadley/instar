import { afterEach, describe, expect, it, vi } from 'vitest';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { momentumDegradationReporter, MOMENTUM_DEGRADATION_WINDOW_MS } from '../../src/core/momentumDegradationReporter.js';

const input = { feature: 'ProjectMomentum.test', primary: 'p', fallback: 'f', reason: 'r', impact: 'i' };

describe('momentumDegradationReporter', () => {
  afterEach(() => { momentumDegradationReporter.resetForTests(); vi.restoreAllMocks(); });

  it('reports once per feature and key within the window, and again after it', () => {
    const spy = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    expect(momentumDegradationReporter.report(input, 'a', 1_000)).toBe(true);
    expect(momentumDegradationReporter.report(input, 'a', 1_000 + MOMENTUM_DEGRADATION_WINDOW_MS - 1)).toBe(false);
    expect(momentumDegradationReporter.report(input, 'b', 2_000)).toBe(true);
    expect(momentumDegradationReporter.report(input, 'a', 1_000 + MOMENTUM_DEGRADATION_WINDOW_MS)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('never lets a throwing reporter change the caller', () => {
    vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => { throw new Error('disk full'); });
    expect(() => momentumDegradationReporter.report(input, 'x', 5_000)).not.toThrow();
  });
});
