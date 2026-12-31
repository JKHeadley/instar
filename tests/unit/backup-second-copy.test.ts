/**
 * The nightly copy of a backup on one other computer of the same agent (docs/specs/backup-off-machine-copy.md).
 * Two or three made-up homes, the real snapshot, the real pack and the real sealing; only the line between them is
 * a function here. The line itself, the routes and the compiled worker: tests/integration.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BackupManager } from '../../src/core/BackupManager.js';
import { BackupSecondCopy, runSecondCopyJob, type BackupCopyCommand } from '../../src/core/BackupSecondCopy.js';
import { planJobFiles } from '../../src/core/jobFilesForBackup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HOUR = 3_600_000;
let base: string;
let clock: number;
let homes: Record<string, { dir: string; copy: BackupSecondCopy; busy: boolean; free: number }>;
let onLine: (from: string, to: string, command: BackupCopyCommand) => void;

const put = (dir: string, name: string, text: string): void => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), text);
};

function home(name: string, others: string[], keys: Record<string, crypto.KeyPairKeyObjectResult>) {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  const entry = { dir, busy: false, free: 1e12 } as (typeof homes)[string];
  entry.copy = new BackupSecondCopy({
    stateDir: dir,
    peers: () => others.map((machineId) => ({ machineId, key: keys[machineId].publicKey.export({ type: 'spki', format: 'der' }).toString('base64') })),
    ownKey: () => keys[name].privateKey,
    secretNames: () => ['madeUp.word', 'other.word'],
    busy: () => entry.busy,
    freeBytes: async () => entry.free,
    now: () => new Date(clock),
    runJob: async (job) => runSecondCopyJob(job),
    send: async (to, command) => {
      onLine(name, to, command);
      return { ok: true, result: JSON.parse(JSON.stringify(await homes[to].copy.handle(command, name))) };
    },
  });
  homes[name] = entry;
}

const quiet = (): Promise<void> => vi.waitFor(() => {
  if (Object.values(homes).some((h) => (h.copy as unknown as { fetching: boolean }).fetching)) throw new Error('still fetching');
}, 10_000);

/** The offer with its fetching, and the next look that learns the end. */
async function night(): Promise<void> {
  await homes.old.copy.tick();
  await quiet();
  await homes.old.copy.tick();
  await quiet();
}

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'second-copy-'));
  clock = new Date(2027, 0, 4, 2).getTime(); // two at night
  homes = {};
  onLine = () => {};
  const keys = Object.fromEntries(['old', 'near', 'far', 'alone'].map((n) => [n, crypto.generateKeyPairSync('x25519')]));
  home('old', ['near', 'far'], keys); home('near', ['old'], keys); home('far', ['old'], keys); home('alone', [], keys);
  for (const { dir } of [homes.old, homes.alone]) {
    put(dir, 'AGENT.md', '# Made up\n');
    put(dir, 'MEMORY.md', crypto.randomBytes(900_000).toString('hex')); // more than one piece, also when packed
    put(dir, 'relationships/größe und ü.json', '{}');
    put(dir, 'hooks/custom/look first.sh', 'echo look\n');
    put(dir, 'hooks/custom/with-word.sh', `export WORD=${['gh', 'p_'].join('')}${'Aa1Bb2Cc3'.repeat(4)}\n`);
    put(dir, 'config.json', '{}');
  }
});
afterEach(() => SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'tests/unit/backup-second-copy.test.ts:cleanup' }));

