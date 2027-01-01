/**
 * HeldInServiceCopy (docs/specs/held-in-service-copy.md) against throwaway state folders.
 * Every case builds a small fake install (package.json, dist/cli.js, a .bin link) under a temp
 * stateDir; nothing outside that folder is read or written. Clocks are injected values.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HeldInServiceCopy, OWNER_MARKER, heldCopyName, heldCopyBuildKey, heldCopyAttemptDue, heldCopyAttemptSpent, HELD_COPY_ATTEMPTS, type HeldCopyDeps } from '../../src/core/HeldInServiceCopy.js';
import { buildSync } from 'esbuild';
import { guardedSwap, readSwapGeneration, bumpSwapGeneration, withShadowSwapLock, ShadowSwapBusyError, ShadowSwapUnsafeError, SWAP_LOCK_NAME, SWAP_GENERATION_REL, INITIAL_GENERATION } from '../../src/core/shadowSwapLock.js';
import { spawnSync } from 'node:child_process';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MIN = 60_000;
let tmp: string;
let stateDir: string;
let live: string;
let nowMs: number;

function writeInstall(dir: string, version: string, cliText = 'console.log("cli")\n'): void {
  fs.mkdirSync(path.join(dir, 'node_modules', 'instar', 'dist'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'node_modules', '.bin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version }));
  fs.writeFileSync(path.join(dir, 'node_modules', 'instar', 'dist', 'cli.js'), cliText);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'instar-shadow', private: true }));
  try { fs.symlinkSync('../instar/dist/cli.js', path.join(dir, 'node_modules', '.bin', 'instar')); } catch { /* exists */ }
}

function setVersion(version: string): void {
  fs.writeFileSync(path.join(live, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version }));
  fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version }));
}

function make(running: () => string | null, extra: Partial<HeldCopyDeps> = {}): HeldInServiceCopy {
  return new HeldInServiceCopy({
    stateDir, runningVersion: running, processStartedAt: nowMs - 20 * MIN, now: () => nowMs,
    freeBytes: async () => 100 * 1024 ** 3, ...extra,
  });
}

function record(): { copies: Array<{ name: string; nonce: string; ino: string; dev: string; version: string; pkgSha: string }>; pending: unknown } {
  return JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), 'utf8'));
}

function writeRecord(rec: unknown): void {
  fs.writeFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), JSON.stringify(rec));
}

const names = () => fs.readdirSync(stateDir).sort();

/** A pid that has exited (a finished child), for a lock left by a killed holder. */
const deadPid = () => spawnSync(process.execPath, ['-e', '0']).pid as number;
const RESTORE_LOCK = () => path.join(stateDir, 'shadow-install.restore.lock');
/** The restore lock a killed pass leaves behind (its holder dead, the lock fresh). */
const leaveKilledPassLock = () => fs.writeFileSync(RESTORE_LOCK(), `${deadPid()} 2026-12-14T16:58:00.000Z\n`);
const age = (file: string, ms: number) => { const t = (Date.now() - ms) / 1000; fs.utimesSync(file, t, t); };

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'held-copy-'));
  stateDir = path.join(tmp, '.instar');
  live = path.join(stateDir, 'shadow-install');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  writeInstall(live, '1.3.10-dev.1');
  setVersion('1.3.10-dev.1');
  nowMs = Date.parse('2026-12-14T17:00:00Z');
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/held-in-service-copy.test.ts:afterEach' });
});

describe('making the copy', () => {
  it('a healthy in-service build is copied, verified and published under the held name, with its owner marker and record', async () => {
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(r.outcome).toBe('made');
    const final = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    expect(fs.readFileSync(path.join(final, 'node_modules', 'instar', 'dist', 'cli.js'), 'utf8')).toBe('console.log("cli")\n');
    expect(fs.readlinkSync(path.join(final, 'node_modules', '.bin', 'instar'))).toBe('../instar/dist/cli.js');
    const marker = JSON.parse(fs.readFileSync(path.join(final, OWNER_MARKER), 'utf8'));
    expect(record().copies).toEqual([expect.objectContaining({ name: heldCopyName('1.3.10-dev.1'), nonce: marker.nonce, ino: String(fs.statSync(final, { bigint: true }).ino) })]);
    expect(record().pending).toBeNull();
    // Never at .previous, never a staging folder left, the live install untouched.
    expect(names().filter((n) => n.startsWith('.held-live-') || n === 'shadow-install.previous')).toEqual([]);
    expect(fs.existsSync(path.join(live, OWNER_MARKER))).toBe(false);
    const journal = fs.readFileSync(path.join(stateDir, 'logs', 'held-in-service-copy.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(journal.at(-1)).toMatchObject({ outcome: 'made', version: '1.3.10-dev.1' });
    expect(JSON.stringify(journal)).not.toMatch(/[0-9a-f]{64}/); // no digest in the journal
  });

  it('keeps a new copy out of git add -A and repairs a pre-update copy without rebuilding it', async () => {
    const version = '1.3.10-dev.1';
    const held = path.join(stateDir, heldCopyName(version));
    const ignore = path.join(held, '.gitignore');
    const git = (...args: string[]) => SafeGitExecutor.run(args, { cwd: tmp, operation: 'held-copy-test' });
    git('init', '-q');
    git('config', 'core.excludesFile', '/dev/null');
    expect((await make(() => version).pass()).outcome).toBe('made');
    const inode = fs.statSync(held).ino;
    git('add', '-A');
    expect(git('ls-files')).not.toContain(heldCopyName(version));
    expect(fs.readFileSync(ignore, 'utf8')).toBe('*\n');

    // Model a copy from the previous version. Once staged, the files stay tracked even after repair.
    SafeFsExecutor.safeUnlinkSync(ignore, { operation: 'held-copy-test:legacy' });
    git('add', '-A');
    expect(git('ls-files')).toContain(heldCopyName(version) + '/package.json');
    expect((await make(() => version).pass()).outcome).toBe('held');
    expect(fs.statSync(held).ino).toBe(inode);
    expect(fs.readFileSync(ignore, 'utf8')).toBe('*\n');
    expect(git('ls-files')).toContain(heldCopyName(version) + '/package.json');
  });

  it('restores from a held copy containing the ignore file', async () => {
    const version = '1.3.10-dev.1';
    expect((await make(() => version).pass()).outcome).toBe('made');
    fs.renameSync(live, path.join(tmp, 'away'));
    const helper = path.resolve(__dirname, '../../src/templates/scripts/instar-shadow-restore.mjs');
    const restore = spawnSync(process.execPath, [helper, stateDir, '--local-only'], { encoding: 'utf8' });
    expect(restore.status, restore.stderr).toBe(0);
    expect(restore.stdout).toContain('from local copy ' + heldCopyName(version));
    expect(fs.existsSync(path.join(live, '.gitignore'))).toBe(true);
    expect(fs.readFileSync(path.join(live, '.gitignore'), 'utf8')).toBe('*\n');
    expect(fs.readFileSync(path.join(live, 'node_modules/instar/dist/cli.js'), 'utf8')).toBe('console.log("cli")\n');
    expect((await make(() => version).pass()).outcome).toBe('held');
  });

  it('warns once and still publishes the verified copy if the ignore write fails', async () => {
    const write = fs.writeFileSync;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fail = vi.spyOn(fs, 'writeFileSync').mockImplementation((file, data, opts) => {
      if (String(file).endsWith('/.gitignore')) {
        write(file, '', opts); // The open succeeded before the write failed.
        throw new Error('disk full');
      }
      write(file, data, opts);
    });
    try {
      expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
      expect(warn.mock.calls.filter(([line]) => String(line).includes('.gitignore'))).toHaveLength(1);
    } finally {
      fail.mockRestore();
      warn.mockRestore();
    }
  });

  it('a second pass finds its own verified copy held and makes nothing', async () => {
    const h = make(() => '1.3.10-dev.1');
    await h.pass();
    const r = await h.pass();
    expect(r.outcome).toBe('held');
    expect(h.status()).toMatchObject({ held: true, productMade: true, heldName: heldCopyName('1.3.10-dev.1') });
  });

  it.each([
    ['the running server names another build', (): string => '1.3.9', {}, 'not-in-service'],
    ['the server has not been up for the settle window', (): string => '1.3.10-dev.1', { processStartedAt: Date.parse('2026-12-14T16:55:00Z') }, 'settling'],
    ['free space is short', (): string => '1.3.10-dev.1', { freeBytes: async () => 1024 }, 'low-disk'],
  ] as const)('skips when %s', async (_label, running, extra, reason) => {
    const r = await make(running, extra as Partial<HeldCopyDeps>).pass();
    expect(r).toMatchObject({ outcome: 'skipped', reason });
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([]);
  });

  it('skips when the install record names another build', async () => {
    fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: '1.3.9' }));
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'not-in-service' });
  });

  it('skips while a promotion candidate or a restore staging folder exists', async () => {
    fs.mkdirSync(path.join(stateDir, 'shadow-install.pending-0b1c2d3e-0000-4000-8000-000000000000'));
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'promotion-or-restore-in-flight' });
  });

  it('skips while the restore helper holds its lock, and never removes that lock', async () => {
    fs.writeFileSync(path.join(stateDir, 'shadow-install.restore.lock'), `${process.pid} 2026-12-14T16:59:00Z\n`);
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'restore-lock-busy' });
    expect(fs.existsSync(path.join(stateDir, 'shadow-install.restore.lock'))).toBe(true);
  });

  it('releases the restore lock it took', async () => {
    await make(() => '1.3.10-dev.1').pass();
    expect(fs.existsSync(path.join(stateDir, 'shadow-install.restore.lock'))).toBe(false);
  });

  it('a link made under a stricter umask does not stop the copy; a link to another target still does not verify', async () => {
    const link = path.join('node_modules', '.bin', 'strict');
    // In a shell of its own: a test worker cannot change its own umask.
    expect(spawnSync('/bin/sh', ['-c', 'umask 077 && ln -s ../instar/dist/cli.js "$1"', 'sh', path.join(live, link)]).status).toBe(0);
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'made' });
    const held = path.join(stateDir, heldCopyName('1.3.10-dev.1'), link);
    SafeFsExecutor.safeUnlinkSync(held, { operation: 'tests/unit/held-in-service-copy.test.ts:other-target' });
    fs.symlinkSync('../instar/package.json', held);
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'conflict', reason: 'occupant-does-not-verify:verify:manifest' });
  });

  it('refuses a link in the install that resolves outside it, and publishes nothing', async () => {
    fs.symlinkSync('/etc/hosts', path.join(live, 'node_modules', '.bin', 'escape'));
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(r).toMatchObject({ outcome: 'failed', reason: 'verify:link-escapes:node_modules/.bin/escape' });
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([]);
  });

  it('is off when the setting is off', async () => {
    expect(await make(() => '1.3.10-dev.1', { enabled: () => false }).pass()).toMatchObject({ outcome: 'skipped', reason: 'off' });
  });
});

