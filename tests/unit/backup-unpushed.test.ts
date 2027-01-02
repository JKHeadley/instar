import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BackupManager } from '../../src/core/BackupManager.js';
import { runSecondCopyJob } from '../../src/core/BackupSecondCopy.js';
import { isInstarSourceTree } from '../../src/core/SourceTreeGuard.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let room: string;
let home: string;
let stateDir: string;
let bare: string;
const operation = 'tests/unit/backup-unpushed.test.ts';
const put = (dir: string, value: string, name = 'story') => fs.writeFileSync(path.join(dir, name), value);
const git = (cwd: string, ...args: string[]) => SafeGitExecutor.run(args, { cwd, operation, timeout: 20_000 }).trim();
const token = ['gh', 'p_', 'Aa1Bb2Cc3'.repeat(4)].join('');
beforeEach(() => {
  room = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'night-work-')));
  home = path.join(room, 'home');
  stateDir = path.join(home, '.instar');
  bare = path.join(room, 'origin.git');
  fs.mkdirSync(stateDir, { recursive: true });
  put(stateDir, 'Sample', 'AGENT.md');
  vi.stubEnv('HOME', room);
  vi.stubEnv('GIT_CONFIG_GLOBAL', '/dev/null');
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  for (const role of ['AUTHOR', 'COMMITTER']) {
    vi.stubEnv('GIT_' + role + '_NAME', 'Fixture');
    vi.stubEnv('GIT_' + role + '_EMAIL', 'fixture@example.invalid');
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  SafeFsExecutor.safeRmSync(room, { recursive: true, force: true, operation });
});

type Fixture = {
  path: string; displayPath: string; machineId: string; class: 'owned' | 'candidate';
  state: 'ok' | 'unknown'; remotes: { name: string }[];
};
function repo(name: string, remote = false): Fixture {
  const root = path.join(home, name);
  fs.mkdirSync(root);
  git(root, 'init', '-q', '-b', 'main');
  put(root, 'first\n');
  git(root, 'add', 'story');
  git(root, 'commit', '-qm', 'first');
  if (remote) {
    git(room, 'init', '--bare', '-b', 'main', bare);
    git(root, 'remote', 'add', 'origin', bare);
    git(root, 'push', '-u', 'origin', 'main');
  }
  return { path: root, displayPath: name, class: 'owned', state: 'ok', machineId: 'here', remotes: remote ? [{ name: 'origin' }] : [] };
}

function night(repos: Fixture[], maxBundleBytes?: number, agentHomes: string[] = []) {
  const file = path.join(room, 'night.tgz');
  const snapshot = { stateDir, trigger: 'nightly-copy' as const, staged: new BackupManager(stateDir).stageSqliteFiles() };
  const repositories = { machineId: 'here', repos, maxBundleBytes, roots: [], agentHomes };
  const job = { copyJob: 'pack' as const, file, secretNames: [], snapshot, repositories };
  const pack = runSecondCopyJob(job);
  if (!('id' in pack)) throw new Error('missing snapshot');
  const into = path.join(room, 'opened');
  const contents = runSecondCopyJob({ copyJob: 'check', id: pack.id, sha256: pack.sha256, into, file, keep: true });
  expect(contents).toHaveProperty(['files', 'unpushed/index.json']);
  const root = path.join(into, pack.id);
  const artifact = (name: string) => path.join(root, 'unpushed', name);
  const sheet = JSON.parse(fs.readFileSync(artifact('index.json'), 'utf8'));
  const files = Object.keys('files' in contents ? contents.files : {}).map((name) => fs.readFileSync(path.join(root, name)));
  return { rows: sheet.repositories, counts: sheet.counts, artifact, files, root };
}

it('recovers only the local tip in another clone with the required remote base', () => {
  const r = repo('leaf', true);
  const base = git(r.path, 'rev-parse', 'HEAD');
  put(r.path, 'second\n');
  git(r.path, 'commit', '-qam', 'second');
  const { rows, artifact } = night([r]);
  expect(rows[0].requiresFromRemote).toEqual([base]);
  const clone = path.join(room, 'clone');
  git(room, 'clone', bare, clone);
  const file = artifact(rows[0].bundle);
  git(clone, 'bundle', 'verify', file);
  git(clone, 'fetch', file, 'refs/heads/main:refs/heads/rescued');
  expect(git(clone, 'rev-parse', 'rescued')).toBe(git(r.path, 'rev-parse', 'HEAD'));
}, 60_000);

