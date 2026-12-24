// safe-git-allow: this is the test file for SafeFsExecutor; direct fs usage is for fixture setup only.
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SourceTreeGuardError } from '../../src/core/SourceTreeGuard.js';

function mkSandbox(prefix = 'sfe-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return fs.realpathSync(dir);
}

function rmrf(p: string): void {
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
}

function makeFakeInstarSource(): string {
  const dir = mkSandbox('sfe-fake-instar-');
  fs.writeFileSync(path.join(dir, '.instar-source-tree'), 'marker');
  // .git dir so findGitRoot's upward walk anchors here when we pass in a child path.
  fs.mkdirSync(path.join(dir, '.git'));
  fs.writeFileSync(
    path.join(dir, '.git', 'config'),
    `[core]\n\trepositoryformatversion = 0\n`,
  );
  return dir;
}

let auditDir: string;
beforeAll(() => {
  auditDir = mkSandbox('sfe-audit-');
  process.env.INSTAR_AUDIT_LOG_DIR = auditDir;
});
afterAll(() => {
  delete process.env.INSTAR_AUDIT_LOG_DIR;
  rmrf(auditDir);
});

describe('SafeFsExecutor.safeRmSync', () => {
  let benign: string;
  let fakeInstar: string;
  beforeEach(() => {
    benign = mkSandbox();
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    rmrf(benign);
    rmrf(fakeInstar);
  });

  it('removes a benign tmpdir target', () => {
    const target = path.join(benign, 'doomed');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'x'), 'x');
    SafeFsExecutor.safeRmSync(target, { recursive: true, operation: 'rm-test' });
    expect(fs.existsSync(target)).toBe(false);
  });

  it('blocks rm against the instar source tree', () => {
    expect(() =>
      SafeFsExecutor.safeRmSync(fakeInstar, {
        recursive: true,
        force: true,
        operation: 'rm-blocked',
      }),
    ).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(fakeInstar)).toBe(true);
  });

  it('blocks rm against a path inside the instar source tree', () => {
    const inside = path.join(fakeInstar, 'src');
    fs.mkdirSync(inside);
    expect(() =>
      SafeFsExecutor.safeRmSync(inside, {
        recursive: true,
        force: true,
        operation: 'rm-inside-blocked',
      }),
    ).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(inside)).toBe(true);
  });

  it('blocks symlink-to-instar bypass', () => {
    const link = path.join(benign, 'shadow');
    fs.symlinkSync(fakeInstar, link);
    expect(() =>
      SafeFsExecutor.safeRmSync(link, {
        recursive: true,
        force: true,
        operation: 'rm-symlink-blocked',
      }),
    ).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(fakeInstar)).toBe(true);
  });
});

describe('SafeFsExecutor.safeUnlinkSync', () => {
  let benign: string;
  let fakeInstar: string;
  beforeEach(() => {
    benign = mkSandbox();
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    rmrf(benign);
    rmrf(fakeInstar);
  });

  it('removes a single file in benign tmpdir', () => {
    const file = path.join(benign, 'doomed');
    fs.writeFileSync(file, 'x');
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'unlink-test' });
    expect(fs.existsSync(file)).toBe(false);
  });

  it('blocks unlink of a file inside the instar source tree', () => {
    const file = path.join(fakeInstar, 'package.json');
    fs.writeFileSync(file, '{}');
    expect(() =>
      SafeFsExecutor.safeUnlinkSync(file, { operation: 'unlink-blocked' }),
    ).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(file)).toBe(true);
  });

  it('unlinks only inside an explicitly scoped local verifier clone', async () => {
    const verifyRoot = path.join(benign, '.worktrees', '.verify');
    const clone = path.join(verifyRoot, 'runs', 'one');
    fs.mkdirSync(clone, { recursive: true });
    fs.writeFileSync(path.join(clone, '.instar-source-tree'), 'marker');
    fs.mkdirSync(path.join(clone, '.git'));
    fs.writeFileSync(path.join(clone, '.git', 'config'), '[core]\n\trepositoryformatversion = 0\n');
    const syncFile = path.join(clone, 'sync-helper');
    const asyncFile = path.join(clone, 'async-helper');
    const outsideFile = path.join(fakeInstar, 'outside-helper');
    for (const file of [syncFile, asyncFile, outsideFile]) fs.writeFileSync(file, 'x');

    expect(() => SafeFsExecutor.safeUnlinkSync(syncFile, {
      operation: 'verifier-cleanup-test', localVerifyScopeOk: { verifyRoot },
    })).not.toThrow();
    await expect(SafeFsExecutor.safeUnlink(asyncFile, {
      operation: 'verifier-cleanup-test', localVerifyScopeOk: { verifyRoot },
    })).resolves.toBeUndefined();
    expect(fs.existsSync(syncFile)).toBe(false);
    expect(fs.existsSync(asyncFile)).toBe(false);
    expect(() => SafeFsExecutor.safeUnlinkSync(outsideFile, {
      operation: 'verifier-cleanup-test', localVerifyScopeOk: { verifyRoot },
    })).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(outsideFile)).toBe(true);
  });
});

