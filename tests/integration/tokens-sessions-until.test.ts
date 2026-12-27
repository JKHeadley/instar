/**
 * Integration test: GET /tokens/sessions accepts an optional `until` (epoch ms)
 * so older small sessions are reachable when recent large ones fill `limit`
 * (fb-e0f0112c-bc5). Uses supertest + createRoutes on a real in-memory TokenLedger.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { TokenLedger } from '../../src/monitoring/TokenLedger.js';

function line(requestId: string, sessionId: string, tokens: number, ts: string): string {
  return JSON.stringify({
    type: 'assistant', sessionId, cwd: '/tmp/agent', timestamp: ts, uuid: 'u-' + requestId, requestId,
    message: { id: 'm-' + requestId, model: 'claude-opus-4-7', usage: { input_tokens: tokens, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, service_tier: 'standard' } },
  });
}

function ctxWithLedger(ledger: TokenLedger): RouteContext {
  return {
    config: { projectName: 'test', projectDir: '/tmp', stateDir: '/tmp/.instar', port: 0, sessions: {} as any, scheduler: {} as any } as any,
    sessionManager: { listRunningSessions: () => [] } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null,
    tokenLedger: ledger,
    startTime: new Date(),
  } as unknown as RouteContext;
}

describe('GET /tokens/sessions until (integration)', () => {
  let ledger: TokenLedger;
  let app: express.Express;
  const since = Date.parse('2026-11-19T00:00:00.000Z');

  beforeEach(() => {
    ledger = new TokenLedger({ dbPath: ':memory:', claudeProjectsDir: '/nonexistent' });
    ledger.ingestLine(line('o1', 'old-small', 3, '2026-11-20T10:00:00.000Z'));
    ledger.ingestLine(line('n1', 'new-big-1', 1000, '2026-11-28T10:00:00.000Z'));
    ledger.ingestLine(line('n2', 'new-big-2', 800, '2026-11-28T11:00:00.000Z'));
    app = express();
    app.use(express.json());
    app.use('/', createRoutes(ctxWithLedger(ledger)));
  });

  afterEach(() => ledger.close());

  it('without until, the old small session falls past the limit (unchanged behaviour)', async () => {
    const res = await request(app).get(`/tokens/sessions?limit=2&since=${since}`);
    expect(res.status).toBe(200);
    expect(res.body.untilMs).toBeNull();
    expect(res.body.sessions.map((s: { sessionId: string }) => s.sessionId)).toEqual(['new-big-1', 'new-big-2']);
  });

  it('with until, the older window is reachable and echoed back', async () => {
    const until = Date.parse('2026-11-21T00:00:00.000Z');
    const res = await request(app).get(`/tokens/sessions?limit=2&since=${since}&until=${until}`);
    expect(res.status).toBe(200);
    expect(res.body.untilMs).toBe(until);
    expect(res.body.sessions).toHaveLength(1);
    expect(res.body.sessions[0]).toMatchObject({ sessionId: 'old-small', totalTokens: 3 });
  });

  it('a malformed until is ignored rather than refused', async () => {
    const res = await request(app).get(`/tokens/sessions?limit=5&since=${since}&until=yesterday`);
    expect(res.status).toBe(200);
    expect(res.body.untilMs).toBeNull();
    expect(res.body.sessions).toHaveLength(3);
  });

  it('answers by-project from a file-backed ledger without using the server-thread query', async () => {
    const dir = fs.mkdtempSync(path.join('/tmp', 'token-route-worker-'));
    const dbPath = path.join(dir, 'ledger.db');
    const fileLedger = new TokenLedger({ dbPath, claudeProjectsDir: '/nonexistent' });
    fileLedger.ingestLine(line('project-1', 'project-session', 7, '2026-11-20T10:00:00.000Z'));
    vi.spyOn(fileLedger, 'byProject').mockImplementation(() => { throw new Error('server-thread project query used'); });
    const fileApp = express();
    fileApp.use(express.json());
    fileApp.use('/', createRoutes(ctxWithLedger(fileLedger)));
    const res = await request(fileApp).get('/tokens/by-project?since=0');
    expect(res.status).toBe(200);
    expect(res.body.projects).toHaveLength(1);
    fileLedger.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/tokens-sessions-until.test.ts:cleanup' });
  }, 30_000);

});
