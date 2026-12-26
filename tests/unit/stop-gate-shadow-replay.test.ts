/**
 * CMT-3286 — stop-gate shadow verdict replay.
 *
 * A session that ends a turn with an unchanged judged input (same final
 * message, same context) replays the previous SHADOW verdict instead of
 * paying a second UnjustifiedStopGate model call. A changed message, another
 * session, a fail-open, or any mode other than shadow makes a fresh call.
 *
 * Tier 1 for the class, plus the REAL /internal/stop-gate/evaluate handler
 * (createRoutes) with a counting stub authority, so the wiring is proven too.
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
import type { AuthorityOutcome } from '../../src/core/UnjustifiedStopGate.js';
import { setMode, _resetForTests } from '../../src/server/stopGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  StopGateShadowReplay,
  STOP_GATE_SHADOW_REPLAY_TTL_MS,
} from '../../src/server/stopGateShadowReplay.js';

const INPUT = {
  evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 },
  untrustedContent: { stopReason: 'all done here', recentTurns: [{ source: 'agent', text: 'all done here' }] },
};
const changed = (text: string) => ({
  ...INPUT,
  untrustedContent: { stopReason: text, recentTurns: [{ source: 'agent', text }] },
});

describe('StopGateShadowReplay — the decision boundary', () => {
  it('replays a remembered verdict for the same session and unchanged input in shadow mode', () => {
    const r = new StopGateShadowReplay<string>();
    const key = r.keyFor('shadow', 's1', INPUT);
    expect(key).not.toBeNull();
    r.set(key, 'verdict-1');
    expect(r.get(r.keyFor('shadow', 's1', INPUT))).toBe('verdict-1');
    expect(r.replayed()).toBe(1);
  });

  it('a changed final message is a miss', () => {
    const r = new StopGateShadowReplay<string>();
    r.set(r.keyFor('shadow', 's1', INPUT), 'verdict-1');
    expect(r.get(r.keyFor('shadow', 's1', changed('one more thing')))).toBeNull();
  });

  it('a changed context with the same final message is a miss (any change is a fresh call)', () => {
    const r = new StopGateShadowReplay<string>();
    r.set(r.keyFor('shadow', 's1', INPUT), 'verdict-1');
    const moreContext = { ...INPUT, evidenceMetadata: { ...INPUT.evidenceMetadata, signals: { mentionsContextLimit: true } } };
    expect(r.get(r.keyFor('shadow', 's1', moreContext))).toBeNull();
  });

  it('a different session is a miss', () => {
    const r = new StopGateShadowReplay<string>();
    r.set(r.keyFor('shadow', 's1', INPUT), 'verdict-1');
    expect(r.get(r.keyFor('shadow', 's2', INPUT))).toBeNull();
  });

  it('enforce, off and any non-shadow mode produce no key: never read, never written', () => {
    const r = new StopGateShadowReplay<string>();
    for (const mode of ['enforce', 'off', 'live', '']) {
      const key = r.keyFor(mode, 's1', INPUT);
      expect(key).toBeNull();
      r.set(key, 'verdict');
      expect(r.get(key)).toBeNull();
    }
    expect(r.size()).toBe(0);
  });

  it('an empty session id produces no key', () => {
    expect(new StopGateShadowReplay<string>().keyFor('shadow', '', INPUT)).toBeNull();
  });

  it('an unhashable input is a fresh call, not a throw', () => {
    const r = new StopGateShadowReplay<string>();
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(r.keyFor('shadow', 's1', { evidenceMetadata: circular, untrustedContent: {} })).toBeNull();
  });

  it('a remembered verdict expires after the time limit', () => {
    let now = 1_000;
    const r = new StopGateShadowReplay<string>(() => now);
    const key = r.keyFor('shadow', 's1', INPUT);
    r.set(key, 'verdict-1');
    now += STOP_GATE_SHADOW_REPLAY_TTL_MS - 1;
    expect(r.get(key)).toBe('verdict-1');
    now += 1;
    expect(r.get(key)).toBeNull();
    expect(r.size()).toBe(0);
  });

  it('holds at most the cap, evicting the oldest', () => {
    const r = new StopGateShadowReplay<string>(Date.now, 2);
    const k1 = r.keyFor('shadow', 's1', INPUT);
    const k2 = r.keyFor('shadow', 's2', INPUT);
    const k3 = r.keyFor('shadow', 's3', INPUT);
    r.set(k1, 'a'); r.set(k2, 'b'); r.set(k3, 'c');
    expect(r.size()).toBe(2);
    expect(r.get(k1)).toBeNull();
    expect(r.get(k3)).toBe('c');
  });
});

// ── The real route ───────────────────────────────────────────────────

let dir = '';
let db: StopGateDb | null = null;
const servers: Server[] = [];

beforeEach(() => {
  _resetForTests();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-gate-shadow-replay-'));
});
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((r) => s.close(() => r()))));
  db?.close();
  db = null;
  _resetForTests();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/stop-gate-shadow-replay.test.ts:cleanup' });
});

/** Counts provider calls; returns `outcomes` in order (last one repeats). */
function countingAuthority(outcomes: AuthorityOutcome[]) {
  const state = { calls: 0 };
  const authority = {
    evaluate: async (): Promise<AuthorityOutcome> => outcomes[Math.min(state.calls++, outcomes.length - 1)],
    breakerState: () => ({ open: false, consecutiveFailures: 0, openUntil: 0, probeLeaseUntil: 0, firstOpenedAt: 0, suppressedCount: 0 }),
    timeBudget: () => ({ timeBudgetMs: 8_000, clientTimeoutMs: 8_000, llmTimeoutMs: 7_600, hookTimeoutMs: 8_500, breakerCooldownMs: 60_000 }),
  };
  return { authority, state };
}

