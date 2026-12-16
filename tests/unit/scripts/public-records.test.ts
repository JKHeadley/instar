// safe-git-allow: disposable index under the test directory only.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

let cwd: string;
const env = { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull };
const git = (...args: string[]) => execFileSync('git', args, { cwd, env });
const check = () => spawnSync(process.execPath, [path.resolve('scripts/check-private-view-links.mjs')], { cwd, env, encoding: 'utf8' });
const signature = 'ab'.repeat(32);
const url = 'https://example.invalid/view/test?sig=' + signature;
const write = (text: string) => fs.writeFileSync(path.join(cwd, 'notes.md'), text);

beforeEach(() => { cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'private-links-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(cwd, { recursive: true, force: true, operation: 'public-records:cleanup' }); });

it('checks the staged version even before the first commit and never prints the signature', () => {
  expect(check().status).toBe(2);
  git('init', '-q');
  for (const link of [url, url.replace('?', '?v=1&amp;'), url.replaceAll('/', '\\/')]) {
    write(link);
    git('add', 'notes.md');
    write('safe');
    const result = check();
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain(signature);
  }
});

it('permits unchanged history, unsigned links and removal but refuses a copied link', () => {
  git('init', '-q');
  write(url + '\n');
  git('add', 'notes.md');
  git('-c', 'user.email=test@example.invalid', '-c', 'user.name=Fixture', 'commit', '-qm', 'fixture');
  write(url + '\n/view/test\n');
  git('add', 'notes.md');
  write(url + '\n' + url);
  expect(check().status).toBe(0);
  git('add', 'notes.md');
  expect(check().status).toBe(1);
  write('removed');
  git('add', 'notes.md');
  expect(check().status).toBe(0);
  expect(fs.readFileSync('.husky/pre-commit', 'utf8')).toContain('node scripts/check-private-view-links.mjs');
});