describe('a switch of the live install during the copy', () => {
  it('a switch away and back (same folder, same inode) changes the generation: nothing is published, staging is removed', async () => {
    const before = readSwapGeneration(stateDir);
    const r = await make(() => '1.3.10-dev.1', {
      afterCopyHook: () => {
        guardedSwap(stateDir, () => { fs.renameSync(live, `${live}.away`); fs.renameSync(`${live}.away`, live); });
      },
    }).pass();
    expect(readSwapGeneration(stateDir)).not.toBe(before);
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'install-switched' });
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([]);
    expect(record().pending).toBeNull();
  });

  it('a different build swapped in during the copy is caught by its identity even without a generation bump', async () => {
    const r = await make(() => '1.3.10-dev.1', {
      afterCopyHook: () => {
        fs.renameSync(live, `${live}.old`);
        writeInstall(live, '1.3.10-dev.1', 'console.log("other bytes")\n');
      },
    }).pass();
    expect(r.outcome).not.toBe('made');
    expect(names().filter((n) => n.startsWith('shadow-install.held'))).toEqual([]);
  });

  it('the swap lock held by a live holder makes the publish step skip, and the staging folder is removed', async () => {
    const r = await make(() => '1.3.10-dev.1', {
      swapWaitMs: 100,
      afterCopyHook: () => { fs.writeFileSync(path.join(stateDir, SWAP_LOCK_NAME), `${process.pid} held\n`); },
    }).pass();
    // A 100 ms bounded wait; the holder never releases here.
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'swap-lock-busy' });
    expect(names().filter((n) => n.startsWith('.held-live-') || n.startsWith('shadow-install.held'))).toEqual([]);
  });
});

