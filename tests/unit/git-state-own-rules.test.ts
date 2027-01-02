// safe-git-allow: fixture-only git commands build the made-up copies in temporary folders.
/**
 * The state copy keeps to its own ignore rules, also when an ignore file is already there, and
 * asks Git itself what a commit or a new address would get. Made-up folders and contents only;
 * a bare repository on this disk stands in for the other side, and nothing goes over a network.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GITIGNORE, GitStateManager } from '../../src/core/GitStateManager.js';
import { gitAddressReaders } from '../../src/core/gitAddressReaders.js';
import { ensureGitignore } from '../../src/core/MachineIdentity.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { realGitHubBackupSurface } from '../../src/recommended/githubBackup.js';

const LOCAL = ['config.json', 'config.json.bak', 'machine/signing-key.pem', 'secrets/store.enc', 'state/.manifest-key', 'identity.json', 'memory.db', 'state/chat-copies/m_two.5.json'];
/** Every form a copy of the settings file has been given. */
const COPIES = [
  'config.json.bak', 'config.json.bak-20260102', 'config.json.before-made-up', 'config.before-1234.json', 'config-backup-made-up.json', 'config.backup-made-up.json', 'config.bak.json', 'config.json~',
  'state/config.json.bak', 'state/config.before-1234.json', 'state/config.before-made-up.json', 'state/config-pre-made-up.json',
];
/** Names that only look like one. */
const NO_COPIES = ['configuration-notes.md', 'config-notes.md', 'skills/made-up/config-map.json', 'state/github-monitor-config.json', 'config-tools/docs.json'];
const ELSEWHERE = 'https://example.invalid/made-up/copy.git';
/** An address that asks a stranger to sign in. */
const closed = async () => 'signed-in' as const;
/** A made-up ssh that runs Git's own receiving end in `root`: a copy that is sent really arrives in `other`. */
const madeUpSsh = () => {
  const ssh = path.join(root, 'ssh.sh');
  fs.writeFileSync(ssh, `for last; do :; done; cd '${root}' && eval "$last"\n`);
  vi.stubEnv('GIT_SSH_COMMAND', `sh '${ssh}'`);
  vi.stubEnv('GIT_SSH_VARIANT', 'simple');
};
/** Whatever Git would still send over the web ends at a closed door of this computer. */
const noWeb = () => git(dir, 'config', 'http.proxy', 'http://127.0.0.1:9');
let root: string, dir: string, other: string;

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
const put = (file: string, text = 'made up\n') => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};
const saved = (at = dir) => git(at, 'ls-tree', '-r', '--name-only', 'main').split('\n');
/** The other side has received nothing at all. */
const nothingSent = () => expect(git(other, 'for-each-ref')).toBe('');
const backup = () => realGitHubBackupSurface(dir, { branch: 'main' }).pushState('not-a-real-token', other);

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'git-state-rules-'));
  dir = path.join(root, 'home');
  other = path.join(root, 'other.git');
  fs.mkdirSync(dir);
  for (const who of ['AUTHOR', 'COMMITTER']) {
    vi.stubEnv(`GIT_${who}_NAME`, 'Made Up');
    vi.stubEnv(`GIT_${who}_EMAIL`, 'made-up@example.invalid');
  }
  git(root, 'init', '--bare', '-b', 'main', other);
  put('AGENT.md');
  LOCAL.forEach((file) => put(file));
});
afterEach(() => {
  vi.unstubAllEnvs();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/git-state-own-rules.test.ts' });
});

/** A copy made earlier, by hand: it already holds a settings file. */
function earlierCopy(): void {
  git(dir, 'init', '-b', 'main');
  git(dir, 'add', '-f', 'AGENT.md', 'config.json');
  git(dir, 'commit', '-m', 'earlier');
}

