import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { requestRoleRestart } from '../../src/core/roleFollowRestart.js';
import type { JobDefinition } from '../../src/core/types.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject } from '../helpers/setup.js';

it('after a takeover a daily job runs here only when the machine that led before says over GET /jobs that it did not run', async () => {
  const [before, after] = [createTempProject(), createTempProject()];
  const hours = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();
  // Due twelve hours ago and again in twelve, whatever the time of day this runs at.
  const daily = `0 ${(new Date().getHours() + 12) % 24} * * *`;
  const jobs = ['lost-in-the-takeover', 'ran-there-in-time'].map((slug): JobDefinition => ({
    slug, name: slug, description: 'Made up', schedule: daily, priority: 'medium', expectedDurationMinutes: 1, model: 'haiku',
    enabled: true, execute: { type: 'skill', value: 'test' },
  }));
  for (const { slug } of jobs) after.state.saveJobState({ slug, lastRun: hours(60), lastResult: 'success', consecutiveFailures: 0 });
  before.state.saveJobState({ slug: 'lost-in-the-takeover', lastRun: hours(36), lastResult: 'success', consecutiveFailures: 0 });
  before.state.saveJobState({ slug: 'ran-there-in-time', lastRun: hours(1), lastResult: 'success', consecutiveFailures: 0 });
  // The machine that led before is a standby now: it has no scheduler.
  const config = { projectName: 'takeover-test', projectDir: before.dir, stateDir: before.stateDir, authToken: randomUUID(), port: 0 };
  const standby = new AgentServer({ config: config as never, sessionManager: createMockSessionManager() as never, state: before.state });
  const lead = { leaseEpoch: 5, machineId: 'invented-machine-two', holdsLease: true };
  await requestRoleRestart({ stateDir: after.stateDir, ...lead, previousLead: { holder: 'invented-machine-one', since: Date.parse(hours(48)) } }, true);
  const scheduler = new JobScheduler({
    jobsFile: createSampleJobsFile(after.stateDir, jobs), enabled: true, maxParallelJobs: 1, startupGraceMs: 1_000,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  }, createMockSessionManager() as never, after.state, after.stateDir);
  scheduler.setMachineIdentity(lead.machineId, 'two');
  scheduler.setPromotionLeaseProvider(() => lead);
  const ask = async () => (await request(standby.getApp()).get('/jobs').set('Authorization', `Bearer ${config.authToken}`).expect(200)).body;
  const started = vi.spyOn(scheduler, 'triggerJob').mockResolvedValue('triggered');
  try {
    expect((await ask()).lastRuns).toMatchObject({ 'lost-in-the-takeover': expect.any(String), 'ran-there-in-time': expect.any(String) });
    const { lastRunsOf } = await import('../../src/scheduler/otherMachineRuns.js');
    scheduler.setOtherMachineRunsProvider(async () => lastRunsOf(await ask()));
    scheduler.start();
    const waiting = scheduler as unknown as { catchUps: unknown[]; catchUpNotBefore: number; runNextCatchUp(): Promise<void> };
    await vi.waitFor(() => expect(waiting.catchUps).toHaveLength(2), { timeout: 15_000 });
    waiting.catchUpNotBefore = 0; // not the five minutes a takeover gets to settle
    await waiting.runNextCatchUp();
    await waiting.runNextCatchUp();
    expect(started.mock.calls).toEqual([['lost-in-the-takeover', 'promotion-catch-up']]);
    expect(waiting.catchUps).toEqual([]);
  } finally {
    scheduler.stop();
    await standby.stop();
    before.cleanup();
    after.cleanup();
  }
}, 30_000);
