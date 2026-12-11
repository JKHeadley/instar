import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { npmPackJson, extractPackJson, packFailure } from '../helpers/npmPackJson.js';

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
    // The failure keeps npm's exit status and its own error code from the output tails.
    expect(() => npmPackJson(dir, ['--dry-run'])).toThrow(/failed \(exit 1,[\s\S]*EJSONPARSE/);
  }, 60_000);
});

describe('packFailure', () => {
  it('names exit, signal and npm\'s error line first, then bounded tails of stderr and stdout', () => {
    const stderr = 'x'.repeat(9000) + '\nnpm error code E404\nnpm error 404 Not Found\n';
    const stdout = '{"error":{"code":"E404"}}\n' + 'y'.repeat(9000) + 'STDOUT-END';
    const text = packFailure(['pack', '--json'], { status: 1, signal: null, stderr, stdout, message: 'Command failed' });
    expect(text.startsWith('npm pack --json failed (exit 1, signal none, code none): npm error code E404')).toBe(true);
    expect(text).toContain('npm error 404 Not Found');
    expect(text).toContain('STDOUT-END');
    expect(text).toContain('earlier chars cut');
    expect(text.length).toBeLessThan(2 * 4000 + 600);
  });

  it('keeps a kill by signal and a spawn error code when npm printed nothing', () => {
    const text = packFailure(['pack'], { status: null, signal: 'SIGKILL', code: 'ENOBUFS', stdout: '', stderr: '', message: 'spawnSync npm ENOBUFS\nmore' });
    expect(text).toContain('exit none, signal SIGKILL, code ENOBUFS');
    expect(text).toContain('spawnSync npm ENOBUFS');
  });

  it('masks credential-looking values in the kept output', () => {
    const text = packFailure(['pack'], { status: 1, stderr: 'npm error //registry/:_authToken=npm_SECRETVALUE123\n', stdout: 'password: hunter2' });
    expect(text).not.toContain('npm_SECRETVALUE123');
    expect(text).not.toContain('hunter2');
    expect(text).toContain('[redacted]');
  });

  it('masks the whole Authorization value, scheme and payload, and any bare Bearer or Basic token', () => {
    const stderr = 'npm error Authorization: Bearer SENTINEL_BEARER_abc123\nnpm error authorization="Basic SENTINEL_BASIC_dXNlcg=="\n';
    const stdout = 'retrying with Bearer SENTINEL_BARE_xyz789 after 401';
    const text = packFailure(['pack'], { status: 1, stderr, stdout });
    for (const secret of ['SENTINEL_BEARER_abc123', 'SENTINEL_BASIC_dXNlcg==', 'SENTINEL_BASIC_dXNlcg', 'SENTINEL_BARE_xyz789']) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('Authorization: [redacted]');
  });

  it('masks user and password in a URL', () => {
    const url = ['https:', '', 'SENTINEL_USER:SENTINEL_PASS@registry.test', 'pkg.tgz'].join('/');
    const text = packFailure(['pack'], { status: 1, stderr: `npm error 401 GET ${url}\n`, stdout: '' });
    expect(text).not.toContain('SENTINEL_USER');
    expect(text).not.toContain('SENTINEL_PASS');
    expect(text).toContain('[redacted]@registry.test');
  });
});
