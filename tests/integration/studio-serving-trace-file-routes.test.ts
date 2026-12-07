import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { expect, it } from 'vitest';
import { BackupManager } from '../../src/core/BackupManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { createFileRoutes } from '../../src/server/fileRoutes.js';

it('keeps the trace, control marker and resolved aliases private under permissive File Viewer settings', async () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-trace-routes-'));
  const stateDir = path.join(projectDir, '.instar');
  const logs = path.join(stateDir, 'logs');
  const names = ['studio-serving-trace.jsonl', 'studio-serving-trace.arm.json', 'studio-serving-trace.boot-fixture.json'];
  const headers = { 'x-instar-request': '1' };
  try {
    fs.mkdirSync(logs, { recursive: true });
    for (const name of names) fs.writeFileSync(path.join(logs, name), 'synthetic private record', { mode: 0o600 });
    fs.writeFileSync(path.join(logs, 'ordinary.log'), 'ordinary log line');
    fs.symlinkSync(path.join('.instar', 'logs', names[0]), path.join(projectDir, 'ordinary-looking.txt'));
    const config = { projectDir, stateDir, projectName: 'studio-trace-file-routes', port: 0 } as unknown as InstarConfig;
    const app = express();
    app.use(express.json());
    app.use(createFileRoutes({ config, liveConfig: { set: () => undefined } }));
    await request(app).patch('/api/files/config').set(headers).send({ allowedPaths: ['./'], editablePaths: ['./'] }).expect(200);
    const privatePaths = [...names.map((name) => `.instar/logs/${name}`), 'ordinary-looking.txt'];
    for (const relative of privatePaths) {
      for (const endpoint of ['read', 'download', 'link']) {
        await request(app).get(`/api/files/${endpoint}`).query({ path: relative }).expect(403);
      }
      await request(app).post('/api/files/save').set(headers).send({ path: relative, content: 'changed' }).expect(403);
    }
    const listed = await request(app).get('/api/files/list').query({ path: '.instar/logs' }).expect(200);
    expect(JSON.stringify(listed.body)).not.toContain('studio-serving-trace');
    expect(JSON.stringify(listed.body)).toContain('ordinary.log');
    const ordinary = await request(app).get('/api/files/read').query({ path: '.instar/logs/ordinary.log' }).expect(200);
    expect(JSON.stringify(ordinary.body)).toContain('ordinary log line');
    fs.symlinkSync('logs', path.join(stateDir, 'alternate-logs'));
    const backup = new BackupManager(stateDir, { includeFiles: ['alternate-logs/'] });
    const snapshot = backup.createSnapshot('manual');
    expect(snapshot.files).toContain('alternate-logs/ordinary.log');
    expect(snapshot.files.some((name) => name.includes('studio-serving-trace'))).toBe(false);
  } finally {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'studio-trace-file-test-cleanup' });
  }
});
