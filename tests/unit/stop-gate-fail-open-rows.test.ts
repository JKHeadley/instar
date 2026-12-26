/**
 * Every stop-gate fail-open leaves a row (CMT-2817), Tier 1.
 *
 * Before this fix, breakerOpen / probe-leased / reopened-probe outcomes and
 * route errors answered "allow" WITHOUT writing to the stop-gate log, so six
 * days of M5 half-open probes left no trace. These tests drive the REAL
 * /internal/stop-gate/evaluate handler (createRoutes) with a stub authority
 * that returns each failure kind, and read the rows back from StopGateDb.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { StopGateDb } from '../../src/core/StopGateDb.js';
import type { AuthorityOutcome, GateFailure } from '../../src/core/UnjustifiedStopGate.js';
import { setMode, _resetForTests } from '../../src/server/stopGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const BODY = {
  sessionId: 'sess-fail-open',
  evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 },
  untrustedContent: { stopReason: 'all done here', recentTurns: [] },
};

let dir = '';
let db: StopGateDb | null = null;
const servers: Server[] = [];

beforeEach(() => {
  _resetForTests();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-fail-open-rows-'));
});
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((r) => s.close(() => r()))));
  db?.close();
  db = null;
  _resetForTests();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/stop-gate-fail-open-rows.test.ts:cleanup' });
});

/** A stand-in authority: returns the queued failures in order. */
function stubAuthority(failures: GateFailure[], cooldownMs = 60_000) {
  let i = 0;
  return {
    evaluate: async (): Promise<AuthorityOutcome> => ({ ok: false, failure: failures[Math.min(i++, failures.length - 1)] }),
    breakerState: () => ({ open: true, consecutiveFailures: 3, openUntil: 9_999, probeLeaseUntil: 0, firstOpenedAt: 1_234, suppressedCount: 7 }),
    timeBudget: () => ({ timeBudgetMs: 8_000, clientTimeoutMs: 8_000, llmTimeoutMs: 7_600, hookTimeoutMs: 8_500, breakerCooldownMs: cooldownMs }),
  };
}

async function boot(authority: unknown, stopGateDb: StopGateDb): Promise<string> {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware('test-token', 'test-agent'));
  app.use(createRoutes({
    config: { authToken: 'test-token', stateDir: dir, projectDir: dir, projectName: 'echo', port: 0, developmentAgent: false },
    stateDir: dir,
    startTime: new Date(),
    unjustifiedStopGate: authority,
    stopGateDb,
  } as any));
  const server = app.listen(0);
  servers.push(server);
  await new Promise<void>((r) => server.once('listening', () => r()));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function post(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${url}/internal/stop-gate/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    body: JSON.stringify(BODY),
  });
  return await res.json() as Record<string, unknown>;
}

const CASES: Array<{ name: string; failure: GateFailure; failOpen: string; invalidKind: string }> = [
  { name: 'timeout', failure: { kind: 'timeout', detail: '>8000ms', latencyMs: 8_000 }, failOpen: 'timeout', invalidKind: 'timeout' },
  { name: 'llmUnavailable', failure: { kind: 'llmUnavailable', detail: 'provider call failed', latencyMs: 40 }, failOpen: 'llmUnavailable', invalidKind: 'llmUnavailable' },
  { name: 'breakerOpen', failure: { kind: 'breakerOpen', detail: 'paused', latencyMs: 0, breakerPhase: 'open' }, failOpen: 'breakerOpen', invalidKind: 'breakerOpen' },
  { name: 'probe-leased', failure: { kind: 'breakerOpen', detail: 'leased', latencyMs: 0, breakerPhase: 'probe-leased' }, failOpen: 'probeLeased', invalidKind: 'breakerOpen' },
  { name: 'reopened probe', failure: { kind: 'breakerOpen', detail: 'reopened', latencyMs: 8_001, breakerPhase: 'reopened', cause: 'timeout' }, failOpen: 'timeout', invalidKind: 'breakerOpen' },
];

