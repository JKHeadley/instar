/**
 * An agent that never had an online backup says so once a week, until there is one or the owner says no.
 * (Before: its setting could say "on" with no place to send to, and nobody was told.)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { OnlineBackupWatch, type OnlineBackupWatchDeps } from '../../src/monitoring/OnlineBackupWatch.js';
import { NO_BACKUP_TEXT } from '../../src/monitoring/NoOnlineBackupReminder.js';

const OP = 'tests/unit/no-online-backup-reminder.test.ts';
const DAY = 86_400_000;
const roots: string[] = [];
afterEach(() => { for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: OP }); });

function setup(config: Record<string, unknown> = { gitBackup: { enabled: true, autoPush: true } }) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'no-backup-')));
  roots.push(root);
  const projectDir = path.join(root, 'project');
  const stateDir = path.join(projectDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  const settings = (c: Record<string, unknown>) => fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(c));
  settings(config);
  const sent: string[] = [];
  const t = { now: Date.parse('2026-12-24T12:00:00Z'), speaks: true, fail: false, receipt: (n: number): Awaited<ReturnType<OnlineBackupWatchDeps['send']>> => ({ messageId: n }) };
  const make = () => new OnlineBackupWatch({
    projectDir, stateDir, gitBackup: config.gitBackup as { enabled?: boolean }, speaks: () => t.speaks, now: () => t.now,
    send: async (text) => { if (t.fail) throw new Error('not delivered'); return t.receipt(sent.push(text)); },
  });
  const state = { watch: make() };
  /** One look a day; the server looks every hour. */
  const days = async (n: number) => { for (let i = 0; i < n; i++) { await state.watch.tick(); t.now += DAY; } };
  const git = (args: string[], cwd: string) => SafeGitExecutor.run(args, { cwd, operation: OP });
  const repo = (cwd: string, remote: boolean) => {
    git(['init', '-b', 'main'], cwd);
    if (remote) git(['remote', 'add', 'origin', path.join(root, 'remote.git')], cwd);
  };
  const commit = (cwd: string, file: string) => {
    git(['config', 'user.email', 'test@example.invalid'], cwd); git(['config', 'user.name', 'Test'], cwd); git(['config', 'commit.gpgsign', 'false'], cwd);
    git(['add', file], cwd); git(['commit', '-m', 'state'], cwd);
  };
  /** The online place itself; without it every push fails. */
  const place = () => { const bare = path.join(root, 'remote.git'); fs.mkdirSync(bare); git(['init', '--bare', '-b', 'main'], bare); };
  return { root, projectDir, stateDir, settings, sent, t, make, state, days, git, repo, commit, place, note: path.join(stateDir, 'state', 'no-online-backup.json') };
}

describe('an agent without any online backup', () => {
  it('is quiet for three days, then says it once a week', async () => {
    const { sent, days } = setup();
    await days(3);
    expect(sent).toEqual([]);
    await days(1);
    expect(sent).toEqual([NO_BACKUP_TEXT]);
    await days(6);
    expect(sent).toHaveLength(1);
    await days(1);
    expect(sent).toHaveLength(2);
  });

  it('a restart neither repeats the message nor starts the three days again', async () => {
    const { sent, days, state, make } = setup();
    for (let i = 0; i < 6; i++) { await days(1); state.watch = make(); }
    expect(sent).toHaveLength(1);
  });

  it.each([
    ['its folder is in a repository without a remote', false, true],
    ['its folder is in a repository that holds nothing of it', true, false],
  ])('is told when %s', async (_why, remote, tracked) => {
    const { sent, days, repo, git, projectDir } = setup();
    repo(projectDir, remote);
    if (tracked) git(['add', '.instar/config.json'], projectDir);
    await days(4);
    expect(sent).toEqual([NO_BACKUP_TEXT]);
  });

  it.each([
    ['the backup is switched on', { gitBackup: { enabled: true, autoPush: true } }],
    ['nothing was ever set', {}],
  ])('is told by this reminder alone when a place is connected and no copy ever arrived (%s)', async (_why, config) => {
    const { sent, days, repo, commit, projectDir } = setup(config);
    repo(projectDir, true); commit(projectDir, '.instar/config.json');
    await days(3);
    expect(sent).toEqual([]);
    await days(8);
    expect(sent).toEqual([NO_BACKUP_TEXT, NO_BACKUP_TEXT]);
  });

  it('is told although an earlier message said that the backup had stopped, and that note stays', async () => {
    const { sent, days, repo, commit, projectDir, stateDir } = setup();
    repo(projectDir, true); commit(projectDir, '.instar/config.json');
    const notice = path.join(stateDir, 'state', 'online-backup-notice.json');
    fs.writeFileSync(notice, '{}');
    await days(4);
    expect(sent).toEqual([NO_BACKUP_TEXT]);
    expect(fs.existsSync(notice)).toBe(true);
  });

  it('is told when nothing was ever set about a backup', async () => {
    const { sent, days } = setup({});
    await days(4);
    expect(sent).toHaveLength(1);
  });
});

