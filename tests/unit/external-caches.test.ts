// safe-git-allow: test-only `git init` + `git check-ignore` in a throwaway tmp repo to prove the default .gitignore excludes state/caches/.
/**
 * externalCaches — paths, CLOUDFLARED_BIN, cache root permissions, git exclusion, the lock,
 * the temp sweep, the heal budget and the `--version` parser fed with REAL captured bytes
 * (docs/specs/caches-outside-install-folder.md §1, §3, Tests).
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ensureCacheRoot,
  externalCacheRoot,
  healBudgetUnused,
  inFlightTempPaths,
  isExternalModelCacheDir,
  modelCacheDir,
  parseCloudflaredVersion,
  recordHeal,
  resolveCloudflaredBin,
  SPOTLIGHT_MARKER,
  sweepTempsUnlocked,
  withCacheLock,
} from '../../src/core/externalCaches.js';
import { FileClassifier } from '../../src/core/FileClassifier.js';
import { DEFAULT_GITIGNORE } from '../../src/core/GitStateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'cloudflared');
const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ext-caches-')); dirs.push(d); return d; };
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/external-caches.test.ts' });
});

describe('cache paths', () => {
  it('puts both caches under <stateDir>/state/caches', () => {
    expect(externalCacheRoot('/a/.instar')).toBe(path.join('/a/.instar', 'state', 'caches'));
    expect(modelCacheDir('/a/.instar')).toBe(path.join('/a/.instar', 'state', 'caches', 'models'));
    expect(isExternalModelCacheDir(modelCacheDir('/a/.instar'))).toBe(true);
    expect(isExternalModelCacheDir('/tmp/models')).toBe(false);
  });

  it('resolves the managed cloudflared path on darwin, linux and win32', () => {
    expect(resolveCloudflaredBin('/a/.instar', {}, 'darwin')).toEqual({ path: '/a/.instar/state/caches/cloudflared/cloudflared', managed: true });
    expect(resolveCloudflaredBin('/a/.instar', {}, 'linux')).toEqual({ path: '/a/.instar/state/caches/cloudflared/cloudflared', managed: true });
    expect(resolveCloudflaredBin('C:\\a\\.instar', {}, 'win32')).toEqual({ path: 'C:\\a\\.instar\\state\\caches\\cloudflared\\cloudflared.exe', managed: true });
  });

  it('CLOUDFLARED_BIN (non-empty) wins and is unmanaged; empty means unset', () => {
    expect(resolveCloudflaredBin('/a/.instar', { CLOUDFLARED_BIN: '/opt/cf' }, 'darwin')).toEqual({ path: '/opt/cf', managed: false });
    expect(resolveCloudflaredBin('/a/.instar', { CLOUDFLARED_BIN: '' }, 'darwin').managed).toBe(true);
  });
});

describe('cache root', () => {
  it('is created 0700 with the Spotlight marker', async () => {
    const root = path.join(tmp(), 'state', 'caches');
    await ensureCacheRoot(root);
    expect(fs.statSync(root).mode & 0o777).toBe(0o700);
    expect(fs.existsSync(path.join(root, SPOTLIGHT_MARKER))).toBe(true);
  });

  it('tightens an existing root to 0700', async () => {
    const root = path.join(tmp(), 'caches');
    fs.mkdirSync(root, { mode: 0o755 });
    fs.chmodSync(root, 0o755);
    await ensureCacheRoot(root);
    expect(fs.statSync(root).mode & 0o777).toBe(0o700);
  });
});

describe('git exclusion', () => {
  it('FileClassifier excludes .instar/state/caches/ by code', () => {
    const c = new FileClassifier({ projectDir: tmp() });
    expect(c.classify('.instar/state/caches/models/x.onnx').strategy).toBe('exclude');
    expect(c.classify('.instar/state/caches/cloudflared/cloudflared').strategy).toBe('exclude');
  });

  it('the agent state repo ignore file ignores state/caches/...', () => {
    const repo = tmp();
    execFileSync('git', ['init', '-q'], { cwd: repo });
    fs.writeFileSync(path.join(repo, '.gitignore'), DEFAULT_GITIGNORE);
    const out = execFileSync('git', ['check-ignore', 'state/caches/models/x.onnx'], { cwd: repo, encoding: 'utf-8' });
    expect(out.trim()).toBe('state/caches/models/x.onnx');
  });
});

describe('per-process lock', () => {
  it('serialises sections on the same folder and is shared by every caller', async () => {
    const dir = tmp();
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const a = withCacheLock(dir, async () => { order.push('a-start'); await gate; order.push('a-end'); });
    const b = withCacheLock(dir, async () => { order.push('b'); });
    await new Promise((r) => setTimeout(r, 20));
    expect(order).toEqual(['a-start']);
    release();
    await Promise.all([a, b]);
    expect(order).toEqual(['a-start', 'a-end', 'b']);
  });

  it('a failing section releases the lock', async () => {
    const dir = tmp();
    await expect(withCacheLock(dir, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(withCacheLock(dir, async () => 'next')).resolves.toBe('next');
  });
});

describe('temp sweep', () => {
  it('removes a temp whose pid is dead, spares one whose pid is live', async () => {
    const dir = tmp();
    // A real process that has exited: its pid is (almost certainly) not reused this quickly.
    const child = spawn(process.execPath, ['-e', '0']);
    const deadPid = await new Promise<number>((r) => child.on('exit', () => r(child.pid!)));
    const live = spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 30000)']);
    try {
      const deadTemp = path.join(dir, `cloudflared.tmp-${deadPid}-abcd1234`);
      const liveTemp = path.join(dir, `cloudflared.tmp-${live.pid}-abcd1234`);
      const unparseable = path.join(dir, 'cloudflared.tmp-x-abcd');
      for (const d of [deadTemp, liveTemp, unparseable]) fs.mkdirSync(d);
      const removed = await sweepTempsUnlocked(dir);
      expect(removed).toEqual([deadTemp]);
      expect(fs.existsSync(liveTemp)).toBe(true);
      expect(fs.existsSync(unparseable)).toBe(true);
    } finally {
      live.kill('SIGKILL');
    }
  });

  it('removes an own-pid temp only when it is not in the in-flight set', async () => {
    const dir = tmp();
    const orphan = path.join(dir, `cloudflared.tmp-${process.pid}-00000001`);
    const running = path.join(dir, `cloudflared.tmp-${process.pid}-00000002`);
    fs.mkdirSync(orphan);
    fs.mkdirSync(running);
    (inFlightTempPaths() as Set<string>).add(running);
    try {
      const removed = await sweepTempsUnlocked(dir);
      expect(removed).toEqual([orphan]);
      expect(fs.existsSync(running)).toBe(true);
    } finally {
      (inFlightTempPaths() as Set<string>).delete(running);
    }
  });
});

describe('heal budget', () => {
  it('is unused until recorded for this version, and per kind', async () => {
    const root = tmp();
    expect(await healBudgetUnused(root, 'model', '1.0.0')).toBe(true);
    await recordHeal(root, 'model', '1.0.0');
    expect(await healBudgetUnused(root, 'model', '1.0.0')).toBe(false);
    expect(await healBudgetUnused(root, 'cloudflared', '1.0.0')).toBe(true);
    expect(await healBudgetUnused(root, 'model', '1.0.1')).toBe(true);
  });

  it('an unreadable heal record means "no heal yet this version"', async () => {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'heal-model.json'), '{not json');
    expect(await healBudgetUnused(root, 'model', '1.0.0')).toBe(true);
  });

  it('model and cloudflared heals recorded at the same time never overwrite each other', async () => {
    const root = tmp();
    await Promise.all([recordHeal(root, 'model', '1.0.0'), recordHeal(root, 'cloudflared', '1.0.0')]);
    expect(await healBudgetUnused(root, 'model', '1.0.0')).toBe(false);
    expect(await healBudgetUnused(root, 'cloudflared', '1.0.0')).toBe(false);
  });
});

describe('--version parser (real captured bytes)', () => {
  it('reads YYYY.M.P from a real `cloudflared --version` output', () => {
    const raw = fs.readFileSync(path.join(FIXTURES, 'version-output.txt'), 'utf-8');
    const v = parseCloudflaredVersion(raw);
    expect(v).toMatch(/^\d{4}\.\d{1,2}\.\d{1,3}$/);
    expect(raw).toContain(`cloudflared version ${v}`);
  });

  it('malformed inputs parse to null', () => {
    expect(parseCloudflaredVersion('cloudflared version DEV (built unknown)')).toBeNull();
    expect(parseCloudflaredVersion('')).toBeNull();
  });
});
