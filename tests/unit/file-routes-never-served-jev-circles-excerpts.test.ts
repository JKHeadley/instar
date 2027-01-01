// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * The Jev circles would-nudge excerpt file is never served (CMT-2299).
 *
 * It holds secret-scrubbed windows of session activity, kept 0600 for grading.
 * The server reads files as its own user, so the file mode does not stop the
 * File Viewer; the config-immune NEVER_SERVED_PREFIXES deny does. Proven
 * through the real routes under the widest config (allowedPaths and
 * editablePaths ['./']): read, download, link, list and save are refused by
 * the direct path, a rotated sibling, a symlink with an innocent name and a
 * symlinked directory; PATCH /api/files/config cannot re-admit it; an ordinary
 * file in the same folder still serves (control).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createFileRoutes, isNeverServed, isNeverEditable } from '../../src/server/fileRoutes.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CSRF = { 'x-instar-request': '1' };
const MARKER = 'SCRUBBED-SESSION-WINDOW-MUST-NOT-BE-SERVED';
const EXCERPTS = '.instar/logs/jev-circles-excerpts.jsonl';

describe('jev circles excerpts — the deny list (static)', () => {
  it('denies the excerpt file in both roots, its rotations and any case; edit is denied too', () => {
    for (const p of [EXCERPTS, '.instar/logs/jev-circles-excerpts.jsonl.1', 'logs/jev-circles-excerpts.jsonl', '.INSTAR/LOGS/JEV-CIRCLES-EXCERPTS.JSONL']) {
      expect(isNeverServed(p), p).toBe(true);
      expect(isNeverEditable(p), p).toBe(true);
    }
  });
  it('denies the files that hold the owner\'s exact words', () => {
    for (const p of ['preferences.json', 'state/last-wishes/owner-7.json', 'state/own-sentences.json', 'state/own-sentences-proven.json']) {
      expect(isNeverServed(`.instar/${p}`), p).toBe(true);
    }
  });
  it('does not deny the content-free main log or other logs', () => {
    expect(isNeverServed('.instar/logs/jev-circles-shadow.jsonl')).toBe(false);
    expect(isNeverServed('logs/jev-circles-shadow.jsonl')).toBe(false);
    expect(isNeverServed('.instar/logs/server.log')).toBe(false);
  });
});

describe('jev circles excerpts — the file routes refuse it under the widest config', () => {
  let projectDir: string;
  let app: express.Express;

  beforeAll(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jev-excerpts-routes-'));
    const logs = path.join(projectDir, '.instar', 'logs');
    fs.mkdirSync(logs, { recursive: true });
    // The files EXIST, so a refusal proves the deny, never a 404.
    fs.writeFileSync(path.join(logs, 'jev-circles-excerpts.jsonl'), `{"window":"${MARKER}"}\n`, { mode: 0o600 });
    fs.writeFileSync(path.join(logs, 'jev-circles-excerpts.jsonl.1'), `{"window":"${MARKER}"}\n`, { mode: 0o600 });
    fs.writeFileSync(path.join(logs, 'ordinary.log'), 'ordinary log line\n');
    fs.mkdirSync(path.join(projectDir, 'docs'), { recursive: true });
    // Innocent-named symlink to the file, and a symlinked directory over its folder.
    fs.symlinkSync(path.join('..', '.instar', 'logs', 'jev-circles-excerpts.jsonl'), path.join(projectDir, 'docs', 'notes.md'));
    fs.symlinkSync(path.join('..', '.instar', 'logs'), path.join(projectDir, 'docs', 'lg'));
    const config = { projectDir, stateDir: path.join(projectDir, '.instar'), projectName: 'excerpts-test', port: 0 } as unknown as InstarConfig;
    app = express();
    app.use(express.json());
    app.use(createFileRoutes({ config, liveConfig: { set: () => undefined } }));
  });

  afterAll(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/file-routes-never-served-jev-circles-excerpts.test.ts' });
  });

  const refused = (res: request.Response) => {
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain(MARKER);
    expect(res.text ?? '').not.toContain(MARKER);
  };

  it('keeps job answers and grade revisions out of the file viewer', async () => {
    const ledger = path.join(projectDir, '.instar', 'ledger');
    fs.mkdirSync(path.join(ledger, 'job-answers'), { recursive: true });
    for (const file of ['ledger/job-answers/report.txt', 'ledger/job-grades.jsonl']) {
      fs.writeFileSync(path.join(projectDir, '.instar', file), MARKER);
      refused(await request(app).get('/api/files/read').query({ path: '.instar/' + file }));
      expect(isNeverServed(file)).toBe(true);
    }
  });

  it('read, download and link refuse the direct path, a rotated sibling and an innocent-named symlink', async () => {
    for (const p of [EXCERPTS, '.instar/logs/jev-circles-excerpts.jsonl.1', 'docs/notes.md', 'docs/lg/jev-circles-excerpts.jsonl']) {
      refused(await request(app).get('/api/files/read').query({ path: p }));
      refused(await request(app).get('/api/files/download').query({ path: p }));
      refused(await request(app).get('/api/files/link').query({ path: p }));
    }
  });

  it('a listing of its folder (directly or through a symlinked directory) omits it; the ordinary file is listed', async () => {
    for (const dir of ['.instar/logs', 'docs/lg']) {
      const res = await request(app).get('/api/files/list').query({ path: dir });
      expect(res.status).toBe(200);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('jev-circles-excerpts');
      expect(text).toContain('ordinary.log');
    }
    // The innocent-named symlink resolves to the excerpts, so it is hidden from its folder's listing.
    const docs = await request(app).get('/api/files/list').query({ path: 'docs' });
    expect(docs.status).toBe(200);
    expect(docs.body.entries.map((e: { name: string }) => e.name)).not.toContain('notes.md');
  });

  it('save is refused and the file is unchanged', async () => {
    const res = await request(app).post('/api/files/save').set(CSRF).send({ path: EXCERPTS, content: 'poisoned' });
    expect(res.status).toBe(403);
    expect(fs.readFileSync(path.join(projectDir, EXCERPTS), 'utf8')).toContain(MARKER);
  });

  it('PATCH /api/files/config cannot re-admit it', async () => {
    const patch = await request(app).patch('/api/files/config').set(CSRF).send({ allowedPaths: ['.instar/logs/'] });
    expect(patch.status).toBe(200);
    refused(await request(app).get('/api/files/read').query({ path: EXCERPTS }));
    await request(app).patch('/api/files/config').set(CSRF).send({ allowedPaths: ['./'] });
  });

  it('control: an ordinary file in the same folder still serves', async () => {
    const res = await request(app).get('/api/files/read').query({ path: '.instar/logs/ordinary.log' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('ordinary log line');
  });
});