describe('replacing the older copy', () => {
  async function madeAt(version: string): Promise<HeldInServiceCopy> {
    setVersion(version);
    const h = make(() => version);
    expect((await h.pass()).outcome).toBe('made');
    return h;
  }

  it('recognises and retires our copy after a restart changes the disk number', async () => {
    const version = '1.3.10-dev.1';
    await madeAt(version);
    const rec = record();
    rec.copies[0].dev = String(BigInt(rec.copies[0].dev) + 1n);
    writeRecord(rec);
    expect((await make(() => version).pass()).outcome).toBe('held');
    setVersion('1.3.11-dev.2');
    const next = await make(() => '1.3.11-dev.2').pass();
    expect(next.retired).toEqual([heldCopyName(version)]);
    expect(names()).not.toContain(heldCopyName(version));
  });

  it('keeps the attempt budget when only the disk number changes', () => {
    const build = { version: '1.3.10', pkgSha: 'a'.repeat(64), dev: '11', ino: '123' };
    expect(heldCopyBuildKey({ ...build, dev: '12' })).toBe(heldCopyBuildKey(build));
    expect(heldCopyBuildKey({ ...build, ino: '456' })).not.toBe(heldCopyBuildKey(build));
  });

  it('after the new copy verifies, the older copy this module made is moved out of the helper prefix and removed', async () => {
    await madeAt('1.3.10-dev.1');
    guardedSwap(stateDir, () => undefined); // an update promotes the next build
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2').pass();
    expect(r).toMatchObject({ outcome: 'made', retired: [heldCopyName('1.3.10-dev.1')] });
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([heldCopyName('1.3.11-dev.2')]);
    expect(record().copies.map((c) => c.version)).toEqual(['1.3.11-dev.2']);
  });

  it('the server answers while an older copy is removed, and nothing takes the half-removed folder for a copy', async () => {
    await madeAt('1.3.10-dev.1');
    setVersion('1.3.11-dev.2');
    let moved = '';
    const h: HeldInServiceCopy = make(() => '1.3.11-dev.2', { afterRetireMoveHook: (p) => { moved = p; } });
    const seen: unknown[] = [];
    let turns = 0; // of other work, while the folder is partly removed
    let counting = true;
    const turn = (): void => {
      if (moved && counting && fs.existsSync(moved) && !fs.existsSync(path.join(moved, 'node_modules', 'instar', 'dist', 'cli.js'))) turns++;
      if (counting) setImmediate(turn);
    };
    const remove = SafeFsExecutor.safeRmTreeSerial.bind(SafeFsExecutor);
    const spy = vi.spyOn(SafeFsExecutor, 'safeRmTreeSerial').mockImplementation(async (target, opts) => {
      await remove(target, opts);
      if (path.basename(target) !== 'instar') return;
      // The package is gone and the removal waits here, so what follows always meets a half-removed folder.
      seen.push({
        ownerMark: fs.readdirSync(moved).includes(OWNER_MARKER), emptying: (record().pending as { emptying?: boolean }).emptying,
        restorable: names().filter((n) => n.startsWith('shadow-install.held')), listed: h.status().copies.map((c) => c.version),
        others: [(await h.pass()).reason, (await make(() => '1.3.11-dev.2').pass()).reason],
      });
      turns = 0;
      setImmediate(turn);
    });
    const r = await h.pass().finally(() => { counting = false; spy.mockRestore(); });
    expect(r).toMatchObject({ outcome: 'made', retired: [heldCopyName('1.3.10-dev.1')] });
    // The owner mark, the note in the record and only the new copy; neither a second pass of this server nor one of
    // another program did anything.
    expect(seen).toEqual([{
      ownerMark: true, emptying: true, restorable: [heldCopyName('1.3.11-dev.2')], listed: ['1.3.11-dev.2'], others: ['pass-running', 'restore-lock-busy'],
    }]);
    expect(turns).toBeGreaterThan(0);
  });

  it('a rollback at the retirement boundary retires nothing', async () => {
    await madeAt('1.3.10-dev.1');
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2', { beforeRetireHook: () => { guardedSwap(stateDir, () => undefined); } }).pass();
    expect(r.outcome).toBe('made');
    expect(r.retired).toBeUndefined();
    expect(r.preserved).toContain('retire-deferred:install-switched');
    expect(fs.existsSync(path.join(stateDir, heldCopyName('1.3.10-dev.1')))).toBe(true);
  });

  it('a hand-made copy is never removed, and a verified one counts as held', async () => {
    const hand = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    writeInstall(hand, '1.3.10-dev.1');
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(r.outcome).toBe('held-not-product-made');
    setVersion('1.3.11-dev.2');
    const r2 = await make(() => '1.3.11-dev.2').pass();
    expect(r2.outcome).toBe('made');
    expect(fs.existsSync(hand)).toBe(true);
  });

  it('a same-version hand-made replacement of a product copy (different inode, copied marker) is preserved', async () => {
    await madeAt('1.3.10-dev.1');
    const dir = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    fs.cpSync(dir, `${dir}.hand`, { recursive: true, verbatimSymlinks: true });
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:replace-by-hand' });
    fs.renameSync(`${dir}.hand`, dir);
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2').pass();
    expect(r.outcome).toBe('made');
    expect(fs.existsSync(dir)).toBe(true);
    expect(r.preserved).toContain(heldCopyName('1.3.10-dev.1'));
  });

  it('a held copy kept at retirement is named together with its reason', async () => {
    await madeAt('1.3.10-dev.1');
    const dir = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    fs.writeFileSync(path.join(dir, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version: '9.9.9' }));
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2').pass();
    expect(r.outcome).toBe('made');
    expect(r.retired).toBeUndefined();
    expect(fs.existsSync(dir)).toBe(true);
    expect(r.preserved).toContain(heldCopyName('1.3.10-dev.1'));
    expect(r.preserved).toContain('retire-preserved:package-differs');
  });

  it('a hand-made replacement that appears just before retirement is kept and named with identity-differs', async () => {
    await madeAt('1.3.10-dev.1');
    const dir = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2', { beforeRetireHook: () => {
      fs.cpSync(dir, `${dir}.hand`, { recursive: true, verbatimSymlinks: true });
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:replace-by-hand' });
      fs.renameSync(`${dir}.hand`, dir);
    } }).pass();
    expect(r.outcome).toBe('made');
    expect(r.retired).toBeUndefined();
    expect(fs.existsSync(dir)).toBe(true);
    expect(r.preserved).toContain(heldCopyName('1.3.10-dev.1'));
    expect(r.preserved).toContain('retire-preserved:identity-differs');
  });

  it('a mismatched owner marker with matching package and recorded filesystem identity is preserved', async () => {
    await madeAt('1.3.10-dev.1');
    const dir = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    fs.writeFileSync(path.join(dir, OWNER_MARKER), JSON.stringify({ nonce: 'f'.repeat(32), version: '1.3.10-dev.1' }));
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2').pass();
    expect(r.outcome).toBe('made');
    expect(fs.existsSync(dir)).toBe(true);
  });

  it('the moved folder is validated again before removal: a marker changed after the move is preserved', async () => {
    await madeAt('1.3.10-dev.1');
    setVersion('1.3.11-dev.2');
    let moved = '';
    const r = await make(() => '1.3.11-dev.2', {
      afterRetireMoveHook: (p) => { moved = p; fs.writeFileSync(path.join(p, OWNER_MARKER), JSON.stringify({ nonce: '1'.repeat(32), version: '1.3.10-dev.1' })); },
    }).pass();
    expect(r.outcome).toBe('made');
    expect(r.retired).toBeUndefined();
    expect(fs.existsSync(moved)).toBe(true);
    expect(r.preserved).toContain(path.basename(moved));
    expect(r.preserved).toContain('retire-preserved:owner-marker-differs');
  });

  it('forged record names and versions own nothing', async () => {
    const victim = path.join(tmp, 'victim');
    fs.mkdirSync(victim);
    writeRecord({ v: 1, pending: null, copies: [
      { name: '../victim', version: '../victim', dev: '1', ino: '1', pkgSha: 'x', nonce: 'a'.repeat(32), madeAt: '', bytes: 0 },
      { name: `${heldCopyName('1.3.9')}/../../victim`, version: '1.3.9', dev: '1', ino: '1', pkgSha: 'x', nonce: 'b'.repeat(32), madeAt: '', bytes: 0 },
    ] });
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(r.outcome).toBe('made');
    expect(fs.existsSync(victim)).toBe(true);
  });

  it('an unreadable record owns nothing', async () => {
    await madeAt('1.3.10-dev.1');
    fs.writeFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), '{not json');
    setVersion('1.3.11-dev.2');
    // The attempt count was unreadable: this build is treated as having used its attempts.
    expect(await make(() => '1.3.11-dev.2').pass()).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    expect(fs.existsSync(path.join(stateDir, heldCopyName('1.3.10-dev.1')))).toBe(true);
    // The next build heals it: the copy is made, and the older copy (unknown to the record) is kept.
    setVersion('1.3.11-dev.3');
    expect((await make(() => '1.3.11-dev.3').pass()).outcome).toBe('made');
    expect(fs.existsSync(path.join(stateDir, heldCopyName('1.3.10-dev.1')))).toBe(true);
  });
});

