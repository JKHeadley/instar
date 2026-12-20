import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { retryChangedSnapshot, firstChange, freezeGraphDist, asChangedBuild } from '../helpers/conversation-graph-frozen-dist.mjs';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const changed = (path = 'dist/x.js') => Object.assign(new Error('fixture-build-changed-during-snapshot'), { fixtureRelativeModule: path });

describe('frozen build snapshot: bounded retry when another lane changes the build', () => {
  it('retries a changed build and returns the first consistent snapshot', async () => {
    let calls = 0; const phases: string[] = []; const logs: string[] = [];
    const result = await retryChangedSnapshot(async () => { calls++; if (calls < 3) throw changed(); return 'snapshot'; }, { waitMs: 1, onPhase: (p: string) => phases.push(p), log: (l: string) => logs.push(l) });
    expect(result).toBe('snapshot');
    expect(calls).toBe(3);
    expect(phases).toEqual(['snapshot-retry-1', 'snapshot-retry-2']);
    expect(JSON.parse(logs[0])).toEqual({ fixtureSnapshotChanged: 'dist/x.js', attempt: 1 });
  });
  it('still fails when the build keeps changing past the bound', async () => {
    let calls = 0;
    await expect(retryChangedSnapshot(async () => { calls++; throw changed('dist/y.js'); }, { attempts: 3, waitMs: 1, log: () => {} })).rejects.toMatchObject({ message: 'fixture-build-changed-during-snapshot', fixtureRelativeModule: 'dist/y.js' });
    expect(calls).toBe(3);
  });
  it('does not start another copy when the wait itself ran past the budget', async () => {
    let calls = 0; let clock = 0;
    const readings = [0, 10, 61_000]; // start, the check before the wait, the check after a slow wait
    await expect(retryChangedSnapshot(async () => { calls++; throw changed(); }, { attempts: 10, waitMs: 1, budgetMs: 60_000, now: () => readings[Math.min(clock++, readings.length - 1)], log: () => {} })).rejects.toThrow('fixture-build-changed-during-snapshot');
    expect(calls).toBe(1);
    expect(clock).toBe(3);
  });
  it('stops retrying when the time budget would be exceeded', async () => {
    let calls = 0; let clock = 0;
    await expect(retryChangedSnapshot(async () => { calls++; clock += 30_000; throw changed(); }, { attempts: 10, waitMs: 1, budgetMs: 60_000, now: () => clock, log: () => {} })).rejects.toThrow('fixture-build-changed-during-snapshot');
    expect(calls).toBe(2);
  });
  it('never retries any other failure', async () => {
    let calls = 0;
    await expect(retryChangedSnapshot(async () => { calls++; throw new Error('fixture-module-snapshot-mismatch'); }, { waitMs: 1, log: () => {} })).rejects.toThrow('fixture-module-snapshot-mismatch');
    expect(calls).toBe(1);
  });
});

describe('frozen build snapshot: names the first changed path', () => {
  const row = (path: string, bytes = 1, mtimeNs = '1') => ({ path, bytes, executable: false, mtimeNs });
  const mod = (module: string, sourceSha256 = 'a') => ({ module, sourceSha256, loadedDistSha256: 'b' });
  it('an added or removed file', () => {
    expect(firstChange(['a'], ['a', 'b'], [row('a')], [row('a'), row('b')], [], [], [])).toBe('b');
    expect(firstChange(['a', 'b'], ['a'], [row('a'), row('b')], [row('a')], [], [], [])).toBe('b');
  });
  it('a rewritten file', () => {
    expect(firstChange(['a', 'b'], ['a', 'b'], [row('a'), row('b')], [row('a'), row('b', 1, '2')], [], [], [])).toBe('b');
  });
  it('a changed critical source module', () => {
    expect(firstChange(['a'], ['a'], [row('a')], [row('a')], [mod('server/X')], [mod('server/X', 'c')], [row('a')])).toBe('src/server/X.ts');
  });
  it('a changed built module with the same size and time', () => {
    const built = (loadedDistSha256: string) => ({ module: 'server/X', sourceSha256: 'a', loadedDistSha256 });
    expect(firstChange(['a'], ['a'], [row('a')], [row('a')], [built('b')], [built('z')], [row('a')])).toBe('dist/server/X.js');
  });
  it('a copy that came out short', () => {
    expect(firstChange(['a'], ['a'], [row('a', 5)], [row('a', 5)], [], [], [row('a', 4)])).toBe('a');
  });
});