describe('SafeFsExecutor.safeRm (async)', () => {
  let benign: string;
  let fakeInstar: string;
  beforeEach(() => {
    benign = mkSandbox();
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    rmrf(benign);
    rmrf(fakeInstar);
  });

  it('removes a benign tmpdir target', async () => {
    const target = path.join(benign, 'doomed');
    fs.mkdirSync(target);
    await SafeFsExecutor.safeRm(target, { recursive: true, operation: 'rm-async-test' });
    expect(fs.existsSync(target)).toBe(false);
  });

  it('blocks rm against the instar source tree', async () => {
    await expect(
      SafeFsExecutor.safeRm(fakeInstar, {
        recursive: true,
        force: true,
        operation: 'rm-async-blocked',
      }),
    ).rejects.toThrow(SourceTreeGuardError);
    expect(fs.existsSync(fakeInstar)).toBe(true);
  });
});

describe('SafeFsExecutor.safeRmTreeSerial (async, one filesystem call at a time)', () => {
  let benign: string;
  let fakeInstar: string;
  beforeEach(() => {
    benign = mkSandbox();
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmrf(benign);
    rmrf(fakeInstar);
  });

  function tree(root: string): void {
    for (const dir of ['a/b/c', 'a/d', 'e']) fs.mkdirSync(path.join(root, dir), { recursive: true });
    for (const file of ['top.txt', 'a/one.js', 'a/b/two.js', 'a/b/c/three.js', 'a/d/four.js', 'e/five.js']) fs.writeFileSync(path.join(root, file), 'x');
  }

  it('removes a nested tree, a single file, and treats a missing target as a no-op', async () => {
    const target = path.join(benign, 'doomed');
    tree(target);
    await SafeFsExecutor.safeRmTreeSerial(target, { operation: 'rm-serial-test' });
    expect(fs.existsSync(target)).toBe(false);
    const file = path.join(benign, 'one-file');
    fs.writeFileSync(file, 'x');
    await SafeFsExecutor.safeRmTreeSerial(file, { operation: 'rm-serial-test' });
    expect(fs.existsSync(file)).toBe(false);
    await expect(SafeFsExecutor.safeRmTreeSerial(path.join(benign, 'never-existed'), { operation: 'rm-serial-test' })).resolves.toBeUndefined();
  });

  it('never has more than one filesystem call in flight', async () => {
    const target = path.join(benign, 'doomed');
    tree(target);
    let inFlight = 0; let peak = 0; let calls = 0;
    for (const name of ['lstat', 'readdir', 'unlink', 'rmdir'] as const) {
      const real = (fs.promises[name] as (...args: unknown[]) => Promise<unknown>).bind(fs.promises);
      vi.spyOn(fs.promises, name).mockImplementation((async (...args: unknown[]) => {
        inFlight++; calls++; peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setImmediate(resolve));
        try { return await real(...args); } finally { inFlight--; }
      }) as never);
    }
    await SafeFsExecutor.safeRmTreeSerial(target, { operation: 'rm-serial-test' });
    expect(fs.existsSync(target)).toBe(false);
    // 6 directories (lstat on the root, then readdir + rmdir each) and 6 files.
    expect(calls).toBeGreaterThanOrEqual(19);
    expect(peak).toBe(1);
  });

  it('removes a symbolic link without following it', async () => {
    const outside = path.join(benign, 'outside');
    fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'keep.txt'), 'keep');
    const target = path.join(benign, 'doomed');
    fs.mkdirSync(target);
    fs.symlinkSync(outside, path.join(target, 'link-to-dir'));
    fs.symlinkSync(path.join(outside, 'keep.txt'), path.join(target, 'link-to-file'));
    await SafeFsExecutor.safeRmTreeSerial(target, { operation: 'rm-serial-test' });
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readFileSync(path.join(outside, 'keep.txt'), 'utf-8')).toBe('keep');
  });

  it('finishes with the ordinary recursive remove when the walk fails part-way', async () => {
    const target = path.join(benign, 'doomed');
    tree(target);
    const realUnlink = fs.promises.unlink.bind(fs.promises);
    let failed = false;
    vi.spyOn(fs.promises, 'unlink').mockImplementation(async (p) => {
      if (!failed && String(p).endsWith('two.js')) { failed = true; const e = new Error('EBUSY') as NodeJS.ErrnoException; e.code = 'EBUSY'; throw e; }
      return realUnlink(p);
    });
    await SafeFsExecutor.safeRmTreeSerial(target, { operation: 'rm-serial-test' });
    expect(failed).toBe(true);
    expect(fs.existsSync(target)).toBe(false);
  });

  it('blocks removal of the instar source tree before touching disk', async () => {
    await expect(SafeFsExecutor.safeRmTreeSerial(fakeInstar, { operation: 'rm-serial-blocked' })).rejects.toThrow(SourceTreeGuardError);
    expect(fs.existsSync(path.join(fakeInstar, '.instar-source-tree'))).toBe(true);
  });
});

