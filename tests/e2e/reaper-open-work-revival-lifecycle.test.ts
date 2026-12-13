/**
 * reaper-open-work-revival-cmt2813 — E2E lifecycle (a)-(d), composed the way
 * `instar server` composes the revival queue block (server.ts): the queue is
 * started at boot, the drainer is ALWAYS built, and the built-once part
 * (consumer assignments, the liveness reconciler, guard registrations) runs
 * through ResumeQueueLateInit — awaited at boot when the lock is held,
 * otherwise built by the drainer's tick at the first successful acquire. The
 * spawner is a stub; GET /autonomous/liveness goes through the real
 * createRoutes pipeline with the late-bound reconciler read through a getter,
 * as AgentServer wires it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ResumeQueue, type ResumeQueueEntry } from '../../src/monitoring/ResumeQueue.js';
import { ResumeQueueDrainer } from '../../src/monitoring/ResumeQueueDrainer.js';
import { ResumeQueueLateInit } from '../../src/monitoring/resumeQueueLateInit.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const KEY = 'e'.repeat(64);
const TICK = 60_000;
const STALE_MS = 5 * 60_000;

let tmpDir: string;
let stateDir: string;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-revival-e2e-'));
  stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/reaper-open-work-revival-lifecycle.test.ts' });
});

const lockPath = () => path.join(stateDir, 'state', 'resume-queue.lock');
const statePath = () => path.join(stateDir, 'state', 'resume-queue.json');

function waitingEntry(topicId: number, nowMs: number): ResumeQueueEntry {
  return {
    id: `rq-${topicId}`,
    queuedAt: new Date(nowMs - 60_000).toISOString(),
    stableKey: `topic:${topicId}`,
    sessionName: `s-${topicId}`,
    tmuxSession: `t-${topicId}`,
    topicId,
    resumeUuid: '11111111-1111-4111-8111-111111111111',
    cwd: tmpDir,
    priorityClass: 'interactive',
    reason: 'quota-shed',
    workEvidence: ['build-or-autonomous-active'],
    attempts: 0,
    status: 'queued',
  };
}

/** The queue block, composed as server.ts composes it. */
async function bootQueueBlock(opts: {
  clock: { ms: number };
  hostKey?: string;
  autoHealStaleHostLock: boolean;
  pidAlive?: (pid: number) => boolean;
  operatorStops?: Map<number, number>;
}) {
  const aggregated: Array<{ kind: string; detail: string }> = [];
  const spawned: number[] = [];
  const guards: string[] = [];
  let resumeQueuedForSession: (t: string) => boolean = () => false;
  let reconciler: { status: () => unknown; stop: () => void } | null = null;
  const operatorStops = opts.operatorStops ?? new Map<number, number>();

  const queue = new ResumeQueue(
    {
      stateDir,
      now: () => opts.clock.ms,
      hostname: () => 'this-mac',
      pidAlive: opts.pidAlive ?? (() => false),
      isStateDirHostLocal: () => true,
      isStateDirHostLocalAsync: async () => true,
      statDev: () => 1,
      allowSecondInstance: () => false,
      hostKey: opts.hostKey,
      raiseAggregated: (kind, detail) => aggregated.push({ kind, detail }),
      retryTickMs: TICK,
    },
    { dryRun: false, autoHealStaleHostLock: opts.autoHealStaleHostLock },
  );
  const queueStarted = queue.start();

  let lateInit: ResumeQueueLateInit | null = null;
  const drainer = new ResumeQueueDrainer(
    {
      queue,
      pressureTier: () => 'normal',
      canSpawnSession: () => true,
      sessionCountOk: () => true,
      migrationInFlight: () => false,
      liveSessionForTopic: () => false,
      currentResumeUuid: () => '11111111-1111-4111-8111-111111111111',
      topicOwnerElsewhere: () => false,
      topicBindingMatches: () => true,
      operatorStopSince: (topicId, sinceIso) => {
        const since = Number.isFinite(Date.parse(sinceIso)) ? Date.parse(sinceIso) : 0;
        return (operatorStops.get(topicId) ?? 0) > since;
      },
      jobCheck: () => ({ ok: true }),
      pathExists: () => true,
      respawnTopic: async (e) => { spawned.push(e.topicId!); return `respawned-${e.topicId}`; },
      triggerJob: async () => 'triggered',
      spawnAliveAfterGrace: async () => true,
      raiseAggregated: (kind, detail) => aggregated.push({ kind, detail }),
      audit: () => {},
      now: () => opts.clock.ms,
      lateInit: { run: () => lateInit?.run(), pending: () => lateInit?.pending() ?? ['consumer-assignments'] },
    },
    { requiredCalmTicks: 0, tier1Check: false },
  );
  lateInit = new ResumeQueueLateInit([
    { name: 'consumer-assignments', blocksDrain: true, run: () => { resumeQueuedForSession = (t) => queue.hasLiveQueuedEntryFor(t); } },
    {
      name: 'liveness-reconciler', blocksDrain: false,
      run: async () => { await Promise.resolve(); reconciler = { status: () => ({ enabled: true, conditions: [] }), stop: () => {} }; guards.push('monitoring.autonomousLivenessReconciler.enabled'); },
      onClosedAfterBuild: () => reconciler?.stop(),
    },
  ], { now: () => opts.clock.ms, baseMs: TICK });
  if (queueStarted) await lateInit.runAll();

  const ctx = {
    config: { projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [], getCoherenceJournal: () => undefined },
    resumeQueue: queue,
    resumeDrainer: drainer,
    get autonomousLivenessReconciler() { return reconciler; },
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));

  return {
    queue, drainer, lateInit, app, aggregated, spawned, guards, queueStarted,
    queued: (t: string) => resumeQueuedForSession(t),
    reconciler: () => reconciler,
  };
}