describe('frozen build snapshot: a real copy changed mid-snapshot', () => {
  it('discards the first copy before retrying and returns a copy with the new bytes', async () => {
    const token = `probe-${process.pid}-${Date.now()}`;
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-frozen-dist-repo-'));
    try {
      const write = (rel: string, body: string) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), body); };
      write('package.json', JSON.stringify({ name: 'probe', files: ['dist'] }));
      write('package-lock.json', '{}');
      write('src/m.ts', 'export const m = 1;\n');
      // A minimal guard the helper imports from the copy for cleanup.
      write('dist/core/SafeFsExecutor.js', "import fs from 'node:fs';\nexport const SafeFsExecutor = { async safeRm(p, o) { fs.rmSync(p, { recursive: !!o?.recursive, force: !!o?.force }); } };\n");
      write('dist/m.js', `export const m = '${token}-v1';\n`);
      fs.mkdirSync(path.join(repo, 'node_modules'));
      const later = new Date(Date.now() + 5_000); fs.utimesSync(path.join(repo, 'dist/m.js'), later, later);
      const copiesOfV1 = () => fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('conversation-graph-code-')).filter((n) => { try { return fs.readFileSync(path.join(os.tmpdir(), n, 'dist/m.js'), 'utf8').includes(`${token}-v1`); } catch { return false; } });
      let changedOnce = false; let firstRoots: string[] = []; let firstRootsLeftAtRetry: string[] | null = null;
      const snapshot = await freezeGraphDist(repo, ['m'], (phase: string) => {
        if (phase === 'copy-ready' && !changedOnce) {
          changedOnce = true;
          firstRoots = copiesOfV1();
          fs.writeFileSync(path.join(repo, 'dist/m.js'), `export const m = '${token}-v2-longer';\n`);
          const t = new Date(Date.now() + 10_000); fs.utimesSync(path.join(repo, 'dist/m.js'), t, t);
        }
        if (phase === 'snapshot-retry-1') firstRootsLeftAtRetry = firstRoots.filter((n) => fs.existsSync(path.join(os.tmpdir(), n)));
      }, { waitMs: 1, log: () => {} });
      try {
        expect(changedOnce).toBe(true);
        expect(firstRoots).toHaveLength(1); // the first attempt's whole temp root, seen while it existed
        expect(firstRootsLeftAtRetry).toEqual([]); // and gone, directory and all, before the retry
        expect(fs.readFileSync(path.join(snapshot.root, 'dist/m.js'), 'utf8')).toContain(`${token}-v2-longer`);
      } finally { await snapshot.close(); }
      expect(fs.existsSync(snapshot.root)).toBe(false);
    } finally { SafeFsExecutor.safeRmSync(repo, { recursive: true, force: true, operation: 'tests/unit/conversation-graph-frozen-dist-retry.test.ts:probe-repo' }); }
  });
});

