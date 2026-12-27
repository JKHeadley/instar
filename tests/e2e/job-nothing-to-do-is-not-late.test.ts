import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';
// @ts-expect-error — a page script without a declaration file
import { entryStatus } from '../../dashboard/console/schedule-model.js';
import type { JobDefinition } from '../../src/core/types.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { summarizeJobs } from '../../src/server/mobileOpsRoutes.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject } from '../helpers/setup.js';

it('GET /jobs: a job whose check found nothing to do is not late, a missed one and one with a broken check still are', async () => {
  const project = createTempProject();
  const job = (slug: string, gate?: string, enabled = true): JobDefinition => ({
    slug, name: slug, description: 'Made up', schedule: '0 4 1 1 *', priority: 'medium', expectedDurationMinutes: 1, model: 'haiku',
    enabled, execute: { type: 'skill', value: 'test' }, ...(gate ? { gate } : {}),
  });
  const jobs = [
    job('asked-nothing-to-do', 'exit 1'), job('check-is-broken', 'echo "made-up error" >&2; exit 1'),
    job('really-missed'), job('switched-off', 'exit 1', false),
  ];
  for (const { slug } of jobs) {
    project.state.saveJobState({
      slug, lastRun: new Date().toISOString(), lastResult: 'success', nextScheduled: '2020-01-01T04:00:00.000Z', consecutiveFailures: 0,
    });
  }
  const sessionManager = createMockSessionManager();
  const scheduler = new JobScheduler({
    jobsFile: createSampleJobsFile(project.stateDir, jobs), enabled: true, maxParallelJobs: 1, gateRetries: 1, gateRetryDelayMs: 0,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  }, sessionManager as never, project.state, project.stateDir);
  const config = { projectName: 'nothing-to-do-test', projectDir: project.dir, stateDir: project.stateDir, authToken: randomUUID(), port: 0 };
  const server = new AgentServer({ config: config as never, sessionManager: sessionManager as never, state: project.state, scheduler });
  try {
    scheduler.start();
    for (const slug of ['asked-nothing-to-do', 'check-is-broken']) expect(await scheduler.triggerJob(slug, 'test')).toBe('skipped');
    const { body } = await request(server.getApp()).get('/jobs').set('Authorization', `Bearer ${config.authToken}`).expect(200);
    const consolePage = Object.fromEntries(body.jobs.map((j: Record<string, unknown>) => [j.slug, entryStatus({
      job: j, state: j.state, enabled: j.enabled, local: j.runsOnThisMachine, remote: false,
    }).kind]));
    const phonePage = Object.fromEntries(summarizeJobs(body, Date.now()).jobs.map((j) => [j.slug, j.status]));
    const expected = { 'asked-nothing-to-do': 'ok', 'check-is-broken': 'late', 'really-missed': 'late', 'switched-off': 'off' };
    expect({ consolePage, phonePage }).toEqual({ consolePage: expected, phonePage: expected });
  } finally {
    scheduler.stop();
    await server.stop();
    project.cleanup();
  }
}, 30_000);
