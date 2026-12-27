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

it('switched on from the page, a job is not late; one that stayed on and missed its run still is', async () => {
  const project = createTempProject();
  const job = (slug: string, enabled: boolean): JobDefinition => ({
    slug, name: slug, description: 'Made up', schedule: '0 4 1 1 *', priority: 'medium', expectedDurationMinutes: 1, model: 'haiku',
    enabled, execute: { type: 'skill', value: 'test' },
  });
  const jobs = [job('was-off', false), job('really-missed', true), job('still-off', false)];
  for (const { slug } of jobs) {
    project.state.saveJobState({
      slug, lastRun: new Date().toISOString(), lastResult: 'success', nextScheduled: '2020-01-01T04:00:00.000Z', consecutiveFailures: 0,
    });
  }
  const jobsFile = createSampleJobsFile(project.stateDir, jobs);
  const settings = { jobsFile, enabled: true, maxParallelJobs: 1, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } };
  const sessionManager = createMockSessionManager();
  const scheduler = new JobScheduler(settings, sessionManager as never, project.state, project.stateDir);
  const config = {
    projectName: 'switched-on-test', projectDir: project.dir, stateDir: project.stateDir, authToken: randomUUID(), port: 0, scheduler: settings,
  };
  const server = new AgentServer({ config: config as never, sessionManager: sessionManager as never, state: project.state, scheduler });
  const auth = { Authorization: `Bearer ${config.authToken}` };
  try {
    scheduler.start();
    await request(server.getApp()).patch('/jobs/was-off').set(auth).send({ enabled: true }).expect(200);
    const { body } = await request(server.getApp()).get('/jobs').set(auth).expect(200);
    const consolePage = Object.fromEntries(body.jobs.map((j: Record<string, unknown>) => [j.slug, entryStatus({
      job: j, state: j.state, enabled: j.enabled, local: j.runsOnThisMachine, remote: false,
    }).kind]));
    const phonePage = Object.fromEntries(summarizeJobs(body, Date.now()).jobs.map((j) => [j.slug, j.status]));
    const expected = { 'was-off': 'ok', 'really-missed': 'late', 'still-off': 'off' };
    expect({ consolePage, phonePage }).toEqual({ consolePage: expected, phonePage: expected });
  } finally {
    scheduler.stop();
    await server.stop();
    project.cleanup();
  }
}, 30_000);
