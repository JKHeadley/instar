// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 E2E "feature is alive" test for planned gaps (src/localVerify/PlannedGapStore.ts).
 *
 * Boots the REAL AgentServer on the production init path and proves:
 *   - GET /local-verify/planned-gaps answers 200 (not 503) behind the bearer gate, and 401 without it;
 *   - lifecycle: a gap booked through the store with a delivered booking message shows as live with
 *     its purpose; the store's admission decision blocks a PR run on that machine and lets `main`
 *     through; an early release ends it on the route and in the decision at once.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PlannedGapStore, messageStoreApprovalResolver } from '../../src/localVerify/PlannedGapStore.js';

const MIN = 60_000;
const BOOKER = 'turns-session';
const MACHINE = 'm_peer1';

describe('planned gaps — E2E lifecycle (feature is alive)', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let app: express.Express;
  const AUTH = 'test-e2e-planned-gaps';
  const auth = () => ({ Authorization: `Bearer ${AUTH}` });

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-planned-gaps-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    const config: InstarConfig = {
      projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 10000, version: '0.0.0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], updates: {},
      monitoring: { localVerify: { plannedGaps: { bookerSession: BOOKER } } },
    } as unknown as InstarConfig;
    server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never, state: new StateManager(stateDir) });
    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/local-verify-planned-gaps-alive.test.ts' });
  });

  it('Phase 1: the route is alive (200, not 503) and behind the bearer gate', async () => {
    const res = await request(app).get('/local-verify/planned-gaps').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.error).toBeUndefined();
    expect(res.body).toMatchObject({ gaps: [], ignored: [], heldBack: [] });
    const anon = await request(app).get('/local-verify/planned-gaps');
    expect(anon.status).toBe(401);
  });

  it('lifecycle: book, block a PR run but not main, release early', async () => {
    const store = new PlannedGapStore({
      stateDir,
      resolveApproval: messageStoreApprovalResolver(stateDir),
      policy: () => ({ bookerSession: BOOKER }),
    });
    const start = Math.floor((Date.now() - 2 * MIN) / 1000) * 1000;
    const booked = store.book({
      id: 'PG-e2e', machine: MACHINE, startAt: start, purpose: 'Archive recheck window', bookedBy: BOOKER,
      approvalMessageId: 'msg-e2e', durationMinutes: 20, durationSource: 'measured: last archive run', marginMinutes: 10,
    });
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;
    const msgDir = path.join(stateDir, 'messages', 'store');
    fs.mkdirSync(msgDir, { recursive: true });
    fs.writeFileSync(path.join(msgDir, 'msg-e2e.json'), JSON.stringify({
      schemaVersion: 1,
      message: { id: 'msg-e2e', from: { agent: 'e2e', session: BOOKER, machine: 'm_studio' }, to: { agent: 'e2e', session: 'x', machine: 'local' }, type: 'handoff', priority: 'high', subject: 'Booked', body: `BOOK PG-e2e\non ${MACHINE}: ${booked.gap.startAt} to ${booked.gap.endAt}, drain from ${booked.gap.drainFrom}`, createdAt: new Date().toISOString() },
      delivery: { phase: 'delivered', transitions: [], attempts: 1 },
    }));

    let res = await request(app).get('/local-verify/planned-gaps').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.gaps).toEqual([expect.objectContaining({ id: 'PG-e2e', state: 'live', purpose: 'Archive recheck window', marginMinutes: 10 })]);

    expect(store.isAdmissionBlocked({ machine: MACHINE, now: Date.now() })).toMatchObject({ blocked: true, gapId: 'PG-e2e', phase: 'window' });
    expect(store.isAdmissionBlocked({ machine: MACHINE, now: Date.now(), isMain: true })).toEqual({ blocked: false });

    const released = store.release('PG-e2e', Date.now() - 1000);
    expect(released.ok).toBe(true);
    expect(store.isAdmissionBlocked({ machine: MACHINE, now: Date.now() })).toEqual({ blocked: false });
    res = await request(app).get('/local-verify/planned-gaps').set(auth());
    expect(res.body.gaps).toEqual([]);
  });
});