describe('a file that holds a key', () => {
  it('stays out of the first save and of every later one, and on the disk, until the key is out of it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // Invented, and put together here so that the line itself does not look like a key.
    const key = '1234567' + ':' + 'EXAMPLE'.repeat(5);
    put('notes.md', key);
    const manager = new GitStateManager(dir);
    manager.init();
    expect(saved()).toEqual(['.gitignore', 'AGENT.md']);
    manager.commit('only the left out file has changed');
    put('later.md', key);
    put('ordinary.md');
    manager.commit('later');
    expect(saved()).toEqual(['.gitignore', 'AGENT.md', 'ordinary.md']);
    expect(fs.readFileSync(path.join(dir, 'notes.md'), 'utf8')).toBe(key);
    const said = warn.mock.calls.flat().join('\n');
    warn.mockRestore();
    expect(said).toContain('notes.md');
    expect(said).not.toContain('EXAMPLE');
    put('notes.md', 'clean');
    manager.commit('clean');
    expect(saved()).toContain('notes.md');
  });
});

describe('copies of the settings file', () => {
  it('stay out of the state copy, and one added by force is refused', () => {
    COPIES.concat(NO_COPIES).forEach((file) => put(file));
    const manager = new GitStateManager(dir);
    manager.init();
    expect(saved()).toEqual(['.gitignore', 'AGENT.md', ...NO_COPIES.filter((f) => !f.startsWith('state/')).sort()]);
    git(dir, 'add', '-f', ...COPIES);
    expect(() => manager.commit('by force')).toThrow(/Nothing was committed: config/);
    expect(git(dir, 'diff', '--cached', '--name-only')).toBe('');
  });

  it('that already lie in an existing agent\'s folder are not taken by a plain "git add -A" after the update', () => {
    const home = path.join(root, 'agent');
    const at = (file: string) => path.join(home, '.instar', file);
    fs.mkdirSync(at('state'), { recursive: true });
    fs.mkdirSync(at('skills/made-up'), { recursive: true });
    fs.mkdirSync(at('config-tools'));
    fs.writeFileSync(path.join(home, '.gitignore'), '.instar/config.json\n');
    ['config.json', ...COPIES, ...NO_COPIES].forEach((file) => fs.writeFileSync(at(file), 'made up\n'));
    git(home, 'init', '-q', '-b', 'main');
    const migrator = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4042, hasTelegram: false, projectName: 'made-up' });
    const update = () => (migrator as unknown as { migrateSettingsCopiesGitignore?(r: unknown): void }).migrateSettingsCopiesGitignore?.({ upgraded: [], skipped: [], errors: [] });
    update();
    const rules = fs.readFileSync(path.join(home, '.gitignore'), 'utf8');
    update();
    expect(fs.readFileSync(path.join(home, '.gitignore'), 'utf8')).toBe(rules);
    git(home, 'add', '-A');
    expect(git(home, 'diff', '--cached', '--name-only').split('\n')).toEqual(['.gitignore', ...NO_COPIES.map((f) => `.instar/${f}`).sort()]);
    expect(COPIES.every((file) => fs.existsSync(at(file)))).toBe(true);
  });
});

