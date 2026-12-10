/**
 * Governed by: Signal vs. Authority; Verify the State, Not Its Symbol.
 *
 * Round 8, Cross-Store Coherence: the guard's mode as the agent-wide config states it, in one leaf module with no
 * imports, read by the server (readiness, migration) and by the shell guard during a server outage. Two machines with
 * the same config therefore reach the same outage answer; nothing machine-local (no cache) decides it.
 */

/** The config shows no full-diff surface: no documents surface and no tunnel. Pure. */
export function noFullDiffSurfaceInConfig(config: unknown): boolean {
  const c = config as { documents?: { enabled?: unknown }; tunnel?: { enabled?: unknown } } | null;
  return c?.documents?.enabled !== true && c?.tunnel?.enabled !== true;
}

/**
 * A canary source is provisioned in this agent's config: the test agent's own canary targets, or a
 * `trustJourney.prDescriptionCanarySource` object. Pure.
 */
export function prDescriptionCanarySourceConfigured(config: unknown): boolean {
  const tj = (config as { trustJourney?: { prDescriptionCanarySource?: unknown; prDescriptionCanary?: { targets?: unknown; repository?: unknown } } } | null)?.trustJourney;
  if (tj?.prDescriptionCanarySource && typeof tj.prDescriptionCanarySource === 'object') return true;
  const c = tj?.prDescriptionCanary;
  return (Array.isArray(c?.targets) && c.targets.length > 0) || typeof c?.repository === 'string';
}

/**
 * Observe mode that follows from the config alone, or null: no full-diff surface (`no-full-diff-surface`), an upgraded
 * installation (`enforcement: 'after-readiness'`) with no canary source, whose readiness can never have been proven
 * (`readiness-not-provisioned`), or (round 10) an observe reason the server persisted for that repository because no
 * governed route can complete (`trustJourney.prDescription.observeReasons`: a failed credential or connector, no approval
 * path), so an installation already observing stays observing when the server goes offline. Pure.
 */
export function configObserveReason(config: unknown, repo?: string): 'no-full-diff-surface' | 'readiness-not-provisioned' | 'route-impossible-persisted' | null {
  if (noFullDiffSurfaceInConfig(config)) return 'no-full-diff-surface';
  const enforcement = (config as { github?: { prDescriptionGuard?: { enforcement?: unknown } } } | null)?.github?.prDescriptionGuard?.enforcement;
  if (enforcement === 'after-readiness' && !prDescriptionCanarySourceConfigured(config)) return 'readiness-not-provisioned';
  const persisted = (config as { trustJourney?: { prDescription?: { observeReasons?: unknown } } } | null)?.trustJourney?.prDescription?.observeReasons;
  if (repo && persisted && typeof persisted === 'object' && typeof (persisted as Record<string, unknown>)[repo.toLowerCase()] === 'string') return 'route-impossible-persisted';
  return null;
}
