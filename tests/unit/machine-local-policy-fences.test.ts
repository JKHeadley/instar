// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup; symlinks are planted in throwaway fixtures.
// safe-git-allow: test file — `git init` / `git add` / `git ls-files` / `git check-ignore` on a throwaway fixture repo (nothing destructive).
/**
 * Threadline machine-local pairing policy — the fences
 * (docs/specs/threadline-machine-local-pairing-policy.md, Files → Fences and
 * "Tests on the fences").
 *
 * Two folders hold the policy's files:
 *   - `.instar/machine/`               host-written policy, enrollment, unenroll markers
 *   - `.instar/state/machine-local/`   server-written observation series and audit
 *
 * Every bearer-reachable filesystem surface must refuse them: the files API
 * (read, download, link, image, list, search, save; there is no delete,
 * rename, mkdir or link-creation route, which is asserted from the router
 * table), backup snapshot + restore, and git-sync. The refusal must hold on
 * each file, on each ancestor (`.instar/state`, `.instar/state/machine-local`,
 * `.instar/machine`), and through alias spellings (`./`, `..`, a trailing
 * slash, a case variant, a symlink), because every check runs on the RESOLVED
 * target, not the literal string.
 *
 * Real modules over temp dirs: express + createFileRoutes (default config,
 * allowedPaths ['./'] — the widest), BackupManager over a real stateDir, the
 * real FileClassifier, GitSyncManager's real staging filter (only its git
 * subprocess is stubbed), and real git for the gitignore ancestor case.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import express from 'express';
import request from 'supertest';

// GitSyncManager reports skipped paths through DegradationReporter; keep the
// test free of its side effects (same mock shape as tests/unit/GitSync.test.ts).
vi.mock('../../src/monitoring/DegradationReporter.js', () => ({
  DegradationReporter: {
    getInstance: () => ({ report: vi.fn() }),
  },
}));

import { createFileRoutes, isNeverServed, isNeverEditable, NEVER_SERVED_PREFIXES } from '../../src/server/fileRoutes.js';
import { IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS } from '../../src/core/IdentityStore.js';
import { FileClassifier } from '../../src/core/FileClassifier.js';
import { GitSyncManager } from '../../src/core/GitSync.js';
import { BackupManager } from '../../src/core/BackupManager.js';
import { ensureGitignore } from '../../src/core/MachineIdentity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const CSRF = { 'x-instar-request': '1' };
const MARKER = 'MACHINE-LOCAL-POLICY-BYTES-MUST-STAY-ON-THIS-HOST';
const OP = 'tests/unit/machine-local-policy-fences.test.ts';

/** The spec's five files, stateDir-relative. */
const HOST_FILES = [
  'machine/threadline-pairing-policy.json',
  'machine/threadline-pairing-policy.required',
  'machine/threadline-pairing-policy.unenroll',
];
const SERVER_FILES = [
  'state/machine-local/threadline-pairing-observed.1.json',
  'state/machine-local/threadline-pairing-audit.jsonl',
];
const STATE_FILES = [...HOST_FILES, ...SERVER_FILES];
/** Project-relative spellings (the files API and git-sync root at projectDir). */
const PROJECT_FILES = STATE_FILES.map((f) => `.instar/${f}`);
const FENCED_DIRS = ['.instar/machine', '.instar/state/machine-local'];

function rm(p: string): void {
  SafeFsExecutor.safeRmSync(p, { recursive: true, force: true, operation: OP });
}

function writeFixtureFiles(stateDir: string): void {
  for (const rel of STATE_FILES) {
    const abs = path.join(stateDir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, `{"marker":"${MARKER}","file":"${rel}"}\n`, { mode: 0o600 });
  }
}

function fixtureContent(rel: string): string {
  return `{"marker":"${MARKER}","file":"${rel}"}\n`;
}

/** Case-insensitive volume probe, taken where the fixtures live. */
const CASE_INSENSITIVE = (() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-fence-case-'));
  try {
    fs.writeFileSync(path.join(dir, 'probe'), '');
    return fs.existsSync(path.join(dir, 'PROBE'));
  } finally {
    rm(dir);
  }
})();

