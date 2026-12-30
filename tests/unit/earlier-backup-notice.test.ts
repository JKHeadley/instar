// safe-git-allow: fixture-only git commands build the made-up copies in temporary folders.
/**
 * What an earlier Git backup took along is found by names only, counts as sent only on Git's own
 * proof, and is told once. Made-up folders and contents; a bare repository on this disk stands in
 * for the other side, and nothing goes over a network or to a person.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EarlierBackupCheck, backupHold, type EarlierBackupDeps, type Visibility } from '../../src/core/earlierBackup.js';
import { LocalAttentionItems } from '../../src/core/LocalAttentionItems.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { repoVisibility } from '../../src/recommended/githubBackup.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { peerHolds } from '../../src/server/teamPeople.js';
import { ReachablePeople } from '../../src/users/ReachablePeople.js';

const REPO = 'made-up-owner/made-up-copy';
const ADDRESS = `https://github.com/${REPO}`;
const NO_NEW = 'The update prevents new uploads, but it doesn\'t remove the old copies. I recommend replacing the affected keys now. Shall I start?';
const UNKNOWN = `I couldn't verify who can see the repository. ${NO_NEW}`;
let root: string, dir: string, said: Array<Parameters<EarlierBackupDeps['raise']>[0]>, visibility: ReturnType<typeof vi.fn<(repo: string) => Promise<Visibility>>>;

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
function commit(...files: string[]): string {
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), 'made up\n');
  }
  git(dir, 'add', '-f', ...files);
  git(dir, 'commit', '-m', 'earlier');
  return git(dir, 'rev-parse', 'HEAD');
}
/** What Git writes when a fetch from this address finds this commit there. */
const found = (tip: string, address = ADDRESS, branch = 'main') => fs.writeFileSync(path.join(dir, '.git', 'FETCH_HEAD'), `${tip}\t\tbranch '${branch}' of ${address}\n`);
/** What Git writes when it has sent these commits, oldest first. */
function pushed(...commits: string[]): void {
  git(dir, 'update-ref', 'refs/remotes/origin/main', commits.at(-1)!);
  const lines = commits.map((c, n) => `${n ? commits[n - 1] : '0'.repeat(40)} ${c} Made Up <made-up@example.invalid> ${1_700_000_000 + n} +0000\tupdate by push\n`);
  fs.mkdirSync(path.join(dir, '.git/logs/refs/remotes/origin'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.git/logs/refs/remotes/origin/main'), lines.join(''));
}
const reached: EarlierBackupDeps['raise'] = async (n) => { said.push(n); return true; };
const check = (raise = reached, stateDir = dir, branch?: string) => new EarlierBackupCheck({ stateDir, branch, visibility, raise });
const note = () => (JSON.parse(fs.readFileSync(path.join(dir, 'state', 'earlier-backup.json'), 'utf8')) as { note: string }).note;
const texts = () => said.map((n) => n.text);
const pass = (c = check(), leads = true, holds: Array<Record<string, unknown>> = []) => c.pass(() => leads, async () => holds);

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'earlier-backup-'));
  dir = path.join(root, 'home');
  fs.mkdirSync(dir);
  for (const who of ['AUTHOR', 'COMMITTER']) {
    vi.stubEnv(`GIT_${who}_NAME`, 'Made Up');
    vi.stubEnv(`GIT_${who}_EMAIL`, 'made-up@example.invalid');
  }
  git(dir, 'init', '-b', 'main');
  git(dir, 'remote', 'add', 'origin', `${ADDRESS}.git`);
  said = [];
  visibility = vi.fn(async () => 'public' as Visibility);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/earlier-backup-notice.test.ts' });
});

