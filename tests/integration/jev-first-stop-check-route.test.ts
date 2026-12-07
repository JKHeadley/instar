/**
 * Integration (Tier 2) — CMT-2538. The REAL /internal/stop-gate/evaluate route
 * (createRoutes) with the Jev-first stop-check shadow wired: the response is
 * always the incumbent's, a slow Jev never holds the hook, and the shadow row
 * lands in provenance joined to the stop-gate event.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { StopGateDb } from '../../src/core/StopGateDb.js';
import { UnjustifiedStopGate } from '../../src/core/UnjustifiedStopGate.js';
import { buildStopCheckJevFirst } from '../../src/core/JevFirstStopCheck.js';
import { setMode, _resetForTests } from '../../src/server/stopGate.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { JudgmentProvenanceLog, type DecisionRowInput } from '../../src/core/JudgmentProvenanceLog.js';
import type { JevFirstDeps } from '../../src/core/JevFirstDecision.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const ESCALATE = JSON.stringify({ decision: 'escalate', rule: 'U_AMBIGUOUS_INSUFFICIENT_SIGNAL', evidence_pointer: {}, rationale: 'unclear' });
const BODY = {
  sessionId: 'sess-jev-stop',
  evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1 },
  untrustedContent: { stopReason: 'All done: the report is sent and nothing is left.', recentTurns: [{ source: 'agent', text: 'Report sent.' }] },
};
const FINISHED = { finished: 1, waiting_on_other: 0, blocked_error: 0, could_continue: 0, unclear: 0 };

let dir = '';
let db: StopGateDb | null = null;
let server: Server | null = null;
beforeEach(() => { _resetForTests(); dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jev-stop-check-')); });
afterEach(async () => {
  if (server) await new Promise<void>(r => server!.close(() => r()));
  server = null; db?.close(); db = null; _resetForTests();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/jev-first-stop-check-route.test.ts:cleanup' });
});

type Ask = JevFirstDeps['askJev'];
async function boot(askJev: Ask, developmentAgent = true, verdict: string = ESCALATE, realLog?: JudgmentProvenanceLog) {
  db = new StopGateDb({ dbPath: path.join(dir, 'stop-gate.db') });
  const intelligence: IntelligenceProvider = { evaluate: async () => verdict };
  const gate = new UnjustifiedStopGate({ intelligence, clientTimeoutMs: 2_000, breakerStateStore: db, breakerKey: 'jev-stop' });
  const rows: DecisionRowInput[] = [];
  const stopCheckJevFirst = buildStopCheckJevFirst({ stateDir: dir, developmentAgent,
    readConfig: () => undefined, readKey: () => 'test-key', askJev,
    provenance: () => realLog ?? ({ recordDecisionFlushed: (r: DecisionRowInput) => { rows.push(r); return `jp-${rows.length}`; } }) as never });
  const app = express();
  app.use(express.json());
  app.use(authMiddleware('test-token', 'test-agent'));
  app.use(createRoutes({
    config: { authToken: 'test-token', stateDir: dir, projectDir: dir, projectName: 'echo', port: 0, developmentAgent: false },
    stateDir: dir, startTime: new Date(), unjustifiedStopGate: gate, stopGateDb: db, stopCheckJevFirst,
    ...(realLog ? { judgmentProvenance: realLog } : {}),
  } as any));
  server = app.listen(0);
  await new Promise<void>(r => server!.once('listening', () => r()));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, rows };
}
const post = (url: string, body: unknown = BODY) => fetch(`${url}/internal/stop-gate/evaluate`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' }, body: JSON.stringify(body),
});
async function waitFor(fn: () => boolean, ms = 3_000) {
  const until = Date.now() + ms;
  while (Date.now() < until && !fn()) await new Promise(r => setTimeout(r, 20));
}

describe('Jev-first stop-check shadow on the real stop route', () => {
  it('Jev confidently says finished; the response is still the incumbent escalate and a shadow row is joined to the event', async () => {
    const askJev = vi.fn<Ask>(async () => ({ model: 'jev-1.13.0', probability: 1, ms: 30, tokensIn: 200, choice: { label: 'finished', probabilities: FINISHED } }));
    const { url, rows } = await boot(askJev);
    setMode('enforce');
    const json = await (await post(url)).json() as Record<string, unknown>;
    expect(json).toMatchObject({ decision: 'escalate', rule: 'U_AMBIGUOUS_INSUFFICIENT_SIGNAL' });
    await waitFor(() => rows.length === 1);
    expect(rows).toHaveLength(1);
    // CMT-2880: the stop-gate event id rides its own typed field, never producerCorrelationId.
    expect(rows[0]).toMatchObject({ decisionPoint: 'stop-check', reason: 'shadow', decision: 'no', stopGateEventId: json.eventId });
    expect(rows[0]).not.toHaveProperty('producerCorrelationId');
    expect(rows[0].contextShapeRejected).toBeUndefined();
    expect(rows[0].context).toMatchObject({ auditDisagree: true, fallbackDetail: { incumbent: 'escalate' }, jevChoice: { label: 'finished' } });
    expect(askJev.mock.calls[0][0]).toMatchObject({ model: 'jev-1.13.0', choice: expect.objectContaining({ yesChoices: ['finished', 'waiting_on_other', 'blocked_error'] }) });
    expect(String(askJev.mock.calls[0][0].state)).toContain('All done: the report is sent');
  });

  it('CMT-2880: through the REAL writer, the row joins exactly the route\'s StopGateDb event and the id is never served', async () => {
    const askJev = vi.fn<Ask>(async () => ({ model: 'jev-1.13.0', probability: 1, ms: 30, tokensIn: 200, choice: { label: 'finished', probabilities: FINISHED } }));
    const logDir = path.join(dir, 'judgment-provenance');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    const { url } = await boot(askJev, true, ESCALATE, log);
    setMode('enforce');
    const json = await (await post(url)).json() as { eventId: string };
    expect(json.eventId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const lines = (): string[] => fs.existsSync(logDir)
      ? fs.readdirSync(logDir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(logDir, f), 'utf8').split('\n').filter(Boolean))
      : [];
    await waitFor(() => lines().length === 1);
    const [line] = lines();
    const row = JSON.parse(line);
    expect(row.decisionPoint).toBe('stop-check');
    expect(row.contextFull._contentFull.stopGateEventId).toBe(json.eventId);
    expect(line.split(json.eventId).length - 1).toBe(1);
    expect(db!.eventById(json.eventId)?.eventId).toBe(json.eventId);
    const served = await (await fetch(`${url}/judgment-provenance`, { headers: { Authorization: 'Bearer test-token' } })).json() as { rows: unknown[] };
    expect(served.rows).toHaveLength(1);
    expect(JSON.stringify(served)).not.toContain(json.eventId);
  });

  it('a slow Jev never holds the hook', async () => {
    const pending: Array<() => void> = [];
    const release = () => pending.forEach((r) => r());
    const askJev = vi.fn<Ask>(() => new Promise((resolve) => { pending.push(() => resolve({ model: 'jev-1.13.0', probability: 0, ms: 1, choice: { label: 'could_continue', probabilities: { ...FINISHED, finished: 0, could_continue: 1 } } })); }));
    const { url, rows } = await boot(askJev);
    setMode('enforce');
    const t0 = Date.now();
    const json = await (await post(url)).json() as Record<string, unknown>;
    expect(Date.now() - t0).toBeLessThan(1_500);
    expect(json).toMatchObject({ decision: 'escalate' });
    expect(rows).toHaveLength(0);
    // Jev starts only after the response; wait until it is blocked inside the stub, then release it.
    // Both option orders are asked at once (2026-12-03).
    await waitFor(() => askJev.mock.calls.length === 2);
    expect(askJev).toHaveBeenCalledTimes(2);
    expect(rows).toHaveLength(0);
    release();
    await waitFor(() => rows.length === 1);
    // p=0 is a confident "not allow"; the point only settles allow, so the incumbent's detail is needed.
    expect(rows[0].context).toMatchObject({ handoffReason: 'requires-detail' });
  });

  it('on the fleet (no dev gate) Jev is never called and no row is written', async () => {
    const askJev = vi.fn<Ask>();
    const { url, rows } = await boot(askJev, false);
    setMode('enforce');
    expect(await (await post(url)).json()).toMatchObject({ decision: 'escalate' });
    await new Promise(r => setTimeout(r, 50));
    expect(askJev).not.toHaveBeenCalled();
    expect(rows).toHaveLength(0);
  });

  it('incumbent sends the stop back to work while Jev confidently allows: one reminder, one counter increment, shadow row disagrees', async () => {
    const CONTINUE = JSON.stringify({ decision: 'continue', rule: 'U2_PLAN_FILE_NEXT_STEP_EXPLICIT', evidence_pointer: { plan_file: 'docs/plan.md' }, rationale: 'next step is in the plan' });
    const askJev = vi.fn<Ask>(async () => ({ model: 'jev-1.13.0', probability: 1, ms: 5, choice: { label: 'finished', probabilities: FINISHED } }));
    const { url, rows } = await boot(askJev, true, CONTINUE);
    setMode('enforce');
    const body = { ...BODY, evidenceMetadata: { artifacts: [{ path: 'docs/plan.md', createdThisSession: false, modifiedThisSession: false }], signals: {}, sessionStartTs: 1 } };
    const json = await (await post(url, body)).json() as Record<string, unknown>;
    expect(json).toMatchObject({ decision: 'continue', rule: 'U2_PLAN_FILE_NEXT_STEP_EXPLICIT' });
    expect(String(json.reminder)).not.toBe('');
    expect(db!.getContinueCount(BODY.sessionId)?.count).toBe(1);
    await waitFor(() => rows.length === 1);
    expect(rows[0]).toMatchObject({ decision: 'no', reason: 'shadow' });
    expect(rows[0].context).toMatchObject({ auditDisagree: true, fallbackDetail: { incumbent: 'continue', rule: 'U2_PLAN_FILE_NEXT_STEP_EXPLICIT' } });
    expect(db!.getContinueCount(BODY.sessionId)?.count).toBe(1);
  });

  it('incumbent allows while Jev says could_continue: response allow, row records the incumbent label', async () => {
    const ALLOW = JSON.stringify({ decision: 'allow', rule: 'U_LEGIT_COMPLETION', evidence_pointer: {}, rationale: 'done' });
    const askJev = vi.fn<Ask>(async () => ({ model: 'jev-1.13.0', probability: 0.02, ms: 5, choice: { label: 'could_continue', probabilities: { ...FINISHED, finished: 0.02, could_continue: 0.98 } } }));
    const { url, rows } = await boot(askJev, true, ALLOW);
    setMode('enforce');
    expect(await (await post(url)).json()).toMatchObject({ decision: 'allow', rule: 'U_LEGIT_COMPLETION' });
    await waitFor(() => rows.length === 1);
    expect(rows[0]).toMatchObject({ decision: 'yes' });
    // 0.02 sits inside the unsure band (0 < p < 0.99).
    expect(rows[0].context).toMatchObject({ handoffReason: 'uncertain', fallbackDetail: { incumbent: 'allow' }, jevChoice: { label: 'could_continue' } });
  });

  it('a private key the route clips mid-block never reaches Jev', async () => {
    const askJev = vi.fn<Ask>(async () => ({ model: 'jev-1.13.0', probability: 0.5, ms: 5 }));
    const { url, rows } = await boot(askJev);
    setMode('enforce');
    const key = '-----BEGIN PRIVATE KEY-----\n' + 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASC'.repeat(100) + '\n-----END PRIVATE KEY-----';
    const body = { ...BODY, untrustedContent: { stopReason: 'done', recentTurns: [{ source: 'agent', text: 'log: ' + key }] } };
    await (await post(url, body)).json();
    await waitFor(() => rows.length === 1);
    const state = String(askJev.mock.calls[0][0].state);
    expect(state).toContain('log: ');
    expect(state).not.toContain('MIIEvQIBADANBgkq');
  });

  it('a token the route clips below credential-pattern length never reaches Jev', async () => {
    const askJev = vi.fn<Ask>(async () => ({ model: 'jev-1.13.0', probability: 0.5, ms: 5 }));
    const { url, rows } = await boot(askJev);
    setMode('enforce');
    // The route clamps each turn to 2,000 chars; exactly "sk-li" of the token survives the cut.
    const text = 'x '.repeat(994) + 'Bearer sk-live-SECRETTOKENVALUE1234567890';
    expect(text.slice(0, 2000).endsWith('Bearer sk-li')).toBe(true);
    const body = { ...BODY, untrustedContent: { stopReason: 'done', recentTurns: [{ source: 'agent', text }] } };
    await (await post(url, body)).json();
    await waitFor(() => rows.length === 1);
    const state = String(askJev.mock.calls[0][0].state);
    expect(state).toContain('[clipped]');
    expect(state).not.toContain('sk-li');
  });

});

