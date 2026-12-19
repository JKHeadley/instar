/**
 * Governed by: Signal vs. Authority; Framework-Agnostic — and Framework-Optimizing.
 *
 * Server wiring for the engine pre-tool guard signals (docs/specs/engine-guard-hooks-agy-gemini.md
 * §2.7): the adapter-log reader and the engine-version canary. Started only when an engine with a
 * guard entry (the per-engine table) is configured for this agent; engine-neutral.
 */
import type { InstarConfig } from '../core/types.js';
import type { SessionManager } from '../core/SessionManager.js';
import { ENGINE_PRETOOL_GUARDS } from '../providers/adapters/engineSessionHooks.js';
import { engineGuardMachineId } from '../core/engineGuardHooks.js';
import { EngineGuardSignals, engineGuardsConfigured } from '../monitoring/EngineGuardSignals.js';

export function wireEngineGuardSignals(d: { config: InstarConfig; sessionManager: SessionManager; machineId?: string | null }): EngineGuardSignals | null {
  const frameworks = [...(d.config.enabledFrameworks ?? []), d.config.sessions?.framework];
  if (!engineGuardsConfigured(frameworks, Object.keys(ENGINE_PRETOOL_GUARDS))) return null;
  const signals = new EngineGuardSignals({
    agentHome: d.config.projectDir,
    machineId: engineGuardMachineId(d.machineId ?? null, d.config.projectDir),
  });
  d.sessionManager.setEngineGuardSpawnListener((e) => { void signals.noteSpawn(e); });
  signals.start();
  // Spec §2.7 B: the engine-version canary also runs at boot, for every configured guarded engine.
  void runBootVersionCanary(d.config, signals);
  return signals;
}

/** The boot half of the version canary: one check per configured engine that has a guard entry. */
export async function runBootVersionCanary(config: InstarConfig, signals: Pick<EngineGuardSignals, 'checkVersion'>): Promise<void> {
  const configured = new Set([...(config.enabledFrameworks ?? []), config.sessions?.framework].filter((f): f is NonNullable<typeof f> => !!f));
  for (const framework of configured) {
    const guard = ENGINE_PRETOOL_GUARDS[framework];
    if (!guard) continue;
    try {
      const binaryPath = (config.sessions?.frameworkBinaryPaths as Record<string, string | undefined> | undefined)?.[framework] ?? null;
      const version = guard.engineVersion({ agentId: config.projectName, binaryPath });
      await signals.checkVersion({ framework, label: guard.label, version, provenVersions: guard.provenVersions });
    } catch (err) {
      // @silent-fallback-ok — logged; the spawn-time canary still runs.
      console.warn(`[engine-guards] boot version check for ${framework} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
