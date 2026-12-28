import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GitSyncManager, type GitSyncConfig } from '../../src/core/GitSync.js';
import { GitLeaseStore } from '../../src/core/GitLeaseStore.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('saving an agent folder with an existing index', () => {
  let root: string;
  let manager: GitSyncManager;
  const file = (name: string) => path.join(root, '.instar', name);
  const git = (...args: string[]) => SafeGitExecutor.run(args, {
    cwd: root, encoding: 'utf-8', operation: 'tests/unit/git-sync-index.test.ts:git',
  }).trim();
  function write(name: string, text = 'fixture') {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(file(name), text);
  }
  function seed(name: string) {
    write(name, 'original');
    git('add', '.instar');
    git('commit', '-m', 'seed');
  }
  const names = () => git('ls-tree', '-r', '--name-only', 'HEAD').split('\n');
  function sync(autoPush: boolean) {
    return new GitSyncManager({
      projectDir: root, stateDir: file(''), machineId: 'fixture', autoPush,
      identityManager: {}, securityLog: {},
    } as GitSyncConfig);
  }
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-index-[fixture]-'));
    git('init', '-b', 'main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    manager = sync(false);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/git-sync-index.test.ts:cleanup' });
  });

  it.each([true, false])('commits a staged deletion once (new file %s)', extra => {
    seed('old.md');
    git('rm', '.instar/old.md');
    if (extra) write('new.md');
    const run = vi.spyOn(SafeGitExecutor, 'run');
    expect(manager.commitAndPush('save')).toBe(true);
    expect(run.mock.calls.filter(([args]) => args[0] === 'add')).toHaveLength(extra ? 1 : 0);
    expect(git('rev-list', '--count', 'HEAD')).toBe('2');
    expect(git('ls-tree', '-r', '--name-only', 'HEAD')).toBe(extra ? '.instar/new.md' : '');
    expect(manager.commitAndPush('idle')).toBe(false);
  });

  it('commits a staged rename and an unstaged deletion', () => {
    write('remove.md');
    seed('old.md');
    git('mv', '.instar/old.md', '.instar/new.md');
    SafeFsExecutor.safeUnlinkSync(file('remove.md'), { operation: 'tests/unit/git-sync-index.test.ts:delete' });
    expect(manager.commitAndPush('save')).toBe(true);
    expect(names()).toEqual(['.instar/new.md']);
  });

  it('stages ordinary MD and AD deletions', () => {
    seed('old.md');
    for (const name of ['old.md', 'added.md']) {
      write(name, 'edited');
      git('add', '.instar/' + name);
      SafeFsExecutor.safeUnlinkSync(file(name), { operation: 'tests/unit/git-sync-index.test.ts:delete' });
    }
    expect(manager.commitAndPush('save')).toBe(true);
    expect(git('ls-tree', '-r', '--name-only', 'HEAD')).toBe('');
    expect(git('status', '--porcelain')).toBe('');
  });

  it('keeps staged local files out of the first commit and on disk', () => {
    const local = ['app-conversations/item.json', 'messages/one.json', 'app-media/a.txt', 'nested/example.pem', 'demo.key'];
    for (const f of local) write(f);
    git('add', '.instar');
    write('ordinary.md');
    expect(manager.commitAndPush('save')).toBe(true);
    expect(names()).toEqual(['.instar/ordinary.md']);
    for (const f of local) expect(fs.readFileSync(file(f), 'utf8')).toBe('fixture');
  });

  it('unstages a tracked local edit even when it is the only change', () => {
    seed('example.key');
    write('example.key');
    git('add', '.instar');
    expect(manager.commitAndPush('save')).toBe(false);
    expect(git('diff', '--cached', '--name-only')).toBe('');
    expect(git('show', 'HEAD:.instar/example.key')).toBe('original');
    expect(fs.readFileSync(file('example.key'), 'utf8')).toBe('fixture');
  });

  it('checks the target of a staged rename even on a narrower save', () => {
    seed('public.txt');
    git('mv', '.instar/public.txt', '.instar/example.pem');
    write('ordinary.md');
    expect(manager.commitAndPush('save', [file('ordinary.md')])).toBe(true);
    expect(names()).toEqual(['.instar/ordinary.md']);
    expect(fs.readFileSync(file('example.pem'), 'utf8')).toBe('original');
  });

  it('does not expand a literal filename into a second file on a narrow save', () => {
    write('*.md');
    write('other.md');
    expect(manager.commitAndPush('save', [file('*.md')])).toBe(true);
    expect(names()).toEqual(['.instar/*.md']);
  });

  it('keeps a staged deletion of a local path', () => {
    seed('example.key');
    git('rm', '.instar/example.key');
    expect(manager.commitAndPush('save')).toBe(true);
    expect(git('ls-tree', '-r', '--name-only', 'HEAD')).toBe('');
  });

  it('leaves a staged file outside the agent folder alone on an idle save', () => {
    seed('ordinary.md');
    fs.writeFileSync(path.join(root, 'outside.key'), 'fixture');
    git('add', 'outside.key');
    expect(manager.commitAndPush('save')).toBe(false);
    expect(git('diff', '--cached', '--name-only')).toBe('outside.key');
  });

  it('renews a lease without committing or changing unrelated staged versions', () => {
    const registry = 'machines/registry.json';
    write(registry, JSON.stringify({ version: 1, machines: {} }));
    seed('unchanged.md');
    write('private.key', 'staged');
    write('unrelated.md', 'already staged');
    git('add', '.instar');
    write('private.key', 'newer');
    const otherEntries = () => git('ls-files', '--stage', '--', '.instar/private.key', '.instar/unrelated.md');
    const before = otherEntries();
    const store = new GitLeaseStore({
      machineId: 'fixture', registryAbsPath: file(registry),
      loadRegistry: () => JSON.parse(fs.readFileSync(file(registry), 'utf8')),
      saveRegistry: reg => write(registry, JSON.stringify(reg)),
      pullRebase: () => true,
      commitAndPush: (message, paths) => manager.commitAndPush(message, paths),
    });
    expect(store.refresh({
      epoch: 1, holder: 'fixture', nonce: 2, signature: 'fixture',
      acquiredAt: '2026-01-01T00:00:00Z', expiresAt: '2026-01-01T00:05:00Z',
    })).toBe(true);
    expect(git('diff', '--name-only', 'HEAD^', 'HEAD')).toBe('.instar/' + registry);
    expect(JSON.parse(git('show', 'HEAD:.instar/' + registry)).lease.nonce).toBe(2);
    expect(otherEntries()).toBe(before);
    expect(git('show', ':.instar/private.key')).toBe('staged');
    expect(fs.readFileSync(file('private.key'), 'utf8')).toBe('newer');
    expect(manager.commitAndPush('whole folder')).toBe(false);
    expect(otherEntries()).toBe(before);
    expect(git('rev-list', '--count', 'HEAD')).toBe('2');
  });

  it.each(['directory', 'different staged copy'])('stops a blocked save for a %s', kind => {
    seed('lease.json');
    write('private.key', 'staged');
    if (kind === 'different staged copy') write('lease.json', 'staged lease');
    git('add', '.instar');
    write('private.key', 'later');
    write('lease.json', 'new lease');
    const before = git('ls-files', '--stage');
    expect(manager.commitAndPush('save', [file(kind === 'directory' ? '' : 'lease.json')])).toBe(false);
    expect(git('ls-files', '--stage')).toBe(before);
    expect(git('rev-list', '--count', 'HEAD')).toBe('1');
  });

  describe('a file that holds a key', () => {
    // Invented, and put together here so that no line of this file looks like a key itself.
    const KEY = '1234567' + ':' + 'EXAMPLE'.repeat(5);
    const said = () => vi.mocked(console.warn).mock.calls.flat().join('\n');
    beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });

    it('stays out of the save and on the disk, the others go, and one line names it without the key', () => {
      seed('gone.md');
      git('rm', '.instar/gone.md');
      write('notes/keys.md', `bot ${KEY}`);
      write('ordinary.md', 'token: an-ordinary-word-of-code, src.core.some-long-module-name.another-long-name');
      write('large.txt', 'x'.repeat(1_000_001) + KEY);
      expect(manager.commitAndPush('save')).toBe(true);
      expect(names()).toEqual(['.instar/large.txt', '.instar/ordinary.md']);
      expect(fs.readFileSync(file('notes/keys.md'), 'utf8')).toBe(`bot ${KEY}`);
      expect(git('diff', '--cached', '--name-only')).toBe('');
      expect(manager.commitAndPush('again')).toBe(false);
      expect(said().match(/notes\/keys\.md/g)).toHaveLength(1);
      expect(said()).toContain('telegram-bot-token');
      expect(said()).not.toContain('EXAMPLE');
    });

    it('is judged by the staged content, and goes once the key is out of it', () => {
      write('a.md', KEY);
      git('add', '.instar');
      write('a.md', 'clean');
      write('b.md', 'clean');
      git('add', '.instar/b.md');
      expect(manager.commitAndPush('save', [file('b.md')])).toBe(true);
      expect(names()).toEqual(['.instar/b.md']);
      expect(manager.commitAndPush('save')).toBe(true);
      expect(git('show', 'HEAD:.instar/a.md')).toBe('clean');
    });

    it('stays out of a save that takes the working copies, too', () => {
      seed('first.md');
      write('private.key', 'staged');
      git('add', '.instar');
      write('private.key', 'later');
      write('a.md', KEY);
      write('b.md', 'clean');
      expect(manager.commitAndPush('save', [file('a.md'), file('b.md')])).toBe(true);
      expect(git('diff', '--name-only', 'HEAD^', 'HEAD')).toBe('.instar/b.md');
      expect(manager.commitAndPush('save', [file('a.md')])).toBe(false);
    });

    it('stops the save when Git has no size for a staged file, and the next save goes', () => {
      write('a.md', KEY);
      write('b.md', 'clean');
      const real = SafeGitExecutor.run.bind(SafeGitExecutor);
      const run = vi.spyOn(SafeGitExecutor, 'run').mockImplementation((args, opts) => {
        const out = real(args, opts);
        return String(args[1]).startsWith('--batch-check') ? out.replace(/ \d+$/m, ' missing') : out;
      });
      expect(manager.commitAndPush('save')).toBe(false);
      expect(git('rev-list', '--all', '--count')).toBe('0');
      expect(said()).toContain('Could not look for keys');
      run.mockRestore();
      expect(manager.commitAndPush('save')).toBe(true);
      expect(names()).toEqual(['.instar/b.md']);
    });

    it('goes as before when the owner switched this off', () => {
      write('config.json', JSON.stringify({ gitBackup: { leaveOutKeys: false } }));
      write('a.md', KEY);
      expect(manager.commitAndPush('save')).toBe(true);
      expect(names()).toContain('.instar/a.md');
    });
  });

  it('commits only a named new literal file beside a blocked private file', () => {
    seed('original.md');
    write('private.key');
    git('add', '.instar');
    write('private.key', 'later');
    write('*.md');
    write('other.md');
    expect(manager.commitAndPush('save', [file('*.md')])).toBe(true);
    expect(git('diff', '--name-only', 'HEAD^', 'HEAD')).toBe('.instar/*.md');
    expect(git('show', ':.instar/private.key')).toBe('fixture');
    expect(git('show', 'HEAD:.instar/*.md')).toBe('fixture');
  });

  it('saves ordinary work while a staged generated database changes on disk', () => {
    const db = 'app-media/uploads/index.sqlite';
    write(db, 'staged');
    git('add', '.instar');
    write(db, 'live');
    write(db + '-wal', 'journal');
    write('next.md');
    expect(manager.commitAndPush('save')).toBe(true);
    expect(names()).toEqual(['.instar/next.md']);
    expect(fs.readFileSync(file(db), 'utf8')).toBe('live');
    expect(fs.readFileSync(file(db + '-wal'), 'utf8')).toBe('journal');
  });

  it.each(['missing', 'link'])('protects a staged generated file when its disk copy is %s', kind => {
    const db = 'app-media/uploads/index.sqlite';
    write(db, 'staged');
    git('add', '.instar');
    SafeFsExecutor.safeUnlinkSync(file(db), { operation: 'tests/unit/git-sync-index.test.ts:delete' });
    write('next.md');
    if (kind === 'link') fs.symlinkSync(file('next.md'), file(db));
    expect(manager.commitAndPush('save')).toBe(false);
    expect(git('show', ':.instar/' + db)).toBe('staged');
  });

  it('protects a changing staged file beside the live database', () => {
    const name = 'app-media/uploads/other.sqlite';
    write(name, 'staged');
    git('add', '.instar');
    write(name, 'later');
    write('next.md');
    expect(manager.commitAndPush('save')).toBe(false);
    expect(git('show', ':.instar/' + name)).toBe('staged');
  });

  it('protects a staged link replaced on disk by a regular database', () => {
    const name = 'app-media/uploads/index.sqlite';
    write('next.md');
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.symlinkSync(file('next.md'), file(name));
    git('add', '.instar/' + name);
    SafeFsExecutor.safeUnlinkSync(file(name), { operation: 'tests/unit/git-sync-index.test.ts:delete' });
    write(name, 'later');
    expect(manager.commitAndPush('save')).toBe(false);
    expect(git('show', ':.instar/' + name)).toBe(file('next.md'));
  });

  it.each(['AD', 'MD', 'AM', 'MM'])('keeps the only staged version on %s and stops before add', status => {
    seed(status.startsWith('A') ? 'ordinary.md' : 'example.key');
    write('example.key', 'staged');
    git('add', '.instar');
    if (status.endsWith('M')) write('example.key', 'newer');
    else SafeFsExecutor.safeUnlinkSync(file('example.key'), { operation: 'tests/unit/git-sync-index.test.ts:delete' });
    write('next.md');
    const original = SafeGitExecutor.run.bind(SafeGitExecutor);
    const run = vi.spyOn(SafeGitExecutor, 'run').mockImplementation((args, opts) =>
      args[0] === 'push' ? '' : original(args, opts));
    expect(sync(true).commitAndPush('save')).toBe(false);
    expect(run.mock.calls.some(([args]) => ['add', 'reset', 'commit', 'push'].includes(args[0]))).toBe(false);
    expect(git('show', ':.instar/example.key')).toBe('staged');
  });

  it.each(['error', 'no effect', 'inspection error'])('stops on a failed index cleanup (%s)', kind => {
    write('example.key');
    git('add', '.instar');
    write('ordinary.md');
    const original = SafeGitExecutor.run.bind(SafeGitExecutor);
    const run = vi.spyOn(SafeGitExecutor, 'run').mockImplementation((args, opts) => {
      if (args[0] === 'push') return '';
      if (kind === 'inspection error' && args.includes('--diff-filter=d')) throw new Error('fixture');
      if (args[0] !== 'reset') return original(args, opts);
      if (kind === 'error') throw new Error('fixture');
      return '';
    });
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(sync(true).commitAndPush('save')).toBe(false);
    expect(run.mock.calls.some(([args]) => args[0] === 'commit' || args[0] === 'push')).toBe(false);
    expect(log).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(file('example.key'), 'utf8')).toBe('fixture');
  });
});
