// Dependency-free so status routes and profile code can share the AutoUpdater's rule.
/**
 * The autoApply value that actually governs installs. `updates.enabled: false` turns
 * automatic installs off even when `updates.autoApply` is absent (it defaults to on),
 * so a config that says "updates off" can never self-update. Found 2026-11-28 14:07: a
 * disposable test agent with updates.enabled false auto-updated itself and stopped.
 */
export function effectiveAutoApply(updates: { enabled?: unknown; autoApply?: unknown } | null | undefined): boolean {
  if (updates?.enabled === false) return false;
  return typeof updates?.autoApply === 'boolean' ? updates.autoApply : true;
}
