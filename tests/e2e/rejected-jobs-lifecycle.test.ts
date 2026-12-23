import { expect, it } from 'vitest';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject } from '../helpers/setup.js';

it('reports skipped jobs from the live schedule and clears them only on reload', async () => {
  const project = createTempProject();
  const jobsFile = createSampleJobsFile(project.stateDir);
  const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
  const invalid = { ...jobs[0], slug: 'signin-check', requiredPaths: ['.instar/hidden'] };
  fs.writeFileSync(jobsFile, JSON.stringify([jobs[0], invalid, jobs[1]]));
  const sessionManager = createMockSessionManager();
  const scheduler = new JobScheduler({
    jobsFile, enabled: true, maxParallelJobs: 1,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  }, sessionManager as any, project.state, project.stateDir);
  const config = {
    projectName: 'rejected-jobs-test', projectDir: project.dir, stateDir: project.stateDir,
    authToken: randomUUID(), port: 0,
  };
  const server = new AgentServer({ config, sessionManager: sessionManager as any, state: project.state, scheduler });
  try {
    scheduler.start();
    const app = server.getApp();
    const read = () => request(app).get('/jobs').set('Authorization', `Bearer ${config.authToken}`).expect(200);
    await request(app).get('/jobs').expect(401);
    const { body } = await read();
    expect(body.jobs.map((job: { slug: string }) => job.slug)).toEqual([jobs[0].slug, jobs[1].slug]);
    expect(body.rejectedJobs).toEqual([{ index: 1, slug: 'signin-check', reason: 'invalid-required-paths' }]);
    expect(JSON.stringify(body.rejectedJobs)).not.toContain('.instar');
    fs.writeFileSync(jobsFile, JSON.stringify([jobs[0], { ...invalid, requiredPaths: [] }, jobs[1]]));
    expect((await read()).body.rejectedJobs).toEqual(body.rejectedJobs);
    scheduler.refreshJobs();
    const corrected = await read();
    expect(corrected.body.rejectedJobs).toEqual([]);
    expect(corrected.body.jobs.map((job: { slug: string }) => job.slug)).toContain('signin-check');
  } finally {
    scheduler.stop();
    await server.stop();
    project.cleanup();
  }
});
