import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { keptCodeEnv } from '../../../src/localVerify/keptCode.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

/** Only a Node that knows the portable setting finds the code again in another folder (measured: 24.14.1 always, 22.23.5 never). An older one compiles again. */
const [major, minor] = process.versions.node.split('.').map(Number);
const portable = major > 24 || (major === 24 && minor >= 14);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kept-code-'));
const store = path.join(root, 'store');
afterEach(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'keptCode.test cleanup' }); });

/** One run in a folder of its own: loads a package whose file returns `word`. */
function run(name: string, word: string, on = true): { said: string; kept: boolean } {
  const dir = path.join(root, 'runs', name);
  fs.mkdirSync(path.join(dir, 'node_modules', 'pack'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'node_modules', 'pack', 'index.cjs'), `module.exports = () => ${JSON.stringify(word)};\n`);
  fs.writeFileSync(path.join(dir, 'main.cjs'), "console.log(require('pack/index.cjs')());\n");
  const { NODE_COMPILE_CACHE: _a, NODE_COMPILE_CACHE_PORTABLE: _b, NODE_DISABLE_COMPILE_CACHE: _c, ...env } = process.env;
  const r = spawnSync(process.execPath, [path.join(dir, 'main.cjs')], { encoding: 'utf8', timeout: 20_000, env: { ...env, NODE_DEBUG_NATIVE: 'COMPILE_CACHE', ...keptCodeEnv(on, dir, store) } });
  return { said: r.stdout.trim(), kept: /index\.cjs was accepted/.test(r.stderr) };
}

it('uses the kept code in the next run folder, runs a changed file as its new self, and starts anew past its size', () => {
  expect(run('off', 'one', false)).toEqual({ said: 'one', kept: false });
  expect(fs.existsSync(store)).toBe(false);
  expect(run('first', 'one')).toEqual({ said: 'one', kept: false });
  expect(run('second', 'one')).toEqual({ said: 'one', kept: portable });
  expect(run('changed', 'two')).toEqual({ said: 'two', kept: false });
  keptCodeEnv(true, path.join(root, 'runs', 'second'), store, 1);
  expect(fs.readdirSync(store)).toEqual([]);
});
