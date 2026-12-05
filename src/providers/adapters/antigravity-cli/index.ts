/**
 * antigravity-cli adapter — entry point.
 *
 * Mirrors the grok-build / pi-cli adapter shape: a factory that builds an
 * `impls` map and returns a `ProviderAdapter` declaring exactly the
 * capabilities it wires (capabilities.ts).
 *
 * Holds carried here (docs/specs/antigravity-ai-pro-lane.md, Google terms
 * clause 6):
 *   - agy is NEVER an internal LLM provider: no OneShotCompletion face, and
 *     intelligenceProviderFactory refuses 'antigravity-cli'.
 *   - agy's OAuth token is never read outside agy: config.ts only checks the
 *     token file exists.
 *   - Accounts are our own (N signed-in homes, one per slot); no entitlement
 *     is shared across people.
 *
 * Registration: `registerAntigravityCliAdapters()` (bootRegistration.ts) —
 * gated on `enabledFrameworks` containing 'antigravity-cli' AND the binary
 * resolving.
 */

import type { CapabilityFlag } from '../../capabilities.js';
import type { ProviderAdapter } from '../../registry.js';
import { UnsupportedCapabilityError } from '../../errors.js';
import { CapabilityFlag as Cap } from '../../capabilities.js';
import { antigravityCliCapabilities } from './capabilities.js';
import { ANTIGRAVITY_CLI_ID, type AntigravityCliConfig } from './config.js';
import { createSessionId } from './observability/sessionId.js';
import { createHardKill } from './control/agyHardKill.js';

/**
 * Create the antigravity-cli adapter. The config is carried for parity with
 * the other adapters (and for future faces); the wired primitives are
 * process/session-level and need no binary path.
 */
export function createAntigravityCliAdapter(
  _config: Partial<AntigravityCliConfig> = {},
): ProviderAdapter {
  const impls = new Map<CapabilityFlag, unknown>();

  // Observability
  impls.set(Cap.SessionId, createSessionId());

  // Control
  impls.set(Cap.HardKill, createHardKill());

  return {
    id: ANTIGRAVITY_CLI_ID,
    capabilities: antigravityCliCapabilities,
    primitive(capability: CapabilityFlag): unknown {
      const impl = impls.get(capability);
      if (impl === undefined) {
        throw new UnsupportedCapabilityError(capability, ANTIGRAVITY_CLI_ID);
      }
      return impl;
    },
  };
}

export type { AntigravityCliConfig } from './config.js';
export {
  AGY_FRAMEWORK,
  ANTIGRAVITY_CLI_ID,
  resolveAgyBinaryPath,
  resolveAgyHome,
  agyTokenPath,
  agyHomeIsSignedIn,
  buildAgyConfig,
} from './config.js';
export {
  AGY_FORBIDDEN_ENV_VARS,
  buildAgyEnv,
  probeAgyIdentity,
  parseAgyAuthLog,
} from './policy.js';