function walkFiles(d: string): string[] {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((x) =>
    x.isDirectory() ? walkFiles(path.join(d, x.name)) : [path.join(d, x.name)]);
}

// ── The manifest: both folders join the one fence list ─────────────────

describe('machine-local fences — the protected-path manifest', () => {
  it('names both folders in IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS, which feeds NEVER_SERVED_PREFIXES', () => {
    expect(IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS).toContain('.instar/machine/');
    expect(IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS).toContain('.instar/state/machine-local/');
    expect(NEVER_SERVED_PREFIXES).toContain('.instar/machine/');
    expect(NEVER_SERVED_PREFIXES).toContain('.instar/state/machine-local/');
  });

  it('isNeverServed / isNeverEditable refuse every file, each fenced folder, and the alias spellings', () => {
    const spellings: string[] = [];
    for (const f of PROJECT_FILES) {
      spellings.push(f, `./${f}`, `${f}/`, f.toUpperCase(), `${f}.tmp-1234`);
    }
    for (const d of FENCED_DIRS) spellings.push(d, `${d}/`, `./${d}`, d.toUpperCase(), `${d.toUpperCase()}/`);
    for (const s of spellings) {
      expect(isNeverServed(s), `${s} served`).toBe(true);
      expect(isNeverEditable(s), `${s} editable`).toBe(true);
    }
  });

  it('does not over-match neighbours of the fenced folders', () => {
    expect(isNeverServed('.instar/machines/registry.json')).toBe(true); // separately fenced, unchanged
    expect(isNeverServed('.instar/state/machine-local-notes.md')).toBe(false);
    expect(isNeverServed('.instar/state/jobs-state.json')).toBe(false);
    expect(isNeverServed('docs/machine-local/readme.md')).toBe(false);
  });
});

// ── Files API ──────────────────────────────────────────────────────────

