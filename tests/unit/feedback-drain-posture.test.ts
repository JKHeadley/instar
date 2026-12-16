import { describe, expect, it } from 'vitest';
import { resolveFeedbackDrainPosture } from '../../src/feedback-factory/drain/FeedbackDrainPosture.js';

describe('feedback drain typed boot posture', () => {
  it.each([
    [{ drainEnabled: false, developmentAgent: false, sourceCheckout: false, hasCanonicalDataDir: true, dependenciesReady: true, initialized: false }, 'intentionally-fleet-dark'],
    [{ drainEnabled: false, developmentAgent: false, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: true, initialized: false }, 'misclassified-development-install'],
    [{ drainEnabled: true, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: false, dependenciesReady: false, initialized: false }, 'enabled-missing-canonical-data-directory'],
    [{ drainEnabled: true, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: false, initialized: false }, 'initialization-failure'],
    [{ drainEnabled: true, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: true, initialized: true }, 'live-healthy'],
    // Processing switched off on purpose: dark, not an initialization failure (no degradation, the job ends 'dark').
    [{ drainEnabled: true, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: false, initialized: false, processingDeliberatelyOff: true }, 'processing-deliberately-off'],
    // Processing merely failed to start (not switched off): still an initialization failure.
    [{ drainEnabled: true, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: false, initialized: false, processingDeliberatelyOff: false }, 'initialization-failure'],
  ] as const)('classifies %s as %s', (input, reason) => {
    expect(resolveFeedbackDrainPosture(input).reason).toBe(reason);
  });

  it('a deliberate processing-off is dark, the state the degradation report and the drain job both treat as no fault', () => {
    expect(resolveFeedbackDrainPosture({ drainEnabled: true, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: false, initialized: false, processingDeliberatelyOff: true }).state).toBe('dark');
  });

  it('the drain switched off wins over processing switched off', () => {
    expect(resolveFeedbackDrainPosture({ drainEnabled: false, developmentAgent: true, sourceCheckout: true, hasCanonicalDataDir: true, dependenciesReady: false, initialized: false, processingDeliberatelyOff: true }).reason).toBe('intentionally-fleet-dark');
  });
});