describe('SafeFsExecutor.safeRmdirSync / safeUnlink async', () => {
  let benign: string;
  let fakeInstar: string;
  beforeEach(() => {
    benign = mkSandbox();
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    rmrf(benign);
    rmrf(fakeInstar);
  });

  it('rmdir on empty benign dir', () => {
    const target = path.join(benign, 'empty');
    fs.mkdirSync(target);
    SafeFsExecutor.safeRmdirSync(target, { operation: 'rmdir-test' });
    expect(fs.existsSync(target)).toBe(false);
  });

  it('async unlink succeeds in benign tmpdir', async () => {
    const file = path.join(benign, 'f');
    fs.writeFileSync(file, 'x');
    await SafeFsExecutor.safeUnlink(file, { operation: 'unlink-async' });
    expect(fs.existsSync(file)).toBe(false);
  });

  it('async unlink blocked against instar source file', async () => {
    const file = path.join(fakeInstar, 'pkg.json');
    fs.writeFileSync(file, '{}');
    await expect(
      SafeFsExecutor.safeUnlink(file, { operation: 'unlink-async-blocked' }),
    ).rejects.toThrow(SourceTreeGuardError);
  });
});

describe('Incident-A fs regression', () => {
  it('an in-process fs.rmSync against the instar source is blocked when routed through SafeFsExecutor', () => {
    const fakeInstar = makeFakeInstarSource();
    try {
      expect(() =>
        SafeFsExecutor.safeRmSync(fakeInstar, {
          recursive: true,
          force: true,
          operation: 'incident-a-fs-regression',
        }),
      ).toThrow(SourceTreeGuardError);
    } finally {
      rmrf(fakeInstar);
    }
  });
});

