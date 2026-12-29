/**
 * A stopped online backup is told once, and once when it works again (24 December 2026:
 * an agent's own online backup did not run, and nobody was told; it was found by hand).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { NotificationSelectivityGate, notificationContext } from '../../src/messaging/NotificationSelectivityGate.js';
import { withNotificationEnvelope } from '../../src/messaging/notificationStampers.js';
import { OnlineBackupWatch, onlineBackupEnvelope, type OnlineBackupWatchDeps } from '../../src/monitoring/OnlineBackupWatch.js';

const OP = 'tests/unit/online-backup-watch.test.ts';
const HOUR = 3_600_000;
const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const c of cleanup.splice(0)) await c(); });

function tempDir(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'online-backup-')));
  cleanup.push(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: OP }));
  return root;
}

function setup(over: Partial<OnlineBackupWatchDeps> = {}) {
  const root = tempDir();
  const projectDir = path.join(root, 'project');
  const stateDir = path.join(projectDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  const sent: string[] = [];
  const t = { now: Date.now(), speaks: true, fail: false };
  const deps: OnlineBackupWatchDeps = {
    projectDir, stateDir, gitBackup: { enabled: true }, speaks: () => t.speaks, now: () => t.now,
    send: async (text) => { if (t.fail) throw new Error('not delivered'); return { messageId: sent.push(text) }; }, ...over,
  };
  const arrived = (hoursAgo: number) => fs.writeFileSync(path.join(stateDir, 'state', 'online-backup.json'),
    JSON.stringify({ lastArrivedAt: new Date(t.now - hoursAgo * HOUR).toISOString(), destination: 'test' }));
  const notice = path.join(stateDir, 'state', 'online-backup-notice.json');
  const git = (args: string[], cwd = projectDir) => SafeGitExecutor.run(args, { cwd, operation: OP });
  const repo = () => {
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'test@example.invalid']); git(['config', 'user.name', 'Test']); git(['config', 'commit.gpgsign', 'false']);
  };
  const commit = (file: string) => {
    fs.writeFileSync(path.join(projectDir, file), String(Math.random()));
    git(['add', file]); git(['commit', '-m', 'state']);
  };
  const remote = () => {
    const bare = path.join(root, 'remote.git');
    fs.mkdirSync(bare); git(['init', '--bare', '-b', 'main'], bare);
    git(['remote', 'add', 'origin', bare]);
  };
  return { deps, watch: new OnlineBackupWatch(deps), sent, t, arrived, notice, git, repo, commit, remote };
}

describe('a backup that keeps its own arrival file', () => {
  it('tells once after two looks, stays silent, and tells once when it works again', async () => {
    const { watch, sent, arrived, notice } = setup();
    arrived(25);
    await watch.tick();
    expect(sent).toEqual([]);
    await watch.tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^My online backup has not worked since \w+, .+\. The data is still on this computer/);
    expect(sent[0]).toContain('There is nothing you need to do.');
    for (let i = 0; i < 5; i++) await watch.tick();
    expect(sent).toHaveLength(1);
    expect(fs.existsSync(notice)).toBe(true);
    arrived(0);
    await watch.tick(); await watch.tick();
    expect(sent.slice(1)).toEqual(['My online backup works again.']);
    expect(fs.existsSync(notice)).toBe(false);
  });

  it('says nothing while copies arrive, up to the limit of 24 hours', async () => {
    const { watch, sent, arrived } = setup();
    arrived(24);
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
  });

  it('a computer that was switched off does not raise a false alarm: the next copy arrives before the second look', async () => {
    const { watch, sent, arrived } = setup();
    arrived(60);
    await watch.tick();
    arrived(0);
    await watch.tick();
    arrived(60);
    await watch.tick();
    expect(sent).toEqual([]);
  });

  it('a restart does not repeat the message, and still tells when it works again', async () => {
    const { deps, watch, sent, arrived } = setup();
    arrived(30);
    await watch.tick(); await watch.tick();
    const next = new OnlineBackupWatch(deps);
    await next.tick(); await next.tick();
    expect(sent).toHaveLength(1);
    arrived(1);
    await next.tick();
    expect(sent).toHaveLength(2);
  });

  it('a message that did not get through is tried again', async () => {
    const { watch, sent, arrived, t, notice } = setup();
    arrived(30);
    t.fail = true;
    await watch.tick(); await watch.tick();
    expect(fs.existsSync(notice)).toBe(false);
    t.fail = false;
    await watch.tick();
    expect(sent).toHaveLength(1);
  });

  it('a note that cannot be written does not repeat the message', async () => {
    const { watch, sent, arrived, notice } = setup();
    arrived(30);
    fs.mkdirSync(path.join(notice, 'in-the-way'), { recursive: true });
    await watch.tick(); await watch.tick();
    expect(fs.statSync(notice).isDirectory()).toBe(true);
    for (let i = 0; i < 5; i++) await watch.tick();
    expect(sent).toHaveLength(1);
  });

  it('a machine that does not speak for the agent says nothing', async () => {
    const { watch, sent, arrived, t } = setup();
    arrived(30);
    t.speaks = false;
    await watch.tick(); await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
  });

  it('an unreadable file neither raises nor ends the report', async () => {
    const { watch, deps, sent, arrived } = setup();
    fs.writeFileSync(path.join(deps.stateDir, 'state', 'online-backup.json'), '{"lastArr');
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
    arrived(30);
    await watch.tick(); await watch.tick();
    fs.writeFileSync(path.join(deps.stateDir, 'state', 'online-backup.json'), '{}');
    await watch.tick();
    expect(sent).toHaveLength(1);
  });
});

describe('the built-in git backup (real repositories)', () => {
  it('state that is on no remote for more than a day is told, and the push ends it', async () => {
    const { watch, sent, t, repo, commit, remote, git } = setup();
    repo(); remote(); commit('.instar/a.json'); git(['push', '-u', 'origin', 'main']); commit('.instar/b.json');
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]); // the commit is fresh
    t.now += 25 * HOUR;
    await watch.tick(); await watch.tick();
    expect(sent).toHaveLength(1);
    git(['push', '-u', 'origin', 'main']);
    await watch.tick();
    expect(sent.slice(1)).toEqual(['My online backup works again.']);
  });

  it('an agent with nothing new for days is not reported', async () => {
    const { watch, sent, t, repo, commit, remote, git } = setup();
    repo(); remote(); commit('.instar/a.json'); git(['push', '-u', 'origin', 'main']);
    t.now += 10 * 24 * HOUR;
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
  });

  it('unsent work outside the agent state is not a backup problem', async () => {
    const { watch, sent, t, repo, commit, remote, git } = setup();
    repo(); remote(); commit('.instar/a.json'); git(['push', '-u', 'origin', 'main']);
    commit('code.ts');
    t.now += 48 * HOUR;
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
  });

  it.each([
    ['the backup is not switched on', undefined, true],
    ['the owner wants no pushes', { enabled: true, autoPush: false }, true],
    ['no remote is connected', { enabled: true }, false],
  ] as const)('says nothing when %s', async (_why, gitBackup, withRemote) => {
    const { watch, sent, t, repo, commit, remote } = setup({ gitBackup });
    repo(); if (withRemote) remote(); commit('.instar/a.json');
    t.now += 48 * HOUR;
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
  });

  it('an owner who says no after the message is not told that the backup works again', async () => {
    const { deps, sent, repo, commit, remote, notice } = setup({ gitBackup: { enabled: false } });
    repo(); remote(); commit('.instar/a.json');
    fs.writeFileSync(notice, '{}');
    await new OnlineBackupWatch(deps).tick();
    expect(sent).toEqual([]);
  });

  it('says nothing in a source checkout, where the built-in backup never runs', async () => {
    const { watch, deps, sent, t, repo, commit, remote } = setup();
    repo(); remote(); commit('.instar/a.json');
    fs.writeFileSync(path.join(deps.projectDir, '.instar-source-tree'), 'test\n');
    t.now += 48 * HOUR;
    await watch.tick(); await watch.tick();
    expect(sent).toEqual([]);
  });
});

describe('the message reaches a person (real delivery gate)', () => {
  it('is delivered where automatic messages are quiet by default', () => {
    const gate = new NotificationSelectivityGate(tempDir(), 'test-machine', () => ({ enabled: true, dryRun: false }));
    cleanup.unshift(() => gate.close());
    expect(gate.decide(7, onlineBackupEnvelope('1')).decision).toBe('deliver-push');
    expect(gate.decide(7, onlineBackupEnvelope('works')).decision).toBe('deliver-push');
    expect(gate.decide(7, { origin: 'automated', category: 'uncategorized', sourceContext: 'src/commands/server.ts' }).decision).toBe('record');
  });

  it.each(['a stopped backup', 'a backup that never was'])('after a failed send the quiet rules only keep the next try, and that is not taken for told: %s', async (which) => {
    const { deps, t, arrived, notice } = setup();
    fs.writeFileSync(path.join(deps.stateDir, 'config.json'), '{}');
    const gate = new NotificationSelectivityGate(tempDir(), 'test-machine', () => ({ enabled: true, dryRun: false }), () => t.now);
    cleanup.unshift(() => gate.close());
    const tries: string[] = [];
    const telegram = async (text: string) => {
      const routed = await gate.route(7, text, notificationContext.getStore());
      tries.push(routed.receipt ? 'kept' : t.fail ? 'failed' : 'arrived');
      if (routed.receipt) return routed.receipt;
      if (t.fail) throw new Error('no connection');
      return { messageId: tries.length };
    };
    const watch = new OnlineBackupWatch({ ...deps, send: (text, episode) => withNotificationEnvelope(onlineBackupEnvelope(episode), () => telegram(text)) });
    const never = which === 'a backup that never was';
    if (never) t.now = Date.parse('2026-12-24T01:00:00Z'); else arrived(30);
    await watch.tick(); // the first look only remembers
    t.now += never ? 73 * HOUR : HOUR;
    const told = () => (never ? 'toldAt' in JSON.parse(fs.readFileSync(path.join(deps.stateDir, 'state', 'no-online-backup.json'), 'utf-8')) : fs.existsSync(notice));
    t.fail = true;
    await watch.tick();
    t.fail = false;
    for (let i = 0; i < 5; i++) { t.now += HOUR; await watch.tick(); expect(told()).toBe(false); }
    t.now += HOUR;
    await watch.tick();
    expect(tries).toEqual(['failed', 'kept', 'kept', 'kept', 'kept', 'kept', 'arrived']);
    expect(told()).toBe(true);
    await watch.tick();
    expect(tries).toHaveLength(7);
  });

  it('the server starts the watch with that envelope, the live role and the owner conversation', () => {
    const source = fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf-8');
    const block = source.slice(source.indexOf('new OnlineBackupWatch({'), source.indexOf('ONLINE_BACKUP_CHECK_MS).unref()'));
    expect(block).toContain('coordinator.isAwake');
    expect(block).toContain('_cosTopicId() ?? telegram?.newestOwnerTopicId() ?? telegram?.getLifelineTopicId()');
    expect(block).toContain('return withNotificationEnvelope(onlineBackupEnvelope(episode), async () => telegram.sendToTopic(topic, text))');
    // Without a Telegram conversation the same text goes into the owner's app chat, and only then.
    expect(block.indexOf('if (!telegram || !topic) {')).toBeGreaterThan(-1);
    expect(block.indexOf('sendAppOwnerNotice(_appConversationService, server.mobilePairing,')).toBeGreaterThan(block.indexOf('if (!telegram || !topic) {'));
    expect(block).toContain('onlineBackupWatch.tick()');
  });
});
