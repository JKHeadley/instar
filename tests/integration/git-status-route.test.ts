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
import { GitSyncManager, type GitSyncConfig } from '../../src/core/GitSync.js';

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

describe('GET /git/status and a file that the save leaves out', () => {
  it('names the file and the kind of key until the key is out of it', async () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'git-status-key-')));
    dirs.push(root);
    const stateDir = path.join(root, '.instar');
    fs.mkdirSync(stateDir);
    const git = (...args: string[]) => SafeGitExecutor.run(args, { cwd: root, operation: 'git-status-route.test.ts:git' });
    git('init', '-b', 'main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    // Invented, and put together here so that the line itself does not look like a key.
    fs.writeFileSync(path.join(stateDir, 'notes.md'), '1234567' + ':' + 'EXAMPLE'.repeat(5));
    new GitSyncManager({ projectDir: root, stateDir, machineId: 'fixture', autoPush: false, identityManager: {}, securityLog: {} } as GitSyncConfig).commitAndPush('save');
    const status = async () => (await request(appFor(stateDir, root)).get('/git/status').set('Authorization', `Bearer ${AUTH}`).expect(200)).body;
    expect((await status()).leftOutBecauseOfAKey).toEqual([{ file: '.instar/notes.md', kinds: ['telegram-bot-token'] }]);
    fs.writeFileSync(path.join(stateDir, 'notes.md'), 'clean');
    expect((await status()).leftOutBecauseOfAKey).toBeUndefined();
  });
});
