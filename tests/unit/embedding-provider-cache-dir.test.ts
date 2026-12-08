/**
 * EmbeddingProvider cacheDir + self-heal (docs/specs/caches-outside-install-folder.md §2).
 *
 * The model is cached under <stateDir>/state/caches/models so updates keep it. A cache that
 * survives updates also keeps damage an update used to wipe, so a failed load heals once per
 * instar version: set the folder aside as `.broken`, retry once, and never lose the good copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '@huggingface/transformers';
import { EmbeddingProvider } from '../../src/memory/EmbeddingProvider.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { modelCacheDir } from '../../src/core/externalCaches.js';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emb-cache-')); dirs.push(d); return d; };
const originalCacheDir = env.cacheDir;

function mockPipeline() {
  const fn: any = vi.fn(async () => ({ data: new Float32Array(384) }));
  fn.dispose = vi.fn(async () => {});
  return fn;
}

/** Write a fake model folder; `broken` marks it as damaged for the factory below. */
function writeModel(cacheDir: string, content: string): string {
  const folder = path.join(cacheDir, MODEL);
  fs.mkdirSync(path.join(folder, 'onnx'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'config.json'), content);
  fs.writeFileSync(path.join(folder, 'onnx', 'model.onnx'), content.repeat(10));
  return folder;
}

function treeDigest(dir: string): string {
  const h = crypto.createHash('sha256');
  const walk = (d: string) => {
    for (const name of fs.readdirSync(d).sort()) {
      const full = path.join(d, name);
      h.update(path.relative(dir, full));
      if (fs.statSync(full).isDirectory()) walk(full); else h.update(fs.readFileSync(full));
    }
  };
  walk(dir);
  return h.digest('hex');
}

let reportSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  DegradationReporter.resetForTesting();
  reportSpy = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
});
afterEach(() => {
  env.cacheDir = originalCacheDir;
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/embedding-provider-cache-dir.test.ts' });
});

describe('cacheDir wiring', () => {
  it('with cacheDir: env.cacheDir equals it during creation and cache_dir is passed', async () => {
    const cacheDir = modelCacheDir(tmp());
    let seenEnv: string | null = null;
    let seenOptions: Record<string, unknown> | undefined;
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async (_m, options) => { seenEnv = env.cacheDir; seenOptions = options; return mockPipeline(); },
    });
    expect(p.getCacheDir()).toBe(cacheDir);
    await p.initialize();
    expect(seenEnv).toBe(cacheDir);
    expect(seenOptions?.cache_dir).toBe(cacheDir);
    expect(seenOptions?.dtype).toBe('fp32');
    // The root is created 0700 with the Spotlight marker before any library write.
    expect(fs.statSync(path.dirname(cacheDir)).mode & 0o777).toBe(0o700);
    expect(fs.existsSync(path.join(path.dirname(cacheDir), '.metadata_never_index'))).toBe(true);
    await p.dispose();
  });

  it('without cacheDir: env.cacheDir untouched and no cache_dir passed', async () => {
    const before = env.cacheDir;
    let seenOptions: Record<string, unknown> | undefined;
    const p = new EmbeddingProvider({
      idleUnloadMs: 0,
      pipelineFactory: async (_m, options) => { seenOptions = options; return mockPipeline(); },
    });
    expect(p.getCacheDir()).toBeUndefined();
    await p.initialize();
    expect(env.cacheDir).toBe(before);
    expect(seenOptions).toBeDefined();
    expect('cache_dir' in (seenOptions ?? {})).toBe(false);
    await p.dispose();
  });
});

