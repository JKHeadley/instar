/**
 * E2E lifecycle (Tier 3) — CMT-2817. The production construction path for the
 * Stop-gate authority (server.ts: stopGateTimeOptionsFromConfig(config) spread
 * into `new UnjustifiedStopGate`, served by createRoutes) runs on the CONFIGURED
 * time budget — not the old fixed 2000 ms — exposes it to the Stop hook through
 * the hot-path read, records verdicts and fail-opens in the log, and wires the
 * long-open breaker alarm to the real DegradationReporter.
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { StopGateDb } from '../../src/core/StopGateDb.js';
import { UnjustifiedStopGate } from '../../src/core/UnjustifiedStopGate.js';
import { stopGateBreakerKey } from '../../src/core/StopGateBreakerState.js';
import { stopGateTimeOptionsFromConfig, reportLongOpenBreaker, STOP_GATE_LONG_OPEN_FEATURE } from '../../src/server/stopGateFailOpen.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { setMode, _resetForTests } from '../../src/server/stopGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const ALLOW = JSON.stringify({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidence_pointer: {}, rationale: 'done' });
const AUTH = { Authorization: 'Bearer test-token' };

let dir = '';
let server: Server | null = null;
let db: StopGateDb | null = null;

afterEach(async () => {
  if (server) { server.closeAllConnections(); await new Promise<void>((r) => server!.close(() => r())); }
  server = null;
  db?.close();
  db = null;
  _resetForTests();
  DegradationReporter.resetForTesting();
  if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/stop-gate-time-budget-lifecycle.test.ts' });
  dir = '';
});

/** Mirrors the server.ts construction site (same helper, same option names). */
function bootLikeServer(config: Record<string, unknown>, intelligence: IntelligenceProvider, selfDeferralGuardEnabled = false): UnjustifiedStopGate {
  db = new StopGateDb({ dbPath: path.join(dir, 'stop-gate.db') });
  const stopGateTime = stopGateTimeOptionsFromConfig(config);
  return new UnjustifiedStopGate({
    intelligence,
    clientTimeoutMs: stopGateTime.clientTimeoutMs,
    llmTimeoutMs: stopGateTime.llmTimeoutMs,
    onBreakerLongOpen: stopGateTime.onBreakerLongOpen,
    selfDeferralGuardEnabled,
    breakerStateStore: db,
    breakerKey: stopGateBreakerKey({ defaultFramework: 'claude-code' }),
  });
}

async function serve(gate: UnjustifiedStopGate, config: Record<string, unknown>, developmentAgent = false, draw = true, over: Record<string, unknown> = {}): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware('test-token', 'test-agent'));
  app.use(createRoutes({
    config: { authToken: 'test-token', stateDir: dir, projectDir: dir, projectName: 'echo', port: 0, developmentAgent, ...config },
    stateDir: dir,
    startTime: new Date(),
    unjustifiedStopGate: gate,
    stopCheckShadowDraw: () => draw,
    stopGateDb: db,
    ...over,
  } as any));
  server = app.listen(0);
  await new Promise<void>((r) => server!.once('listening', () => r()));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

