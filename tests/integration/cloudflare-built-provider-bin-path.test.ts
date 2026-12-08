/**
 * Plain-node check of the BUILT quick provider (docs/specs/caches-outside-install-folder.md, Tests).
 *
 * Instar is ESM and `cloudflared` is CommonJS, so `import { bin } from 'cloudflared'` is a copy
 * taken at import time that the package's `use()` never updates. vitest's module interop can
 * hide that, so this runs the compiled `dist/` provider under plain `node`, with the REAL
 * `cloudflared` package and its real `Tunnel`: a fake `install` writes a script at the target,
 * and the script records the path it was started from. That path must be the state cache path.
 *
 * Source-only lanes that do not build dist skip this suite (as cartographer-eventloop-worker).
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const DIST_PROVIDER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'tunnel', 'CloudflareQuickProvider.js');
const DIST_BUILT = fs.existsSync(DIST_PROVIDER)
  && fs.existsSync(path.join(path.dirname(DIST_PROVIDER), '..', 'core', 'externalCaches.js'));

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/cloudflare-built-provider-bin-path.test.ts' });
});

const RUNNER = `
import fs from 'node:fs';
import path from 'node:path';
const [providerUrl, stateDir, marker] = process.argv.slice(2);
const { CloudflareQuickProvider } = await import(providerUrl);
const fake = [
  '#!/bin/sh',
  'if [ "$1" = "--version" ]; then echo "cloudflared version 2026.12.0 (built test)"; exit 0; fi',
  'echo "$0" > ' + JSON.stringify(marker),
  'echo "2026-12-08T00:00:00Z INF |  https://brave-lion.trycloudflare.com  |" 1>&2',
  'sleep 30',
  '',
].join('\\n');
const p = new CloudflareQuickProvider({
  port: 4099, stateDir, startTimeoutMs: 20000,
  cloudflaredCacheDeps: {
    install: async (to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, fake, { mode: 0o755 }); return to; },
    instarVersion: async () => '0.0.0-test',
    env: {},
  },
});
const handle = await p.start(4099);
console.log(JSON.stringify({ url: handle.url, binPath: p.binPath }));
await handle.stop();
process.exit(0);
`;

describe.skipIf(!DIST_BUILT || process.platform === 'win32')('built CloudflareQuickProvider under plain node', () => {
  it('spawns the state cache path, not the package default', async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-built-'));
    dirs.push(work);
    const stateDir = path.join(work, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    const marker = path.join(work, 'spawned-path.txt');
    const runner = path.join(work, 'runner.mjs');
    fs.writeFileSync(runner, RUNNER);
    const env = { ...process.env };
    delete env.CLOUDFLARED_BIN;

    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(process.execPath, [runner, pathToFileURL(DIST_PROVIDER).href, stateDir, marker], { env, timeout: 60_000 }, (err, out, errOut) => {
        if (err) reject(new Error(`${err.message}\n${errOut}`)); else resolve(out);
      });
    });
    const result = JSON.parse(stdout.trim().split('\n').pop()!);
    const expected = path.join(stateDir, 'state', 'caches', 'cloudflared', 'cloudflared');
    expect(result.binPath).toBe(expected);
    expect(result.url).toBe('https://brave-lion.trycloudflare.com');
    expect(fs.readFileSync(marker, 'utf-8').trim()).toBe(expected);
  }, 90_000);
});