describe('restart and repair', () => {
  it('death before publish: the recorded staging folder is removed by the next pass, which then makes the copy', async () => {
    const nonce = 'c'.repeat(32);
    const staging = path.join(stateDir, `.held-live-staging-${nonce}`);
    fs.mkdirSync(staging);
    fs.writeFileSync(path.join(staging, OWNER_MARKER), JSON.stringify({ nonce, version: '1.3.10-dev.1' }));
    const st = fs.statSync(staging, { bigint: true });
    writeRecord({ v: 1, copies: [], pending: { kind: 'staging', nonce, dev: String(st.dev + 1n), ino: String(st.ino) } });
    leaveKilledPassLock();
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(r.outcome).toBe('made');
    expect(fs.existsSync(staging)).toBe(false);
    expect(fs.existsSync(RESTORE_LOCK())).toBe(false);
  });

  it('death after publish, before the record: the copy verifies and is held, never removed as ours', async () => {
    await make(() => '1.3.10-dev.1').pass();
    writeRecord({ v: 1, copies: [], pending: null });
    leaveKilledPassLock();
    expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('held-not-product-made');
    expect(fs.existsSync(RESTORE_LOCK())).toBe(false);
  });

  it('a live restore-lock holder younger than the helper\'s 15 minutes is left untouched; an older one is taken over', async () => {
    fs.writeFileSync(RESTORE_LOCK(), `${process.pid} 2026-12-14T16:58:00.000Z\n`);
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'restore-lock-busy' });
    expect(fs.readFileSync(RESTORE_LOCK(), 'utf8')).toBe(`${process.pid} 2026-12-14T16:58:00.000Z\n`);
    age(RESTORE_LOCK(), 16 * MIN); // the helper's own rule: a lock older than 15 minutes is stale
    expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
  });

  it('a restore lock that is a directory is unsafe: the pass changes nothing', async () => {
    fs.mkdirSync(RESTORE_LOCK());
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'restore-lock-unsafe' });
    expect(fs.statSync(RESTORE_LOCK()).isDirectory()).toBe(true);
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([]);
  });

  describe('death during a retirement (after the move to the retiring name)', () => {
    async function interruptedRetire(): Promise<{ retiring: string; entryName: string }> {
      setVersion('1.3.10-dev.1');
      expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
      const rec = record();
      const e = rec.copies[0];
      const retiring = path.join(stateDir, `.held-live-retiring-${e.nonce}`);
      fs.renameSync(path.join(stateDir, e.name), retiring); // the move happened; the pass died before removal
      writeRecord({ ...rec, pending: { kind: 'retiring', nonce: e.nonce, dev: e.dev, ino: e.ino } });
      leaveKilledPassLock();
      setVersion('1.3.11-dev.2');
      return { retiring, entryName: e.name };
    }

    it('a retiring folder that passes the full retire test is removed and its entry dropped', async () => {
      const { retiring, entryName } = await interruptedRetire();
      const rec = record();
      rec.copies[0].dev = String(BigInt(rec.copies[0].dev) + 1n);
      writeRecord(rec);
      expect((await make(() => '1.3.11-dev.2').pass()).outcome).toBe('made');
      expect(fs.existsSync(retiring)).toBe(false);
      expect(record().copies.map((c) => c.name)).not.toContain(entryName);
    });

    const at = (dir: string, ...p: string[]) => path.join(dir, ...p);
    const gone = (target: string) => SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'tests/unit/held-in-service-copy.test.ts:half' });
    it.each<[string, (dir: string) => void, string | null]>([
      ['whose package is gone is removed', (dir) => gone(at(dir, 'node_modules')), null],
      ['with only its owner mark left is removed', (dir) => { for (const n of fs.readdirSync(dir)) if (n !== OWNER_MARKER) gone(at(dir, n)); }, null],
      ['with another owner mark is kept', (dir) => { gone(at(dir, 'node_modules')); fs.writeFileSync(at(dir, OWNER_MARKER), JSON.stringify({ nonce: '1'.repeat(32), version: '1.3.10-dev.1' })); }, 'owner-marker-differs'],
      ['with another package is kept', (dir) => fs.writeFileSync(at(dir, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version: '9.9.9' })), 'package-differs'],
    ])('after a restart, a copy that was being emptied %s', async (_what, leave, kept) => {
      const { retiring, entryName } = await interruptedRetire();
      leave(retiring);
      const rec = record();
      writeRecord({ ...rec, pending: { ...(rec.pending as object), emptying: true } });
      const r = await make(() => '1.3.11-dev.2').pass();
      expect(r.outcome).toBe('made');
      expect(r.preserved ?? []).toEqual(kept ? expect.arrayContaining([`${path.basename(retiring)}:${kept}`]) : []);
      expect(fs.existsSync(retiring)).toBe(kept !== null);
      expect(record().copies.map((c) => c.name)).not.toContain(entryName);
    });

    it('a removal taken up after a restart can be interrupted again: the pass after that finishes it', async () => {
      const { retiring } = await interruptedRetire();
      const remove = SafeFsExecutor.safeRmTreeSerial.bind(SafeFsExecutor);
      const spy = vi.spyOn(SafeFsExecutor, 'safeRmTreeSerial').mockImplementation(async (target, opts) => { await remove(target, opts); if (path.basename(target) === 'instar') leaveKilledPassLock(); });
      const first = await make(() => '1.3.11-dev.2').pass().finally(() => spy.mockRestore());
      expect(first.reason).toBe('restore-lock-lost');
      expect(fs.readdirSync(path.join(retiring, 'node_modules'))).toEqual([]);
      const next = await make(() => '1.3.11-dev.2').pass();
      expect(next.outcome).toBe('made');
      expect(next.preserved ?? []).toEqual([]);
      expect(fs.existsSync(retiring)).toBe(false);
    });

    it('a removal that loses the restore lock stops, stays in the record, and the next pass finishes it', async () => {
      expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
      const old = record().copies[0];
      const retiring = path.join(stateDir, `.held-live-retiring-${old.nonce}`);
      setVersion('1.3.11-dev.2');
      const remove = SafeFsExecutor.safeRmTreeSerial.bind(SafeFsExecutor);
      const spy = vi.spyOn(SafeFsExecutor, 'safeRmTreeSerial').mockImplementationOnce(async (target, opts) => { await remove(target, opts); leaveKilledPassLock(); });
      const r = await make(() => '1.3.11-dev.2').pass().finally(() => spy.mockRestore());
      expect(r.outcome).toBe('made');
      expect(r.preserved ?? []).toEqual(['retire-deferred:restore-lock-lost']);
      expect(fs.readdirSync(retiring)).toContain(OWNER_MARKER);
      expect(record().pending).toMatchObject({ kind: 'retiring', nonce: old.nonce, emptying: true });
      expect(record().copies.map((c) => c.version)).toEqual(['1.3.10-dev.1', '1.3.11-dev.2']);
      expect((await make(() => '1.3.11-dev.2').pass()).outcome).toBe('held');
      expect(fs.existsSync(retiring)).toBe(false);
      expect(record()).toMatchObject({ pending: null, copies: [expect.objectContaining({ version: '1.3.11-dev.2' })] });
    });

    it('package drift in the retiring folder preserves it', async () => {
      const { retiring } = await interruptedRetire();
      fs.writeFileSync(path.join(retiring, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version: '9.9.9' }));
      const r = await make(() => '1.3.11-dev.2').pass();
      expect(r.outcome).toBe('made');
      expect(fs.existsSync(retiring)).toBe(true);
      expect(r.preserved).toContain(`${path.basename(retiring)}:package-differs`);
    });

    it('a symlinked marker in the retiring folder preserves it', async () => {
      const { retiring } = await interruptedRetire();
      const real = path.join(tmp, 'marker-elsewhere.json');
      fs.renameSync(path.join(retiring, OWNER_MARKER), real);
      fs.symlinkSync(real, path.join(retiring, OWNER_MARKER));
      const r = await make(() => '1.3.11-dev.2').pass();
      expect(fs.existsSync(retiring)).toBe(true);
      expect(r.preserved).toContain(`${path.basename(retiring)}:owner-marker-differs`);
    });

    it('a retiring folder with no record entry to test against is preserved', async () => {
      const { retiring } = await interruptedRetire();
      const rec = record();
      writeRecord({ ...rec, copies: [] });
      const r = await make(() => '1.3.11-dev.2').pass();
      expect(fs.existsSync(retiring)).toBe(true);
      expect(r.preserved).toContain(`${path.basename(retiring)}:no-record-entry`);
    });

    it('a stat error other than not-found never reads as missing: the retiring folder is kept and named', async () => {
      const { retiring } = await interruptedRetire();
      const real = fs.lstatSync;
      (fs as { lstatSync: unknown }).lstatSync = ((p: fs.PathLike, o?: unknown) => {
        if (String(p) === retiring) throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
        return (real as (p: fs.PathLike, o?: unknown) => unknown)(p, o);
      }) as typeof fs.lstatSync;
      let r;
      try { r = await make(() => '1.3.11-dev.2').pass(); } finally { (fs as { lstatSync: unknown }).lstatSync = real; }
      expect(fs.existsSync(retiring)).toBe(true);
      expect(r.preserved).toContain(`${path.basename(retiring)}:stat-failed`);
    });
  });

  it('a symlinked marker on a held copy makes it not ours: never retired', async () => {
    setVersion('1.3.10-dev.1');
    await make(() => '1.3.10-dev.1').pass();
    const dir = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    const real = path.join(tmp, 'marker-elsewhere.json');
    fs.renameSync(path.join(dir, OWNER_MARKER), real);
    fs.symlinkSync(real, path.join(dir, OWNER_MARKER));
    setVersion('1.3.11-dev.2');
    expect((await make(() => '1.3.11-dev.2').pass()).outcome).toBe('made');
    expect(fs.existsSync(dir)).toBe(true);
  });

  it('a recorded copy that went missing is dropped and made again', async () => {
    await make(() => '1.3.10-dev.1').pass();
    SafeFsExecutor.safeRmSync(path.join(stateDir, heldCopyName('1.3.10-dev.1')), { recursive: true, force: true, operation: 'test:lose-copy' });
    expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
    expect(record().copies).toHaveLength(1);
  });

  describe('a pass that cannot remove its own unfinished copy', () => {
    const staging = () => names().filter((n) => n.startsWith('.held-live-staging-'));
    const outOfTime = () => make(() => '1.3.10-dev.1', { afterCopyHook: () => { nowMs += 11 * MIN; } }).pass();

    it('runs over its time: the folder stays recorded, and a pass after a restart removes it', async () => {
      expect(await outOfTime()).toMatchObject({ outcome: 'failed', reason: 'budget-exceeded' });
      expect(staging()).toHaveLength(1);
      expect(record().pending).toMatchObject({ kind: 'staging', nonce: staging()[0].slice('.held-live-staging-'.length) });

      const next = await make(() => '1.3.10-dev.1').pass();
      expect(next).toMatchObject({ outcome: 'skipped', reason: 'attempt-spacing' });
      expect(next.preserved).toBeUndefined();
      expect(staging()).toEqual([]);
      expect(record().pending).toBeNull();
    });

    it('a recorded folder that is already gone is dropped from the record without an error', async () => {
      await outOfTime();
      SafeFsExecutor.safeRmSync(path.join(stateDir, staging()[0]), { recursive: true, force: true, operation: 'tests/unit/held-in-service-copy.test.ts:gone' });
      const next = await make(() => '1.3.10-dev.1').pass();
      expect(next).toMatchObject({ outcome: 'skipped', reason: 'attempt-spacing' });
      expect(record().pending).toBeNull();
    });

    it('a removal that keeps failing halfway keeps its place in the record, no second copy is started, and it ends once removal works', async () => {
      await outOfTime();
      const first = staging();
      const pending = record().pending;
      const remove = SafeFsExecutor.safeRmTreeSerial.bind(SafeFsExecutor);
      const failing = vi.spyOn(SafeFsExecutor, 'safeRmTreeSerial').mockImplementation(async (target, opts) => {
        // The marker itself could be removed: it must not go before the part that is stuck.
        if (opts.operation === 'HeldInServiceCopy.remove-own-staging' && /^(node_modules|\.held-live-staging-.*)$/.test(path.basename(target))) throw new Error('made-up: busy');
        await remove(target, opts);
      });
      try {
        for (let i = 0; i < 4; i++) {
          nowMs += 7 * 60 * MIN; // past the spacing: only the leftover folder can hold the next attempt back
          expect((await make(() => '1.3.10-dev.1').pass()).reason).toContain('made-up: busy');
          expect(staging()).toEqual(first);
          expect(record().pending).toEqual(pending);
        }
      } finally { failing.mockRestore(); }
      expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
      expect(staging()).toEqual([]);
    });
  });

  it('foreign staging (not in the record) is preserved and named', async () => {
    const foreign = path.join(stateDir, `.held-live-staging-${'d'.repeat(32)}`);
    fs.mkdirSync(foreign);
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(fs.existsSync(foreign)).toBe(true);
    expect(r.preserved).toContain(path.basename(foreign));
  });

  it('a recorded staging folder whose marker differs is preserved', async () => {
    const nonce = 'e'.repeat(32);
    const staging = path.join(stateDir, `.held-live-staging-${nonce}`);
    fs.mkdirSync(staging);
    fs.writeFileSync(path.join(staging, OWNER_MARKER), JSON.stringify({ nonce: '0'.repeat(32), version: 'x' }));
    const st = fs.statSync(staging, { bigint: true });
    writeRecord({ v: 1, copies: [], pending: { kind: 'staging', nonce, dev: String(st.dev), ino: String(st.ino) } });
    await make(() => '1.3.10-dev.1').pass();
    expect(fs.existsSync(staging)).toBe(true);
  });

  it('an unknown occupant at the final name is preserved and reported as a conflict', async () => {
    fs.mkdirSync(path.join(stateDir, heldCopyName('1.3.10-dev.1')));
    const h = make(() => '1.3.10-dev.1');
    const r = await h.pass();
    expect(r.outcome).toBe('conflict');
    expect(fs.readdirSync(path.join(stateDir, heldCopyName('1.3.10-dev.1')))).toEqual([]);
    expect(h.status().held).toBe(false);
  });

  it('a link at the final name is a conflict, never followed', async () => {
    fs.symlinkSync(live, path.join(stateDir, heldCopyName('1.3.10-dev.1')));
    expect((await make(() => '1.3.10-dev.1').pass())).toMatchObject({ outcome: 'conflict', reason: 'final-name-not-a-directory' });
  });
});

