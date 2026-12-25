/**
 * Integration (Tier 2) — CMT-2817. The REAL stop-gate routes (createRoutes) with
 * a REAL UnjustifiedStopGate + StopGateDb:
 *   - a provider slower than the budget fails open AND leaves a row with its
 *     failOpen kind in GET /internal/stop-gate/log (a probe that reopens the
 *     breaker names its real cause; short-circuits are bounded);
 *   - the hot-path read the Stop hook already does exposes the time budget, so
 *     the hook never hardcodes its wait.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { StopGateDb } from '../../src/core/StopGateDb.js';
import { UnjustifiedStopGate } from '../../src/core/UnjustifiedStopGate.js';
import { setMode, _resetForTests } from '../../src/server/stopGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const ALLOW = JSON.stringify({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidence_pointer: {}, rationale: 'done' });
const BODY = {
  sessionId: 'sess-budget-route',
  evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 },
  untrustedContent: { stopReason: 'work complete', recentTurns: [] },
};
const AUTH = { Authorization: 'Bearer test-token' };

let dir = '';
let db: StopGateDb | null = null;
let server: Server | null = null;

beforeEach(() => {
  _resetForTests();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-budget-route-'));
});
afterEach(async () => {
  if (server) { server.closeAllConnections(); await new Promise<void>((r) => server!.close(() => r())); }
  server = null;
  db?.close();
  db = null;
  _resetForTests();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/stop-gate-time-budget-route.test.ts:cleanup' });
});

const slow = (ms: number): IntelligenceProvider => ({
  evaluate: () => new Promise((resolve) => setTimeout(() => resolve(ALLOW), ms)),
});

async function boot(gate: UnjustifiedStopGate | undefined, monitoring: Record<string, unknown> = {}): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware('test-token', 'test-agent'));
  app.use(createRoutes({
    config: { authToken: 'test-token', stateDir: dir, projectDir: dir, projectName: 'echo', port: 0, developmentAgent: false, monitoring },
    stateDir: dir,
    startTime: new Date(),
    unjustifiedStopGate: gate,
    stopGateDb: db,
  } as any));
  server = app.listen(0);
  await new Promise<void>((r) => server!.once('listening', () => r()));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function evaluate(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${url}/internal/stop-gate/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...AUTH },
    body: JSON.stringify(BODY),
  });
  return await res.json() as Record<string, unknown>;
}

async function log(url: string): Promise<Array<Record<string, unknown>>> {
  const body = await (await fetch(`${url}/internal/stop-gate/log?tail=50`, { headers: AUTH })).json() as { events: Array<Record<string, unknown>> };
  return body.events;
}

describe('stop-gate time budget — evaluate leaves a row for every fail-open', () => {
  it('a slow provider fails open as timeout and the row appears in /internal/stop-gate/log', async () => {
    db = new StopGateDb({ dbPath: path.join(dir, 'stop-gate.db') });
    // 60 ms stands in for the budget; the provider is slower, as on a loaded machine.
    const gate = new UnjustifiedStopGate({ intelligence: slow(400), clientTimeoutMs: 60, breakerStateStore: db, breakerKey: 'budget-route' });
    const url = await boot(gate);
    setMode('enforce');
    expect(await evaluate(url)).toMatchObject({ decision: 'allow', failOpen: 'timeout' });
    const rows = await log(url);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ decision: null, invalidKind: 'timeout', failOpen: 'timeout', sessionId: 'sess-budget-route' });
    expect(Number(rows[0].latencyMs)).toBeGreaterThanOrEqual(50);
    expect(JSON.parse(String(rows[0].breakerJson))).toMatchObject({ open: false, consecutiveFailures: 1 });
  });

  it('the breaker-opening attempt names its cause; later short-circuits write one bounded row', async () => {
    db = new StopGateDb({ dbPath: path.join(dir, 'stop-gate.db') });
    const gate = new UnjustifiedStopGate({
      intelligence: slow(400), clientTimeoutMs: 60, breakerThreshold: 1, breakerCooldownMs: 60_000,
      breakerStateStore: db, breakerKey: 'budget-route-open',
    });
    const url = await boot(gate);
    setMode('enforce');
    expect(await evaluate(url)).toMatchObject({ failOpen: 'breakerOpen' }); // reopened by a timeout
    for (let i = 0; i < 6; i++) expect(await evaluate(url)).toMatchObject({ failOpen: 'breakerOpen' }); // short-circuits
    const rows = await log(url);
    const byKind = rows.map((r) => r.failOpen).sort();
    expect(byKind).toEqual(['breakerOpen', 'timeout']);
    const opening = rows.find((r) => r.failOpen === 'timeout')!;
    expect(opening.invalidKind).toBe('breakerOpen');
    const shortCircuit = rows.find((r) => r.failOpen === 'breakerOpen')!;
    expect(JSON.parse(String(shortCircuit.breakerJson))).toMatchObject({ open: true, coalesced: 0 });
  });
});

describe('stop-gate time budget — the hot-path read exposes the budget', () => {
  it('reports the wired gate budget (hook wait = budget + 500 ms)', async () => {
    db = new StopGateDb({ dbPath: path.join(dir, 'stop-gate.db') });
    const gate = new UnjustifiedStopGate({ intelligence: slow(1), clientTimeoutMs: 6_000, llmTimeoutMs: 5_600 });
    const url = await boot(gate);
    const hot = await (await fetch(`${url}/internal/stop-gate/hot-path?session=s1`, { headers: AUTH })).json() as { timeBudget: Record<string, number> };
    expect(hot.timeBudget).toMatchObject({ timeBudgetMs: 6_000, clientTimeoutMs: 6_000, llmTimeoutMs: 5_600, hookTimeoutMs: 6_500 });
  });

  it('reports the configured budget even when no authority is wired', async () => {
    const url = await boot(undefined, { unjustifiedStopGate: { timeBudgetMs: 9_000 } });
    const hot = await (await fetch(`${url}/internal/stop-gate/hot-path?session=s2`, { headers: AUTH })).json() as { timeBudget: Record<string, number> };
    expect(hot.timeBudget).toEqual({ timeBudgetMs: 9_000, clientTimeoutMs: 9_000, llmTimeoutMs: 8_600, hookTimeoutMs: 9_500 });
  });

  it('defaults to 14000 / 14500 with no config', async () => {
    const url = await boot(undefined);
    const hot = await (await fetch(`${url}/internal/stop-gate/hot-path?session=s3`, { headers: AUTH })).json() as { timeBudget: Record<string, number> };
    expect(hot.timeBudget).toMatchObject({ timeBudgetMs: 14_000, hookTimeoutMs: 14_500 });
  });
});
