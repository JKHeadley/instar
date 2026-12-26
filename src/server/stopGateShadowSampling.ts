/**
 * Governed by: The Stop Reason Is the Work.
 * S1325 keeps the sampling decision explicit and shared by every shadow observer.
 */
export interface ShadowSamplingInput {
  deferred: boolean;
  alwaysJudge: boolean;
  draw: () => boolean;
}

export interface ShadowSamplingDecision {
  judge: boolean;
  chance: 'always' | '1-in-50' | null;
}

/** S1325's single sampling decision, shared by the authority and observers. */
export function decideShadowSampling(input: ShadowSamplingInput): ShadowSamplingDecision {
  if (!input.deferred) return { judge: true, chance: null };
  if (input.alwaysJudge) return { judge: true, chance: 'always' };
  const drawn = input.draw();
  return { judge: drawn, chance: '1-in-50' };
}