describe('special files never block a read (FIFOs run in a timeout-bounded subprocess)', () => {
  // A plain open of a FIFO with no writer blocks forever, so these cases run the real modules in a
  // child process with a hard timeout: a regression shows up as a timeout, not a frozen runner.
  const ENTRY = `
    import { readMarkerSync } from ${JSON.stringify(path.resolve(__dirname, '../../src/core/HeldInServiceCopy.ts'))};
    import { readSwapGeneration } from ${JSON.stringify(path.resolve(__dirname, '../../src/core/shadowSwapLock.ts'))};
    const [what, arg] = process.argv.slice(2);
    let out;
    if (what === 'marker') out = { marker: readMarkerSync(arg) };
    else { try { out = { generation: readSwapGeneration(arg) }; } catch (e) { out = { error: e.constructor.name, message: e.message }; } }
    process.stdout.write(JSON.stringify(out));
  `;
  let bundle: string;
  const run = (what: string, arg: string) => {
    const r = spawnSync(process.execPath, [bundle, what, arg], { timeout: 15_000, encoding: 'utf8' });
    expect(r.error, 'the child timed out or failed to start: the read blocked').toBeUndefined();
    expect(r.status).toBe(0);
    return JSON.parse(r.stdout);
  };
  const mkfifo = (p: string) => { const r = spawnSync('mkfifo', [p]); expect(r.status).toBe(0); };

  beforeEach(() => {
    bundle = path.join(tmp, 'special-read.mjs');
    buildSync({ stdin: { contents: ENTRY, resolveDir: tmp, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent',
      banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" } });
  });

  it('a FIFO owner marker returns at once as no marker', () => {
    const dir = path.join(tmp, 'copy');
    fs.mkdirSync(dir);
    mkfifo(path.join(dir, OWNER_MARKER));
    expect(run('marker', dir)).toEqual({ marker: null });
  });

  it('a FIFO generation file returns at once as unsafe', () => {
    mkfifo(path.join(stateDir, SWAP_GENERATION_REL));
    expect(run('generation', stateDir)).toMatchObject({ error: 'ShadowSwapUnsafeError' });
  });

  it('a dangling generation link is unsafe, not the initial generation; only a missing file is initial', () => {
    expect(run('generation', stateDir)).toEqual({ generation: INITIAL_GENERATION });
    fs.symlinkSync(path.join(tmp, 'nowhere'), path.join(stateDir, SWAP_GENERATION_REL));
    expect(run('generation', stateDir)).toMatchObject({ error: 'ShadowSwapUnsafeError' });
  });

  it('a FIFO at the swap lock path fails closed in a bounded time', () => {
    mkfifo(path.join(stateDir, SWAP_LOCK_NAME));
    const t0 = Date.now();
    expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 100 })).toThrow(ShadowSwapUnsafeError);
    expect(Date.now() - t0).toBeLessThan(5_000);
  });

  it('a pass skips on a FIFO generation, changing nothing', async () => {
    mkfifo(path.join(stateDir, SWAP_GENERATION_REL));
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'swap-generation-unsafe' });
  });

  it('a FIFO inside the live install is refused before anything is copied', async () => {
    mkfifo(path.join(live, 'node_modules', 'instar', 'pipe'));
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'failed', reason: 'verify:special-file:node_modules/instar/pipe' });
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([]);
  });

  it('a FIFO in place of the package.json of a recorded older copy preserves that copy', async () => {
    await make(() => '1.3.10-dev.1').pass();
    const dir = path.join(stateDir, heldCopyName('1.3.10-dev.1'));
    const pkg = path.join(dir, 'node_modules', 'instar', 'package.json');
    SafeFsExecutor.safeUnlinkSync(pkg, { operation: 'test:fifo-package' });
    mkfifo(pkg);
    setVersion('1.3.11-dev.2');
    const r = await make(() => '1.3.11-dev.2').pass();
    expect(r.outcome).toBe('made');
    expect(fs.existsSync(dir)).toBe(true);
  });
});

