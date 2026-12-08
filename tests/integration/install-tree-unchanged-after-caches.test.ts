/**
 * A model load and a tunnel start leave the install folder exactly as staged
 * (docs/specs/caches-outside-install-folder.md §5, Tests).
 *
 * Before the fix both downloads landed inside the install folder (`node_modules/@huggingface/
 * transformers/.cache/` and `node_modules/cloudflared/bin/cloudflared`), so every update threw
 * them away and the installer's tree check had to special-case them. Here the cloudflared
 * package's default binary path points INTO a temp install folder: if any provider code fell
 * back to the package default, the digest below would change.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const h = vi.hoisted(() => ({
  installDir: '',
  tunnels: [] as any[],
  currentBin: '',
}));

vi.mock('cloudflared', async () => {
  const { EventEmitter } = await import('node:events');
  const nodeFs = await import('node:fs');
  const nodePath = await import('node:path');
  class Tunnel extends EventEmitter {
    process = { pid: 999997 };
    constructor(public args: string[]) { super(); h.tunnels.push(this); }
    stop() {}
    static quick(url: string) { return new Tunnel(['tunnel', '--url', url]); }
    static withToken(token: string) { return new Tunnel(['tunnel', 'run', '--token', token]); }
  }
  return {
    get DEFAULT_CLOUDFLARED_BIN() { return nodePath.join(h.installDir, 'node_modules', 'cloudflared', 'bin', 'cloudflared'); },
    get bin() { return nodePath.join(h.installDir, 'node_modules', 'cloudflared', 'bin', 'cloudflared'); },
    use: (p: string) => { h.currentBin = p; },
    // Fake network installer: writes a working binary wherever it is told to.
    install: async (to: string, version?: string) => {
      nodeFs.mkdirSync(nodePath.dirname(to), { recursive: true });
      nodeFs.writeFileSync(to, `#!/bin/sh\necho "cloudflared version ${version ?? '2026.12.0'} (built test)"\n`, { mode: 0o755 });
      return to;
    },
    Tunnel,
  };
});

import { EmbeddingProvider } from '../../src/memory/EmbeddingProvider.js';
import { CloudflareQuickProvider } from '../../src/tunnel/CloudflareQuickProvider.js';
import { modelCacheDir, externalCacheRoot } from '../../src/core/externalCaches.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
const tmp = (prefix: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); dirs.push(d); return d; };
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/install-tree-unchanged-after-caches.test.ts' });
});

/** Digest of every path, file mode and file byte under `dir` (directory entries included). */
function treeDigest(dir: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (d: string) => {
    for (const name of fs.readdirSync(d).sort()) {
      const full = path.join(d, name);
      const st = fs.lstatSync(full);
      hash.update(`${path.relative(dir, full)}:${st.mode}`);
      if (st.isDirectory()) walk(full); else hash.update(fs.readFileSync(full));
    }
  };
  walk(dir);
  return hash.digest('hex');
}

function stageInstallFolder(): string {
  const dir = tmp('install-');
  fs.mkdirSync(path.join(dir, 'node_modules', 'cloudflared', 'bin'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'node_modules', '@huggingface', 'transformers'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"instar"}\n');
  fs.writeFileSync(path.join(dir, 'node_modules', 'cloudflared', 'package.json'), '{"name":"cloudflared"}\n');
  fs.writeFileSync(path.join(dir, 'node_modules', '@huggingface', 'transformers', 'package.json'), '{"name":"@huggingface/transformers"}\n');
  return dir;
}

describe('install folder is unchanged after a model load and a tunnel start', () => {
  it('both downloads land under <stateDir>/state/caches; the install digest is unchanged', async () => {
    h.installDir = stageInstallFolder();
    const stateDir = tmp('state-');
    const before = treeDigest(h.installDir);

    // Model load: the factory writes where the library would (the cache_dir it is handed).
    let seenEnvCacheDir: string | null = null;
    const { env } = await import('@huggingface/transformers');
    const savedEnv = env.cacheDir;
    try {
      const provider = new EmbeddingProvider({
        cacheDir: modelCacheDir(stateDir), instarVersion: '1.0.0', idleUnloadMs: 0,
        pipelineFactory: async (modelName, options) => {
          seenEnvCacheDir = env.cacheDir;
          const folder = path.join(String(options!.cache_dir), modelName);
          fs.mkdirSync(path.join(folder, 'onnx'), { recursive: true });
          fs.writeFileSync(path.join(folder, 'config.json'), '{}');
          fs.writeFileSync(path.join(folder, 'onnx', 'model.onnx'), 'onnx');
          const pipe: any = async () => ({ data: new Float32Array(384) });
          pipe.dispose = async () => {};
          return pipe;
        },
      });
      await provider.embed('hello');
      await provider.dispose();
    } finally {
      env.cacheDir = savedEnv;
    }
    expect(seenEnvCacheDir).toBe(modelCacheDir(stateDir));
    expect(fs.existsSync(path.join(modelCacheDir(stateDir), 'Xenova', 'all-MiniLM-L6-v2', 'onnx', 'model.onnx'))).toBe(true);

    // Tunnel start: real provider code, fake network installer.
    const quick = new CloudflareQuickProvider({
      port: 4099, stateDir, startTimeoutMs: 10_000,
      cloudflaredCacheDeps: { instarVersion: async () => '1.0.0', env: {} },
    });
    const started = quick.start(4099);
    await vi.waitFor(() => expect(h.tunnels.length).toBe(1), { timeout: 10_000 });
    h.tunnels[0].emit('url', 'https://brave-lion.trycloudflare.com');
    await started;
    expect(h.currentBin.startsWith(externalCacheRoot(stateDir))).toBe(true);
    expect(fs.existsSync(h.currentBin)).toBe(true);

    expect(treeDigest(h.installDir)).toBe(before);
  });
});