describe('what counts as sent', () => {
  it('a commit that only this machine has stays a private note', async () => {
    commit('AGENT.md', 'config.json');
    await pass();
    expect([note(), said, visibility.mock.calls]).toEqual(['only-local', [], []]);
    expect(backupHold(dir)).toBeUndefined();
  });

  it.each([
    ['public', `The repository is public, so anyone could have copied them. ${NO_NEW}`, true],
    ['unknown', UNKNOWN, true],
    ['private', 'The repository is private. Anyone with access to that copy may still have those files. The update prevents new uploads of these files. Would you like me to help replace the affected keys?', false],
  ] as const)('found at the address of the backup, which is %s: said in the agreed words, removed files too', async (seen, words, urgent) => {
    visibility.mockResolvedValue(seen);
    commit('AGENT.md', 'config.json', 'secrets/store.enc', 'identity.json');
    git(dir, 'rm', '-r', '--cached', 'config.json', 'secrets', 'identity.json');
    found(commit('later.md'));
    await pass();
    expect(said.map((n) => [n.text, n.urgent])).toEqual([[`Your agent's Git backup included settings, machine keys and the secret store. ${words}`, urgent]]);
    expect(visibility.mock.calls).toEqual([[REPO]]);
  });

  it.each([
    ['a copy of the settings file counts as settings', 'config-backup-made-up.json', 'sent'],
    ['a folder with a similar name is nothing private', 'config-tools/docs.json', 'nothing'],
  ])('%s', async (_what, file, expected) => {
    commit('AGENT.md', file);
    found(commit('later.md'));
    await pass();
    expect(note()).toBe(expected);
    expect(said.map((n) => n.text)).toEqual(expected === 'sent' ? [expect.stringContaining('backup included settings.')] : []);
  });

  it('Git\'s own record of a push is enough, but no address is claimed', async () => {
    const other = path.join(root, 'other.git');
    git(root, 'init', '--bare', '-b', 'main', other);
    git(dir, 'remote', 'set-url', 'origin', other);
    commit('AGENT.md', 'config.json');
    git(dir, 'push', 'origin', 'main');
    git(dir, 'remote', 'set-url', 'origin', `${ADDRESS}.git`); // moved since: nothing says the push went here
    await pass();
    expect(texts()).toEqual([`Your agent's Git backup included settings. ${UNKNOWN}`]);
    expect(visibility).not.toHaveBeenCalled();
  });

  it('a push of the commit that was found there is the same copy; a later one counts with its whole history', async () => {
    const tip = commit('AGENT.md', 'config.json');
    found(tip);
    pushed(tip);
    await pass();
    expect(texts()).toEqual([expect.stringContaining('The repository is public')]);
    fs.renameSync(path.join(dir, 'state'), path.join(root, 'state-before'));
    said = [];
    pushed(tip, commit('later.md')); // only an ordinary file is new
    await pass();
    expect(texts()).toEqual([expect.stringContaining('The repository is public'), `Your agent's Git backup included settings. ${UNKNOWN}`]);
  });

  it('a private copy does not hide a push, nor a public copy that began with the same commit', async () => {
    visibility.mockResolvedValue('private');
    const tip = commit('AGENT.md', 'config.json');
    found(tip);
    pushed(tip);
    await pass();
    expect(said.map((n) => n.urgent)).toEqual([false, true]);
    // The same folder, now with a public address: what was told of the other two says nothing about this one.
    visibility.mockResolvedValue('public');
    git(dir, 'remote', 'set-url', 'origin', `${ADDRESS}-two.git`);
    found(tip, `${ADDRESS}-two`);
    const earlier = [{ earlierBackup: backupHold(dir) }];
    fs.renameSync(path.join(dir, 'state'), path.join(root, 'state-before'));
    await pass(check(), true, earlier);
    expect(texts().slice(2)).toEqual([expect.stringContaining('The repository is public')]);
  });

  it('recognises a private decision log without telling the owner to replace keys', async () => {
    found(commit('AGENT.md', 'state/judgment-provenance/2026-02-01.jsonl'));
    await pass();
    expect([note(), said]).toEqual(['other-private', []]);
  });

  it('files that hold no key are no reason to speak', async () => {
    found(commit('AGENT.md', 'imported-history/manifest.json', 'history-acquisition/export.json', 'history-acquisition-archives/export.zip', 'import-preview-staging/chat.json', 'state/telegram-callback-seen.json', 'state/owner-record/entry.json', 'state/lifeline-ingress-secret.guard.json', 'machine-ssh/client-ed25519-g1.pub'));
    await pass();
    expect([note(), said]).toEqual(['other-private', []]); // not told, and not taken for clean
  });

  it('exports beside a confirmed kind change nothing in what is said', async () => {
    found(commit('AGENT.md', 'config.json', 'history-acquisition/export.json'));
    await pass();
    expect([note(), texts()]).toEqual(['sent', [expect.stringContaining('backup included settings. The repository is public')]]);
  });

  it('a long record of pushes is read to its end', async () => {
    const old = commit('config.json');
    const many = Array.from({ length: 1200 }, (_, n) => `commit refs/heads/new\ncommitter Made Up <made-up@example.invalid> ${1_700_000_000 + n} +0000\ndata 1\nx\n`);
    // From a file: a text above 64 KB that Node hands over through a pipe now and then never ends on a Mac.
    const from = path.join(dir, '.git', 'many');
    fs.writeFileSync(from, many.join('\n'));
    const fd = fs.openSync(from, 'r');
    try { execFileSync('git', ['fast-import', '--quiet'], { cwd: dir, stdio: [fd, 'pipe', 'pipe'] }); } finally { fs.closeSync(fd); }
    pushed(old, ...git(dir, 'rev-list', '--reverse', 'refs/heads/new').split('\n'));
    await pass();
    expect(texts()).toEqual([`Your agent's Git backup included settings. ${UNKNOWN}`]);
  });

  it.each(['another address', 'another branch', 'only a remembered tip', 'files added after the tip'])('no proof: %s', async (how) => {
    const first = commit('AGENT.md');
    const tip = commit('config.json');
    if (how === 'another address') found(tip, 'https://github.com/made-up-owner/something-else');
    if (how === 'another branch') found(tip, ADDRESS, 'drafts');
    if (how === 'only a remembered tip') git(dir, 'update-ref', 'refs/remotes/origin/main', tip);
    if (how === 'files added after the tip') found(first);
    await pass();
    expect([note(), said, visibility.mock.calls]).toEqual(['only-local', [], []]);
  });

  it('a cut-off history is not taken for a clean one, and is looked at again', async () => {
    const whole = dir;
    commit('config.json');
    git(dir, 'rm', '--cached', 'config.json');
    commit('AGENT.md');
    dir = path.join(root, 'cut');
    git(root, 'clone', '--depth', '1', `file://${whole}`, dir);
    git(dir, 'remote', 'set-url', 'origin', `${ADDRESS}.git`);
    await pass();
    expect([note(), said]).toEqual(['incomplete', []]);
    git(dir, 'fetch', '--unshallow', `file://${whole}`);
    await pass();
    expect(note()).toBe('only-local');
  });

  it('a record that cannot be read is not taken for none, and a finished look is not made again', async () => {
    const tip = commit('AGENT.md', 'config.json');
    const record = path.join(dir, '.git', 'FETCH_HEAD');
    fs.mkdirSync(record);
    await pass();
    expect([note(), said]).toEqual(['incomplete', []]);
    fs.renameSync(record, path.join(root, 'not-readable'));
    found(tip, ADDRESS, 'drafts');
    await pass();
    expect(note()).toBe('only-local');
    const read = vi.spyOn(SafeGitExecutor, 'read');
    await pass();
    expect(read).not.toHaveBeenCalled();
  });

  it('a record that cannot be read does not hide what another one proves', async () => {
    const tip = commit('AGENT.md', 'config.json');
    pushed(tip);
    fs.mkdirSync(path.join(dir, '.git', 'FETCH_HEAD'));
    await pass();
    expect([note(), texts()]).toEqual(['incomplete', [`Your agent's Git backup included settings. ${UNKNOWN}`]]);
  });

  it('a branch that cannot be read does not hide what the main one proves', async () => {
    found(commit('AGENT.md', 'config.json'));
    fs.appendFileSync(path.join(dir, '.git', 'FETCH_HEAD'), `${'1'.repeat(40)}\t\tbranch 'drafts' of ${ADDRESS}\n`);
    await pass(check(reached, dir, 'drafts'));
    expect([note(), texts()]).toEqual(['incomplete', [expect.stringContaining('included settings. The repository is public')]]);
  });

  it('is told as unknown when the question about the repository fails', async () => {
    visibility.mockRejectedValue(new Error('made-up outage'));
    found(commit('config.json'));
    await pass();
    expect(texts()).toEqual([`Your agent's Git backup included settings. ${UNKNOWN}`]);
  });

  it('what is kept and what other machines get names no file, place or address, and only the owner of the folder can read it', async () => {
    found(commit('AGENT.md', 'config.json', 'identity.json'));
    await pass();
    const file = path.join(dir, 'state', 'earlier-backup.json');
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    const key = expect.stringMatching(/^[0-9a-f]{64}$/);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ note: 'sent', sent: [{ key, kinds: ['settings', 'keys'], visibility: 'public' }], told: [key] });
    expect(backupHold(dir)).toEqual({ sent: [{ key, kinds: ['settings', 'keys'], visibility: 'public' }], told: [key] });
  });
});