describe('bounded copy attempts per build (the self-action convergence bound)', () => {
  const HOUR = 60 * MIN;

  it('the production decision: first attempt due, spacing between attempts, none after the limit, a new build fresh', () => {
    const k = 'v|p|d|i';
    expect(heldCopyAttemptDue(null, k, 0).due).toBe(true);
    let a = heldCopyAttemptSpent(null, k, 0);
    expect(heldCopyAttemptDue(a, k, HELD_COPY_ATTEMPTS.spacingMs - 1)).toEqual({ due: false, reason: 'attempt-spacing' });
    expect(heldCopyAttemptDue(a, k, HELD_COPY_ATTEMPTS.spacingMs).due).toBe(true);
    for (let i = 1; i < HELD_COPY_ATTEMPTS.maxAttempts; i++) a = heldCopyAttemptSpent(a, k, i * HELD_COPY_ATTEMPTS.spacingMs);
    expect(a.count).toBe(HELD_COPY_ATTEMPTS.maxAttempts);
    expect(heldCopyAttemptDue(a, k, 10 ** 15)).toEqual({ due: false, reason: 'attempts-used-for-build' });
    expect(heldCopyAttemptDue(a, 'v2|p|d|i', 0)).toEqual({ due: true, reason: 'first-attempt-for-build' });
    // A last attempt dated in the future (a clock set back) is not treated as long ago.
    expect(heldCopyAttemptDue({ buildKey: k, count: 1, lastAt: 10 ** 15 }, k, 0).due).toBe(false);
  });

  it('a copy that always fails late is attempted at most three times for its build, across a restart every hour for four days', async () => {
    let attempts = 0;
    const failLate = () => { attempts += 1; throw new Error('disk error late in the copy'); };
    const start = nowMs;
    for (let hour = 0; hour < 96; hour++) {
      nowMs = start + hour * HOUR;
      // A fresh instance each hour: a restarted server with the same state folder.
      const r = await make(() => '1.3.10-dev.1', { processStartedAt: nowMs - 20 * MIN, afterCopyHook: failLate }).pass();
      expect(r.outcome === 'failed' || r.outcome === 'skipped').toBe(true);
    }
    expect(attempts).toBe(HELD_COPY_ATTEMPTS.maxAttempts);
    expect(names().filter((n) => n.startsWith('shadow-install.held') || n.startsWith('.held-live-'))).toEqual([]);
    const h = make(() => '1.3.10-dev.1');
    expect(await h.pass()).toMatchObject({ outcome: 'skipped', reason: 'attempts-used-for-build' });
    expect(h.status().attempts).toMatchObject({ count: 3, max: 3 });
  });

  it('a crash in the middle of a copy still spends the attempt (recorded before copying)', async () => {
    await make(() => '1.3.10-dev.1', { afterCopyHook: () => { throw new Error('killed'); } }).pass();
    expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), 'utf8')).attempts).toMatchObject({ count: 1 });
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'attempt-spacing' });
  });

  it('a new install of the build (the repair) gets fresh attempts and the copy is made', async () => {
    const fail = () => { throw new Error('late failure'); };
    for (let i = 0; i < 3; i++) {
      await make(() => '1.3.10-dev.1', { afterCopyHook: fail }).pass();
      nowMs += HELD_COPY_ATTEMPTS.spacingMs;
    }
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ reason: 'attempts-used-for-build' });
    // Re-installed: a new live folder for the same version (a new folder identity).
    fs.renameSync(live, path.join(tmp, 'old-live'));
    writeInstall(live, '1.3.10-dev.1');
    const r = await make(() => '1.3.10-dev.1').pass();
    expect(r.outcome).toBe('made');
    expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), 'utf8')).attempts).toBeNull();
  });

  it('a new build gets fresh attempts', async () => {
    for (let i = 0; i < 3; i++) {
      await make(() => '1.3.10-dev.1', { afterCopyHook: () => { throw new Error('late failure'); } }).pass();
      nowMs += HELD_COPY_ATTEMPTS.spacingMs;
    }
    setVersion('1.3.10-dev.2');
    expect((await make(() => '1.3.10-dev.2').pass()).outcome).toBe('made');
  });

  it('cheap checks never spend an attempt: low disk repaired later recovers on the next pass', async () => {
    for (let i = 0; i < 10; i++) {
      expect(await make(() => '1.3.10-dev.1', { freeBytes: async () => 1024 }).pass()).toMatchObject({ reason: 'low-disk' });
    }
    expect((await make(() => '1.3.10-dev.1').pass()).outcome).toBe('made');
  });

  it('a record that exists but cannot be read never resets the count: the running build is treated as having used its attempts', async () => {
    fs.writeFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), '{ not json');
    let attempts = 0;
    const r = await make(() => '1.3.10-dev.1', { afterCopyHook: () => { attempts += 1; } }).pass();
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    expect(attempts).toBe(0);
    // Later passes on the same build still copy nothing, across restarts.
    for (let i = 0; i < 5; i++) {
      nowMs += HELD_COPY_ATTEMPTS.spacingMs;
      await make(() => '1.3.10-dev.1', { afterCopyHook: () => { attempts += 1; } }).pass();
    }
    expect(attempts).toBe(0);
  });

  const REC = () => path.join(stateDir, 'state', 'held-in-service-copy.json');
  const readRec = () => JSON.parse(fs.readFileSync(REC(), 'utf8'));
  const tempNames = () => names().filter((n) => n.startsWith('.held-live-'));

  it('a corrupt record with low disk, then the disk repaired: the same build still gets no copy (the count was never reset)', async () => {
    fs.writeFileSync(REC(), '{ corrupt');
    let copies = 0;
    const hook = { afterCopyHook: () => { copies += 1; } };
    expect(await make(() => '1.3.10-dev.1', { ...hook, freeBytes: async () => 1024 }).pass()).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    // Replaced in one write by an exhausted record for this build, never by an empty one.
    expect(readRec().attempts).toMatchObject({ count: HELD_COPY_ATTEMPTS.maxAttempts });
    for (let i = 0; i < 4; i++) {
      nowMs += HELD_COPY_ATTEMPTS.spacingMs;
      expect(await make(() => '1.3.10-dev.1', hook).pass()).toMatchObject({ outcome: 'skipped', reason: 'attempts-used-for-build' });
    }
    expect(copies).toBe(0);
    setVersion('1.3.10-dev.2');
    expect((await make(() => '1.3.10-dev.2').pass()).outcome).toBe('made');
  });

  it('a corrupt record is left exactly as it is while the build cannot be identified', async () => {
    fs.writeFileSync(REC(), '{ corrupt');
    const cli = path.join(live, 'node_modules', 'instar', 'dist', 'cli.js');
    fs.renameSync(cli, `${cli}.away`);
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    expect(fs.readFileSync(REC(), 'utf8')).toBe('{ corrupt');
    fs.renameSync(`${cli}.away`, cli);
    await make(() => '1.3.10-dev.1').pass();
    expect(readRec().attempts).toMatchObject({ count: HELD_COPY_ATTEMPTS.maxAttempts });
  });

  it('a record that turns unreadable between staging and the attempt write: nothing copied, the record left as it is, no staging left', async () => {
    let copies = 0;
    const r = await make(() => '1.3.10-dev.1', {
      beforeAttemptRecordHook: () => { fs.writeFileSync(REC(), '{ bad'); },
      afterCopyHook: () => { copies += 1; },
    }).pass();
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    expect(copies).toBe(0);
    expect(fs.readFileSync(REC(), 'utf8')).toBe('{ bad');
    expect(tempNames()).toEqual([]);
    // The next pass replaces it with an exhausted record for this build; the build gets no copy.
    nowMs += HELD_COPY_ATTEMPTS.spacingMs;
    await make(() => '1.3.10-dev.1', { afterCopyHook: () => { copies += 1; } }).pass();
    nowMs += HELD_COPY_ATTEMPTS.spacingMs;
    expect(await make(() => '1.3.10-dev.1', { afterCopyHook: () => { copies += 1; } }).pass()).toMatchObject({ reason: 'attempts-used-for-build' });
    expect(copies).toBe(0);
  });

  it('the restore lock lost before the attempt write: no copy, no removal, and the new holder\'s lock survives', async () => {
    let copies = 0;
    const other = '424242 2026-12-14T17:00:00.000Z\n';
    const r = await make(() => '1.3.10-dev.1', {
      beforeAttemptRecordHook: () => { fs.writeFileSync(RESTORE_LOCK(), other); },
      afterCopyHook: () => { copies += 1; },
    }).pass();
    expect(r).toMatchObject({ outcome: 'failed', reason: 'restore-lock-lost' });
    expect(copies).toBe(0);
    expect(tempNames()).toHaveLength(1); // kept: not ours to remove without the lock
    expect(r.preserved).toEqual(tempNames());
    expect(fs.readFileSync(RESTORE_LOCK(), 'utf8')).toBe(other);
    expect(readRec().attempts).toBeNull(); // nothing spent
  });

  it('an unrecorded staging folder holding anything but the marker is kept, not removed', async () => {
    const r = await make(() => '1.3.10-dev.1', {
      beforeAttemptRecordHook: () => {
        fs.writeFileSync(path.join(stateDir, tempNames()[0], 'unexpected'), 'x');
        fs.writeFileSync(REC(), '{ bad');
      },
    }).pass();
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    expect(tempNames()).toHaveLength(1);
    expect(fs.existsSync(path.join(stateDir, tempNames()[0], 'unexpected'))).toBe(true);
    expect(r.preserved).toEqual(tempNames()); // kept and named
  });

  it('an unrecorded staging folder that cannot be read is kept and named', async () => {
    let staging = '';
    const real = fs.promises.readdir;
    // A read error scoped to the staging folder (a permission change would not stop a privileged runner).
    (fs.promises as { readdir: unknown }).readdir = (async (p: fs.PathLike, o?: unknown) => {
      if (staging && String(p) === staging) throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
      return (real as (p: fs.PathLike, o?: unknown) => Promise<unknown>)(p, o);
    }) as typeof fs.promises.readdir;
    let r;
    try {
      r = await make(() => '1.3.10-dev.1', {
        beforeAttemptRecordHook: () => {
          staging = path.join(stateDir, tempNames()[0]);
          fs.writeFileSync(REC(), '{ bad');
        },
      }).pass();
    } finally { (fs.promises as { readdir: unknown }).readdir = real; }
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'record-unreadable' });
    expect(tempNames()).toEqual([path.basename(staging)]);
    expect(r.preserved).toEqual(tempNames());
  });

  it('an attempt count that changed under the pass stops it before copying', async () => {
    let copies = 0;
    const r = await make(() => '1.3.10-dev.1', {
      beforeAttemptRecordHook: () => { const x = readRec(); x.attempts = { buildKey: 'other', count: 1, lastAt: nowMs }; fs.writeFileSync(REC(), JSON.stringify(x)); },
      afterCopyHook: () => { copies += 1; },
    }).pass();
    expect(r).toMatchObject({ outcome: 'skipped', reason: 'attempt-record-changed' });
    expect(copies).toBe(0);
    expect(tempNames()).toEqual([]);
  });

  it('an abrupt stop mid-copy (the attempt recorded, the staging folder still there) counts, and the budget still ends at three', async () => {
    let copies = 0;
    let snapshot = '';
    let stagingPath = '';
    // The first pass is "killed" mid-copy: put the record and the staging folder back exactly as a
    // dead process leaves them (same folder identity), after the in-process cleanup ran.
    await make(() => '1.3.10-dev.1', { afterCopyHook: () => {
      copies += 1;
      snapshot = fs.readFileSync(REC(), 'utf8');
      stagingPath = path.join(stateDir, tempNames()[0]);
      fs.renameSync(stagingPath, path.join(tmp, 'kept-staging'));
      throw new Error('killed');
    } }).pass();
    fs.writeFileSync(REC(), snapshot);
    fs.renameSync(path.join(tmp, 'kept-staging'), stagingPath);
    expect(readRec()).toMatchObject({ attempts: { count: 1 }, pending: { kind: 'staging' } });
    // Restarts every hour for two days: reconcile removes the dead pass's staging, the count carries on.
    for (let hour = 1; hour <= 48; hour++) {
      nowMs += 60 * MIN;
      await make(() => '1.3.10-dev.1', { processStartedAt: nowMs - 20 * MIN, afterCopyHook: () => { copies += 1; throw new Error('late failure'); } }).pass();
    }
    expect(copies).toBe(HELD_COPY_ATTEMPTS.maxAttempts);
    expect(fs.existsSync(stagingPath)).toBe(false);
    expect(tempNames()).toEqual([]);
  });

  it('an interruption before reconcile completes never resets the count: an exhausted record with a dead pass staging entry stays exhausted', async () => {
    // Spend the budget, then leave a dead pass's recorded staging folder beside it.
    for (let i = 0; i < 3; i++) {
      await make(() => '1.3.10-dev.1', { afterCopyHook: () => { throw new Error('late failure'); } }).pass();
      nowMs += HELD_COPY_ATTEMPTS.spacingMs;
    }
    const nonce = 'e'.repeat(32);
    const staging = path.join(stateDir, `.held-live-staging-${nonce}`);
    fs.mkdirSync(staging);
    fs.writeFileSync(path.join(staging, OWNER_MARKER), JSON.stringify({ nonce, version: '1.3.10-dev.1' }));
    const st = fs.statSync(staging, { bigint: true });
    const x = readRec(); x.pending = { kind: 'staging', nonce, dev: String(st.dev), ino: String(st.ino) }; fs.writeFileSync(REC(), JSON.stringify(x));
    let copies = 0;
    expect(await make(() => '1.3.10-dev.1', { afterCopyHook: () => { copies += 1; } }).pass()).toMatchObject({ reason: 'attempts-used-for-build' });
    expect(copies).toBe(0);
    expect(fs.existsSync(staging)).toBe(false);
    expect(readRec()).toMatchObject({ attempts: { count: 3 }, pending: null });
  });

  it('status is read-only: reading it never spends or changes an attempt', async () => {
    await make(() => '1.3.10-dev.1', { afterCopyHook: () => { throw new Error('late failure'); } }).pass();
    const before = fs.readFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), 'utf8');
    const h = make(() => '1.3.10-dev.1');
    for (let i = 0; i < 5; i++) h.status();
    expect(fs.readFileSync(path.join(stateDir, 'state', 'held-in-service-copy.json'), 'utf8')).toBe(before);
  });
});

