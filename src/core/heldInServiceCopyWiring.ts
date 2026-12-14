/**
 * Server wiring for HeldInServiceCopy (docs/specs/held-in-service-copy.md), kept out of server.ts.
 * On by default; `monitoring.heldInServiceCopy.enabled: false` turns it off (read live each pass).
 */
import { HeldInServiceCopy, type HeldCopyDeps } from './HeldInServiceCopy.js';
import type { HeldCopyRouteDeps } from '../server/heldCopyRoutes.js';

export interface HeldCopyWiringInput {
  stateDir: string;
  /** The configured value at boot; false means the feature is not started. */
  configured: unknown;
  /** Live read of the setting, so a turn-off applies at the next pass without a restart. */
  liveEnabled?: () => unknown;
  runningVersion: () => string | null;
  processStartedAt: number;
  /** Tests only: the free-space floor (a throwaway volume may be small). */
  floorBytes?: HeldCopyDeps['floorBytes'];
}

export function wireHeldInServiceCopy(h: HeldCopyWiringInput): { routes: () => HeldCopyRouteDeps | null; heldCopy: HeldInServiceCopy | null } {
  const on = (v: unknown) => !(v && typeof v === 'object' && (v as { enabled?: unknown }).enabled === false);
  if (!on(h.configured)) return { routes: () => null, heldCopy: null };
  const heldCopy = new HeldInServiceCopy({
    stateDir: h.stateDir,
    runningVersion: h.runningVersion,
    processStartedAt: h.processStartedAt,
    enabled: () => on(h.liveEnabled ? h.liveEnabled() : h.configured),
    ...(h.floorBytes !== undefined ? { floorBytes: h.floorBytes } : {}),
  });
  heldCopy.start();
  return { routes: () => ({ heldCopy }), heldCopy };
}