const settle = () => new Promise((r) => setImmediate(r));

describe('reaper-open-work-revival E2E lifecycle', () => {
  it('(a) a key-matched lock under another hostname with a dead pid and a fresh heartbeat: enabled at boot, entry spawned', async () => {
    const clock = { ms: Date.now() };
    fs.writeFileSync(statePath(), JSON.stringify({ version: 1, paused: false, entries: [waitingEntry(11, clock.ms)], tombstones: [] }));
    fs.writeFileSync(lockPath(), JSON.stringify({ pid: 99999, hostname: 'old-dhcp-name', hostKey: KEY }));
    const b = await bootQueueBlock({ clock, hostKey: KEY, autoHealStaleHostLock: false });
    expect(b.queueStarted).toBe(true);
    expect(b.queue.isDisabled()).toBeNull();
    expect(b.queued('t-11')).toBe(true);
    const r = await b.drainer.tick({ skipCalmTicks: true });
    expect(r.resumed).toBe(true);
    expect(b.spawned).toEqual([11]);
    b.lateInit.close();
    b.queue.stop();
  });

  it('(b) a foreign lock at boot; once removed the next tick acquires without a restart, spawns, and builds the reconciler', async () => {
    const clock = { ms: Date.now() };
    fs.writeFileSync(statePath(), JSON.stringify({ version: 1, paused: false, entries: [waitingEntry(12, clock.ms)], tombstones: [] }));
    fs.writeFileSync(lockPath(), JSON.stringify({ pid: 1, hostname: 'another-machine' }));
    const b = await bootQueueBlock({ clock, autoHealStaleHostLock: false });
    expect(b.queueStarted).toBe(false);
    expect(b.queued('t-12')).toBe(false); // the ladder still owns revivals while never acquired
    expect((await request(b.app).get('/autonomous/liveness')).status).toBe(503);

    SafeFsExecutor.safeUnlinkSync(lockPath(), { operation: 'e2e: foreign lock released' });
    expect((await b.drainer.tick()).blocked).toBe('initializing');
    await settle();
    expect(b.queue.isInitialized()).toBe(true);
    expect(b.queued('t-12')).toBe(true);
    const r = await b.drainer.tick({ skipCalmTicks: true });
    expect(r.resumed).toBe(true);
    expect(b.spawned).toEqual([12]);
    expect(b.reconciler()).not.toBeNull();
    expect(b.guards).toEqual(['monitoring.autonomousLivenessReconciler.enabled']);
    expect((await request(b.app).get('/autonomous/liveness')).status).toBe(200);
    b.lateInit.close();
    b.queue.stop();
  });

  it('(c) an owner stop on topic A, then a reap with work on topic B: B is spawned and the queue is never paused', async () => {
    const clock = { ms: Date.now() };
    const operatorStops = new Map<number, number>();
    const b = await bootQueueBlock({ clock, autoHealStaleHostLock: false, operatorStops });
    // The owner's stop on A: recorded + A's entries cancelled; no queue-wide pause.
    operatorStops.set(21, clock.ms);
    expect(b.queue.cancelByTopic(21)).toEqual({ cancelled: 0, refused: 0, unavailable: false });
    clock.ms += 1000;
    const enq = b.queue.considerEnqueue({
      sessionName: 's-22', tmuxSession: 't-22', topicId: 22,
      resumeUuid: '11111111-1111-4111-8111-111111111111', cwd: tmpDir,
      reason: 'quota-shed', disposition: 'terminal', origin: 'autonomous',
      workEvidence: ['build-or-autonomous-active'],
    });
    expect(enq.enqueued).toBe(true);
    const r = await b.drainer.tick({ skipCalmTicks: true });
    expect(r.resumed).toBe(true);
    expect(b.spawned).toEqual([22]);
    expect(b.queue.isPaused()).toBe(false);
    expect(JSON.parse(fs.readFileSync(statePath(), 'utf-8')).paused).toBe(false);
    b.lateInit.close();
    b.queue.stop();
  });

  it('(d) the 7 December lock: re-acquired through the stale bit between two backoff deadlines, item raised once at first detection', async () => {
    // Whole seconds, so file mtimes compare exactly.
    const t0 = Math.floor(Date.now() / 1000) * 1000;
    const clock = { ms: t0 };
    fs.writeFileSync(statePath(), JSON.stringify({ version: 1, paused: false, entries: [waitingEntry(31, t0)], tombstones: [] }));
    // No hostKey, a different hostname, a dead pid, a heartbeat 2 min 30 s old at boot.
    const heartbeat = t0 - 150_000;
    fs.writeFileSync(lockPath(), JSON.stringify({ pid: 99999, hostname: 'Justins-MacBook-Pro.local' }));
    fs.utimesSync(lockPath(), new Date(heartbeat), new Date(heartbeat));
    const b = await bootQueueBlock({ clock, hostKey: KEY, autoHealStaleHostLock: true });
    expect(b.queueStarted).toBe(false);
    const raisedAtBoot = b.aggregated.filter((a) => a.kind === 'lock-foreign-host').length;
    expect(raisedAtBoot).toBe(1);

    // Backoff deadlines at t0+1 min and t0+3 min; the heartbeat turns stale at t0+2.5 min.
    clock.ms = t0 + TICK;
    expect((await b.drainer.tick()).blocked).toBe('queue-disabled'); // backoff attempt, still fresh
    clock.ms = heartbeat + STALE_MS; // strictly between the two deadlines, exactly stale
    expect((await b.drainer.tick()).blocked).toBe('initializing'); // the stale bit made it takeable
    await settle();
    expect(b.queue.isInitialized()).toBe(true);
    expect(b.aggregated.filter((a) => a.kind === 'lock-foreign-host').length).toBe(raisedAtBoot); // quiet retries
    const r = await b.drainer.tick({ skipCalmTicks: true });
    expect(r.resumed).toBe(true);
    expect(b.spawned).toEqual([31]);
    b.lateInit.close();
    b.queue.stop();
  });

  it('(d, gate off) the same lock stays disabled with the not-healable text', async () => {
    const t0 = Math.floor(Date.now() / 1000) * 1000;
    const clock = { ms: t0 };
    fs.writeFileSync(lockPath(), JSON.stringify({ pid: 99999, hostname: 'Justins-MacBook-Pro.local' }));
    fs.utimesSync(lockPath(), new Date(t0 - 150_000), new Date(t0 - 150_000));
    const b = await bootQueueBlock({ clock, hostKey: KEY, autoHealStaleHostLock: false });
    for (let i = 0; i < 30; i++) {
      clock.ms += TICK;
      expect((await b.drainer.tick()).blocked).toBe('queue-disabled');
    }
    expect(b.queue.isDisabled()).toMatch(/will not recover by itself/);
    b.lateInit.close();
  });
});