describe('names', () => {
  it('builds the held name only from a valid version', () => {
    expect(heldCopyName('1.3.2215-dev.49185186037001.60deea500aa8')).toBe('shadow-install.held-previous-live-1.3.2215-dev.49185186037001.60deea500aa8');
    for (const bad of ['../x', '1.3.0/../../x', '', 'latest', '1.3.0\0']) expect(() => heldCopyName(bad)).toThrow();
  });
});

describe('the swap lock', () => {
  it('guardedSwap writes a new generation token inside the lock and releases it', () => {
    const g = readSwapGeneration(stateDir);
    expect(g).toBe(INITIAL_GENERATION);
    guardedSwap(stateDir, () => { expect(fs.existsSync(path.join(stateDir, SWAP_LOCK_NAME))).toBe(true); });
    expect(readSwapGeneration(stateDir)).toMatch(/^[0-9a-f]{32}$/);
    expect(fs.existsSync(path.join(stateDir, SWAP_LOCK_NAME))).toBe(false);
  });

  it('a live holder makes a contender throw after its wait, and its lock is kept', () => {
    fs.writeFileSync(path.join(stateDir, SWAP_LOCK_NAME), `${process.pid} held\n`);
    expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 100 })).toThrow(ShadowSwapBusyError);
    expect(fs.readFileSync(path.join(stateDir, SWAP_LOCK_NAME), 'utf8')).toBe(`${process.pid} held\n`);
  });

  it('a dead holder\'s lock is taken over', () => {
    fs.writeFileSync(path.join(stateDir, SWAP_LOCK_NAME), `${deadPid()} dead\n`);
    expect(withShadowSwapLock(stateDir, () => 7, { waitMs: 100 })).toBe(7);
    expect(fs.existsSync(path.join(stateDir, SWAP_LOCK_NAME))).toBe(false);
  });

  it('a known live holder is never evicted on age alone', () => {
    const lock = path.join(stateDir, SWAP_LOCK_NAME);
    fs.writeFileSync(lock, `${process.pid} old\n`);
    age(lock, 60 * MIN);
    expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 100 })).toThrow(ShadowSwapBusyError);
    expect(fs.readFileSync(lock, 'utf8')).toBe(`${process.pid} old\n`);
  });

  it('an empty fresh lock (a writer still writing) is waited on, never treated as dead; an old one is taken over', () => {
    const lock = path.join(stateDir, SWAP_LOCK_NAME);
    fs.writeFileSync(lock, '');
    expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 100 })).toThrow(ShadowSwapBusyError);
    expect(fs.existsSync(lock)).toBe(true);
    age(lock, 3 * MIN);
    expect(withShadowSwapLock(stateDir, () => 2, { waitMs: 100 })).toBe(2);
  });

  it('a directory at the lock path fails closed at once, without spinning, and is left in place', () => {
    const lock = path.join(stateDir, SWAP_LOCK_NAME);
    fs.mkdirSync(lock);
    const t0 = Date.now();
    expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 60_000 })).toThrow(ShadowSwapUnsafeError);
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(fs.statSync(lock).isDirectory()).toBe(true);
    expect(() => guardedSwap(stateDir, () => { throw new Error('renamed under an unsafe lock'); })).toThrow(ShadowSwapUnsafeError);
  });

  it('competing stale claimants: while another contender holds a fresh takeover gate, a dead holder\'s lock is not taken; a gate left by a killed contender is cleared by age', () => {
    const lock = path.join(stateDir, SWAP_LOCK_NAME);
    fs.writeFileSync(lock, `${deadPid()} dead\n`);
    fs.mkdirSync(`${lock}.takeover`);
    expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 100 })).toThrow(ShadowSwapBusyError);
    expect(fs.existsSync(lock)).toBe(true);
    age(`${lock}.takeover`, 2 * MIN);
    expect(withShadowSwapLock(stateDir, () => 3, { waitMs: 100 })).toBe(3);
    expect(fs.existsSync(`${lock}.takeover`)).toBe(false);
  });

  it('a stale claimant that finds a different lock than it judged puts it back and does not take it', () => {
    // The judged snapshot is a dead holder's; by the move the lock is a live holder's (the dead one
    // released and a live one took it). The move-aside comparison must put the live lock back.
    const lock = path.join(stateDir, SWAP_LOCK_NAME);
    fs.writeFileSync(lock, `${deadPid()} dead\n`);
    const realRename = fs.renameSync;
    let swapped = false;
    (fs as { renameSync: typeof fs.renameSync }).renameSync = ((from: fs.PathLike, to: fs.PathLike) => {
      if (!swapped && String(from) === lock) { swapped = true; fs.writeFileSync(lock, `${process.pid} live\n`); }
      return realRename(from, to);
    }) as typeof fs.renameSync;
    try {
      expect(() => withShadowSwapLock(stateDir, () => 1, { waitMs: 100 })).toThrow(ShadowSwapBusyError);
    } finally { (fs as { renameSync: typeof fs.renameSync }).renameSync = realRename; }
    expect(fs.readFileSync(lock, 'utf8')).toBe(`${process.pid} live\n`);
  });

  it('a missing generation is the initial one; a corrupt one is unsafe for a reader, and a swap still writes a fresh token over it', async () => {
    expect(readSwapGeneration(stateDir)).toBe(INITIAL_GENERATION);
    fs.writeFileSync(path.join(stateDir, SWAP_GENERATION_REL), 'garbage');
    expect(() => readSwapGeneration(stateDir)).toThrow(ShadowSwapUnsafeError);
    expect(await make(() => '1.3.10-dev.1').pass()).toMatchObject({ outcome: 'skipped', reason: 'swap-generation-unsafe' });
    expect(bumpSwapGeneration(stateDir)).toMatch(/^[0-9a-f]{32}$/);
    expect(readSwapGeneration(stateDir)).toMatch(/^[0-9a-f]{32}$/);
  });
});