describe('who can see the repository', () => {
  const answer = (status: number, body: unknown) => vi.fn(async () => ({ status, json: async () => body }) as Response);
  it.each([
    [200, { full_name: 'Made-Up-Owner/made-up-copy', private: false }, 'public'],
    [200, { full_name: REPO, private: true }, 'private'],
    [200, { full_name: 'made-up-owner/renamed', private: true }, 'unknown'],
    [200, { full_name: REPO }, 'unknown'],
    [301, {}, 'unknown'],
    [404, {}, 'unknown'],
  ] as const)('an answer of %i %o reads as %s', async (status, body, expected) => {
    const ask = answer(status, body);
    expect(await repoVisibility(REPO, ask)).toBe(expected);
    expect(ask.mock.calls).toEqual([[`https://api.github.com/repos/${REPO}`, expect.objectContaining({ redirect: 'manual' })]]);
  });

  it('asks nobody about a name that could lead elsewhere, and no answer is unknown', async () => {
    const ask = answer(200, {});
    for (const name of ['../made-up', 'made-up-owner/..', 'a/b/c', 'a/b?x=1']) expect(await repoVisibility(name, ask)).toBe('unknown');
    expect(ask).not.toHaveBeenCalled();
    expect(await repoVisibility(REPO, vi.fn(async () => { throw new Error('offline'); }))).toBe('unknown');
  });
});

