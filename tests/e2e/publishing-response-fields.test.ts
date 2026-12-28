import { it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { TelegraphService } from '../../src/publishing/TelegraphService.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

it('lists a saved page and edits it with its original account after an account change', async () => {
  const project = createTempProject();
  const page = { title: 'Example', path: 'Example', url: 'https://example.invalid/Example' };
  const publishedAt = '2025-01-01T00:00:00Z';
  const file = path.join(project.stateDir, 'publishing.json');
  const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    new Response(JSON.stringify({ ok: true, result: { ...page, title: 'Edited' } })));
  try {
    fs.writeFileSync(file, JSON.stringify({
      accessToken: 'invented-current',
      pages: [{ ...page, publishedAt, accessToken: 'invented-earlier', extra: 'internal' }],
    }));
    const config: InstarConfig = {
      projectName: 'test-publishing',
      projectDir: project.dir,
      stateDir: project.stateDir,
      port: 0,
      sessions: {
        tmuxPath: '/usr/bin/tmux',
        claudePath: '/usr/bin/claude',
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: [],
      },
      scheduler: {
        jobsFile: path.join(project.stateDir, 'jobs.json'),
        enabled: false,
        maxParallelJobs: 2,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      users: [],
      messaging: [],
      monitoring: { quotaTracking: false, memoryMonitoring: false, healthCheckIntervalMs: 30000 },
    };
    const publisher = new TelegraphService({ stateDir: config.stateDir, shortName: config.projectName });
    const server = new AgentServer({
      config, state: project.state, publisher,
      sessionManager: createMockSessionManager() as never,
    });
    const app = server.getApp();
    const before = await request(app).get('/published').expect(200);
    await request(app).put('/publish/Example').send({ title: 'Edited', markdown: 'Edited text' }).expect(200);
    expect(send).toHaveBeenCalledOnce();
    expect(JSON.parse(String(send.mock.calls[0][1]?.body)).access_token).toBe('invented-earlier');
    const saved = new TelegraphService({ stateDir: config.stateDir }).listPages()[0];
    expect(saved).toMatchObject({ title: 'Edited', accessToken: 'invented-earlier' });
    expect(before.body).toEqual({ pages: [{ ...page, publishedAt }] });
  } finally {
    send.mockRestore();
    project.cleanup();
  }
});