it('asks once about many pushed branches and keeps the one with its own work in last place', () => {
  const r = repo('leaf', true);
  for (let i = 0; i < 12; i++) {
    git(r.path, 'checkout', '-qb', 'done-' + i);
    git(r.path, 'commit', '-q', '--allow-empty', '-m', 'step ' + i);
  }
  git(r.path, 'push', '-q', 'origin', '--all');
  git(r.path, 'checkout', '-qb', 'zz-last');
  put(r.path, 'own\n');
  git(r.path, 'commit', '-qam', 'own');
  const run = vi.spyOn(SafeGitExecutor, 'run');
  const { rows } = night([r]);
  const asked = run.mock.calls.filter(([args]) => args.includes('rev-list')).length;
  run.mockRestore();
  expect(rows[0].branches).toEqual([{ ref: 'refs/heads/zz-last', head: git(r.path, 'rev-parse', 'HEAD') }]);
  expect(rows[0].refusedBranches).toBe(0);
  expect(asked).toBeLessThan(6);
}, 60_000);

it('saves tracked edits against their base even with every commit pushed and ignores configured helpers', () => {
  const r = repo('paper', true);
  const marker = path.join(room, 'ran');
  put(r.path, 'story filter=sample diff=sample\n', '.gitattributes');
  for (const key of ['diff.external', 'diff.sample.textconv', 'filter.sample.clean', 'core.fsmonitor']) {
    git(r.path, 'config', key, 'touch "' + marker + '"');
  }
  put(r.path, 'longer\n');
  const { rows, artifact } = night([r]);
  expect(fs.existsSync(marker)).toBe(false);
  expect(rows[0].bundle).toBeUndefined();
  const copy = rows[0].copies[0];
  expect(copy.base).toBe(git(r.path, 'rev-parse', 'HEAD'));
  expect(fs.readFileSync(artifact(copy.patch), 'utf8')).toContain('+longer');
}, 60_000);

it('restores a self contained branch without a remote and applies a binary edit', () => {
  const r = repo('book');
  put(r.path, '\0image\n');
  const { rows, artifact } = night([r]);
  expect(rows[0].requiresFromRemote).toEqual([]);
  const clone = path.join(room, 'clone');
  git(room, 'clone', '-b', 'main', artifact(rows[0].bundle), clone);
  git(clone, 'apply', artifact(rows[0].copies[0].patch));
  expect(fs.readFileSync(path.join(clone, 'story'), 'utf8')).toBe('\0image\n');
}, 60_000);

it('lists an untracked file by name and size without copying its contents', () => {
  const r = repo('book', true);
  put(r.path, 'never copied', 'draft');
  const unnamed = repo('unnamed');
  git(unnamed.path, 'remote', 'add', 'origin', unnamed.path);
  git(unnamed.path, 'fetch', '-q', 'origin');
  unnamed.remotes = [{ name: 'origin' }];
  put(unnamed.path, 'never named', '.env');
  const { rows, files, counts } = night([r, unnamed]);
  expect(counts).toEqual({ repositories: 1, copied: 0, leftOut: 1, reasons: {} });
  expect(rows[1].bundle).toBeUndefined();
  expect(rows[1].copies[0]).toMatchObject({ untracked: [], excludedNames: 1 });
  expect(rows[0].copies[0].untracked).toEqual([{ name: 'draft', bytes: 12 }]);
  expect(files.some((b) => b.includes('never copied'))).toBe(false);
  expect(rows[0].bundle).toBeUndefined();
}, 60_000);

it('names the largest bundle left out with its measured size and keeps the smaller one', () => {
  const large = repo('large');
  put(large.path, Array.from({ length: 5000 }, (_, i) => String(i)).join('\n'));
  git(large.path, 'commit', '-qam', 'many');
  const { rows, counts } = night([large, repo('small')], 2000);
  expect(rows[0]).toMatchObject({ path: 'large', omitted: 'size' });
  expect(rows[0].bytes).toBeGreaterThan(2000);
  expect(rows[0].bundle).toBeUndefined();
  expect(rows[1].bundle).toBeTruthy();
  expect(counts).toEqual({ repositories: 2, copied: 1, leftOut: 1, reasons: { size: 1 } });
}, 60_000);

