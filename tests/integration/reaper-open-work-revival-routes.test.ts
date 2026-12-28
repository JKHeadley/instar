/**
 * reaper-open-work-revival-cmt2813 D2/D3 through the real createRoutes
 * pipeline: a disabled queue's GET fields, the 409 `queue-disabled` answers
 * (checked first; a disabled drain makes no acquire attempt), the 503
 * retryable answer on a failed write, and the stop-all response
 * (`flagWritten`, `pendingPause: 'not-applied'` on a disabled queue).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ResumeQueue } from '../../src/monitoring/ResumeQueue.js';
import { ResumeQueueDrainer } from '../../src/monitoring/ResumeQueueDrainer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let tmpDir: string;
let stateDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-revival-routes-'));
  stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/reaper-open-work-revival-routes.test.ts' });
});

const lockPath = () => path.join(stateDir, 'state', 'resume-queue.lock');
const statePath = () => path.join(stateDir, 'state', 'resume-queue.json');

function disabledQueue(): ResumeQueue {
  fs.writeFileSync(lockPath(), JSON.stringify({ pid: 1, hostname: 'another-machine' }));
  const q = new ResumeQueue(
    { stateDir, hostname: () => 'this-machine', isStateDirHostLocal: () => true, statDev: () => 1 },
    { dryRun: false, autoHealStaleHostLock: false },
  );
  expect(q.start()).toBe(false);
  return q;
}

function liveQueue(): ResumeQueue {
  const q = new ResumeQueue({ stateDir, isStateDirHostLocal: () => true }, { dryRun: false });
  expect(q.start()).toBe(true);
  return q;
}

function drainerFor(queue: ResumeQueue): ResumeQueueDrainer {
  return new ResumeQueueDrainer({
    queue,
    pressureTier: () => 'normal',
    canSpawnSession: () => true,
    sessionCountOk: () => true,
    migrationInFlight: () => false,
    liveSessionForTopic: () => false,
    currentResumeUuid: () => null,
    topicOwnerElsewhere: () => false,
    topicBindingMatches: () => true,
    operatorStopSince: () => false,
    jobCheck: () => ({ ok: true }),
    pathExists: () => true,
    respawnTopic: async () => 'tmux-x',
    triggerJob: async () => 'triggered',
    spawnAliveAfterGrace: async () => true,
    raiseAggregated: () => {},
    audit: () => {},
  });
}

function appWith(queue: ResumeQueue, drainer: ResumeQueueDrainer | null, extra: Partial<RouteContext> = {}): express.Express {
  const ctx = {
    config: { projectName: 'test', projectDir: tmpDir, stateDir, port: 0, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [], getCoherenceJournal: () => undefined },
    resumeQueue: queue,
    resumeDrainer: drainer,
    startTime: new Date(),
    ...extra,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

function enqueue(queue: ResumeQueue, topicId = 42) {
  return queue.considerEnqueue({
    sessionName: `sess-${topicId}`,
    tmuxSession: `tmux-${topicId}`,
    topicId,
    resumeUuid: '11111111-1111-4111-8111-111111111111',
    cwd: tmpDir,
    reason: 'quota-shed',
    disposition: 'terminal',
    origin: 'autonomous',
    workEvidence: ['build-or-autonomous-active'],
  });
}

describe('a disabled queue over HTTP (D3)', () => {
  it('GET reports the on-disk view, refusedWhileDisabled and a plain disabled reason', async () => {
    fs.writeFileSync(statePath(), JSON.stringify({
      version: 1, paused: true, pauseReason: 'message-sentinel emergency stop',
      entries: [{ id: 'a', status: 'queued', topicId: 1 }, { id: 'b', status: 'queued', topicId: 2 }], tombstones: [],
    }));
    const queue = disabledQueue();
    enqueue(queue);
    const res = await request(appWith(queue, drainerFor(queue))).get('/sessions/resume-queue');
    expect(res.status).toBe(200);
    expect(res.body.disabled).toMatch(/^Revival queue disabled/);
    expect(res.body.disabled).not.toContain('another-machine');
    expect(res.body.entriesUnloaded).toBe(true);
    expect(res.body.onDiskEntryCount).toBe(2);
    expect(res.body.onDiskPaused).toBe(true);
    expect(res.body.onDiskPauseReason).toBe('message-sentinel emergency stop');
    expect(res.body.refusedWhileDisabled).toBe(1);
    expect(res.body.drainBlockedBy).toEqual([]);
    expect(typeof res.body.asOf).toBe('string');
  });

  it('cancel, requeue, resume and drain answer 409 queue-disabled; drain makes no acquire attempt', async () => {
    const queue = disabledQueue();
    const drainer = drainerFor(queue);
    const tick = vi.spyOn(drainer, 'tick');
    const retry = vi.spyOn(queue, 'retryInitialize');
    const app = appWith(queue, drainer);
    for (const [method, url] of [
      ['post', '/sessions/resume-queue/rq-1/cancel'],
      ['post', '/sessions/resume-queue/rq-1/requeue'],
      ['post', '/sessions/resume-queue/resume'],
      ['post', '/sessions/resume-queue/drain'],
    ] as const) {
      const res = await request(app)[method](url);
      expect(res.status, url).toBe(409);
      expect(res.body.error, url).toBe('queue-disabled');
      expect(res.body.detail, url).toMatch(/^Revival queue disabled/);
    }
    expect(tick).not.toHaveBeenCalled();
    expect(retry).not.toHaveBeenCalled();
  });

  it('a stop-all on a disabled queue writes nothing, keeps no pause, and says not-applied + flagWritten', async () => {
    const before = JSON.stringify({ version: 1, paused: false, entries: [{ id: 'a', status: 'queued', topicId: 1 }], tombstones: [] });
    fs.writeFileSync(statePath(), before);
    const queue = disabledQueue();
    let stopAllRecorded = 0;
    const app = appWith(queue, drainerFor(queue), { stopAllRecorder: () => { stopAllRecorded++; } } as Partial<RouteContext>);
    const res = await request(app).post('/autonomous/stop-all');
    expect(res.status).toBe(200);
    expect(res.body.pendingPause).toBe('not-applied');
    expect(res.body.flagWritten).toBe(true);
    expect(fs.existsSync(path.join(stateDir, 'autonomous-emergency-stop'))).toBe(true);
    expect(fs.readFileSync(statePath(), 'utf-8')).toBe(before);
    expect(queue.isPaused()).toBe(false);
    expect(stopAllRecorded).toBe(1);
    // The queue comes back unpaused.
    SafeFsExecutor.safeUnlinkSync(lockPath(), { operation: 'test: release foreign lock' });
    expect(queue.retryInitialize()).toBe(true);
    expect(queue.isPaused()).toBe(false);
    queue.stop();
  });
});

describe('a holding queue over HTTP (D2 write contract)', () => {
  it('a stop-all on a holding queue pauses and persists, with flagWritten and no pendingPause', async () => {
    const queue = liveQueue();
    const res = await request(appWith(queue, drainerFor(queue))).post('/autonomous/stop-all');
    expect(res.status).toBe(200);
    expect(res.body.flagWritten).toBe(true);
    expect(res.body.pendingPause).toBeUndefined();
    expect(JSON.parse(fs.readFileSync(statePath(), 'utf-8')).paused).toBe(true);
    queue.stop();
  });

  it('a stop-all whose write fails answers memory-only', async () => {
    const queue = liveQueue();
    const app = appWith(queue, drainerFor(queue));
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    const res = await request(app).post('/autonomous/stop-all');
    rename.mockRestore();
    expect(res.body.pendingPause).toBe('memory-only');
    expect(queue.isPaused()).toBe(true);
    queue.stop();
  });

  it('a cancel whose write fails answers 503 retryable and the entry stays as it was', async () => {
    const queue = liveQueue();
    const id = enqueue(queue).entry!.id;
    const app = appWith(queue, drainerFor(queue));
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    const res = await request(app).post(`/sessions/resume-queue/${id}/cancel`);
    rename.mockRestore();
    expect(res.status).toBe(503);
    expect(res.body.retryable).toBe(true);
    expect(queue.get(id)!.status).toBe('queued');
    const onDisk = JSON.parse(fs.readFileSync(statePath(), 'utf-8')) as { entries: Array<{ id: string; status: string }> };
    expect(onDisk.entries.find((e) => e.id === id)!.status).toBe('queued');
    queue.stop();
  });

  it('GET on a holding queue carries persistFailing and drainBlockedBy', async () => {
    const queue = liveQueue();
    const res = await request(appWith(queue, drainerFor(queue))).get('/sessions/resume-queue');
    expect(res.body.persistFailing).toBe(false);
    expect(res.body.drainBlockedBy).toEqual([]);
    expect(res.body.entriesUnloaded).toBeUndefined();
    queue.stop();
  });
});