describe('Stop-gate time budget lifecycle E2E', () => {
  it('the production init path builds the gate on the configured budget, not 2000 ms', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-budget-e2e-'));
    const config = { monitoring: { unjustifiedStopGate: { timeBudgetMs: 6_000 } } };
    const gate = bootLikeServer(config, { evaluate: async () => ALLOW });
    expect(gate.timeBudget()).toMatchObject({ timeBudgetMs: 6_000, clientTimeoutMs: 6_000, llmTimeoutMs: 5_600, hookTimeoutMs: 6_500 });

    const url = await serve(gate, config);
    // The Stop hook's own read: it now learns its wait from the server.
    const hot = await (await fetch(`${url}/internal/stop-gate/hot-path?session=e2e`, { headers: AUTH })).json() as { timeBudget: { hookTimeoutMs: number } };
    expect(hot.timeBudget.hookTimeoutMs).toBe(6_500);

    // Feature alive: a real verdict through the real route is recorded.
    setMode('shadow');
    const res = await fetch(`${url}/internal/stop-gate/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...AUTH },
      body: JSON.stringify({ sessionId: 'e2e-sess', evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 }, untrustedContent: { stopReason: 'done', recentTurns: [] } }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ decision: 'allow', rule: 'U_LEGIT_COMPLETION' });
    const log = await (await fetch(`${url}/internal/stop-gate/log`, { headers: AUTH })).json() as { events: Array<Record<string, unknown>> };
    expect(log.events[0]).toMatchObject({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', failOpen: null });
  });


  it('deferred shadow sampling is wired through the lifecycle route', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-sampling-e2e-'));
    const config = { monitoring: { unjustifiedStopGate: { timeBudgetMs: 6_000 }, selfDeferralGuard: { enabled: true } } };
    const gate = bootLikeServer(config, { evaluate: async () => ALLOW }, true);
    const url = await serve(gate, config, true, false);
    setMode('shadow');
    const res = await fetch(`${url}/internal/stop-gate/evaluate`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...AUTH }, body: JSON.stringify({ sessionId: 'e2e-sample', evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 }, untrustedContent: { stopReason: 'done', recentTurns: [] } }) });
    expect(await res.json()).toMatchObject({ decision: 'allow', shortCircuit: 'shadow-sample' });
    const log = await (await fetch(`${url}/internal/stop-gate/log`, { headers: AUTH })).json() as { shadow: { notSampled: number } };
    expect(log.shadow.notSampled).toBe(1);
  });

  it('an ordinary agent without Telegram ends the turn without a model call', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-not-asked-e2e-'));
    let calls = 0;
    const gate = bootLikeServer({}, { evaluate: async () => { calls += 1; return ALLOW; } });
    const url = await serve(gate, {}, false, true, { stopNotifier: null }); // what AgentServer passes on without Telegram
    setMode('shadow');
    const res = await fetch(`${url}/internal/stop-gate/evaluate`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...AUTH }, body: JSON.stringify({ sessionId: 'e2e-unheard', evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 }, untrustedContent: { stopReason: 'done', recentTurns: [] } }) });
    expect(await res.json()).toMatchObject({ decision: 'allow', shortCircuit: 'shadow-not-asked' });
    expect(calls).toBe(0);
    const log = await (await fetch(`${url}/internal/stop-gate/log`, { headers: AUTH })).json() as { events: unknown[]; shadow: { notAsked: number } };
    expect(log.shadow.notAsked).toBe(1);
    expect(log.events).toHaveLength(0);
  });

  it('an unconfigured agent runs on the 14000 ms default', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-budget-e2e-default-'));
    const gate = bootLikeServer({}, { evaluate: async () => ALLOW });
    expect(gate.timeBudget()).toMatchObject({ clientTimeoutMs: 14_000, hookTimeoutMs: 14_500 });
    expect(gate.timeBudget().clientTimeoutMs).not.toBe(2_000);
  });

  it('the long-open alarm is wired to the real DegradationReporter, once per episode', () => {
    DegradationReporter.resetForTesting();
    const opts = stopGateTimeOptionsFromConfig({});
    expect(opts.onBreakerLongOpen).toBe(reportLongOpenBreaker);
    opts.onBreakerLongOpen({ breakerKey: 'route-x', openSince: Date.UTC(2026, 10, 29, 23, 52), openForMs: 2 * 3_600_000, consecutiveFailures: 291, lastFailureKind: 'timeout' });
    const events = DegradationReporter.getInstance().getEvents().filter((e) => e.feature === STOP_GATE_LONG_OPEN_FEATURE);
    expect(events).toHaveLength(1);
    expect(events[0].reason).toContain('route-x');
    expect(events[0].reason).toContain('2026-11-29T23:52:00.000Z');
    expect(events[0].reason).toContain('last failure: timeout');
  });
});