describe('the state copy and its own ignore rules', () => {
  it.each(['instar git init', 'the recommended backup'])('an ignore file that is already there gets the missing rules: %s', (entrance) => {
    ensureGitignore(dir); // what an agent's folder is given when it is made: rules for the folder above
    fs.appendFileSync(path.join(dir, '.gitignore'), '# mine\ndrafts/\n');
    const before = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    put('drafts/idea.md');
    if (entrance === 'instar git init') new GitStateManager(dir).init();
    else backup();
    expect(saved()).toEqual(['.gitignore', 'AGENT.md']);
    expect(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').startsWith(before)).toBe(true);
  });

  it('a new ignore file leaves out the machine folder too', () => {
    new GitStateManager(dir).init();
    expect(saved()).toEqual(['.gitignore', 'AGENT.md']);
  });

  it('an ignore file shared by a link stays as it is, and the files stay out', () => {
    fs.writeFileSync(path.join(root, 'shared'), '*.scratch\n');
    fs.symlinkSync(path.join(root, 'shared'), path.join(dir, '.gitignore'));
    new GitStateManager(dir).init();
    expect(fs.readFileSync(path.join(root, 'shared'), 'utf8')).toBe('*.scratch\n');
    expect(saved()).toEqual(['.gitignore', 'AGENT.md']);
  });

  it('a rule that takes a file back in stops the first commit, and every try after it, until it is gone', () => {
    const rules = path.join(dir, '.gitignore');
    fs.writeFileSync(rules, `${DEFAULT_GITIGNORE}!config.json\n`); // written behind our own rules: the later line wins
    const manager = new GitStateManager(dir);
    expect(() => manager.init()).toThrow(/Nothing was committed: config\.json must stay on this machine/);
    expect(() => manager.commit('again')).toThrow(/Nothing was committed/);
    expect(backup()).toBeNull();
    nothingSent();
    expect(fs.existsSync(path.join(dir, 'config.json'))).toBe(true);

    fs.writeFileSync(rules, fs.readFileSync(rules, 'utf8').replace('!config.json\n', ''));
    manager.commit('now it fits');
    expect(saved()).toEqual(['.gitignore', 'AGENT.md']);
  });

  it('a file staged by force is not committed and not sent, and the next commit goes on', () => {
    const manager = new GitStateManager(dir);
    manager.init();
    git(dir, 'remote', 'add', 'origin', ELSEWHERE);
    put('MEMORY.md');
    git(dir, 'add', '-f', 'machine/signing-key.pem');
    expect(backup()).toBeNull();
    nothingSent();
    expect(fs.existsSync(path.join(dir, 'machine/signing-key.pem'))).toBe(true);
    manager.commit('the rest');
    expect(saved()).toEqual(['.gitignore', 'AGENT.md', 'MEMORY.md']);
  });

  it('a file that an earlier copy already holds is not committed again when it changed', () => {
    earlierCopy();
    put('.gitignore', LOCAL.slice(1).join('\n'));
    put('config.json', 'changed\n');
    const head = git(dir, 'rev-parse', 'HEAD');
    const manager = new GitStateManager(dir);
    expect(() => manager.commit('changed')).toThrow(/Nothing was committed: config\.json must stay/);
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).toBe('changed\n');
    expect(git(dir, 'ls-files', 'config.json')).toBe('config.json');

    // Taking it out of Git is always possible; the file stays.
    fs.appendFileSync(path.join(dir, '.gitignore'), '\nconfig.json\n');
    git(dir, 'rm', '-q', '--cached', 'config.json');
    manager.commit('taken out');
    expect(saved()).toEqual(['.gitignore', 'AGENT.md']);
    expect(fs.existsSync(path.join(dir, 'config.json'))).toBe(true);
  });

  it('a history that holds such a file is not sent, also when the file was deleted since', async () => {
    earlierCopy();
    git(dir, 'rm', '-q', '--cached', 'config.json');
    put('.gitignore', LOCAL.join('\n'));
    git(dir, 'add', '.gitignore');
    git(dir, 'commit', '-m', 'taken out');
    const head = git(dir, 'rev-parse', 'HEAD');

    expect(backup()).toBeNull();
    nothingSent();
    await expect(async () => new GitStateManager(dir, { remote: ELSEWHERE }, closed).push()).rejects.toThrow(/Nothing was sent: the history of this copy holds config\.json/);
    expect(git(dir, 'remote')).toBe('');
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
  });

  const daily = 'state/judgment-provenance/2026-02-01.jsonl';
  const marker = 'MADE_UP_REPLAY_MARKER';

  it('unstages a tracked decision log after a new entry and leaves the entry on disk', () => {
    const manager = new GitStateManager(dir);
    manager.init();
    git(dir, 'remote', 'add', 'origin', other);
    put(daily, '{}\n');
    git(dir, 'add', '-f', daily);
    git(dir, 'commit', '-m', 'tracked daily log');
    const before = git(dir, 'rev-parse', 'HEAD');
    fs.appendFileSync(path.join(dir, daily), JSON.stringify({ _contentFull: { replayParts: marker } }) + '\n');
    expect(() => manager.commit('routine backup')).toThrow(/Nothing was committed: state\/judgment-provenance/);
    expect(git(dir, 'diff', '--cached', '--name-only')).toBe('');
    expect(backup()).toBeNull();
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(before);
    expect(fs.readFileSync(path.join(dir, daily), 'utf8')).toContain(marker);
    nothingSent();
  });

  it.each([['decision log', daily], ['page of a chat from another machine', 'state/chat-copies/m_two.5.json']])('sends a clean backup and refuses a later history containing a removed %s', (_name, daily) => {
    new GitStateManager(dir).init();
    git(dir, 'remote', 'add', 'origin', other);
    put(daily, JSON.stringify({ _contentFull: { replayParts: marker } }));
    const first = backup()!.head;
    expect(saved(other)).not.toContain(daily);
    git(dir, 'add', '-f', daily);
    git(dir, 'commit', '-m', 'tracked by hand');
    git(dir, 'rm', '--cached', daily);
    git(dir, 'commit', '-m', 'stop tracking');
    expect(backup()).toBeNull();
    expect(git(other, 'rev-parse', 'main')).toBe(first);
    expect(git(other, 'log', '--all', '--format=%H', '--', daily)).toBe('');
  });

  it('an address that got the copy before does not get such a file later', async () => {
    const manager = new GitStateManager(dir);
    manager.init();
    git(dir, 'remote', 'add', 'origin', other);
    const first = backup()!.head;
    git(dir, 'add', '-f', 'secrets/store.enc');
    git(dir, 'commit', '-m', 'by hand');
    expect(backup()).toBeNull();
    expect(git(other, 'rev-parse', 'main')).toBe(first);
    await expect(async () => new GitStateManager(dir, { remote: ELSEWHERE }, closed).push()).rejects.toThrow(/Nothing was sent: .*secrets\/store\.enc/);
    expect(git(dir, 'remote', 'get-url', 'origin')).toBe(other);
  });

  it('another branch with such a file does not stop the one that is sent', () => {
    new GitStateManager(dir).init();
    git(dir, 'remote', 'add', 'origin', other);
    git(dir, 'checkout', '-q', '-b', 'aside');
    git(dir, 'add', '-f', 'config.json');
    git(dir, 'commit', '-m', 'aside');
    git(dir, 'checkout', '-q', 'main');
    expect(backup()!.head).toBe(git(other, 'rev-parse', 'main'));
  });

  it('a name with signs that Git reads as a pattern is named exactly and taken off the stage', () => {
    const manager = new GitStateManager(dir);
    manager.init();
    put('secrets/[a] *.enc');
    git(dir, 'add', '-f', ':(literal)secrets/[a] *.enc');
    put('MEMORY.md');
    expect(() => manager.commit('x')).toThrow('secrets/[a] *.enc');
    expect(git(dir, 'diff', '--cached', '--name-only')).toBe('MEMORY.md');
  });

  it('a clean copy is sent to a new address', () => {
    new GitStateManager(dir).init();
    git(dir, 'remote', 'add', 'origin', ELSEWHERE);
    expect(backup()!.head).toBe(git(other, 'rev-parse', 'main'));
    expect(saved(other)).toEqual(['.gitignore', 'AGENT.md']);
  });

  it.each([
    ['open to everybody', 'git@example.invalid:other.git', 'anyone', /everybody can read this address/],
    ['answered with a redirect', 'git@garden-shed:other.git', 'moved', /did not confirm this repository address/],
  ] as const)('an address that is %s gets nothing, by hand or by itself, and the copy here stays', async (_name, address, readers, reason) => {
    const manager = new GitStateManager(dir, { remote: address, autoPush: true, commitDebounceSeconds: 0 }, async () => readers);
    manager.init();
    madeUpSsh();
    const kept = git(dir, 'rev-parse', 'HEAD');
    await expect(async () => manager.push()).rejects.toThrow(reason);
    nothingSent();
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(kept);

    // The automatic one after a save: the save stays, one fixed line says that the copy stopped.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    put('MEMORY.md');
    manager.autoCommit('memory', 'made up');
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('Automatic Git backup stopped')));
    warn.mockRestore();
    expect(saved()).toContain('MEMORY.md');
    nothingSent();
  });

  it.each([
    ['another push address', [['remote', 'set-url', '--push', 'origin', 'ELSE']]],
    ['a second push address', [['remote', 'set-url', '--push', 'origin', 'NAMED'], ['remote', 'set-url', '--add', '--push', 'origin', 'ELSE']]],
    ['a rule that rewrites the address', [['config', 'url.ELSE.insteadOf', 'NAMED']]],
  ])('nothing is sent and the address before stays when Git would send it elsewhere, also when that is set during the question: %s', async (_name, commands) => {
    const named = 'https://example.invalid/named.git'; const earlier = 'https://example.invalid/earlier.git';
    const manager = new GitStateManager(dir, { remote: named }, async () => {
      for (const args of commands) git(dir, ...args.map((a) => a.replace('ELSE', other).replace('NAMED', named)));
      return 'signed-in';
    });
    manager.init();
    git(dir, 'remote', 'add', 'origin', earlier);
    noWeb();
    await expect(async () => manager.push()).rejects.toThrow(/another address than the one that was named/);
    nothingSent();
    expect(git(dir, 'config', '--get', 'remote.origin.url')).toBe(earlier);
  });

  it('an address is asked before every push, also when it got the copy before', async () => {
    madeUpSsh();
    let readers: 'signed-in' | 'anyone' = 'signed-in';
    const manager = new GitStateManager(dir, { remote: 'git@example.invalid:other.git' }, async () => readers);
    manager.init();
    expect(await manager.push()).toEqual({ firstPush: true });
    const first = git(other, 'rev-parse', 'main');
    put('MEMORY.md');
    manager.commit('more');
    expect(await manager.push()).toEqual({ firstPush: false });
    const second = git(other, 'rev-parse', 'main');
    expect(second).not.toBe(first);
    put('MEMORY.md', 'again\n');
    manager.commit('again');
    readers = 'anyone';
    await expect(async () => manager.push()).rejects.toThrow(/Nothing was sent/);
    expect(git(other, 'rev-parse', 'main')).toBe(second);
  });

  it('where nobody can tell who reads the address, a copy goes on only where our own note says that the last one went, and that is said, by hand and by itself', async () => {
    madeUpSsh();
    const shed = 'git@garden-shed:other.git'; const barn = 'git@garden-barn:other.git';
    let readers: 'signed-in' | 'unknown' = 'unknown';
    const manager = new GitStateManager(dir, { remote: shed, autoPush: true, commitDebounceSeconds: 0 }, async () => readers);
    manager.init();
    await expect(async () => manager.push()).rejects.toThrow(/no record that its last copy went there/);
    nothingSent();
    manager.setRemote(barn);
    readers = 'signed-in';
    await manager.push();
    readers = 'unknown';
    manager.setRemote(shed); // the same history stands there, but the last copy went elsewhere
    await expect(async () => manager.push()).rejects.toThrow(/no record that its last copy went there/);

    readers = 'signed-in';
    await manager.push();
    readers = 'unknown';
    put('MEMORY.md');
    manager.commit('more');
    expect(await manager.push()).toEqual({ firstPush: false, notice: expect.stringContaining('could not be verified who can read') });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    put('MEMORY.md', 'again\n');
    manager.autoCommit('memory', 'made up');
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be verified who can read')));
    warn.mockRestore();
    expect(git(other, 'show', 'main:MEMORY.md')).toBe('again');

    manager.setRemote(barn);
    await expect(async () => manager.push()).rejects.toThrow(/no record that its last copy went there/);
    // Somebody else's history stands at the address from before.
    manager.setRemote(shed);
    git(dir, 'push', '-q', '--force', other, `${git(dir, 'commit-tree', '-m', 'somebody else', git(dir, 'rev-parse', 'HEAD^{tree}'))}:refs/heads/main`);
    await expect(async () => manager.push()).rejects.toThrow(/no record that its last copy went there/);
  });

  describe('an address that asked for a sign-in when the last copy went there', () => {
    type Who = 'signed-in' | 'anyone' | 'moved' | 'unreachable' | 'unknown';
    const shed = 'git@garden-shed:other.git'; const barn = 'git@garden-barn:other.git';
    let n = 0;
    /** Something new to send, one push by a program that has just started, and whether it arrived. */
    const push = async (who: Who | typeof gitAddressReaders, ownerSays?: Parameters<GitStateManager['push']>[0], remote = shed) => {
      const manager = new GitStateManager(dir, { remote }, typeof who === 'string' ? async () => who : who);
      if (!manager.isInitialized()) manager.init();
      put('MEMORY.md', `${++n}\n`);
      manager.commit(`save ${n}`);
      const said = await manager.push(ownerSays).then((r) => r.notice ?? 'sent', String);
      let there = '';
      try { there = git(other, 'show', 'main:MEMORY.md'); } catch { /* nothing arrived yet */ }
      return { arrived: there === String(n), said };
    };
    const never = () => { throw new Error('nobody is to be asked'); };
    beforeEach(() => madeUpSsh());

    it('gets the next copy also while no answer comes, and that is said; the owner is not asked', async () => {
      expect((await push('signed-in', never)).arrived).toBe(true);
      for (let i = 0; i < 2; i++) expect(await push('unreachable', never)).toEqual({ arrived: true, said: expect.stringContaining('could not be verified this time') });
    });

    it('a timeout is a missing answer, a certificate that does not fit is not', async () => {
      const service = 'git@github.com:./other.git';
      const fails = (err: unknown) => (remote: string) => gitAddressReaders(remote, (async () => { throw err; }) as unknown as typeof fetch);
      await push('signed-in', never, service);
      expect(await push(fails(new DOMException('made up', 'TimeoutError')), never, service)).toEqual({ arrived: true, said: expect.stringContaining('could not be verified this time') });
      expect((await push(fails(Object.assign(new TypeError('fetch failed'), { cause: { code: 'CERT_HAS_EXPIRED' } })), () => 'ask', service)).arrived).toBe(false);
    });

    it.each([
      ['it was open to everybody in between', async () => { expect((await push('anyone')).arrived).toBe(false); }],
      ['it had moved in between', async () => { expect((await push('moved')).arrived).toBe(false); }],
      ['another address was named in between', async () => { const m = new GitStateManager(dir, { remote: shed }); m.setRemote(barn); m.setRemote(shed); }],
      ['it was asked with no clear answer in between', async () => { await push('unknown', () => 'failed'); }],
    ])('the owner is asked after all when %s', async (_name, between) => {
      await push('signed-in');
      await between();
      const asked: boolean[] = [];
      expect((await push('unreachable', (_remote, onlyTakenBack) => { asked.push(onlyTakenBack); return 'ask'; })).arrived).toBe(false);
      expect(asked).toEqual([false]);
    });

    it('seen open to everybody, it gets nothing later either where no owner can be asked', async () => {
      await push('signed-in');
      await push('anyone');
      for (const who of ['unreachable', 'unknown'] as const) expect((await push(who)).arrived).toBe(false);
      expect((await push('signed-in')).arrived).toBe(true);
    });

    it('once the owner was asked, their word counts there too, and a missing answer is no way around it', async () => {
      expect((await push('unknown', () => 'ask')).arrived).toBe(false);
      const { askOwnerAboutPlace } = await import('../../src/core/backupPlaceQuestion.js');
      const board = { view: () => undefined, createCard: () => ({ ok: true }) } as never;
      await push('unknown', (remote) => askOwnerAboutPlace(remote, { stateDir: dir, machineId: 'm_a', computer: null, svc: board, owner: 'sam' }));
      expect((await push('signed-in', (_remote, onlyTakenBack) => (onlyTakenBack ? 'yes' : 'ask'))).arrived).toBe(true);
      for (const says of ['ask', 'failed', 'no-board'] as const) {
        expect((await push('signed-in', () => says)).arrived).toBe(false);
        expect((await push('unreachable', () => says)).arrived).toBe(false);
      }
    });
  });

  describe('an installation from before the note, where no owner can be asked', () => {
    const shed = 'git@garden-shed:other.git'; const barn = 'git@garden-barn:other.git';
    const at = (remote: string) => new GitStateManager(dir, { remote }, async () => 'unknown');
    const more = (text: string) => { put('MEMORY.md', text); at(shed).commit('more'); };
    beforeEach(() => {
      madeUpSsh();
      // Begun and sent with the commands of that time.
      put('.gitignore', DEFAULT_GITIGNORE);
      git(dir, 'init', '-b', 'main');
      git(dir, 'add', '-A');
      git(dir, 'commit', '-m', 'earlier');
      git(dir, 'remote', 'add', 'origin', shed);
      git(dir, 'push', '-u', 'origin', 'main');
    });

    it('goes on after the update; from then on another address gets nothing', async () => {
      for (const text of ['one\n', 'two\n']) {
        more(text);
        expect((await at(shed).push()).notice).toContain('could not be verified who can read');
        expect(git(other, 'show', 'main:MEMORY.md')).toBe(text.trim());
      }
      await expect(async () => at(barn).push()).rejects.toThrow(/no record that its last copy went there/);
    });

    it.each([
      ['by command', () => at(shed).setRemote(barn)],
      ['in the settings', () => {}],
      ['in the settings, with a pull after it', () => at(barn).pull()],
    ])('another address gets nothing when it changed before the first copy after the update: %s', async (_name, change) => {
      const first = git(other, 'rev-parse', 'main');
      more('one\n');
      change();
      await expect(async () => at(barn).push()).rejects.toThrow(/no record that its last copy went there/);
      expect(git(other, 'rev-parse', 'main')).toBe(first);
    });

    it('naming the same address again changes nothing', async () => {
      more('one\n');
      at(shed).setRemote(shed);
      expect((await at(shed).push()).notice).toContain('could not be verified who can read');
    });
  });

  it.each([
    ['a user name and a password', 'https://sam:made-up-word@127.0.0.1:1/copy.git', 'https://127.0.0.1:1/copy.git'],
    ['a part after ?', 'git@garden-shed:copy.git?key=made-up-word', 'an address that cannot be shown here'],
    ['a part after #', 'git@garden-shed:copy.git#made-up-word', 'an address that cannot be shown here'],
  ])('%s of the address stands in no state, no error and no record', async (_name, remote, shown) => {
    const log = path.join(dir, 'audit');
    vi.stubEnv('INSTAR_AUDIT_LOG_DIR', log); vi.stubEnv('INSTAR_AUDIT_LOG_DISABLED', '');
    const manager = new GitStateManager(dir, { remote }, async () => 'signed-in');
    manager.init();
    expect(manager.status().remote).toBe(shown);
    fs.writeFileSync(path.join(dir, '.git', 'config.lock'), ''); // Git cannot set the address, so nothing goes out and the failed command names it
    const said = await manager.push().catch(String) + String((() => { try { manager.pull(); } catch (e) { return e; } })());
    const bad = String((() => { try { manager.setRemote('ftp://sam:made-up-word@example.invalid/copy.git'); } catch (e) { return e; } })());
    expect(said).toContain(`origin ${shown}`);
    expect(bad).toContain('Invalid remote URL');
    const record = fs.readdirSync(log).map((f) => fs.readFileSync(path.join(log, f), 'utf-8')).join('');
    expect(record).toContain('copy.git');
    expect(said + bad + record).not.toMatch(/made-up-word/);
  });
});
