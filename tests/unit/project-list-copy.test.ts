import { describe, expect, it, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { GitStateManager } from '../../src/core/GitStateManager.js';
import { BackupManager } from '../../src/core/BackupManager.js';
import { readRegistryTopics } from '../../src/server/workProjectsRoutes.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'project list fixture' });
});

async function fixture() {
  const modulePath = '../../src/server/projectListCopy.js';
  const api = await import(modulePath).catch(() => null) as typeof import('../../src/server/projectListCopy.js') | null;
  expect(api?.ProjectListCopy).toBeTypeOf('function');
  if (!api) throw new Error('Missing project copy');
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-copy-'));
  dirs.push(stateDir);
  const file = path.join(stateDir, 'state/chat-copies/projects.json');
  const machines: Record<string, { status: string; name: string; lastKnownUrl?: string }> = {
    oak: { status: 'active', name: 'Oak', lastKnownUrl: 'https://oak.invalid' }, elm: { status: 'active', name: 'Elm' },
  };
  const coordinator = { isLeaseObserveOnly: false, managers: { identityManager: {
    loadRegistry: () => ({ machines }), isMachineActive: (id: string) => machines[id]?.status === 'active',
  } } } as any;
  const time = new Date().toISOString();
  const project = { id: 'soil', title: 'Soil', description: 'Select soil', status: 'active', kind: 'project',
    createdAt: time, updatedAt: time, telegramTopicId: '22', links: [], blockers: ['private'] };
  const records: any[] = [project, { ...project, id: 'seed', title: 'Seed', telegramTopicId: '23',
    parentProjectId: 'soil', links: [{ type: 'topic', label: 'Soil', ref: 'now-part-of:soil' }],
    rounds: [{ name: 'Plant', itemIds: ['soil'], haltReason: 'private' }] }];
  const health = { loadError: null, dropped: 0, unknownStatusIds: [] };
  const tracker = { list: () => records, readStatus: () => health } as any;
  const copies = ['elm'];
  const serve = (cmd: any, sender = 'elm', home = 'oak', listed: string[] | undefined = copies) =>
    api!.serveProjectList({ home, copies: listed }, 'oak', coordinator, tracker, sender, cmd);
  const read = vi.fn(async (target: string, cmd: any) => ({ status: 200, ok: true, result: serve(cmd) }));
  const opts = { stateDir, home: 'oak', self: 'elm', coordinator, read };
  const make = () => new api!.ProjectListCopy(opts);
  return { file, machines, coordinator, records, health, serve, opts, make, read };
}

