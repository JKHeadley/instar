import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { stageRecoveryDist } from '../helpers/stageRecoveryDist.js';

let base: string;
let source: string;
function write(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-recovery-dist-'));
  source = path.join(base, 'source');
  write(path.join(source, 'dist/recovery/main.js'), "import '../core/a.js';");
  write(path.join(source, 'dist/recovery/main.js.map'), '{}');
  write(path.join(source, 'dist/core/a.js'), "export * from './nested/b.js';");
  write(path.join(source, 'dist/core/nested/b.js'), "import('../a.js');");
  write(path.join(source, 'dist/core/start.js'), 'start');
  write(path.join(source, 'dist/core/update.js'), 'update');
  write(path.join(source, 'dist/core/unrelated.js'), 'unused');
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'stage-recovery-dist.test:cleanup' });
});

function stage(): string {
  const root = fs.mkdtempSync(path.join(base, 'case-'));
  write(path.join(root, 'scripts/recovery-entrypoint.mjs'), "import '../dist/core/start.js';");
  write(path.join(root, 'scripts/recovery-update-entrypoint.mjs'), "import('../dist/core/update.js');");
  stageRecoveryDist(root, source);
  return root;
}

it('keeps the recovery bundle and follows both scripts, re-exports and a cycle exactly once', () => {
  const root = stage();
  for (const file of ['recovery/main.js', 'recovery/main.js.map', 'core/a.js', 'core/nested/b.js', 'core/start.js', 'core/update.js']) {
    expect(fs.readFileSync(path.join(root, 'dist', file))).toEqual(fs.readFileSync(path.join(source, 'dist', file)));
  }
  expect(fs.existsSync(path.join(root, 'dist/core/unrelated.js'))).toBe(false);
});

it('isolates writes between cases and stages current source bytes', () => {
  const file = 'dist/core/start.js';
  const first = stage();
  const second = stage();
  write(path.join(first, file), 'changed');
  expect(fs.readFileSync(path.join(source, file), 'utf8')).toBe('start');
  write(path.join(source, file), 'new input');
  expect(fs.readFileSync(path.join(second, file), 'utf8')).toBe('start');
  expect(fs.readFileSync(path.join(stage(), file), 'utf8')).toBe('new input');
});

it('fails on a missing transitive module', () => {
  write(path.join(source, 'dist/core/nested/b.js'), "import('./missing.js');");
  expect(stage).toThrow(/missing\.js/);
});
