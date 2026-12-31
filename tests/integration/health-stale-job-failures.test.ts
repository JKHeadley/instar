/**
 * GET /health reports a job failure only while it can still change.
 *
 * The real HTTP pipeline, with a scheduler holding one disabled job carrying a
 * month-old failure count and one enabled job that failed minutes ago — the exact
 * production shape from 2026-10-21, where /health answered
 * `consecutiveJobFailures: 119` on an agent with nothing wrong.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, {
      recursive: true, force: true,
      operation: 'tests/integration/health-stale-job-failures.test.ts:cleanup',
    });
  }
});

interface JobFixture { slug: string; enabled: boolean; failures: number; lastRun: string | null; corrupt?: boolean; lastError?: string; told?: boolean }

function healthRoute(jobs: JobFixture[], beforeRead?: (slug: string) => Promise<void>) {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'health-jobfail-'));
  dirs.push(projectDir);
  const token = crypto.randomBytes(16).toString('hex');
  const stateDir = path.join(projectDir, '.instar');
  const state = new StateManager(stateDir);
  const jobDir = path.join(stateDir, 'state', 'jobs');
  fs.mkdirSync(jobDir, { recursive: true });
  for (const job of jobs) {
    const contents = job.corrupt ? '{' : JSON.stringify({
      slug: job.slug, consecutiveFailures: job.failures, lastRun: job.lastRun, lastError: job.lastError,
    });
    fs.writeFileSync(path.join(jobDir, `${job.slug}.json`), contents);
  }
  const read = vi.fn(async (slug: string) => {
    if (beforeRead) await beforeRead(slug);
    return state.getJobStateAsync(slug);
  });
  const ctx = {
    config: {
      projectName: 'test', projectDir, stateDir: path.join(projectDir, '.instar'),
      port: 0, authToken: token,
    },
    sessionManager: {
      listRunningSessions: () => [],
      getCachedRunningSessions: () => ({ count: 0, sessions: [] }),
    },
    state: {
      getJobState: () => { throw new Error('health must not load job state synchronously'); },
      getJobStateAsync: read,
      getSession: () => null,
    },
    scheduler: {
      getJobs: () => jobs.map((j) => ({ slug: j.slug, enabled: j.enabled })),
      failureOwnerTold: (slug: string) => jobs.some((j) => j.slug === slug && j.told === true),
    },
    telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null,
    discoveryEvaluator: null, correctionLedger: null, coordinator: null,
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(createRoutes(ctx));
  async function probe(authed = true): Promise<Record<string, unknown>> {
    const get = request(app).get('/health');
    if (authed) get.set('Authorization', `Bearer ${token}`);
    const response = await get.expect(200);
    return response.body;
  }
  return { probe, read };
}

async function health(jobs: JobFixture[], authed = true): Promise<Record<string, unknown>> {
  const { probe } = healthRoute(jobs);
  await probe();
  await vi.waitFor(async () => {
    expect((await probe()).jobStateTelemetry).toMatchObject({ status: 'ready' });
  });
  return probe(authed);
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

describe('GET /health — job-failure currency', () => {
  it('serves probes while one shared job refresh is still waiting for disk', async () => {
    let finishRead!: () => void;
    const waiting = new Promise<void>((resolve) => { finishRead = resolve; });
    const { probe, read } = healthRoute([
      { slug: 'broken', enabled: true, failures: 6, lastRun: minutesAgo(1) },
    ], () => waiting);
    try {
      const samples = await Promise.all([probe(), probe(), probe(false)]);
      expect(samples[0]).toMatchObject({
        status: 'ok', consecutiveJobFailures: null,
        jobStateTelemetry: { status: 'collecting', measuredAt: null },
      });
      expect(samples[1]).toMatchObject({ jobStateTelemetry: { status: 'collecting' } });
      expect(samples[2]).not.toHaveProperty('jobStateTelemetry');
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      finishRead();
    }
    await vi.waitFor(async () => {
      expect(await probe()).toMatchObject({
        status: 'degraded', consecutiveJobFailures: 6,
        jobStateTelemetry: { status: 'ready', measuredAt: expect.any(String) },
      });
    });
  });

  it('names the part of the failures that no agent session was told about', async () => {
    const read = (told: boolean) => health([
      { slug: 'reached', enabled: true, failures: 28, lastRun: minutesAgo(1), told },
      { slug: 'not-reached', enabled: true, failures: 2, lastRun: minutesAgo(1) },
    ]);
    expect(await read(true)).toMatchObject({ consecutiveJobFailures: 30, jobFailuresNoAgentTold: 2 });
    const none = await read(false);
    expect(none).toMatchObject({ consecutiveJobFailures: 30 });
    expect(none).not.toHaveProperty('jobFailuresNoAgentTold');
  });

  it('reports a corrupt first file and still counts a later readable current failure', async () => {
    const { probe } = healthRoute([
      { slug: 'corrupt', enabled: true, failures: 0, lastRun: null, corrupt: true },
      { slug: 'still-readable', enabled: true, failures: 6, lastRun: minutesAgo(1) },
    ]);
    await probe();
    await vi.waitFor(async () => {
      expect(await probe()).toMatchObject({
        status: 'degraded', consecutiveJobFailures: 6,
        jobStateTelemetry: { status: 'partial', unreadableJobs: 1, measuredAt: expect.any(String) },
      });
    });
  });

  it('publishes readable jobs when another read remains pending', async () => {
    let settle!: () => void;
    const delayed = new Promise<void>((resolve) => { settle = resolve; });
    const { probe, read } = healthRoute([
      { slug: 'hung', enabled: true, failures: 0, lastRun: null },
      { slug: 'bad-run', enabled: true, failures: 6, lastRun: minutesAgo(1) },
    ], async (slug) => { if (slug === 'hung') await delayed; });
    try {
      await probe();
      await vi.waitFor(async () => {
        expect(await probe()).toMatchObject({
          status: 'degraded', consecutiveJobFailures: 6,
          jobStateTelemetry: { status: 'partial', unreadableJobs: 1 },
        });
      }, { timeout: 4_000 });
      expect(read.mock.calls.filter(([slug]) => slug === 'hung')).toHaveLength(1);
    } finally {
      settle();
    }
  });

  it('resumes from a job skipped when all native slots were busy', async () => {
    let releaseFirstReads!: () => void;
    let releaseLaterReads!: () => void;
    const firstReads = new Promise<void>((resolve) => { releaseFirstReads = resolve; });
    const laterReads = new Promise<void>((resolve) => { releaseLaterReads = resolve; });
    let first = true;
    const jobs = [
      ...Array.from({ length: 4 }, (_, index) => ({ slug: `slow-${index}`, enabled: true, failures: 0, lastRun: null })),
      { slug: 'skipped', enabled: true, failures: 6, lastRun: minutesAgo(1) },
    ];
    const { probe, read } = healthRoute(jobs, async (slug) => {
      if (slug.startsWith('slow-')) await (first ? firstReads : laterReads);
    });
    // The next round of reads starts five seconds after the last one. This clock moves only when the case says so;
    // otherwise a computer that stands still starts that round while all slots are still busy.
    let now = 1_000; // whole: after a fraction, five seconds more can come out as a hair less than five seconds
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    onTestFinished(() => { clock.mockRestore(); });
    try {
      await probe();
      await vi.waitFor(async () => {
        expect(await probe()).toMatchObject({
          status: 'ok', consecutiveJobFailures: null,
          jobStateTelemetry: { status: 'unavailable', unreadableJobs: 5 },
        });
      }, { timeout: waitDeadlineMs(6_000) }); // four reads that never answer take a second each
      expect(read.mock.calls.map(([slug]) => slug)).toEqual(['slow-0', 'slow-1', 'slow-2', 'slow-3']);

      first = false;
      releaseFirstReads();
      await Promise.all(read.mock.results.map(({ value }) => value)); // all four slots are free before the next round
      now += 5_000;
      await vi.waitFor(async () => {
        await probe();
        expect(read.mock.calls[4]?.[0]).toBe('skipped');
      }, { timeout: 5_000 });
      releaseLaterReads();
      await vi.waitFor(async () => {
        now += 5_000;
        expect(await probe()).toMatchObject({
          status: 'degraded', consecutiveJobFailures: 6,
          jobStateTelemetry: { status: 'ready', unreadableJobs: 0 },
        });
      });
    } finally {
      releaseFirstReads();
      releaseLaterReads();
    }
  });

  it('counts only the enabled, recent failure and names the excluded one', async () => {
    const body = await health([
      {
        slug: 'w29-working-set-mirror', enabled: false, failures: 118,
        lastRun: '2026-09-26T07:01:15.227Z', lastError: 'disabled fixture job failed',
      },
      { slug: 'commitment-detection', enabled: true, failures: 1, lastRun: minutesAgo(30) },
    ]);
    expect(body.consecutiveJobFailures).toBe(1);
    expect(body.staleJobFailures).toEqual({
      total: 118,
      windowHours: 24,
      jobs: [{
        slug: 'w29-working-set-mirror', failures: 118,
        lastRun: '2026-09-26T07:01:15.227Z', reason: 'disabled',
      }],
    });
    expect(body.jobs).toEqual({
      total: 2, enabled: 1, failing: [
        { slug: 'w29-working-set-mirror', failures: 118, lastError: 'disabled fixture job failed' },
        { slug: 'commitment-detection', failures: 1 },
      ],
    });
    // The whole point: 119 old failures no longer drag the verdict down.
    // ('ok' is this route's healthy value — asserted literally, because a test that
    // accepts "anything but degraded" would pass on a typo'd third state.)
    expect(body.status).toBe('ok');
  });

  it('omits staleJobFailures entirely when nothing was excluded', async () => {
    const body = await health([
      { slug: 'fine', enabled: true, failures: 2, lastRun: minutesAgo(5) },
    ]);
    expect(body.consecutiveJobFailures).toBe(2);
    expect(body).not.toHaveProperty('staleJobFailures');
  });

  it('still degrades on five or more CURRENT failures — the bound narrows, it does not disarm', async () => {
    const body = await health([
      { slug: 'broken', enabled: true, failures: 6, lastRun: minutesAgo(1) },
    ]);
    expect(body.consecutiveJobFailures).toBe(6);
    expect(body.status).toBe('degraded');
  });

  it('keeps the excluded detail OUT of the unauthenticated response', async () => {
    const body = await health([
      { slug: 'off', enabled: false, failures: 50, lastRun: '2026-09-01T00:00:00.000Z' },
    ], false);
    expect(body).not.toHaveProperty('staleJobFailures');
    expect(body).not.toHaveProperty('consecutiveJobFailures');
  });
});