describe('project list display', () => {
  it('asks only home and keeps the last complete answer across restart and a failed read', async () => {
    const { make, read, file, records, health } = await fixture();
    const copy = make();
    expect(copy.display()).toBeNull();
    await copy.refresh();
    expect(read.mock.calls[0][0]).toBe('oak');
    expect(fs.readFileSync(file, 'utf8')).not.toContain('private');
    const restarted = make();
    const topics = () => readRegistryTopics({ tracker: restarted.display(), topicName: () => null,
      otherMachine: () => false, closedProjects: () => new Map(), chiefOfStaffTopicId: null });
    expect(topics().partOf?.get('telegram:23')).toBe('telegram:22');
    await restarted.refresh();
    expect((await read.mock.results[1].value).result).toMatchObject({ unchanged: true });
    health.dropped = 1;
    records.length = 0;
    await restarted.refresh();
    expect(topics().topics).toHaveLength(2);
    health.dropped = 0;
    await restarted.refresh();
    expect(topics().topics).toEqual([]);
  });

  it('keeps a link into another project and one into a job, and no other', async () => {
    const { make, records, file } = await fixture();
    records[1].links.push({ type: 'job', label: 'Water', ref: 'work-goes-on-in:job:water-beds' }, { type: 'page', label: 'Notes', url: 'https://notes.invalid/seed' });
    records[1].links.shift();
    const copy = make();
    await copy.refresh();
    const topics = readRegistryTopics({ tracker: copy.display(), topicName: () => null,
      otherMachine: () => false, closedProjects: () => new Map(), chiefOfStaffTopicId: null });
    expect(topics.workLinks?.get('telegram:23')).toEqual({ job: 'water-beds' });
    expect(fs.readFileSync(file, 'utf8')).not.toContain('notes.invalid');
  });

  it('rejects strangers, observers and a machine claiming to be the home', async () => {
    const { serve, make, coordinator, machines, file, opts, read } = await fixture();
    const cmd = { type: 'project-list-pull', mayLead: true };
    expect(serve(cmd, 'birch')).toBeNull();
    // An active, paired observer that signs "I may lead" is still not on the home's own list.
    machines.fern = { status: 'active', name: 'Fern' };
    expect(serve(cmd, 'fern')).toBeNull();
    expect(serve(cmd, 'elm', 'oak', [])).toBeNull();
    expect(serve(cmd)).not.toBeNull();
    machines.elm.status = 'revoked'; // listed, but no longer paired
    expect(serve(cmd)).toBeNull();
    machines.elm.status = 'active';
    expect(serve({ ...cmd, mayLead: false })).toBeNull();
    expect(serve(cmd, 'elm', 'elm')).toBeNull();
    await make().refresh();
    coordinator.isLeaseObserveOnly = true;
    make().start();
    expect(fs.existsSync(file)).toBe(false);
    coordinator.isLeaseObserveOnly = false;
    opts.self = 'oak';
    make().start();
    opts.home = '';
    make().start();
    expect(read).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('keeps a copy on missing membership and drops it on confirmed departure or a changed home', async () => {
    const { machines, make, file, opts } = await fixture();
    const copy = make();
    await copy.refresh();
    const oak = machines.oak;
    delete machines.oak;
    expect(copy.display()).toBeNull();
    expect(fs.existsSync(file)).toBe(true);
    machines.oak = { ...oak, status: 'revoked' };
    expect(copy.display()).toBeNull();
    expect(fs.existsSync(file)).toBe(false);
    machines.oak = oak;
    await copy.refresh();
    const elm = machines.elm;
    delete machines.elm;
    expect(copy.display()).toBeNull();
    expect(fs.existsSync(file)).toBe(true);
    machines.elm = { ...elm, status: 'revoked' };
    expect(copy.display()).toBeNull();
    expect(fs.existsSync(file)).toBe(false);
    machines.elm = elm;
    await copy.refresh();
    expect(fs.existsSync(file)).toBe(true);
    opts.home = 'unknown';
    const other = make();
    other.start();
    other.stop();
    expect(other.display()).toBeNull();
    expect(fs.existsSync(file)).toBe(false);
  });

  it('rejects partial, malformed, foreign and oversized copies', async () => {
    const { make, file } = await fixture();
    const copy = make();
    await copy.refresh();
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const bad of ['{', JSON.stringify({ ...saved, rows: [{}] }), ' '.repeat(3 * 1024 * 1024) + JSON.stringify(saved),
      JSON.stringify({ ...saved, home: 'unknown' })]) {
      fs.writeFileSync(file, bad);
      expect(copy.display()).toBeNull();
    }
  });

  it('keeps projects.json owner only and out of backups and outgoing Git history', async () => {
    const { make, file, opts } = await fixture();
    await make().refresh();
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(fs.statSync(path.dirname(file)).mode & 0o777).toBe(0o700);
    const rel = 'state/chat-copies/projects.json';
    expect(new BackupManager(opts.stateDir, { includeFiles: [rel] }).createSnapshot('manual').files).not.toContain(rel);
    const git = new GitStateManager(opts.stateDir);
    const run = vi.fn((...args: string[]) => args.includes('state/chat-copies/') ? rel + '\0' : '');
    Object.assign(git, { git: run });
    expect(() => git.checkOutgoingHistory('HEAD')).toThrow(/projects.json/);
  });

  it('refuses copied project changes with the current home and leaves tasks alone', async () => {
    const { make, records } = await fixture();
    records.push({ ...records[0], kind: 'task', status: 'paused', id: 'task', telegramTopicId: '24' });
    const copy = make();
    await copy.refresh();
    expect(copy.display()?.refusal('task', false)).toBeNull();
    expect(copy.display()?.refusal('soil', true)?.href).toContain('https://oak.invalid/console/#/work/board?project=telegram:22');
    expect(copy.display()?.refusal(null, false)?.error).toBe('This project is kept on Oak. Change it there.');
    expect(make().display()?.refusal('soil', true)?.error).toBe("This project can't be changed right now. Oak isn't answering.");
    expect(make().display()?.refusal('soil', false)?.error).toContain('Record it as a promise');
  });
});