it('keeps the ordinary snapshot when a repository breaks after discovery', () => {
  const r = repo('lost');
  fs.renameSync(path.join(r.path, '.git'), path.join(room, 'aside'));
  const { rows, root } = night([r]);
  expect(rows[0]).toMatchObject({ path: 'lost', omitted: expect.any(String) });
  expect(fs.readFileSync(path.join(root, 'AGENT.md'), 'utf8')).toBe('Sample');
}, 60_000);

it('omits intermediate credentials, messages, excluded paths and unsafe edits while restoring a clean neighbor', () => {
  const past = repo('past');
  put(past.path, token);
  git(past.path, 'commit', '-qam', 'temporary');
  put(past.path, 'clean');
  git(past.path, 'commit', '-qam', 'gone');
  const message = repo('message');
  git(message.path, 'commit', '--allow-empty', '-qm', token);
  const excluded = repo('excluded');
  put(excluded.path, 'settings', 'config.json');
  git(excluded.path, 'add', 'config.json');
  git(excluded.path, 'commit', '-qm', 'settings');
  const edit = repo('edit', true);
  put(edit.path, token);
  put(edit.path, 'sample', token);
  const { rows, files, counts, artifact } = night([past, message, excluded, edit, repo('clean')]);
  for (const row of rows.slice(0, 3)) {
    expect(row.omitted).toBeTruthy();
    expect(row.bundle).toBeUndefined();
  }
  expect(rows[3].copies[0].patch).toBeUndefined();
  expect(counts.leftOut).toBe(4);
  expect(files.some((b) => b.includes(token))).toBe(false);
  const clone = path.join(room, 'restored');
  git(room, 'clone', '-b', 'main', artifact(rows[4].bundle), clone);
  expect(git(clone, 'show', 'HEAD:story')).toBe('first');
}, 90_000);

it('restores a detached tip and its own patch without admitting a foreign work copy or registry row', () => {
  const r = repo('source', true);
  const work = path.join(home, 'detached');
  git(r.path, 'worktree', 'add', '--detach', work);
  put(work, 'detached\n');
  git(work, 'commit', '-qam', 'detached');
  put(work, 'later\n');
  const outside = path.join(room, 'outside');
  git(r.path, 'worktree', 'add', '--detach', outside);
  put(outside, 'outside contents');
  git(outside, 'commit', '-qam', 'outside');
  const named = path.join(room, 'named');
  git(r.path, 'worktree', 'add', '-b', 'theirs', named);
  put(named, 'named outside contents');
  git(named, 'commit', '-qam', 'named outside');
  const other = repo('other');
  const alias = path.join(home, 'alias');
  fs.symlinkSync(outside, alias, 'dir');
  const { rows, artifact } = night([r, other, { ...repo('maybe'), class: 'candidate' },
    { ...repo('peer'), machineId: 'there' }, { ...repo('stale'), state: 'unknown' },
    { ...r, path: outside }, { ...r, path: alias }], undefined, [other.path]);
  expect(rows).toHaveLength(1);
  expect(rows[0].branches).toHaveLength(1);
  expect(rows[0].omitted).toBeTruthy();
  const base = git(work, 'rev-parse', 'HEAD');
  expect(rows[0].branches[0].head).toBe(base);
  const copy = rows[0].copies.find((c: { base: string }) => c.base === base);
  const clone = path.join(room, 'rescued');
  git(room, 'clone', bare, clone);
  git(clone, 'fetch', artifact(rows[0].bundle), rows[0].branches[0].ref);
  git(clone, 'checkout', '--detach', 'FETCH_HEAD');
  git(clone, 'apply', artifact(copy.patch));
  expect(fs.readFileSync(path.join(clone, 'story'), 'utf8')).toBe('later\n');
}, 90_000);

it('refuses a deletion of a remote credential and a sensitive branch name without disclosing either', () => {
  const deletion = repo('deletion', true);
  put(deletion.path, token);
  git(deletion.path, 'commit', '-qam', 'before');
  git(deletion.path, 'push', 'origin', 'main');
  put(deletion.path, 'after');
  git(deletion.path, 'commit', '-qam', 'after');
  const named = repo('named');
  git(named.path, 'branch', token);
  const { rows, files, counts } = night([deletion, named]);
  expect(counts.leftOut).toBe(2);
  expect(rows[0].bundle).toBeUndefined();
  expect(rows[1].branches).toEqual([{ ref: 'refs/heads/main', head: git(named.path, 'rev-parse', 'HEAD') }]);
  expect(rows[1].refusedBranches).toBe(1);
  expect(files.some((b) => b.includes(token))).toBe(false);
}, 60_000);