describe('told once, by the machine that speaks for the agent', () => {
  const people = (stateDir: string) => new ReachablePeople({
    stateDir, users: () => [], reachable: () => ({ slackAuthorizedIds: [] }), sharedMemoryPeople: () => [],
    privacyOn: () => false, ownerUserId: () => null, ownerName: () => 'Ann', phones: () => [],
  });
  /** What a machine gets when it asks the machine with the state folder `other`. */
  const asks = (other: string) => () => peerHolds({
    people: people(other), selfMachineId: 'm-self', authToken: () => 't', peers: () => [{ machineId: 'm-other', url: 'http://192.168.1.20:4040', kind: 'last-known-url' }],
    fetchImpl: (async () => ({ ok: true, status: 200, json: async () => ({ people: [], observedKeys: [], hold: people(other).hold() }) })) as unknown as typeof fetch,
  });
  const away = async () => { throw new Error('made-up outage'); };
  let lead: string;
  beforeEach(() => { lead = path.join(root, 'lead'); fs.mkdirSync(lead); });

  it('what another machine found reaches the owner through the lead, and not again after the lead moves', async () => {
    found(commit('AGENT.md', 'config.json'));
    const [here, there] = [check(), check(reached, lead)];
    await here.pass(() => false, asks(lead));
    expect(said).toEqual([]);
    await there.pass(() => true, asks(dir));
    expect(texts()).toEqual([expect.stringContaining('included settings. The repository is public')]);
    await here.pass(() => false, asks(lead));
    await here.pass(() => true, asks(lead));
    await there.pass(() => true, asks(dir));
    expect(said).toHaveLength(1);
  });

  it('a failed post is tried again by the lead, over a restart and with the other machine away', async () => {
    found(commit('AGENT.md', 'config.json'));
    await check().pass(() => false, asks(lead));
    const tries: string[] = [];
    await check(async (n) => { tries.push(n.conditionKey); return false; }, lead).pass(() => true, asks(dir));
    await check(reached, lead).pass(() => false, async () => []);
    expect([tries.length, said.length]).toEqual([1, 0]);
    await check(reached, lead).pass(() => true, away);
    await check(reached, lead).pass(() => true, away);
    expect(said.map((n) => n.conditionKey)).toEqual(tries);
  });

  it('a pass that changes nothing writes nothing', async () => {
    found(commit('AGENT.md', 'config.json'));
    const c = check();
    await pass(c);
    const write = vi.spyOn(fs, 'renameSync');
    await pass(c);
    await pass(check());
    expect(write).not.toHaveBeenCalled();
  });

  it('is said once more when it turns out worse, and not when it is only the same again', async () => {
    const entry = (kinds: string[], seen: string) => [{ earlierBackup: { sent: [{ key: 'a'.repeat(64), kinds, visibility: seen }], told: [] } }];
    const c = check();
    await pass(c, true, entry(['settings'], 'private'));
    await pass(c, true, entry(['settings'], 'private'));
    await pass(c, true, entry(['settings'], 'unknown'));
    await pass(c, true, entry(['settings'], 'public'));
    await pass(c, true, entry(['secrets'], 'private'));
    await pass(c, true, entry(['settings'], 'private'));
    expect(said.map((n) => [n.urgent, n.text.includes('the secret store')])).toEqual([[false, false], [true, false], [true, true]]);
    expect(new Set(said.map((n) => n.conditionKey)).size).toBe(3);
  });

  it('runs with the server, and a result that cannot be saved stops neither this nor the notice about people', async () => {
    found(commit('AGENT.md', 'config.json'));
    fs.mkdirSync(path.join(dir, 'state', 'earlier-backup.json'), { recursive: true });
    const ask = vi.fn(async (url: string, _init: object) => (url.startsWith('https://api.github.com/')
      ? { status: 200, json: async () => ({ full_name: REPO, private: false }) }
      : { ok: true, status: 200, json: async () => ({ people: [], observedKeys: [] }) }));
    vi.stubGlobal('fetch', ask);
    const localAttention = new LocalAttentionItems(dir);
    const server = Object.assign(Object.create(AgentServer.prototype) as object, { telegramAdapter: null, localAttention, mobilePairing: null });
    const reachablePeople = new ReachablePeople({
      stateDir: dir, users: () => [], reachable: () => ({ slackAuthorizedIds: ['U1', 'U2'] }), sharedMemoryPeople: () => [],
      privacyOn: () => false, ownerUserId: () => null, ownerName: () => 'Ann', phones: () => [],
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] });
    try {
      (server as unknown as { startReachNotices(o: object): void }).startReachNotices({
        config: { stateDir: dir, authToken: 't' }, reachablePeople, resolvePeerUrls: () => [{ machineId: 'm-other', url: 'http://192.168.1.20:4040', kind: 'last-known-url' }],
      });
      vi.advanceTimersByTime(3 * 60_000);
    } finally {
      vi.useRealTimers();
    }
    await vi.waitFor(() => expect(localAttention.list().map((i) => i.id).sort()).toEqual([expect.stringMatching(/^agent:earlier-git-backup:[0-9a-f]{64}$/), 'agent:team:second-person']), { timeout: 20_000 });
    expect(ask.mock.calls.map(([url, init]) => [url, Object.keys((init as { headers: object }).headers).sort()])).toEqual([
      ['http://192.168.1.20:4040/team/people', ['Authorization']], // asked once for both notices
      [`https://api.github.com/repos/${REPO}`, ['Accept', 'User-Agent']],
    ]);
  }, 30_000);
});

