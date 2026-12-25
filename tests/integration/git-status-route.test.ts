import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const AUTH = 'git-status-route-test-token';
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'git-status-route.test.ts' });
  }
});

function appFor(stateDir: string, projectDir: string): express.Express {
  const ctx = {
    config: {
      projectName: 'test', projectDir, stateDir, port: 0, authToken: AUTH,
      gitBackup: { enabled: true },
    },
    sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null },
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => AUTH, 'test'));
  app.use('/', createRoutes(ctx));
  return app;
}

async function readStatus(projectRepo: 'none' | 'no-remote' | 'remote' | 'source-checkout') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'git-status-route-'));
  dirs.push(root);
  const stateDir = path.join(root, 'state');
  const projectDir = path.join(root, 'project');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });
  if (projectRepo !== 'none') {
    SafeGitExecutor.run(['init'], { cwd: projectDir, operation: 'git-status-route.test.ts:init' });
    if (projectRepo === 'remote' || projectRepo === 'source-checkout') {
      SafeGitExecutor.run(['remote', 'add', 'origin', 'https://example.invalid/backup.git'], {
        cwd: projectDir,
        operation: 'git-status-route.test.ts:remote',
      });
    }
    if (projectRepo === 'source-checkout') fs.writeFileSync(path.join(projectDir, '.instar-source-tree'), 'test\n');
  }
  return request(appFor(stateDir, projectDir))
    .get('/git/status')
    .set('Authorization', `Bearer ${AUTH}`);
}

describe('GET /git/status backup warning (real router)', () => {
  it('warns when backup is enabled but neither state nor project has a repository', async () => {
    const response = await readStatus('none');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      initialized: false,
      backupWarning: 'switched on, but no copy goes out: git tracking is not initialized',
    });
  });

  it('warns when setup created a project repository but no remote was connected', async () => {
    const response = await readStatus('no-remote');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      initialized: false,
      backupWarning: 'switched on, but no copy goes out: no remote repository is connected',
    });
  });

  it('does not warn when the project repository has a remote', async () => {
    const response = await readStatus('remote');
    expect(response.status).toBe(200);
    expect(response.body.initialized).toBe(false);
    expect(response.body.backupWarning).toBeUndefined();
  });

  it('warns when the project repository is the agent source checkout', async () => {
    const response = await readStatus('source-checkout');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      initialized: false,
      backupWarning: "the built-in backup does not run here: this agent's folder is a source checkout",
    });
  });
});
