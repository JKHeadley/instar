import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { npmPackJson } from '../helpers/npmPackJson.js';

const SCRIPT = path.resolve(__dirname, '../../scripts/install-cli-entry.mjs');
let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'install-cli-entry-'));
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.mkdirSync(path.join(root, 'dist/core'), { recursive: true });
  fs.copyFileSync(SCRIPT, path.join(root, 'scripts/install-cli-entry.mjs'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'pack-probe', version: '1.0.0', files: ['dist'] }));
  for (const stem of ['cli', 'cliEntry', 'core/a']) {
    for (const ext of ['.js', '.js.map', '.d.ts', '.d.ts.map']) fs.writeFileSync(path.join(root, 'dist', stem + ext), '{}\n');
  }
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'install-cli-entry.test:cleanup' });
});

function build(release: string | undefined): string[] {
  const env = { ...process.env };
  delete env.INSTAR_RELEASE_BUILD;
  if (release) env.INSTAR_RELEASE_BUILD = release;
  execFileSync(process.execPath, [path.join(root, 'scripts/install-cli-entry.mjs')], { env });
  const [pack] = npmPackJson<Array<{ files: Array<{ path: string }> }>>(root, ['--dry-run']);
  return pack.files.map((f) => f.path).sort();
}

it('a release build packs the code and the types without the source maps', () => {
  const code = ['cli', 'cli-full', 'cliEntry', 'core/a'].map((s) => `dist/${s}.js`);
  const types = ['cli-full', 'cliEntry', 'core/a'].map((s) => `dist/${s}.d.ts`);
  expect(build('1')).toEqual([...code, ...types, 'package.json'].sort());
});

it('a local build writes no ignore file', () => {
  expect(build(undefined)).toContain('dist/core/a.js.map');
  expect(fs.existsSync(path.join(root, 'dist/.npmignore'))).toBe(false);
});
