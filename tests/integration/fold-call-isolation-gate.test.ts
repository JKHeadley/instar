/**
 * The real-CLI isolation gate for the plugins input(s); the proof itself lives in
 * foldCallIsolationGateHarness.ts. The five inputs are split over fold-call-isolation-gate.test.ts
 * (plugins), fold-call-isolation-gate-settings.test.ts (hooks, apiKeyHelper) and
 * fold-call-isolation-gate-capture.test.ts (env, claudeMd) so parallel shards can run them at once.
 */
import { defineFoldCallGateInventory, defineFoldCallIsolationGate, FOLD_GATE_FILE_INPUTS } from './foldCallIsolationGateHarness.js';

defineFoldCallIsolationGate(FOLD_GATE_FILE_INPUTS.plugins);
defineFoldCallGateInventory();
