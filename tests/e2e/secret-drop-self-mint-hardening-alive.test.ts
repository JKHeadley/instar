// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 "feature is alive" test for Secret Drop self-mint hardening
 * (docs/specs/secret-drop-self-mint-hardening.md). Boots the REAL AgentServer (the
 * path server.ts uses, auth middleware included) and checks, on the production
 * pipeline: the keyless route admits this machine's own helper (201) and refuses a
 * rebound Host (403); the key-gated route mints as the agent (no receipt notice line);
 * a keyless mint naming a conversation carries the plain notice; and retrieve marks
 * the keyless drop unverified.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('Secret Drop self-mint hardening — alive on the production path', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let port: number;
  const AUTH = 'test-e2e-self-mint';
  const told: Array<{ session: string; line: string }> = [];
  let stopped = false;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'self-mint-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    const config = {
      projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 10000, version: '0.0.0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {},
      secrets: { forceFileKey: true },
    } as unknown as InstarConfig;
    fs.writeFileSync(path.join(stateDir, 'topic-session-registry.json'), JSON.stringify({ topicToSession: { 77: 'sess-e2e' }, topicToName: {} }));
    const sessionManager = {
      listRunningSessions: () => [], getSession: () => null, isSessionAlive: (s: string) => s === 'sess-e2e',
      injectPasteNotification: (session: string, line: string) => { told.push({ session, line }); return line; },
    };
    server = new AgentServer({ config, sessionManager: sessionManager as never, state: new StateManager(stateDir), promiseStopHolds: () => stopped });
    await server.start();
    const httpServer = (server as unknown as { server?: { address(): AddressInfo | string | null } }).server;
    const addr = httpServer?.address();
    port = typeof addr === 'object' && addr ? addr.port : 0;
  });

  afterAll(async () => {
    await server?.stop?.();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/secret-drop-self-mint-hardening-alive.test.ts' });
  });

  async function post(p: string, body: unknown, headers: Record<string, string> = {}) {
    return fetch(`http://127.0.0.1:${port}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  }

  it('the keyless route admits this machine\'s helper (201) and refuses a rebound Host (403)', async () => {
    expect(port).toBeGreaterThan(0);
    const ok = await post('/threadline/secrets/request', { label: 'alive', topicId: 77 });
    expect(ok.status).toBe(201);
    const okBody = await ok.json() as { token: string; receiptNotice?: string; notice?: string };
    expect(okBody.receiptNotice).toBe('disabled');
    expect(okBody.notice).toMatch(/restart/i);
    // fetch drops a custom Host header, so send this one with node:http as a rebound page would.
    const reboundStatus = await new Promise<number>((resolve, reject) => {
      const r = http.request({ host: '127.0.0.1', port, path: '/threadline/secrets/request', method: 'POST',
        headers: { Host: `attacker.example:${port}`, 'Content-Type': 'application/json' } }, (res) => { res.resume(); resolve(res.statusCode ?? 0); });
      r.on('error', reject);
      r.end(JSON.stringify({ label: 'x' }));
    });
    expect(reboundStatus).toBe(403);

    const got = await request(server.getApp()).get('/secrets/pending').set('Authorization', `Bearer ${AUTH}`);
    expect(got.status).toBe(200);
    const row = (got.body.pending as Array<{ token: string; origin: string; topicId?: number }>).find((p) => p.token === okBody.token)!;
    expect(row.origin).toBe('unverified');
    expect(row.topicId).toBeUndefined();
  });

  it('the key-gated route mints as the agent: the request keeps its conversation', async () => {
    const res = await post('/secrets/request', { label: 'mine', topicId: 77 }, { Authorization: `Bearer ${AUTH}` });
    expect(res.status).toBe(201);
    const body = await res.json() as { token: string; receiptNotice?: string; expiresIn: number };
    expect(body.receiptNotice).toBeUndefined();
    expect(body.expiresIn).toBe(60 * 60_000); // asked in a conversation: one hour
    const got = await request(server.getApp()).get('/secrets/pending').set('Authorization', `Bearer ${AUTH}`);
    const row = (got.body.pending as Array<{ token: string; origin: string; topicId?: number }>).find((p) => p.token === body.token)!;
    expect(row.origin).toBe('verified');
    expect(row.topicId).toBe(77);
  });

  it('a form that ran out unused gives the session that asked one line, and none after a stop', async () => {
    const askAndOpenTooLate = async () => {
      const res = await post('/secrets/request', { label: 'Door code', topicId: 77, ttlMs: 60_000 }, { Authorization: `Bearer ${AUTH}` });
      const { token } = await res.json() as { token: string };
      vi.setSystemTime(Date.now() + 61_000);
      for (let i = 0; i < 2; i++) expect((await fetch(`http://127.0.0.1:${port}/secrets/drop/${token}`)).status).toBe(410);
      return token;
    };
    told.length = 0;
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const token = await askAndOpenTooLate();
      const about = told.filter((t) => t.line.includes('[secret-drop-expired]') && t.line.includes('Door code'));
      expect(about).toHaveLength(1);
      expect(about[0].session).toBe('sess-e2e');
      expect(about[0].line).not.toContain(token);
      told.length = 0;
      stopped = true;
      await askAndOpenTooLate();
      expect(told).toEqual([]);
    } finally { vi.useRealTimers(); stopped = false; }
  });
});