describe('an owner without Telegram', () => {
  it('is reminded once a week when the message stands in the app, and again after an hour when it stands nowhere', async () => {
    const { sent, days, t, state } = setup();
    t.receipt = () => ({});
    await days(4);
    expect(sent).toHaveLength(1);
    t.receipt = () => ({ appMessageId: 'am-1' });
    await state.watch.tick();
    expect(sent).toHaveLength(2);
    await days(6);
    expect(sent).toHaveLength(2);
    await days(2);
    expect(sent).toHaveLength(3);
  });
});

describe('the reminder ends', () => {
  it('when the owner says no, without a restart and without another message', async () => {
    const { sent, days, settings, note } = setup();
    await days(4);
    settings({ gitBackup: { enabled: true, autoPush: false } });
    await days(8);
    expect(sent).toHaveLength(1);
    expect(fs.existsSync(note)).toBe(false);
  });

  it('when the first copy has arrived at the online place, not when the place is only connected', async () => {
    const { sent, days, repo, git, commit, place, stateDir, note } = setup();
    await days(4);
    repo(stateDir, true); commit(stateDir, 'config.json');
    await days(6);
    expect(sent).toHaveLength(1);
    await days(1);
    expect(sent).toHaveLength(2);
    place(); git(['push', '-u', 'origin', 'main'], stateDir);
    await days(8);
    expect(sent).toHaveLength(2);
    expect(fs.existsSync(note)).toBe(false);
  });

  it('when a backup of its own says that a copy arrived', async () => {
    const { sent, days, stateDir, t } = setup();
    fs.writeFileSync(path.join(stateDir, 'state', 'online-backup.json'), JSON.stringify({ lastArrivedAt: new Date(t.now + 30 * DAY).toISOString() }));
    await days(8);
    expect(sent).toEqual([]);
  });
});

describe('who is not asked', () => {
  it.each([
    ['the owner said no', { gitBackup: { enabled: false } }],
    ['the owner wants no pushes', { gitBackup: { enabled: true, autoPush: false } }],
    ['it is a test agent', { throwawayAgent: { createdAt: '2026-12-24T00:00:00Z' } }],
  ])('%s', async (_why, config) => {
    const { sent, days } = setup(config);
    await days(12);
    expect(sent).toEqual([]);
  });

  it('a source checkout', async () => {
    const { sent, days, projectDir } = setup();
    fs.writeFileSync(path.join(projectDir, '.instar-source-tree'), 'test\n');
    await days(12);
    expect(sent).toEqual([]);
  });

  it('a machine that leads only for a while: its days start again the next time', async () => {
    const { sent, days, t } = setup();
    for (let i = 0; i < 4; i++) { t.speaks = true; await days(2); t.speaks = false; await days(1); }
    expect(sent).toEqual([]);
  });

  it('an agent on two computers: the copy or the no can lie on the other one; after that one left it is asked', async () => {
    const { sent, days, stateDir } = setup();
    fs.mkdirSync(path.join(stateDir, 'machines'), { recursive: true });
    const machines = (second: string) => fs.writeFileSync(path.join(stateDir, 'machines', 'registry.json'),
      JSON.stringify({ version: 1, machines: { a: { name: 'a', status: 'active' }, b: { name: 'b', status: second } } }));
    machines('active');
    await days(8);
    expect(sent).toEqual([]);
    machines('revoked');
    await days(4);
    expect(sent).toHaveLength(1);
  });

  it('nobody, while the settings cannot be read', async () => {
    const { sent, days, stateDir } = setup();
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{"gitBa');
    await days(12);
    expect(sent).toEqual([]);
  });
});

describe('the message itself', () => {
  it('is tried again when it did not get through', async () => {
    const { sent, days, t } = setup();
    await days(3);
    t.fail = true;
    await days(2);
    expect(sent).toEqual([]);
    t.fail = false;
    await days(3);
    expect(sent).toHaveLength(1);
  });

  it('is not repeated when its note cannot be written', async () => {
    const { sent, days, note } = setup();
    fs.mkdirSync(path.join(note, 'in-the-way'), { recursive: true });
    await days(20);
    expect(sent).toEqual([]);
  });

  it('comes after a broken note too: its three days start again', async () => {
    const { sent, days, note } = setup();
    fs.writeFileSync(note, 'broken');
    await days(4);
    expect(sent).toEqual([NO_BACKUP_TEXT]);
  });

  it('a broken note does not silence the warning about a stopped backup', async () => {
    const { sent, days, note, stateDir, t } = setup();
    fs.writeFileSync(note, 'broken');
    fs.writeFileSync(path.join(stateDir, 'state', 'online-backup.json'), JSON.stringify({ lastArrivedAt: new Date(t.now - 3 * DAY).toISOString() }));
    await days(2);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^My online backup has not worked since/);
  });
});
