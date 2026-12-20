import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CLONE_FROM_BYTES, cloneFileSync } from '../helpers/cloneFile.js';

// The suites that use the helper replace this module; the helper must not be caught by that.
vi.mock('node:child_process', () => ({ execFileSync: () => { throw new Error('the mocked module was used'); } }));

describe('cloneFileSync', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clone-file-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'clone-file.test cleanup' }); });

  for (const [name, size, how] of [
    ['a large file', CLONE_FROM_BYTES, os.type() === 'Darwin' ? 'clone' : 'copy'],
    ['a small file', 1024, 'copy'],
  ] as const) {
    it(`${name}: the copy has the same bytes and is a separate file`, () => {
      const source = path.join(dir, 'source');
      const target = path.join(dir, 'target');
      fs.writeFileSync(source, Buffer.alloc(size, 7), { mode: 0o755 });

      expect(cloneFileSync(source, target)).toBe(how);
      expect(fs.readFileSync(target).equals(fs.readFileSync(source))).toBe(true);
      expect(fs.statSync(target).ino).not.toBe(fs.statSync(source).ino);

      fs.chmodSync(target, 0o600);
      fs.writeFileSync(target, 'changed');
      expect(fs.statSync(source).mode & 0o777).toBe(0o755);
      expect(fs.statSync(source).size).toBe(size);
    });

    it(`${name}: an existing target is refused and left as it was`, () => {
      const source = path.join(dir, 'source');
      const target = path.join(dir, 'target');
      fs.writeFileSync(source, Buffer.alloc(size, 7));
      fs.writeFileSync(target, 'kept');

      expect(() => cloneFileSync(source, target)).toThrow(/EEXIST/);
      expect(fs.readFileSync(target, 'utf8')).toBe('kept');
    });
  }
});