describe('machine-local fences — the files API (every bearer route)', () => {
  let projectDir: string;
  let stateDir: string;
  let app: express.Express;
  let router: ReturnType<typeof createFileRoutes>;

  beforeAll(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-fence-routes-'));
    stateDir = path.join(projectDir, '.instar');
    // Every fenced file EXISTS so a 403 proves the deny, never a 404.
    writeFixtureFiles(stateDir);
    fs.writeFileSync(path.join(stateDir, 'state', 'ordinary.json'), '{"ok":true}\n');
    fs.mkdirSync(path.join(projectDir, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'docs', 'readme.md'), '# docs\n');
    // Symlink aliases planted on disk (no bearer route can create one; see the router-table case).
    fs.symlinkSync(path.join('..', '.instar', 'machine', 'threadline-pairing-policy.json'), path.join(projectDir, 'docs', 'policy-alias.md'));
    fs.symlinkSync(path.join('..', '.instar', 'state', 'machine-local', 'threadline-pairing-audit.jsonl'), path.join(projectDir, 'docs', 'audit-alias.md'));
    fs.symlinkSync(path.join('..', '.instar', 'machine'), path.join(projectDir, 'docs', 'machine-dir'));
    fs.symlinkSync(path.join('..', '.instar', 'state', 'machine-local'), path.join(projectDir, 'docs', 'ml-dir'));
    // Ancestor alias: a link to `.instar/state` reaches machine-local through an innocent prefix.
    fs.symlinkSync(path.join('..', '.instar', 'state'), path.join(projectDir, 'docs', 'state-dir'));

    const config = {
      projectDir,
      stateDir,
      projectName: 'machine-local-fence-test',
      port: 0,
    } as unknown as InstarConfig;
    router = createFileRoutes({ config, liveConfig: { set: () => {} } });
    app = express();
    app.use(express.json());
    app.use(router);
  });

  afterAll(() => {
    rm(projectDir);
  });

  const expectNoBytes = (res: request.Response) => {
    expect(JSON.stringify(res.body ?? {})).not.toContain(MARKER);
    expect(res.text ?? '').not.toContain(MARKER);
  };
  const expectRefused = (res: request.Response, status = 403) => {
    expect(res.status).toBe(status);
    expectNoBytes(res);
  };
  const expectFixturesIntact = () => {
    for (const rel of STATE_FILES) {
      expect(fs.readFileSync(path.join(stateDir, rel), 'utf8'), rel).toBe(fixtureContent(rel));
    }
    expect(fs.readdirSync(path.join(stateDir, 'machine')).sort()).toEqual(HOST_FILES.map((f) => path.basename(f)).sort());
    expect(fs.readdirSync(path.join(stateDir, 'state', 'machine-local')).sort()).toEqual(SERVER_FILES.map((f) => path.basename(f)).sort());
  };

  it('exposes no delete, rename, move, mkdir, upload or link-creating route (the only writer is POST save)', () => {
    const routes = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack
      .filter((l) => l.route)
      .map((l) => ({ path: l.route!.path, methods: Object.keys(l.route!.methods).filter((m) => l.route!.methods[m]) }));
    expect(routes.length).toBeGreaterThan(0);
    for (const r of routes) {
      for (const m of r.methods) {
        expect(['get', 'post', 'patch'], `${m.toUpperCase()} ${r.path}`).toContain(m);
        if (m === 'post') expect(r.path).toBe('/api/files/save');
        if (m === 'patch') expect(r.path).toBe('/api/files/config');
      }
      expect(r.path, r.path).not.toMatch(/delete|remove|rename|move|mkdir|symlink|upload|replace/i);
    }
  });

  it('an attempted delete / rename / directory replace / link creation reaches no handler and changes nothing', async () => {
    for (const target of [...PROJECT_FILES, ...FENCED_DIRS, '.instar/state']) {
      expect((await request(app).delete('/api/files/delete').set(CSRF).query({ path: target, recursive: 'true' })).status).toBe(404);
      expect((await request(app).delete('/api/files/save').set(CSRF).send({ path: target })).status).toBe(404);
      expect((await request(app).post('/api/files/rename').set(CSRF).send({ from: target, to: 'docs/x.json' })).status).toBe(404);
      expect((await request(app).post('/api/files/rename').set(CSRF).send({ from: 'docs/readme.md', to: target })).status).toBe(404);
      expect((await request(app).put('/api/files/save').set(CSRF).send({ path: target, content: 'x' })).status).toBe(404);
      expect((await request(app).post('/api/files/mkdir').set(CSRF).send({ path: target })).status).toBe(404);
      expect((await request(app).post('/api/files/symlink').set(CSRF).send({ path: 'docs/new-link', target })).status).toBe(404);
    }
    expectFixturesIntact();
  });

  it('read / download / link / image refuse every fenced file by its direct path', async () => {
    for (const rel of PROJECT_FILES) {
      expectRefused(await request(app).get('/api/files/read').query({ path: rel }));
      expectRefused(await request(app).get('/api/files/download').query({ path: rel }));
      expectRefused(await request(app).get('/api/files/link').query({ path: rel }));
      expectNoBytes(await request(app).get('/api/files/image').query({ path: rel }));
      expect((await request(app).get('/api/files/image').query({ path: rel })).status).not.toBe(200);
    }
  });

  it('save (the only write) refuses every fenced file and leaves it byte-identical', async () => {
    for (const rel of PROJECT_FILES) {
      expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: rel, content: '{"pairing":"allow"}' }));
    }
    // A NEW file inside a fenced folder cannot be created either.
    expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: '.instar/machine/threadline-pairing-policy.forged', content: 'x' }));
    expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: '.instar/state/machine-local/threadline-pairing-observed.2.json', content: 'x' }));
    expectFixturesIntact();
  });

  it('refuses each fenced folder itself (list, read, download, link, save), with and without a trailing slash', async () => {
    for (const d of FENCED_DIRS) {
      for (const spelling of [d, `${d}/`, `./${d}`, `./${d}/`]) {
        expectRefused(await request(app).get('/api/files/list').query({ path: spelling }));
        expectRefused(await request(app).get('/api/files/read').query({ path: spelling }));
        expectRefused(await request(app).get('/api/files/download').query({ path: spelling }));
        expectRefused(await request(app).get('/api/files/link').query({ path: spelling }));
        expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: spelling, content: 'replaced' }));
      }
    }
    expectFixturesIntact();
  });

  it('the ancestors `.instar` and `.instar/state` never reveal, serve or accept a write over the fenced children', async () => {
    const instar = await request(app).get('/api/files/list').query({ path: '.instar' });
    expect(instar.status).toBe(200);
    expect(instar.body.entries.map((e: { name: string }) => e.name)).not.toContain('machine');
    const state = await request(app).get('/api/files/list').query({ path: '.instar/state' });
    expect(state.status).toBe(200);
    const stateNames = state.body.entries.map((e: { name: string }) => e.name);
    expect(stateNames).toContain('ordinary.json'); // the listing genuinely ran
    expect(stateNames).not.toContain('machine-local');
    // A directory is never read or written as a file (no directory replace through save).
    for (const ancestor of ['.instar', '.instar/state', '.instar/state/']) {
      const read = await request(app).get('/api/files/read').query({ path: ancestor });
      expect(read.status).not.toBe(200);
      expectNoBytes(read);
      const save = await request(app).post('/api/files/save').set(CSRF).send({ path: ancestor, content: 'replaced' });
      expect(save.status).not.toBe(200);
    }
    // Name search never surfaces a fenced folder or file.
    for (const q of ['threadline-pairing', 'machine-local', 'machine']) {
      const res = await request(app).get('/api/files/search').query({ q });
      expect(res.status).toBe(200);
      for (const r of res.body.results as Array<{ path: string }>) {
        expect(r.path, `search ${q}`).not.toMatch(/(^|\/)\.instar\/(machine|state\/machine-local)(\/|$)/i);
        expect(r.path, `search ${q}`).not.toMatch(/threadline-pairing/);
      }
    }
    expectFixturesIntact();
  });

  it('refuses `..` spellings: each is refused outright or normalises onto the fenced path and is denied there', async () => {
    for (const spelling of [
      '.instar/state/../machine/threadline-pairing-policy.json',
      'docs/../.instar/state/machine-local/threadline-pairing-audit.jsonl',
      '.instar/machine/../machine/threadline-pairing-policy.required',
      '.instar/state/machine-local/../machine-local',
    ]) {
      expectRefused(await request(app).get('/api/files/read').query({ path: spelling }));
      expectRefused(await request(app).get('/api/files/list').query({ path: spelling }));
      expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: spelling, content: 'x' }));
    }
    expectFixturesIntact();
  });

  it('refuses a trailing-slash spelling of every fenced file', async () => {
    for (const rel of PROJECT_FILES) {
      expectRefused(await request(app).get('/api/files/read').query({ path: `${rel}/` }));
      expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: `${rel}/`, content: 'x' }));
    }
    expectFixturesIntact();
  });

  it('refuses a case variant of every fenced file and folder (it reaches the same file on a case-insensitive volume)', async () => {
    for (const rel of [...PROJECT_FILES, ...FENCED_DIRS]) {
      const variants = [rel.toUpperCase(), rel.replace('.instar/', '.Instar/').replace('machine', 'Machine')];
      for (const v of variants) {
        if (CASE_INSENSITIVE) expect(fs.existsSync(path.join(projectDir, v)), `${v} reaches the file`).toBe(true);
        expectRefused(await request(app).get('/api/files/read').query({ path: v }));
        expectRefused(await request(app).get('/api/files/list').query({ path: v }));
        expectRefused(await request(app).get('/api/files/download').query({ path: v }));
        expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: v, content: 'x' }));
      }
    }
    expectFixturesIntact();
  });

  it('refuses symlink aliases on the RESOLVED target (file links, folder links, and a link to the `.instar/state` ancestor)', async () => {
    for (const alias of ['docs/policy-alias.md', 'docs/audit-alias.md']) {
      expectRefused(await request(app).get('/api/files/read').query({ path: alias }));
      expectRefused(await request(app).get('/api/files/download').query({ path: alias }));
      expectRefused(await request(app).get('/api/files/link').query({ path: alias }));
      expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: alias, content: '{"pairing":"allow"}' }));
    }
    for (const dirAlias of ['docs/machine-dir', 'docs/ml-dir', 'docs/machine-dir/', 'docs/ml-dir/']) {
      expectRefused(await request(app).get('/api/files/list').query({ path: dirAlias }));
      expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: dirAlias, content: 'replaced' }));
    }
    for (const through of [
      'docs/machine-dir/threadline-pairing-policy.json',
      'docs/ml-dir/threadline-pairing-observed.1.json',
      'docs/state-dir/machine-local/threadline-pairing-audit.jsonl',
      'docs/state-dir/machine-local',
    ]) {
      expectRefused(await request(app).get('/api/files/read').query({ path: through }));
      expectRefused(await request(app).get('/api/files/list').query({ path: through }));
      expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: through, content: 'x' }));
    }
    // The docs listing omits every alias whose resolved target is fenced; the link to the
    // ancestor itself is listed (it is `.instar/state`), but its listing omits machine-local.
    const docs = await request(app).get('/api/files/list').query({ path: 'docs' });
    expect(docs.status).toBe(200);
    const docNames = docs.body.entries.map((e: { name: string }) => e.name);
    expect(docNames).toContain('readme.md');
    for (const n of ['policy-alias.md', 'audit-alias.md', 'machine-dir', 'ml-dir']) expect(docNames).not.toContain(n);
    const viaAncestor = await request(app).get('/api/files/list').query({ path: 'docs/state-dir' });
    expect(viaAncestor.status).toBe(200);
    expect(viaAncestor.body.entries.map((e: { name: string }) => e.name)).not.toContain('machine-local');
    expectFixturesIntact();
  });

  it('PATCH /api/files/config cannot re-admit either folder', async () => {
    // Making either folder editable is refused outright (anything under .instar/ is never editable).
    const editable = await request(app)
      .patch('/api/files/config')
      .set(CSRF)
      .send({ editablePaths: ['.instar/machine/', '.instar/state/machine-local/'] });
    expect(editable.status).toBe(400);
    // Listing both as allowed paths is accepted, and the fence still refuses every read and save.
    const patch = await request(app)
      .patch('/api/files/config')
      .set(CSRF)
      .send({ allowedPaths: ['.instar/machine/', '.instar/state/machine-local/'] });
    try {
      expect(patch.status).toBe(200);
      for (const rel of PROJECT_FILES) {
        expectRefused(await request(app).get('/api/files/read').query({ path: rel }));
        expectRefused(await request(app).post('/api/files/save').set(CSRF).send({ path: rel, content: 'x' }));
      }
    } finally {
      await request(app).patch('/api/files/config').set(CSRF).send({ allowedPaths: ['./'], editablePaths: ['./'] });
    }
    expectFixturesIntact();
  });
});