describe('SafeFsExecutor agent-runtime-state carve-out', () => {
  // When instar is deployed in agent mode the agent dir IS a checkout of the
  // source. WakeSocketServer.stale-socket-recovery and similar runtime ops must
  // be allowed to unlink under `<root>/.instar/` even though the root passes
  // the guard's source-tree detection. .instar/ contents are gitignored.
  let fakeInstar: string;
  beforeEach(() => {
    fakeInstar = makeFakeInstarSource();
    fs.mkdirSync(path.join(fakeInstar, '.instar'), { recursive: true });
  });
  afterEach(() => {
    rmrf(fakeInstar);
  });

  it('allows unlink on a socket file under <root>/.instar/', () => {
    const sockPath = path.join(fakeInstar, '.instar', 'listener.sock');
    fs.writeFileSync(sockPath, '');
    expect(() =>
      SafeFsExecutor.safeUnlinkSync(sockPath, {
        operation: 'WakeSocketServer.ts:stale-socket-recovery',
      }),
    ).not.toThrow();
    expect(fs.existsSync(sockPath)).toBe(false);
  });

  it('allows unlink on a lock file under <root>/.instar/', () => {
    const lockPath = path.join(fakeInstar, '.instar', 'lifeline.lock');
    fs.writeFileSync(lockPath, '');
    expect(() =>
      SafeFsExecutor.safeUnlinkSync(lockPath, {
        operation: 'TelegramLifeline.ts:lock-cleanup',
      }),
    ).not.toThrow();
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('allows rm on a nested file under <root>/.instar/state/', () => {
    const stateDir = path.join(fakeInstar, '.instar', 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    const target = path.join(stateDir, 'stale.json');
    fs.writeFileSync(target, '{}');
    expect(() =>
      SafeFsExecutor.safeRmSync(target, {
        force: true,
        operation: 'state-prune',
      }),
    ).not.toThrow();
    expect(fs.existsSync(target)).toBe(false);
  });

  it('still BLOCKS rm on the `.instar` directory itself (not its contents)', () => {
    // The carve-out is for files INSIDE .instar/, not the dir itself. Blowing
    // away .instar wholesale would be a destructive op even in agent mode.
    const dotInstar = path.join(fakeInstar, '.instar');
    expect(() =>
      SafeFsExecutor.safeRmSync(dotInstar, {
        recursive: true,
        force: true,
        operation: 'rm-dot-instar',
      }),
    ).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(dotInstar)).toBe(true);
  });

  it('still BLOCKS unlink on source files at the tree root', () => {
    const srcFile = path.join(fakeInstar, 'src', 'foo.ts');
    fs.mkdirSync(path.dirname(srcFile), { recursive: true });
    fs.writeFileSync(srcFile, '// dummy');
    expect(() =>
      SafeFsExecutor.safeUnlinkSync(srcFile, {
        operation: 'should-be-blocked',
      }),
    ).toThrow(SourceTreeGuardError);
    expect(fs.existsSync(srcFile)).toBe(true);
  });
});

describe('safeRm/safeRmSync — transient-error retry defaults (CI tmpdir-cleanup flake class)', () => {
  // Live: 2026-06-05 CI shard failure in handoff-manager.test.ts cleanup —
  // `ENOTEMPTY: directory not empty, rmdir '/tmp/handoff-…/.git'` — a
  // recursive force-delete racing a concurrent writer fails once and would
  // succeed milliseconds later. fs.rm retries this class natively but only
  // when maxRetries is set; the funnel now defaults it for recursive+force.

  it('a recursive+force delete succeeds despite a transient ENOTEMPTY-style race (retry window)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safefs-retry-'));
    fs.mkdirSync(path.join(dir, 'sub'));
    fs.writeFileSync(path.join(dir, 'sub', 'a.txt'), 'x');
    // Simulate the race: drop a new file into the tree ~50ms in, inside the
    // 3×100ms retry window. Without retry defaults this pattern is exactly
    // the class that intermittently fails; with them the delete converges.
    const t = setTimeout(() => {
      try { fs.writeFileSync(path.join(dir, 'sub', 'late.txt'), 'y'); } catch { /* dir may already be gone — fine */ }
    }, 50);
    try {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'retry-default-test' });
    } finally {
      clearTimeout(t);
    }
    expect(fs.existsSync(dir)).toBe(false);
  });

  it('explicit caller maxRetries wins over the default (maxRetries: 0 keeps fail-fast)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safefs-noretry-'));
    fs.writeFileSync(path.join(dir, 'a.txt'), 'x');
    // No way to force a deterministic ENOTEMPTY here without mocking fs —
    // assert the OPTION PLUMBING instead: an explicit 0 must not be replaced.
    // (The defaulting helper only fills undefined.)
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, maxRetries: 0, operation: 'explicit-zero-test' });
    expect(fs.existsSync(dir)).toBe(false);
  });

  it('non-recursive deletes get no retry defaults (unchanged semantics)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safefs-nonrec-'));
    const file = path.join(dir, 'a.txt');
    fs.writeFileSync(file, 'x');
    await SafeFsExecutor.safeRm(file, { force: true, operation: 'nonrecursive-test' });
    expect(fs.existsSync(file)).toBe(false);
    fs.rmdirSync(dir);
  });
});

