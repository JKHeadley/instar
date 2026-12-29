import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { BackupManager } from '../../src/core/BackupManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';

const file = 'threadline/trust-profiles.json';
let root: string;
let stateDir: string;
let server: AgentServer;
let trustManager: AgentTrustManager;

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'restore-live-'));
  stateDir = path.join(root, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'));
  trustManager = new AgentTrustManager({ stateDir });
  server = new AgentServer({
    config: {
      stateDir, projectDir: root, projectName: 'harbour', port: 0, authToken: 'local-test',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, protectedSessions: [] },
      scheduler: { enabled: false }, messaging: [], monitoring: {}, updates: {},
    },
    state: new StateManager(stateDir),
    sessionManager: {
      listRunningSessions: () => [], getSession: () => null,
      getCachedRunningSessions: () => ({ count: 0, sessions: [] }),
    },
    unifiedTrust: { trustManager },
  } as never);
  await server.start();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await server.stop();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/e2e/trust-profile-restore-alive.test.ts' });
});

function restore(damaged = false) {
  const sourceDir = path.join(root, 'original');
  const source = new AgentTrustManager({ stateDir: sourceDir });
  source.blockOperation('Harbour', 'ping');
  source.flush();
  if (damaged) fs.writeFileSync(path.join(sourceDir, file), '{"profiles":{"Harbour":null}}');
  const manager = new BackupManager(sourceDir, { includeFiles: [file] });
  const { id } = manager.createSnapshot('manual');
  fs.mkdirSync(path.join(stateDir, 'backups'), { recursive: true });
  fs.cpSync(manager.getSnapshotPath(id), new BackupManager(stateDir).getSnapshotPath(id), { recursive: true });
  return request(server.getApp()).post('/backups/' + id + '/restore').set('Authorization', 'Bearer local-test').expect(200);
}

it('the running server applies a restored block without a restart', async () => {
  expect(trustManager.checkPermission('Harbour', 'ping')).toBe(true);
  const response = await restore();
  expect(trustManager.checkPermission('Harbour', 'ping')).toBe(false);
  expect(response.body.notRestored).toBeUndefined();
});

it('reports saved blocks omitted for a local list without reloading it', async () => {
  trustManager.blockOperation('Local', 'ping');
  const reload = vi.spyOn(trustManager, 'reload');
  const response = await restore();
  expect(response.body.notRestored).toEqual([file]);
  expect(response.body.warning).toContain('already has its own trust list');
  expect(reload).not.toHaveBeenCalled();
  expect(trustManager.checkPermission('Local', 'ping')).toBe(false);
});

it('reports a damaged saved list without reloading it', async () => {
  const reload = vi.spyOn(trustManager, 'reload');
  const response = await restore(true);
  expect(response.body.notRestored).toEqual([file]);
  expect(response.body.warning).toContain('Saved blocks were skipped');
  expect(reload).not.toHaveBeenCalled();
  expect(fs.existsSync(path.join(stateDir, file))).toBe(false);
});

it('reports that the file was written when the running server cannot reload it', async () => {
  vi.spyOn(trustManager, 'reload').mockImplementationOnce(() => { throw new Error('read failed'); });
  const response = await restore();
  expect(response.body.warning).toContain('Restart the server');
  expect(response.body.notRestored).toBeUndefined();
  expect(fs.existsSync(path.join(stateDir, file))).toBe(true);
});

it('brings the conversations back beside a running server and says what is missing until the restart', async () => {
  const lost = path.join(root, 'lost'); fs.mkdirSync(lost); fs.writeFileSync(path.join(lost, 'config.json'), '{}');
  const before = new TopicMemory(lost); await before.open();
  before.insertMessage({ messageId: 1, topicId: 7, text: 'the green pear', fromUser: true, timestamp: '2026-01-02T10:00:00.000Z', sessionName: null });
  const manager = new BackupManager(lost); const { id } = manager.createSnapshot('manual'); before.close();
  fs.mkdirSync(path.join(stateDir, 'backups'), { recursive: true });
  fs.cpSync(manager.getSnapshotPath(id), new BackupManager(stateDir).getSnapshotPath(id), { recursive: true });
  const response = await request(server.getApp()).post('/backups/' + id + '/restore').set('Authorization', 'Bearer local-test').expect(200);
  expect(response.body).toMatchObject({ restartNeeded: true, next: expect.stringContaining('messages until then are missing') });
  const after = new TopicMemory(stateDir); await after.open();
  try { expect(after.getRecentMessages(7, 5).map((m) => m.text)).toEqual(['the green pear']); } finally { after.close(); }
});
