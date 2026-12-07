import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { npmPackJson, extractPackJson } from '../helpers/npmPackJson.js';

// A tiny package whose prepare script prints to stdout, the way `husky` prints
// "HUSKY=0 skip install" when HUSKY=0 is set (5 Dec 2026 Mini/Laptop failures).
function noisyPackage(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'npm-pack-json-'));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'npm-pack-json-fixture',
    version: '1.0.0',
    files: ['index.js'],
    scripts: {
      prepare: 'node -e "console.log(\'HUSKY=0 skip install\')"',
      postpack: 'node -e "console.log(\'after\')"',
    },
  }));
  fs.writeFileSync(path.join(dir, 'index.js'), 'module.exports = 1;\n');
  return dir;
}

describe('extractPackJson', () => {
  it('reads the document between the opening and closing lines, ignoring lines around it', () => {
    const out = 'HUSKY=0 skip install\n[\n  {\n    "files": [ { "path": "a" } ]\n  }\n]\ntrailing\n';
    expect(extractPackJson(out)).toEqual([{ files: [{ path: 'a' }] }]);
  });
  it('still parses clean output and throws on output with no JSON', () => {
    expect(extractPackJson('[\n  1\n]\n')).toEqual([1]);
    expect(() => extractPackJson('HUSKY=0 skip install\n')).toThrow();
  });
});

describe('npmPackJson', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) {
      SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/npm-pack-json-helper.test.ts cleanup' });
    }
  });

  it('reproduces the defect: a bare npm pack --json stdout carries lifecycle output before the JSON', () => {
    const dir = noisyPackage(); dirs.push(dir);
    const raw = execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: dir, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
    expect(raw).toContain('HUSKY=0 skip install');
    expect(() => JSON.parse(raw)).toThrow();
  }, 60_000);

  it('reads only the JSON file list, even when a lifecycle script prints to stdout', () => {
    const dir = noisyPackage(); dirs.push(dir);
    const parsed = npmPackJson<Array<{ files: Array<{ path: string }> }>>(dir, ['--dry-run']);
    expect(parsed[0].files.map((f) => f.path)).toContain('index.js');
  }, 60_000);

  it('names the npm failure instead of a bare SyntaxError', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'npm-pack-json-bad-')); dirs.push(dir);
    fs.writeFileSync(path.join(dir, 'package.json'), '{ not json');
    expect(() => npmPackJson(dir, ['--dry-run'])).toThrow(/npm pack .*--ignore-scripts --json/);
  }, 60_000);
});
