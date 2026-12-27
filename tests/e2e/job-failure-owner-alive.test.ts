/**
 * Feature-is-alive proof: a scheduled job that keeps failing stays under Health, whether or not an agent
 * receives the repair notice. Real scheduler, real server, real /health and /needs reads.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import type { InstarConfig, JobDefinition } from '../../src/core/types.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { createMockSessionManager } from '../helpers/setup.js';

const cleanups: Array<() => unknown> = [];
afterAll(async () => { for (const c of cleanups.reverse()) await c(); });

const job: JobDefinition = {
  slug: 'stall-check', name: 'Stall Check', description: 'x', schedule: '0 0 1 1 *', enabled: true, priority: 'medium',
  expectedDurationMinutes: 1, model: 'haiku', execute: { type: 'script', value: 'false' }, tags: ['owner:echo-momentum'],
};

async function boot(reached: boolean, scheduled = job) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'job-owner-e2e-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/job-failure-owner-alive.test.ts' }));
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  const jobsFile = path.join(dir, 'jobs.json');
  fs.writeFileSync(jobsFile, '[]');
  const config = {
    projectName: 'job-owner-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
    mobilePairing: { multiRoute: { enabled: false } },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 5, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile, maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  const state = new StateManager(stateDir);
  const sessionManager = createMockSessionManager() as any;
  sessionManager.listRunningSessions = () => [{ tmuxSession: 'echo-momentum', name: 'echo-momentum', id: 'repair', status: 'running', startedAt: new Date().toISOString() }];
  sessionManager.on = () => undefined;
  const scheduler = new JobScheduler(config.scheduler, sessionManager, state, stateDir);
  (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [scheduled];
  const send = vi.fn(async (_session: string, _subject: string, _body: string) => reached);
  scheduler.setFailureOwnerNotifier({ fallbackSession: () => null, send });
  scheduler.setMessenger({ send: async () => ({ delivered: false, recorded: true, quietId: 'q' }) } as never);
  for (let n = 1; n <= 6; n++) {
    state.saveJobState({ slug: job.slug, lastRun: new Date().toISOString(), lastResult: 'failure', consecutiveFailures: n } as never);
    await (scheduler as unknown as { alertOnConsecutiveFailures(j: JobDefinition, n: number, e: string): Promise<void> })
      .alertOnConsecutiveFailures(scheduled, n, 'script failed');
  }
  const server = new AgentServer({ config, sessionManager, state, scheduler });
  cleanups.push(() => server.stop());
  const listener = server.getApp().listen(0);
  cleanups.push(() => listener.close());
  config.port = (listener.address() as { port: number }).port;
  const get = (url: string) => request(server.getApp()).get(url).set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'job-owner-e2e');
  // A read slower than 1 s is given up and tried again only 5 s later, so the wait has to span several samples.
  await vi.waitFor(async () => expect((await get('/health')).body.consecutiveJobFailures).toBe(6), { timeout: waitDeadlineMs(10_000) });
  return { get, send };
}

describe('a job that keeps failing', () => {
  it('reaches its owner session once and stays under Health without asking the person', async () => {
    const { get, send } = await boot(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe('echo-momentum');
    const health = await get('/mobile/health-issues');
    expect(health.status).toBe(200);
    expect(health.body.issues).toContainEqual(expect.objectContaining({ id: 'health:job-failures', requiresUserAction: false }));
    const needs = await get('/needs');
    expect(needs.status).toBe(200);
    expect(needs.body.sources.find((s: { id: string }) => s.id === 'health').state).toBe('ok');
    expect(needs.body.items.some((i: { title: string }) => i.title === 'Scheduled jobs keep failing')).toBe(false);
  });

  it('stays under Health and off the Needs-you list when no agent session has it', async () => {
    const { get } = await boot(false);
    const health = await get('/mobile/health-issues');
    expect(health.status).toBe(200);
    expect(health.body.issues).toContainEqual(expect.objectContaining({ id: 'health:job-failures', requiresUserAction: false }));
    const needs = await get('/needs');
    expect(needs.status).toBe(200);
    expect(needs.body.sources.find((s: { id: string }) => s.id === 'health').state).toBe('ok');
    expect(needs.body.items.some((i: { title: string }) => i.title === 'Scheduled jobs keep failing')).toBe(false);
  });

  it('keeps an unassigned outage in Health after the running agent accepts it once', async () => {
    const { get, send } = await boot(true, { ...job, tags: [] });
    expect(send.mock.calls.map(c => c[0])).toEqual(['echo-momentum']);
    expect((await get('/mobile/health-issues')).body.issues).toContainEqual(expect.objectContaining({ id: 'health:job-failures', requiresUserAction: false }));
  });

  it('the production boot hands the scheduler the agent message router', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
    const at = src.indexOf('scheduler?.setFailureOwnerNotifier({');
    expect(at).toBeGreaterThan(src.indexOf('const messageRouter = new MessageRouter('));
    expect(src.slice(at, at + 900)).toContain('messageRouter.send(');
  });
});
