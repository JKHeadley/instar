/**
 * Capability declaration for the antigravity-cli adapter.
 *
 * Honest-declaration contract: ONLY what the factory (index.ts) wires.
 *
 * DECLARED:
 *   - SessionId : binds SessionHandles to agy conversation ids (the
 *                 `conversation_id` of the headless JSON result, and the
 *                 interactive session's id — observability/sessionId.ts).
 *   - HardKill  : SIGTERM→SIGKILL on a spawned agy pid (control/agyHardKill.ts).
 *
 * DELIBERATELY NOT DECLARED:
 *   - OneShotCompletion: the registry's one-shot face is what Instar's
 *     INTERNAL LLM consumers (gates, classifiers, routing chains, summaries)
 *     reach for. Google terms clause 6 bars "repurposing the Antigravity
 *     harness to act as a raw model proxy for an external agent loop or
 *     inference backend", so agy is never an internal provider. Interactive
 *     topic sessions and scheduled jobs run agy as the agent itself through
 *     the SessionManager launch builders (frameworkSessionLaunch.ts), and the
 *     review lane runs through crossModelReviewer — neither goes through this
 *     registry face.
 *   - AgenticSessionRpc (`agy acp`), HookEventReceiver, CompactionLifecycle:
 *     not characterized yet.
 */

import { CapabilityFlag, capabilitySet } from '../../capabilities.js';

export const antigravityCliCapabilities = capabilitySet([
  // ── OBSERVABILITY ────────────────────────────────────────────────────
  CapabilityFlag.SessionId,

  // ── CONTROL ──────────────────────────────────────────────────────────
  CapabilityFlag.HardKill,
]);
