export type FeedbackDrainPosture = {
  state: 'dark' | 'unavailable' | 'live';
  reason: 'intentionally-fleet-dark' | 'misclassified-development-install' | 'processing-deliberately-off' | 'enabled-missing-canonical-data-directory' | 'enabled-missing-operated-host-owner' | 'initialization-failure' | 'live-healthy';
};

export function resolveFeedbackDrainPosture(input: {
  drainEnabled: boolean;
  developmentAgent: boolean;
  sourceCheckout: boolean;
  hasCanonicalDataDir: boolean;
  dependenciesReady: boolean;
  initialized: boolean;
  ownerConfigured?: boolean;
  /** Feedback processing, which the drain needs, is switched off in config on purpose. */
  processingDeliberatelyOff?: boolean;
}): FeedbackDrainPosture {
  if (!input.drainEnabled) {
    return input.sourceCheckout && !input.developmentAgent
      ? { state: 'dark', reason: 'misclassified-development-install' }
      : { state: 'dark', reason: 'intentionally-fleet-dark' };
  }
  // The drain needs feedback processing. Processing switched off on purpose (config enabled: false)
  // is a chosen dark state, not an initialization failure, so it raises no degradation.
  if (input.processingDeliberatelyOff) return { state: 'dark', reason: 'processing-deliberately-off' };
  if (!input.hasCanonicalDataDir) return { state: 'unavailable', reason: 'enabled-missing-canonical-data-directory' };
  if (input.ownerConfigured === false) return { state: 'unavailable', reason: 'enabled-missing-operated-host-owner' };
  if (!input.dependenciesReady || !input.initialized) return { state: 'unavailable', reason: 'initialization-failure' };
  return { state: 'live', reason: 'live-healthy' };
}