describe('self-heal', () => {
  it('load failure → .broken, one retry, .broken deleted on success (through SafeFsExecutor)', async () => {
    const cacheDir = modelCacheDir(tmp());
    const folder = writeModel(cacheDir, 'damaged');
    const rmSpy = vi.spyOn(SafeFsExecutor, 'safeRm');
    let calls = 0;
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => {
        calls++;
        if (calls === 1) throw new Error('Protobuf parsing failed');
        // The retry sees the damaged folder set aside, and "downloads" a fresh one.
        expect(fs.existsSync(`${folder}.broken`)).toBe(true);
        expect(fs.existsSync(folder)).toBe(false);
        writeModel(cacheDir, 'fresh');
        return mockPipeline();
      },
    });
    await p.initialize();
    expect(calls).toBe(2);
    expect(p.isReady).toBe(true);
    expect(fs.existsSync(`${folder}.broken`)).toBe(false);
    expect(fs.readFileSync(path.join(folder, 'config.json'), 'utf-8')).toBe('fresh');
    expect(rmSpy).toHaveBeenCalledWith(`${folder}.broken`, expect.objectContaining({ operation: expect.any(String) }));
    expect(reportSpy).not.toHaveBeenCalled();
    await p.dispose();
  });

  it('retry failure → original folder restored byte-identical, text-only, one degradation event', async () => {
    const cacheDir = modelCacheDir(tmp());
    const folder = writeModel(cacheDir, 'original-good-copy');
    const before = treeDigest(folder);
    const rmSpy = vi.spyOn(SafeFsExecutor, 'safeRm');
    let calls = 0;
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => {
        calls++;
        if (calls === 2) {
          // A partial download lands, then the network drops.
          fs.mkdirSync(folder, { recursive: true });
          fs.writeFileSync(path.join(folder, 'config.json'), 'partial');
          throw new Error('fetch failed');
        }
        throw new Error('onnxruntime: out of memory');
      },
    });
    await expect(p.initialize()).rejects.toThrow('fetch failed');
    expect(calls).toBe(2);
    expect(p.isReady).toBe(false);
    expect(fs.existsSync(`${folder}.broken`)).toBe(false);
    expect(treeDigest(folder)).toBe(before);
    expect(rmSpy).toHaveBeenCalledWith(folder, expect.objectContaining({ operation: expect.any(String) }));
    expect(reportSpy).toHaveBeenCalledTimes(1);
  });

  it('budget used → no rename on a later failure, also across a simulated restart', async () => {
    const stateDir = tmp();
    const cacheDir = modelCacheDir(stateDir);
    const folder = writeModel(cacheDir, 'copy');
    const failing = () => new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => { throw new Error('load failed'); },
    });
    // First process: heal attempted (and fails) — budget recorded.
    await expect(failing().initialize()).rejects.toThrow();
    const healJson = JSON.parse(fs.readFileSync(path.join(path.dirname(cacheDir), 'heal-model.json'), 'utf-8'));
    expect(healJson.version).toBe('1.0.0');
    // "Restart": a new provider instance, same version. No rename happens.
    const renameSpy = vi.spyOn(fs.promises, 'rename');
    reportSpy.mockClear();
    await expect(failing().initialize()).rejects.toThrow('load failed');
    expect(renameSpy).not.toHaveBeenCalledWith(folder, `${folder}.broken`);
    expect(fs.existsSync(folder)).toBe(true);
    expect(reportSpy).toHaveBeenCalledTimes(1);
  });

  it('a new instar version gets a fresh heal budget', async () => {
    const cacheDir = modelCacheDir(tmp());
    writeModel(cacheDir, 'copy');
    fs.writeFileSync(path.join(path.dirname(cacheDir), 'heal-model.json'), JSON.stringify({ version: '1.0.0' }));
    let calls = 0;
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.1', idleUnloadMs: 0,
      pipelineFactory: async () => { calls++; if (calls === 1) throw new Error('bad'); return mockPipeline(); },
    });
    await p.initialize();
    expect(calls).toBe(2);
    await p.dispose();
  });

  it('two instances on one folder: a load waits while the other instance heals', async () => {
    const cacheDir = modelCacheDir(tmp());
    const folder = writeModel(cacheDir, 'damaged');
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let healerCalls = 0;
    const events: string[] = [];
    const healer = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => {
        healerCalls++;
        if (healerCalls === 1) throw new Error('bad');
        events.push('heal-retry-start');
        await gate;
        writeModel(cacheDir, 'fresh');
        events.push('heal-retry-end');
        return mockPipeline();
      },
    });
    const other = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => {
        // Never sees the folder set aside mid-heal.
        expect(fs.existsSync(folder)).toBe(true);
        events.push('other-load');
        return mockPipeline();
      },
    });
    const a = healer.initialize();
    await vi.waitFor(() => expect(events).toContain('heal-retry-start'));
    const b = other.initialize();
    await new Promise((r) => setTimeout(r, 20));
    expect(events).not.toContain('other-load');
    release();
    await Promise.all([a, b]);
    expect(events).toEqual(['heal-retry-start', 'heal-retry-end', 'other-load']);
    await healer.dispose();
    await other.dispose();
  });

  it('no cached copy (first download failed) → no rename, one degradation event', async () => {
    const cacheDir = modelCacheDir(tmp());
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => { throw new Error('offline'); },
    });
    await expect(p.initialize()).rejects.toThrow('offline');
    expect(reportSpy).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(path.join(path.dirname(cacheDir), 'heal-model.json'))).toBe(false);
  });

  it('crash mid-heal (partial folder beside .broken) → restores .broken and loads it, no download, budget unspent', async () => {
    const stateDir = tmp();
    const cacheDir = modelCacheDir(stateDir);
    const folder = writeModel(cacheDir, 'partial');
    fs.mkdirSync(`${folder}.broken`);
    fs.writeFileSync(path.join(`${folder}.broken`, 'model.onnx'), 'good-original');
    let calls = 0;
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.0', idleUnloadMs: 0,
      pipelineFactory: async () => {
        calls++;
        // Only the good original loads.
        if (fs.readFileSync(path.join(folder, 'model.onnx'), 'utf-8') !== 'good-original') throw new Error('partial');
        return mockPipeline();
      },
    });
    await p.initialize();
    expect(calls).toBe(2);
    expect(fs.existsSync(`${folder}.broken`)).toBe(false);
    expect(fs.readFileSync(path.join(folder, 'model.onnx'), 'utf-8')).toBe('good-original');
    expect(fs.existsSync(path.join(path.dirname(cacheDir), 'heal-model.json'))).toBe(false);
    await p.dispose();
  });

  it('leftover .broken after a heal whose cleanup failed → a later heal still runs (never stuck on the rename)', async () => {
    const stateDir = tmp();
    const cacheDir = modelCacheDir(stateDir);
    const folder = writeModel(cacheDir, 'healed-then-damaged');
    fs.mkdirSync(`${folder}.broken`);
    fs.writeFileSync(path.join(`${folder}.broken`, 'model.onnx'), 'stale-damaged');
    let calls = 0;
    const p = new EmbeddingProvider({
      cacheDir, instarVersion: '1.0.1', idleUnloadMs: 0,
      pipelineFactory: async () => {
        calls++;
        // 1: the damaged folder fails; 2: the restored stale .broken fails; 3: the heal's fresh download loads.
        if (calls < 3) throw new Error('bad');
        writeModel(cacheDir, 'fresh');
        return mockPipeline();
      },
    });
    await p.initialize();
    expect(calls).toBe(3);
    expect(fs.existsSync(`${folder}.broken`)).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(path.dirname(cacheDir), 'heal-model.json'), 'utf-8')).version).toBe('1.0.1');
    await p.dispose();
  });
});