const VERDICT: AuthorityOutcome = {
  ok: true,
  result: { decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidencePointer: {}, rationale: 'done', latencyMs: 40 } as never,
};

async function boot(authority: unknown): Promise<string> {
  db = new StopGateDb({ db: new Database(':memory:') });
  const app = express();
  app.use(express.json());
  app.use(authMiddleware('test-token', 'test-agent'));
  app.use(createRoutes({
    // developmentAgent false: the self-deferral soak is dark, so shadow answers synchronously.
    config: { authToken: 'test-token', stateDir: dir, projectDir: dir, projectName: 'echo', port: 0, developmentAgent: false },
    stateDir: dir,
    startTime: new Date(),
    unjustifiedStopGate: authority,
    stopCheckShadowDraw: () => true,
    stopGateDb: db,
  } as any));
  const server = app.listen(0);
  servers.push(server);
  await new Promise<void>((r) => server.once('listening', () => r()));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function post(url: string, sessionId: string, input: typeof INPUT = INPUT): Promise<Record<string, unknown>> {
  const res = await fetch(`${url}/internal/stop-gate/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    body: JSON.stringify({ sessionId, ...input }),
  });
  return await res.json() as Record<string, unknown>;
}

describe('stop-gate evaluate route — shadow replay wiring', () => {
  it('shadow: an identical second stop replays the verdict with no second provider call', async () => {
    const { authority, state } = countingAuthority([VERDICT]);
    const url = await boot(authority);
    setMode('shadow');
    const first = await post(url, 'sess-a');
    const second = await post(url, 'sess-a');
    expect(state.calls).toBe(1);
    expect(first).toMatchObject({ decision: 'allow', rule: 'U_LEGIT_COMPLETION' });
    expect(second).toMatchObject({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', latencyMs: 0 });
    // Telemetry is unchanged: each stop still leaves its row.
    expect(db!.recentEvents(10)).toHaveLength(2);
    const log = await (await fetch(`${url}/internal/stop-gate/log`, { headers: { Authorization: 'Bearer test-token' } })).json() as { shadowReplays: number };
    expect(log.shadowReplays).toBe(1);
  });

  it('shadow: a changed final message makes a fresh call', async () => {
    const { authority, state } = countingAuthority([VERDICT]);
    const url = await boot(authority);
    setMode('shadow');
    await post(url, 'sess-a');
    await post(url, 'sess-a', changed('actually, one more step'));
    expect(state.calls).toBe(2);
  });

  it('shadow: the same message from a different session makes a fresh call', async () => {
    const { authority, state } = countingAuthority([VERDICT]);
    const url = await boot(authority);
    setMode('shadow');
    await post(url, 'sess-a');
    await post(url, 'sess-b');
    expect(state.calls).toBe(2);
  });

  it('enforce: an identical second stop still makes a fresh call (live behaviour unchanged)', async () => {
    const { authority, state } = countingAuthority([VERDICT]);
    const url = await boot(authority);
    setMode('enforce');
    await post(url, 'sess-a');
    await post(url, 'sess-a');
    expect(state.calls).toBe(2);
  });

  it('a verdict remembered in shadow is not replayed after the mode turns to enforce', async () => {
    const { authority, state } = countingAuthority([VERDICT]);
    const url = await boot(authority);
    setMode('shadow');
    await post(url, 'sess-a');
    setMode('enforce');
    await post(url, 'sess-a');
    expect(state.calls).toBe(2);
  });

  it('shadow: a fail-open is never remembered, so the next identical stop is judged fresh', async () => {
    const { authority, state } = countingAuthority([
      { ok: false, failure: { kind: 'timeout', detail: '>8000ms', latencyMs: 8_000 } },
      VERDICT,
    ]);
    const url = await boot(authority);
    setMode('shadow');
    expect(await post(url, 'sess-a')).toMatchObject({ decision: 'allow', failOpen: 'timeout' });
    expect(await post(url, 'sess-a')).toMatchObject({ decision: 'allow', rule: 'U_LEGIT_COMPLETION' });
    expect(state.calls).toBe(2);
  });
});