describe('a stop between the item and its mark', () => {
  const NOTICE = { conditionKey: `earlier-git-backup:${'a'.repeat(64)}`, title: 'made up', text: 'Made up. Shall I start?', once: true, urgent: true };
  const raise = (self: object) => (AgentServer.prototype as unknown as { raiseReachNotice(n: typeof NOTICE): Promise<boolean> }).raiseReachNotice.call(self as never, NOTICE);

  it('without Telegram: one item, and the phone gets the same mark twice, so it rings once', async () => {
    const localAttention = new LocalAttentionItems(dir);
    const onHubPost = vi.fn();
    const self = { telegramAdapter: null, localAttention, mobilePairing: { push: { onHubPost } } };
    expect([await raise(self), await raise(self)]).toEqual([true, true]);
    expect(localAttention.list()).toEqual([expect.objectContaining({ raisedCount: 1, priority: 'URGENT' })]);
    expect(new Set(onHubPost.mock.calls.map(([t]) => (t as { dedupeKey: string }).dedupeKey))).toEqual(new Set([`local-attention:agent:${NOTICE.conditionKey}`]));
  });

  function telegram(): { telegramAdapter: TelegramAdapter; posts: string[]; line: { down: boolean } } {
    const telegramAdapter = new TelegramAdapter({ token: 'made-up', chatId: '-1', pollIntervalMs: 100 }, dir);
    const posts: string[] = [];
    const line = { down: false };
    vi.spyOn(telegramAdapter as unknown as { apiCall(m: string, p: Record<string, unknown>): Promise<unknown> }, 'apiCall').mockImplementation(async (method, params) => {
      if (method === 'createForumTopic') return { message_thread_id: 7001, name: params.name };
      if (method !== 'sendMessage') return { ok: true };
      if (line.down) throw new Error('made-up outage');
      posts.push(String(params.text));
      return { message_id: posts.length };
    });
    return { telegramAdapter, posts, line };
  }

  it('with Telegram: a post that failed is tried again, one that arrived is not', async () => {
    const { telegramAdapter, posts, line } = telegram();
    try {
      line.down = true;
      expect([await raise({ telegramAdapter }), posts.length]).toEqual([false, 0]);
      line.down = false;
      expect([await raise({ telegramAdapter }), await raise({ telegramAdapter })]).toEqual([true, true]);
      expect(posts).toEqual([expect.stringContaining('Shall I start?')]);
    } finally {
      await telegramAdapter.stop();
    }
  });

  it('an owner who chose quiet finds it in the list and gets no message', async () => {
    const { telegramAdapter, posts } = telegram();
    telegramAdapter.selectivity = new NotificationSelectivityGate(dir, 'test-machine', () => ({ enabled: true, dryRun: false }));
    try {
      expect([await raise({ telegramAdapter }), await raise({ telegramAdapter })]).toEqual([true, true]);
      expect([posts, telegramAdapter.getAttentionItems().map((i) => i.status)]).toEqual([[], ['OPEN']]);
    } finally {
      await telegramAdapter.stop();
    }
  });
});
