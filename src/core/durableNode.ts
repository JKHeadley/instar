/**
 * Durable-node selection, shared by the setup path (the stable `.instar/bin/node` link) and the
 * engine pre-tool guard hooks (docs/specs/engine-guard-hooks-agy-gemini.md §2.3), which name a
 * node in a hook command. Moved here from src/commands/setup.ts (re-exported there) so core
 * modules can use it without loading the setup command's module graph.
 */
/**
 * Pure, testable core of durable-node selection.
 *
 * @param candidates   ordered candidate node paths
 * @param isUsable     predicate: does this path exist + run? (IO injected)
 * @param isCompatible optional predicate: can this node load the native
 *                     module? When provided and at least one candidate is
 *                     compatible, the pool is narrowed to compatible nodes
 *                     BEFORE the durability heuristic runs. When NO candidate
 *                     is compatible, the durability-only pool is used (better
 *                     a present-but-degraded node than none).
 */
export function selectDurableNode(
  candidates: string[],
  isUsable: (nodePath: string) => boolean,
  isCompatible?: (nodePath: string) => boolean,
): string | undefined {
  const stablePrefixes = [
    '/opt/homebrew/bin/',        // Apple Silicon homebrew — updated by `brew upgrade`
    '/usr/local/bin/',           // Intel homebrew / manual installs
  ];
  const versionSpecificPattern = /node@\d|\/Cellar\/node\/|\/\.asdf\/installs\/|\/\.nvm\/versions\//;

  let pool = candidates.filter(isUsable);
  if (isCompatible) {
    const compatible = pool.filter(isCompatible);
    if (compatible.length > 0) pool = compatible;
  }

  for (const prefix of stablePrefixes) {
    const match = pool.find(c => c.startsWith(prefix) && !versionSpecificPattern.test(c));
    if (match) return match;
  }
  const nonVersioned = pool.find(c => !versionSpecificPattern.test(c));
  if (nonVersioned) return nonVersioned;
  return pool[0];
}