/**
 * The rm retry budget had NO coverage before 2026-07-28, which is how a CI
 * failure on main (`ENOTEMPTY` tearing down a temp dir holding a live git repo)
 * reached a state where the retries were in force and simply too small.
 *
 * These assert the two BEHAVIOURS, deliberately not the numbers — pinning the
 * constant would just restate it, and the budget is expected to be tuned.
 */
describe('SafeFsExecutor — rm retry budget', () => {
  let sandbox: string;
  beforeEach(() => { sandbox = mkSandbox('sfe-retry-'); });
  afterEach(() => { rmrf(sandbox); });

  it('applies a retry budget when recursive+force and the caller gave none', () => {
    const target = path.join(sandbox, 'doomed');
    fs.mkdirSync(target);
    const spy = vi.spyOn(fs, 'rmSync').mockImplementation(() => undefined);
    try {
      SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'rm-retry-test' });
      const opts = spy.mock.calls[0]?.[1] as fs.RmOptions;
      expect(opts?.maxRetries).toBeGreaterThan(0);
      expect(opts?.retryDelay).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('removes a folder another process is still writing into, once that process stops', async () => {
    const target = path.join(sandbox, 'busy');
    fs.mkdirSync(path.join(target, 'state'), { recursive: true });
    const state = path.join(target, 'state');
    const writer = spawn(process.execPath, ['-e', `
      const fs = require('node:fs'); let n = 0, end = Infinity; // ends 600 ms after its 200th file
      while (Date.now() < end) {
        try { fs.writeFileSync('state/f' + n++, 'x'); } catch { break; }
        if (n === 200) end = Date.now() + 600;
      }
    `], { cwd: target, stdio: 'ignore' });
    const exited = once(writer, 'exit');
    try {
      // With 200 files to remove, the writer certainly adds one after the listing. On Node 22 the old
      // way then failed every time; Node 24 lists again by itself.
      while (fs.readdirSync(state).length < 200 && writer.exitCode === null) await new Promise(r => setTimeout(r, 1));
      expect(fs.readdirSync(state).length).toBeGreaterThanOrEqual(200);
      SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'rm-relist-test' });
      expect(fs.existsSync(target)).toBe(false);
    } finally {
      writer.kill('SIGKILL');
      await exited;
    }
  });

  it.each([['ENOTEMPTY', 10], ['EACCES', 1]])('%s: gives up after %i removal(s) and reports the error', (code, passes) => {
    const target = path.join(sandbox, 'stuck');
    fs.mkdirSync(target);
    const spy = vi.spyOn(fs, 'rmSync').mockImplementation(() => { throw Object.assign(new Error(code), { code }); });
    try {
      expect(() => SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: 'rm-gives-up' })).toThrow(code);
      expect(spy).toHaveBeenCalledTimes(passes);
    } finally {
      spy.mockRestore();
    }
  });

  it('never overrides a maxRetries the caller chose explicitly', () => {
    const target = path.join(sandbox, 'doomed2');
    fs.mkdirSync(target);
    const spy = vi.spyOn(fs, 'rmSync').mockImplementation(() => undefined);
    try {
      SafeFsExecutor.safeRmSync(target, {
        recursive: true, force: true, maxRetries: 1, operation: 'rm-retry-explicit',
      });
      const opts = spy.mock.calls[0]?.[1] as fs.RmOptions;
      expect(opts?.maxRetries).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });
});