describe('the nightly backup copy on another computer', () => {
  it('an agent with one computer makes nothing', async () => {
    await homes.alone.copy.tick();
    expect(fs.readdirSync(homes.alone.dir)).not.toContain('backups');
    expect(homes.alone.copy.status()).toEqual({ last: null, older: false, waiting: false, refused: null, held: [] });
  });

  it('comes back on another computer with every file equal, and names what it never held', async () => {
    const mine = new BackupManager(homes.old.dir).createSnapshot('manual').id;
    const paper = `documents/blobs/${'a'.repeat(64)}/${'b'.repeat(64)}.json`; // the texts of the documents travel along
    put(homes.old.dir, paper, '{"salt":"made up","text":"Invented."}');
    fs.mkdirSync(path.join(homes.old.dir, 'documents/rows'));
    // A job program that lies beside the saved folders travels along.
    put(base, 'tools/count-shells.sh', 'echo 7\n');
    put(homes.old.dir, 'jobs/schedule/count-shells.json', JSON.stringify({ slug: 'count-shells', enabled: true, execute: { type: 'script', value: 'tools/count-shells.sh' } }));
    await night();
    const [held] = homes.near.copy.held();
    expect(homes.old.copy.status()).toMatchObject({ last: { id: held.id, to: 'near' }, waiting: false });
    expect(fs.readdirSync(path.join(homes.old.dir, 'backups'))).toEqual([mine, 'documents']);

    const opened = await homes.near.copy.open('old', held.id);
    expect(opened.notInCopy).toEqual(['config.json', 'madeUp.word', 'other.word']);
    const manager = new BackupManager(homes.near.dir);
    expect(manager.listSnapshots()[0].jobFiles?.leftOut).toEqual({ 'credential-inside': 1 });
    expect(manager.listSnapshots()[0].besideFiles).toEqual(['tools/count-shells.sh']);
    expect(fs.readFileSync(path.join(homes.near.dir, 'backups', held.id, 'beside/tools/count-shells.sh'), 'utf-8')).toBe('echo 7\n');
    manager.restoreSnapshot(held.id);
    for (const name of ['AGENT.md', 'MEMORY.md', 'relationships/größe und ü.json', 'hooks/custom/look first.sh']) {
      expect(fs.readFileSync(path.join(homes.near.dir, name)).equals(fs.readFileSync(path.join(homes.old.dir, name))), name).toBe(true);
    }
    expect(fs.readFileSync(path.join(homes.near.dir, 'backups', held.id, paper), 'utf8')).toContain('Invented.');
    expect(JSON.parse(fs.readFileSync(path.join(homes.near.dir, 'state/documents-restore.json'), 'utf8'))).toEqual({ from: `backups/${held.id}/documents` });
    expect(fs.existsSync(path.join(homes.near.dir, 'hooks/custom/with-word.sh'))).toBe(false);
    expect(fs.existsSync(path.join(homes.near.dir, 'config.json'))).toBe(false);
  });

  it('goes on after a cut line where it stopped, and gives pieces only to the computer it asked', async () => {
    const asked: number[] = [];
    let cut = true;
    onLine = (_from, _to, command) => {
      if (command.op !== 'piece') return;
      asked.push(command.offset);
      if (cut && asked.length === 2) { cut = false; throw new Error('line cut'); }
    };
    await homes.old.copy.tick();
    await quiet();
    expect(homes.near.copy.held()).toEqual([]);
    const { out } = JSON.parse(fs.readFileSync(path.join(homes.old.dir, 'state/machine-local/backup-copies/sent.json'), 'utf-8'));
    expect(await homes.old.copy.handle({ type: 'backup-copy', op: 'piece', id: out.id, offset: 0 }, 'far')).toEqual({ ok: false, reason: 'not offered' });
    await night();
    expect(homes.near.copy.held()).toHaveLength(1);
    expect(asked.filter((offset) => offset === 0)).toHaveLength(1);
  });

  it('keeps the newest three, and a broken copy costs none of them', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); // a snapshot is named by its second
    onTestFinished(() => { vi.useRealTimers(); });
    const ids: string[] = [];
    vi.setSystemTime(clock);
    for (let i = 0; i < 4; i++) {
      await night();
      ids.unshift(homes.old.copy.status().last!.id);
      clock += 24 * HOUR;
      vi.setSystemTime(clock);
    }
    expect(homes.near.copy.held().map((c) => c.id)).toEqual(ids.slice(0, 3));
    const near = homes.near.copy as unknown as { d: { runJob: (job: never) => Promise<unknown> } };
    const check = near.d.runJob;
    near.d.runJob = async (job: never) => { // the pack arrives with one byte more
      fs.appendFileSync((job as { file: string }).file, 'x');
      return check(job);
    };
    await night();
    expect(homes.near.copy.held().map((c) => c.id)).toEqual(ids.slice(0, 3));
    expect(fs.readdirSync(path.join(homes.near.dir, 'state/machine-local/backup-copies/old')).filter((n) => n.endsWith('.part'))).toEqual([]);
  });

  it('asks another computer when the first is testing or has no room, and waits when none can', async () => {
    homes.near.busy = true;
    homes.far.free = 5e9;
    await night();
    expect(homes.old.copy.status()).toMatchObject({ last: null, waiting: true, refused: 'busy' }); // the second look asks the one without room first
    homes.far.free = 1e12;
    await night();
    expect(homes.old.copy.status()).toMatchObject({ last: { to: 'far' }, waiting: false, refused: null });
  });

  it('says "held" only for an archive that is really there, and one offer at a time counts on the free space', async () => {
    let offer: BackupCopyCommand | undefined;
    onLine = (_from, to, command) => { if (to === 'near' && command.op === 'offer') offer = command; };
    await night();
    const near = homes.near.copy as unknown as { d: { freeBytes: () => Promise<number> } };
    const looks = vi.spyOn(near.d, 'freeBytes');
    expect(await homes.near.copy.handle(offer!, 'old')).toEqual({ ok: true, held: true });
    SafeFsExecutor.safeRmSync(path.join(homes.near.dir, 'state/machine-local/backup-copies/old', `${offer!.id}.tgz`), { operation: 'tests/unit/backup-second-copy.test.ts:archive-gone' });
    const answers = await Promise.all([homes.near.copy.handle(offer!, 'old'), homes.near.copy.handle(offer!, 'old')]);
    expect(answers).toEqual([{ ok: true, held: false }, { ok: true, held: false }]);
    expect(looks).toHaveBeenCalledTimes(1);
    await quiet();
  });

  it('a hook that no longer fits stays out alone; the job programs keep their place', () => {
    for (let i = 0; i < 20; i++) put(homes.far.dir, `scripts/made-up-${i}.sh`, 'x'.repeat(975_000));
    put(homes.far.dir, 'hooks/custom/big.sh', 'y'.repeat(600_000));
    put(homes.far.dir, 'hooks/custom/small.sh', 'echo small\n');
    const plan = planJobFiles(homes.far.dir, () => false);
    expect(plan.leftOut).toEqual({ 'hook-over-20-mb': 1 });
    expect(plan.files).toHaveLength(21);
  });

  it('a pack that fails, a full disk here or a store that refuses leave nothing behind', async () => {
    const old = homes.old.copy as unknown as { d: { secretNames: () => string[]; runJob: (job: never) => Promise<unknown> } };
    homes.old.free = 5e9;
    await night();
    expect(homes.old.copy.status()).toMatchObject({ waiting: false, refused: 'no room on this computer' });
    homes.old.free = 1e12;
    clock += 24 * HOUR;
    old.d.secretNames = () => { throw new Error('store refuses'); };
    await expect(homes.old.copy.tick()).rejects.toThrow('store refuses');
    expect(fs.existsSync(path.join(homes.old.dir, 'backups'))).toBe(false);
    clock += 24 * HOUR;
    old.d.secretNames = () => [];
    const run = old.d.runJob;
    old.d.runJob = (job) => run({ ...(job as object), file: path.join(homes.old.dir, 'AGENT.md', 'no-folder.tgz') } as never);
    await expect(homes.old.copy.tick()).rejects.toThrow();
    expect(new BackupManager(homes.old.dir).listSnapshots()).toEqual([]);
  });

  it('a computer with backups switched off takes no copy', async () => {
    (homes.near.copy as unknown as { d: { backup: { enabled: boolean } } }).d.backup = { enabled: false };
    await night();
    expect(homes.old.copy.status()).toMatchObject({ last: { to: 'far' } });
    expect(homes.near.copy.held()).toEqual([]);
  });

  it('a computer that takes no copies still sends its own', async () => {
    (homes.near.copy as unknown as { d: { backup: { secondCopy: { receive: boolean } } } }).d.backup = { secondCopy: { receive: false } };
    put(homes.near.dir, 'AGENT.md', '# Made up, too\n');
    await night();
    expect(homes.near.copy.held()).toEqual([]);
    await homes.near.copy.tick();
    await quiet();
    expect(homes.old.copy.held()).toMatchObject([{ from: 'near' }]);
  });

  it('sends in the night; by day only when two days passed without a copy, and says so', async () => {
    clock = new Date(2027, 0, 4, 14).getTime();
    await night();
    expect(homes.old.copy.status()).toMatchObject({ last: null, older: false, waiting: false });
    clock += 48 * HOUR;
    expect(homes.old.copy.status().older).toBe(true);
    await night();
    expect(homes.old.copy.status()).toMatchObject({ last: { to: 'near' }, older: false });
  });
});
