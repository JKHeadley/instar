/**
 * Round-9 D95: the outbound tone gate is ALWAYS built. On an agent with no shared
 * intelligence route (for example an Antigravity-only agent: agy is never Instar's
 * internal LLM, Google terms clause 6), the gate gets this stand-in provider. Every call
 * throws a plain provider error, so MessagingToneGate.review() takes its documented
 * provider-error path: the deterministic floor (leaks, internal ids, self-stop shape)
 * runs on every message. It is never a capacity error (that path fails closed).
 *
 * Governed by: Intelligent Prompts — An LLM Gate Must Not String-Match; No Silent Degradation to Brittle Fallback.
 */
import type { IntelligenceProvider } from './types.js';

export const TONE_GATE_NO_ROUTE_FRAMEWORK_ID = 'none:tone-gate-floor-only';

export class ToneGateNoRouteError extends Error {
  readonly code = 'no-intelligence-route';
  constructor() {
    super('no-intelligence-route: this agent has no internal LLM route; the tone gate runs its deterministic floor');
    this.name = 'ToneGateNoRouteError';
  }
}

export function toneGateNoRouteProvider(): IntelligenceProvider {
  return {
    frameworkId: TONE_GATE_NO_ROUTE_FRAMEWORK_ID,
    evaluate: async () => { throw new ToneGateNoRouteError(); },
  };
}