describe('frozen build snapshot: a file that disappears after it was listed', () => {
  const OP = 'tests/unit/conversation-graph-frozen-dist-retry.test.ts:vanish';
  const HELPER = 'dist/native/instar-desktop-capture-test-1-0', OTHER = 'dist/native/other-lane.js';
  let made: string[] = [];
  beforeEach(() => { // every temporary folder, the copies of failed attempts included
    made = []; const real = fs.mkdtempSync;
    vi.spyOn(fs, 'mkdtempSync').mockImplementation(((prefix: string) => { const dir = real(prefix); made.push(dir); return dir; }) as typeof fs.mkdtempSync);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of made) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
  });
  function makeRepo(declared = ['dist']): string {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-frozen-dist-vanish-'));
    const write = (rel: string, body: string) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), body); };
    write('package.json', JSON.stringify({ name: 'probe', files: declared }));
    write('package-lock.json', '{}');
    write('src/m.ts', 'export const m = 1;\n');
    write('dist/core/SafeFsExecutor.js', 'export const SafeFsExecutor = { async safeRm() {} };\n'); // afterEach removes the copies
    write('dist/m.js', 'export const m = 1;\n');
    write(OTHER, '// deleted by another lane\n');
    write(HELPER, 'temporary helper of another test');
    fs.mkdirSync(path.join(repo, 'node_modules'));
    const later = new Date(Date.now() + 5_000); fs.utimesSync(path.join(repo, 'dist/m.js'), later, later);
    return repo;
  }
  async function freeze(repo: string, onPhase: (phase: string) => void = () => {}) {
    const logs: unknown[] = [];
    const snapshot = await freezeGraphDist(repo, ['m'], onPhase, { attempts: 2, waitMs: 1, log: (line: string) => logs.push(JSON.parse(line)) });
    await snapshot.close(); // its folder stays until afterEach, because safeRm above deletes nothing
    return { logs, has: (rel: string) => fs.existsSync(path.join(snapshot.root, rel)) };
  }

  it.each([HELPER, OTHER])('deleted before it is read, %s is retried and named', async (rel) => {
    const repo = makeRepo(); const real = fs.lstatSync; let deleted = false;
    vi.spyOn(fs, 'lstatSync').mockImplementation(((file: fs.PathLike, ...rest: []) => {
      if (!deleted && String(file) === path.join(repo, rel)) { deleted = true; SafeFsExecutor.safeUnlinkSync(path.join(repo, rel), { operation: OP }); }
      return real(file, ...rest);
    }) as typeof fs.lstatSync);
    const copy = await freeze(repo);
    expect(copy.logs).toEqual([{ fixtureSnapshotChanged: rel, attempt: 1 }]);
    expect([copy.has('dist/m.js'), copy.has(rel)]).toEqual([true, false]);
  });
  it('deleted just before it is copied, a file is retried and named', async () => {
    const repo = makeRepo(); let deleted = false;
    const copy = await freeze(repo, (phase) => { if (phase === 'copy-start' && !deleted) { deleted = true; SafeFsExecutor.safeUnlinkSync(path.join(repo, OTHER), { operation: OP }); } });
    expect(copy.logs).toEqual([{ fixtureSnapshotChanged: OTHER, attempt: 1 }]);
    expect([copy.has('dist/m.js'), copy.has(OTHER)]).toEqual([true, false]);
  });
  it('the listing is as before: a temporary helper is left out, a folder with such a name is copied, a link is refused', async () => {
    const repo = makeRepo(); const folder = 'dist/native/instar-desktop-capture-test-2-0';
    fs.mkdirSync(path.join(repo, folder)); fs.writeFileSync(path.join(repo, folder, 'child.js'), '1');
    const copy = await freeze(repo);
    expect([copy.logs, copy.has(HELPER), copy.has(`${folder}/child.js`)]).toEqual([[], false, true]);
    fs.symlinkSync(path.join(repo, 'dist/m.js'), path.join(repo, 'dist/native/instar-desktop-capture-test-3-0'));
    await expect(freeze(repo)).rejects.toThrow('fixture-code-symlink-refused');
  });
  it.each(['not-built', 'dist/native/instar-desktop-capture-test-9-9'])('a declared path that stays missing still fails, with its name: %s', async (missing) => {
    await expect(freeze(makeRepo(['dist', missing]))).rejects.toMatchObject({ message: 'fixture-build-changed-during-snapshot', fixtureRelativeModule: missing });
  });
  it('a failed copy counts only when its source is gone, and a path outside the repository never does', async () => {
    const repo = makeRepo(); const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-frozen-dist-outside-'));
    const copyError = (from: string, to: string) => fs.promises.copyFile(from, to).then(() => { throw new Error('the copy did not fail'); }, (error: NodeJS.ErrnoException) => error);
    const sourceGone = await copyError(path.join(repo, 'dist/gone.js'), path.join(outside, 'copy.js'));
    const noDestination = await copyError(path.join(repo, OTHER), path.join(outside, 'no-folder', 'copy.js'));
    const elsewhere = await copyError(path.join(outside, 'gone.js'), path.join(outside, 'copy.js'));
    expect([sourceGone.code, noDestination.code, elsewhere.code]).toEqual(['ENOENT', 'ENOENT', 'ENOENT']);
    expect(asChangedBuild(sourceGone, repo)).toMatchObject({ message: 'fixture-build-changed-during-snapshot', fixtureRelativeModule: 'dist/gone.js', cause: sourceGone });
    expect(asChangedBuild(noDestination, repo)).toBe(noDestination);
    expect(asChangedBuild(elsewhere, repo)).toBe(elsewhere);
  });
});