it('keeps a history whose file is only named like a spare copy and leaves out a spare copy of a protected file', () => {
  const plain = repo('plain');
  put(plain.path, 'one\n', 'candidate-list.ts');
  git(plain.path, 'add', 'candidate-list.ts');
  git(plain.path, 'commit', '-qm', 'list');
  put(plain.path, 'two\n', 'candidate-list.ts');
  const spares = ['private.key.bak', 'config.json.new', 'service-login.key.bak', 'team-new.pem.new', 'secrets.bak/notes.txt'];
  const guarded = spares.map((name, i) => {
    const r = repo('guarded' + i);
    fs.mkdirSync(path.dirname(path.join(r.path, name)), { recursive: true });
    put(r.path, 'harmless\n', name);
    git(r.path, 'add', name);
    git(r.path, 'commit', '-qm', 'spare');
    return r;
  });
  const edited = spares.map((name, i) => {
    const r = repo('edited' + i, i === 0);
    fs.mkdirSync(path.dirname(path.join(r.path, name)), { recursive: true });
    put(r.path, 'harmless\n', name);
    git(r.path, 'add', name);
    return r;
  });
  const { rows, artifact } = night([plain, ...guarded, ...edited]);
  expect(rows[0].omitted).toBeUndefined();
  expect(rows[0].bundle).toBeTruthy();
  expect(fs.readFileSync(artifact(rows[0].copies[0].patch), 'utf8')).toContain('+two');
  for (const row of rows.slice(1, 1 + spares.length)) {
    expect(row.omitted).toBeTruthy();
    expect(row.bundle).toBeUndefined();
  }
  const left = rows.slice(1 + spares.length);
  expect(left).toHaveLength(spares.length);
  for (const row of left) {
    expect(row.copies[0].omitted).toBeTruthy();
    expect(row.copies[0].patch).toBeUndefined();
  }
}, 90_000);

it('counts a staged version that the saved edit cannot hold', () => {
  const r = repo('staged', true);
  put(r.path, 'staged only\n');
  git(r.path, 'add', 'story');
  put(r.path, 'first\n');
  const { rows, counts } = night([r]);
  expect(rows[0].copies[0].patch).toBeUndefined();
  expect(rows[0].copies[0].omitted).toBe('staged version');
  expect(counts).toEqual({ repositories: 1, copied: 0, leftOut: 1, reasons: { 'staged version': 1 } });
}, 60_000);

it('restores a large branch from a guarded shallow source checkout with a complete local range', () => {
  const r = repo('source', true);
  const first = git(r.path, 'rev-parse', 'HEAD');
  put(r.path, 'published\n');
  git(r.path, 'commit', '-qam', 'published');
  git(r.path, 'push', 'origin', 'main');
  const base = git(r.path, 'rev-parse', 'HEAD');
  put(r.path, 'chapter\n'.repeat(250_000));
  git(r.path, 'commit', '-qam', 'local');
  const tip = git(r.path, 'rev-parse', 'HEAD');
  put(r.path, first + '\n', '.git/shallow');
  put(r.path, '', '.instar-source-tree');
  expect(isInstarSourceTree(r.path)).toBe(true);
  const { rows, artifact, counts, root } = night([r]);
  expect(counts).toEqual({ repositories: 1, copied: 1, leftOut: 0, reasons: {} });
  expect(fs.readFileSync(path.join(root, 'AGENT.md'), 'utf8')).toBe('Sample');
  expect(rows[0].requiresFromRemote).toEqual([base]);
  const clone = path.join(room, 'second');
  git(room, 'clone', bare, clone);
  const file = artifact(rows[0].bundle);
  git(clone, 'bundle', 'verify', file);
  git(clone, 'fetch', file, 'refs/heads/main:refs/heads/saved');
  expect(git(clone, 'rev-parse', 'saved')).toBe(tip);
  expect(git(clone, 'cat-file', '-s', 'saved:story')).toBe('2000000');
}, 90_000);