describe('stop-gate evaluate — one row per fail-open kind', () => {
  for (const c of CASES) {
    it(`writes a row for a ${c.name} fail-open`, async () => {
      db = new StopGateDb({ db: new Database(':memory:') });
      const url = await boot(stubAuthority([c.failure]), db);
      setMode('shadow');
      const json = await post(url);
      expect(json).toMatchObject({ decision: 'allow', failOpen: c.failure.kind });
      const rows = db.recentEvents(10);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        sessionId: 'sess-fail-open',
        decision: null,
        invalidKind: c.invalidKind,
        failOpen: c.failOpen,
        latencyMs: c.failure.latencyMs,
      });
      const breaker = JSON.parse(String(rows[0].breakerJson));
      expect(breaker).toMatchObject({ open: true, consecutiveFailures: 3, firstOpenedAt: 1_234, suppressedCount: 7 });
    });
  }

  it('writes a routeError row when the route itself throws', async () => {
    db = new StopGateDb({ db: new Database(':memory:') });
    let thrown = false;
    const realGet = db.getContinueCount.bind(db);
    db.getContinueCount = ((sessionId: string) => {
      if (!thrown) { thrown = true; throw new Error('db read failed'); }
      return realGet(sessionId);
    }) as StopGateDb['getContinueCount'];
    const url = await boot(stubAuthority([{ kind: 'timeout', detail: 'x', latencyMs: 1 }]), db);
    setMode('shadow');
    const json = await post(url);
    expect(json).toMatchObject({ decision: 'allow', failOpen: 'route-error' });
    const rows = db.recentEvents(10);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ sessionId: 'sess-fail-open', decision: null, failOpen: 'routeError' });
  });

  it('a throw AFTER the stop\'s row was written does not add a second routeError row', async () => {
    db = new StopGateDb({ db: new Database(':memory:') });
    db.rollupAggregate = (() => { throw new Error('rollup failed'); }) as StopGateDb['rollupAggregate'];
    const url = await boot(stubAuthority([{ kind: 'timeout', detail: '>8000ms', latencyMs: 8_000 }]), db);
    setMode('shadow');
    const json = await post(url);
    expect(json).toMatchObject({ decision: 'allow', failOpen: 'route-error' });
    const rows = db.recentEvents(10);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ failOpen: 'timeout' });
  });

  it('a breakerOpen row is still excluded from the failure rollup', async () => {
    db = new StopGateDb({ db: new Database(':memory:') });
    const url = await boot(stubAuthority([{ kind: 'breakerOpen', detail: 'paused', latencyMs: 0, breakerPhase: 'open' }]), db);
    setMode('shadow');
    await post(url);
    const day = new Date().toISOString().slice(0, 10);
    expect(db.getAggregate('echo', day)).toBeNull();
    expect(db.recentEvents(10)).toHaveLength(1);
  });
});

describe('stop-gate evaluate — open-breaker rows are bounded', () => {
  it('many short-circuits inside one cooldown window write ONE row; real attempts always write', async () => {
    db = new StopGateDb({ db: new Database(':memory:') });
    const open: GateFailure = { kind: 'breakerOpen', detail: 'paused', latencyMs: 0, breakerPhase: 'open' };
    const leased: GateFailure = { kind: 'breakerOpen', detail: 'leased', latencyMs: 0, breakerPhase: 'probe-leased' };
    const reopened: GateFailure = { kind: 'breakerOpen', detail: 'reopened', latencyMs: 8_001, breakerPhase: 'reopened', cause: 'timeout' };
    const url = await boot(stubAuthority([open, open, leased, open, reopened, open, open, open]), db);
    setMode('shadow');
    for (let i = 0; i < 8; i++) await post(url);
    const rows = db.recentEvents(50);
    const kinds = rows.map((r) => r.failOpen).sort();
    // One short-circuit row for the window + the reopened probe's own row.
    expect(kinds).toEqual(['breakerOpen', 'timeout']);
  });
});

describe('StopGateDb — fail-open trace columns migrate onto an old events table', () => {
  it('adds fail_open and breaker_json idempotently', () => {
    const raw = new Database(':memory:');
    raw.exec(`CREATE TABLE events (
      event_id TEXT PRIMARY KEY, session_id TEXT NOT NULL, agent_id TEXT NOT NULL, ts INTEGER NOT NULL,
      mode TEXT NOT NULL, decision TEXT, rule TEXT, invalid_kind TEXT, evidence_pointer_json TEXT,
      latency_ms INTEGER NOT NULL, reason_preview TEXT NOT NULL)`);
    const first = new StopGateDb({ db: raw });
    expect(() => (first as unknown as { migrateSchema(): void }).migrateSchema()).not.toThrow();
    const cols = (raw.prepare('PRAGMA table_info(events)').all() as Array<{ name: string }>).map((r) => r.name);
    expect(cols.filter((c) => c === 'fail_open')).toHaveLength(1);
    expect(cols.filter((c) => c === 'breaker_json')).toHaveLength(1);
    expect(cols.filter((c) => c === 'shadow_chance')).toHaveLength(1);
    first.recordEvent({
      eventId: 'e1', sessionId: 's', agentId: 'a', ts: 1, mode: 'shadow', decision: null, rule: null,
      invalidKind: 'timeout', evidencePointerJson: null, latencyMs: 8_000, reasonPreview: '', failOpen: 'timeout', breakerJson: '{"open":false}',
    });
    expect(first.eventById('e1')).toMatchObject({ failOpen: 'timeout', breakerJson: '{"open":false}' });
    first.close();
  });
});