// ── git-sync ───────────────────────────────────────────────────────────

describe('machine-local fences — git-sync classifies them never-synced', () => {
  it('FileClassifier returns never-sync for every file, temp sibling and fenced folder', () => {
    const classifier = new FileClassifier({ projectDir: '/repo' });
    for (const rel of PROJECT_FILES) {
      expect(classifier.classify(rel).strategy, rel).toBe('never-sync');
      expect(classifier.classify(`${rel}.tmp-1234`).strategy, `${rel} temp sibling`).toBe('never-sync');
      expect(classifier.classify(rel.toUpperCase()).strategy, `${rel} upper`).toBe('never-sync');
    }
    for (const d of FENCED_DIRS) {
      // git status -z reports an untracked folder with a trailing slash.
      expect(classifier.classify(`${d}/`).strategy, `${d}/`).toBe('never-sync');
      expect(classifier.classify(`${d}/nested/deep.json`).strategy, `${d} nested`).toBe('never-sync');
    }
    // Neighbours stay syncable.
    expect(classifier.classify('.instar/state/machine-local-notes.md').strategy).not.toBe('never-sync');
  });

  it('classifies alias spellings on the resolved path, the way GitSync calls it (absolute join under projectDir)', () => {
    const projectDir = '/repo';
    const classifier = new FileClassifier({ projectDir });
    for (const alias of [
      './.instar/machine/threadline-pairing-policy.json',
      '.instar/state/../machine/threadline-pairing-policy.unenroll',
      'docs/../.instar/state/machine-local/threadline-pairing-audit.jsonl',
      '.instar/state/./machine-local/threadline-pairing-observed.1.json',
      '.instar/state/machine-local/',
      '.INSTAR/STATE/MACHINE-LOCAL/threadline-pairing-audit.jsonl',
    ]) {
      expect(classifier.classify(path.join(projectDir, alias)).strategy, alias).toBe('never-sync');
    }
  });

  it("GitSync's real staging filter drops every fenced path (new, modified, renamed-onto) and keeps ordinary files", () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-fence-gitsync-'));
    try {
      fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
      const manager = new GitSyncManager({
        projectDir,
        stateDir: path.join(projectDir, '.instar'),
        identityManager: { loadRegistry: () => ({ machines: {} }) } as never,
        securityLog: { append: () => {}, query: () => [], getPath: () => '' } as never,
        machineId: 'm_fence_test',
      });
      const porcelain = [
        '?? .instar/machine/threadline-pairing-policy.json',
        '?? .instar/machine/threadline-pairing-policy.required',
        ' M .instar/machine/threadline-pairing-policy.unenroll',
        '?? .instar/state/machine-local/',
        ' M .instar/state/machine-local/threadline-pairing-audit.jsonl',
        // Rename record: destination first, then the source as its own field.
        'R  .instar/state/machine-local/threadline-pairing-observed.2.json', 'notes/old.json',
        '?? notes/keep.md',
      ].join('\0') + '\0';
      // Only the git subprocess is stubbed; path joining and classification are the real code.
      (manager as unknown as { gitExecRaw: () => string }).gitExecRaw = () => porcelain;
      const eligible = (manager as unknown as { syncEligibleDirtyPaths: (p: string[]) => { filesToAdd: string[]; selected: string[]; stagedConflict: boolean } })
        .syncEligibleDirtyPaths(['.instar', 'notes']);
      expect(eligible).toEqual({
        filesToAdd: ['notes/keep.md'],
        selected: ['notes/keep.md'],
        stagedConflict: false,
      });
    } finally {
      rm(projectDir);
    }
  });

  it('ensureGitignore covers the server folder, so `git add` of the `.instar/state` ancestor stages nothing fenced', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-fence-gitignore-'));
    try {
      execFileSync('git', ['-C', dir, 'init', '-q']);
      ensureGitignore(dir);
      ensureGitignore(dir); // idempotent
      const lines = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
      expect(lines.filter((l) => l === '.instar/state/machine-local/').length).toBe(1);
      writeFixtureFiles(path.join(dir, '.instar'));
      fs.writeFileSync(path.join(dir, '.instar', 'state', 'ordinary.json'), '{}\n');
      for (const rel of SERVER_FILES) {
        const ignored = (() => {
          try { execFileSync('git', ['-C', dir, 'check-ignore', '-q', `.instar/${rel}`]); return true; } catch { return false; }
        })();
        expect(ignored, `.instar/${rel} gitignored`).toBe(true);
      }
      // The ancestor add a broad sync would issue for an untracked `.instar/state/`.
      execFileSync('git', ['-C', dir, 'add', '--', '.instar/state']);
      const staged = execFileSync('git', ['-C', dir, 'ls-files', '--cached', '--', '.instar'], { encoding: 'utf8' })
        .split('\n').filter(Boolean);
      expect(staged).toContain('.instar/state/ordinary.json'); // the add genuinely ran
      for (const f of staged) expect(f, f).not.toMatch(/^\.instar\/state\/machine-local\//);
    } finally {
      rm(dir);
    }
  });
});