it('rejects a shallow prerequisite and a shallow local tip without losing the snapshot', () => {
  const published = repo('published', true);
  const base = git(published.path, 'rev-parse', 'HEAD');
  git(published.path, 'commit', '--allow-empty', '-qm', 'local');
  put(published.path, base + '\n', '.git/shallow');
  const local = repo('local');
  put(local.path, git(local.path, 'rev-parse', 'HEAD') + '\n', '.git/shallow');
  const { rows, counts, root } = night([published, local]);
  expect(counts.reasons).toEqual({ shallow: 2 });
  expect(rows.map((r: { bundle?: string }) => r.bundle)).toEqual([undefined, undefined]);
  expect(fs.readFileSync(path.join(root, 'AGENT.md'), 'utf8')).toBe('Sample');
}, 60_000);

it('refuses every descendant of a credential across the former scan limit and restores its clean sibling', () => {
  const r = repo('siblings', true);
  git(r.path, 'checkout', '-qb', 'affected');
  put(r.path, ' '.repeat(999_990) + token + '\n');
  git(r.path, 'commit', '-qam', 'intermediate');
  const bad = git(r.path, 'rev-parse', 'HEAD');
  git(r.path, 'branch', 'related');
  put(r.path, 'removed\n');
  git(r.path, 'commit', '-qam', 'later');
  git(r.path, 'checkout', 'main');
  put(r.path, 'kept\n');
  git(r.path, 'commit', '-qam', 'clean');
  const { rows, artifact, counts } = night([r]);
  expect(counts.reasons).toEqual({ 'credential or excluded name': 2 });
  expect(rows[0].refusedBranches).toBe(2);
  expect(rows[0].branches).toEqual([{ ref: 'refs/heads/main', head: git(r.path, 'rev-parse', 'HEAD') }]);
  const clone = path.join(room, 'other');
  git(room, 'clone', bare, clone);
  const file = artifact(rows[0].bundle);
  git(clone, 'bundle', 'verify', file);
  git(clone, 'fetch', file, 'refs/heads/main:refs/heads/saved');
  expect(git(clone, 'show', 'saved:story')).toBe('kept');
  expect(() => git(clone, 'cat-file', '-e', bad)).toThrow();
}, 90_000);

it('checks whole large patches and binary postimages and distinguishes oversized objects', () => {
  const text = repo('text');
  const binary = repo('binary');
  const clean = repo('clean');
  const large = repo('large');
  put(text.path, ' '.repeat(999_990) + token + '\n');
  put(binary.path, '\0' + ' '.repeat(999_990) + token + '\n');
  put(clean.path, 'chapter\n'.repeat(250_000));
  put(large.path, 'x'.repeat(10_000_001));
  git(large.path, 'commit', '-qam', 'oversize');
  const { rows, counts, artifact } = night([text, binary, clean, large]);
  expect(counts.reasons).toEqual({ 'credential or excluded name': 2, size: 1 });
  expect(rows[0].copies[0].patch).toBeUndefined();
  expect(rows[1].copies[0].patch).toBeUndefined();
  expect(fs.statSync(artifact(rows[2].copies[0].patch)).size).toBeGreaterThan(2_000_000);
  expect(rows[3].bundle).toBeUndefined();
}, 90_000);

it('keeps history when a work copy index breaks and limits only eligible loose names', () => {
  const r = repo('many');
  const work = path.join(home, 'broken');
  git(r.path, 'worktree', 'add', '-b', 'other', work);
  const index = git(work, 'rev-parse', '--git-path', 'index');
  fs.writeFileSync(path.resolve(work, index), 'invalid index');
  for (let i = 0; i < 201; i++) put(r.path, 'local', 'note-' + i);
  put(r.path, 'local', '.env');
  put(r.path, 'local', token);
  const { rows, counts, files, artifact } = night([r]);
  expect(rows[0].copies[0]).toMatchObject({ extraNames: 1, excludedNames: 2 });
  expect(rows[0].copies[0].untracked).toHaveLength(200);
  expect(files.some((file) => file.includes(token))).toBe(false);
  expect(counts.reasons).toEqual({ 'not readable': 1 });
  const clone = path.join(room, 'clone');
  git(room, 'clone', '-b', 'other', artifact(rows[0].bundle), clone);
  expect(git(clone, 'show', 'HEAD:story')).toBe('first');
}, 60_000);