// ── Backup snapshot + restore ──────────────────────────────────────────

describe('machine-local fences — backup snapshot carries nothing, restore writes nothing', () => {
  let stateDir: string;
  let warn: typeof console.warn;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-fence-backup-'));
    fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# agent\n');
    writeFixtureFiles(stateDir);
    fs.writeFileSync(path.join(stateDir, 'state', 'ordinary.json'), '{"ok":true}\n');
    warn = console.warn;
    console.warn = () => {};
  });

  afterEach(() => {
    console.warn = warn;
    rm(stateDir);
  });

  const expectNoMarkerInBackups = () => {
    for (const f of walkFiles(path.join(stateDir, 'backups'))) {
      expect(fs.readFileSync(f, 'utf8'), f).not.toContain(MARKER);
    }
  };

  it('a snapshot whose includeFiles names the files, folders, ancestors and alias spellings carries none of them', () => {
    // Symlink aliases inside the state dir: a file link and a folder link into each fenced folder.
    fs.symlinkSync(path.join('..', 'machine', 'threadline-pairing-policy.json'), path.join(stateDir, 'state', 'policy-alias.json'));
    fs.symlinkSync('machine-local', path.join(stateDir, 'state', 'ml-link'));
    fs.symlinkSync('machine', path.join(stateDir, 'machine-link'));
    const includeFiles = [
      'AGENT.md',
      'state/ordinary.json',
      ...STATE_FILES,
      ...STATE_FILES.map((f) => `.instar/${f}`),
      ...STATE_FILES.map((f) => `./${f}`),
      ...STATE_FILES.map((f) => f.toUpperCase()),
      'machine/', 'machine', 'state/machine-local/', 'state/machine-local',
      '.instar/machine/', '.instar/state/machine-local/',
      'state/machine-local/../machine-local/',
      // Ancestors: the whole state folder and the state-root glob.
      'state/', './',
      // Aliases resolving into the fenced folders.
      'state/policy-alias.json', 'state/ml-link/', 'state/ml-link/threadline-pairing-audit.jsonl',
      'machine-link/', 'machine-link/threadline-pairing-policy.required',
    ];
    const manager = new BackupManager(stateDir, { includeFiles });
    const snapshot = manager.createSnapshot('manual');
    expect(snapshot.files).toContain('AGENT.md'); // the snapshot genuinely ran
    expect(snapshot.files.some((f) => path.normalize(f) === path.normalize('state/ordinary.json'))).toBe(true);
    for (const f of snapshot.files) {
      const n = path.normalize(f).toLowerCase();
      expect(n, f).not.toMatch(/^(\.instar[\\/])?machine([\\/]|$)/);
      expect(n, f).not.toMatch(/(^|[\\/])machine-local([\\/]|$)/);
      expect(n, f).not.toMatch(/threadline-pairing/);
      expect(n, f).not.toMatch(/alias|link/);
    }
    expectNoMarkerInBackups();
  });

  /** Craft a snapshot (valid integrity hash) the way another machine or a pre-fence build could produce it. */
  function craftSnapshot(id: string, payload: Record<string, string>): void {
    const snapDir = path.join(stateDir, 'backups', id);
    let totalBytes = 0;
    for (const [rel, content] of Object.entries(payload)) {
      const abs = path.join(snapDir, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content);
      totalBytes += Buffer.byteLength(content);
    }
    const files = Object.keys(payload);
    const integrityHash = crypto.createHash('sha256').update(JSON.stringify({ files: [...files].sort(), totalBytes })).digest('hex');
    fs.writeFileSync(
      path.join(snapDir, 'manifest.json'),
      JSON.stringify({ id, createdAt: '2020-01-01T00:00:00.000Z', trigger: 'manual', files, totalBytes, integrityHash }, null, 2),
    );
  }

  const expectLiveFencedUnchanged = (extraForbidden: string[] = []) => {
    for (const rel of STATE_FILES) {
      expect(fs.readFileSync(path.join(stateDir, rel), 'utf8'), rel).toBe(fixtureContent(rel));
    }
    expect(fs.readdirSync(path.join(stateDir, 'machine')).sort()).toEqual(HOST_FILES.map((f) => path.basename(f)).sort());
    expect(fs.readdirSync(path.join(stateDir, 'state', 'machine-local')).sort()).toEqual(SERVER_FILES.map((f) => path.basename(f)).sort());
    for (const rel of extraForbidden) expect(fs.existsSync(path.join(stateDir, rel)), rel).toBe(false);
  };

  it('a restore whose tree contains the files, the fenced folders and their ancestors writes nothing into them', () => {
    const forged = '{"pairing":"allow","relay":"allow","forged":true}\n';
    const payload: Record<string, string> = {
      'AGENT.md': '# restored agent\n',
      'state/ordinary.json': '{"restored":true}\n',
      'state/machine-local/threadline-pairing-observed.9.json': forged,
      'state/machine-local/threadline-pairing-audit.jsonl': forged,
      'machine/threadline-pairing-policy.json': forged,
      'machine/threadline-pairing-policy.unenroll': forged,
      'machine/threadline-pairing-policy.new-marker': forged,
      './machine/threadline-pairing-policy.required': forged,
      '.instar/machine/threadline-pairing-policy.dotted': forged,
      '.instar/state/machine-local/threadline-pairing-observed.8.json': forged,
    };
    if (CASE_INSENSITIVE) {
      // Distinct names, so the snapshot folder itself holds one copy each.
      payload['MACHINE/threadline-pairing-policy.upper'] = forged;
      payload['STATE/MACHINE-LOCAL/threadline-pairing-observed.7.json'] = forged;
    }
    craftSnapshot('2020-01-01T000000Z', payload);
    new BackupManager(stateDir).restoreSnapshot('2020-01-01T000000Z');

    // The restore genuinely ran.
    expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf8')).toContain('restored agent');
    expect(fs.readFileSync(path.join(stateDir, 'state', 'ordinary.json'), 'utf8')).toContain('restored');
    expectLiveFencedUnchanged(['.instar']);
  });

  it('a restore never writes through a live symlink into a fenced folder (file link, folder link, dangling link)', () => {
    // Links already in the live state dir: copyFileSync and mkdirSync would follow each one.
    fs.symlinkSync(path.join('..', 'machine', 'threadline-pairing-policy.json'), path.join(stateDir, 'state', 'notes-link.json'));
    fs.symlinkSync('machine-local', path.join(stateDir, 'state', 'dirlink'));
    fs.symlinkSync(path.join('machine-local', 'threadline-pairing-observed.5.json'), path.join(stateDir, 'state', 'dangling.json'));
    fs.symlinkSync('machine', path.join(stateDir, 'machine-link'));
    const forged = '{"pairing":"allow","forged":true}\n';
    craftSnapshot('2020-01-02T000000Z', {
      'AGENT.md': '# restored agent\n',
      'state/notes-link.json': forged,
      'state/dirlink/threadline-pairing-observed.6.json': forged,
      'state/dirlink/nested/deep.json': forged,
      'state/dangling.json': forged,
      'machine-link/threadline-pairing-policy.required': forged,
    });
    new BackupManager(stateDir).restoreSnapshot('2020-01-02T000000Z');

    expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf8')).toContain('restored agent');
    expectLiveFencedUnchanged();
    // The dangling link was not followed to create its target.
    expect(fs.existsSync(path.join(stateDir, 'state', 'machine-local', 'threadline-pairing-observed.5.json'))).toBe(false);
  });

  it('an ordinary restore through a link that stays inside unfenced state still works (no over-blocking)', () => {
    fs.mkdirSync(path.join(stateDir, 'state', 'real-dir'), { recursive: true });
    fs.symlinkSync('real-dir', path.join(stateDir, 'state', 'ok-link'));
    craftSnapshot('2020-01-03T000000Z', {
      'state/ok-link/kept.json': '{"kept":true}\n',
      'state/brand-new/child.json': '{"new":true}\n',
    });
    new BackupManager(stateDir).restoreSnapshot('2020-01-03T000000Z');
    expect(fs.readFileSync(path.join(stateDir, 'state', 'real-dir', 'kept.json'), 'utf8')).toContain('kept');
    expect(fs.readFileSync(path.join(stateDir, 'state', 'brand-new', 'child.json'), 'utf8')).toContain('new');
    expectLiveFencedUnchanged();
  });
});
