import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CLONE_FROM_BYTES, copyDatabaseFile, copyFileCloningLarge } from '../../src/core/cloneLargeFile.js';

const cp = vi.hoisted(() => ({ calls: [] as string[][], fail: false, onFail: () => {} }));
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    execFileSync: (file: string, args: string[], options: object) => {
      if (file !== '/bin/cp') return actual.execFileSync(file, args, options);
      cp.calls.push(args);
      // A cp that dies half way leaves a partial file behind.
      if (cp.fail) { fs.writeFileSync(args.at(-1)!, 'partial'); cp.onFail(); throw Object.assign(new Error('spawn /bin/cp ENOENT'), { code: 'ENOENT' }); }
      // Only a Mac's cp knows -c.
      return actual.execFileSync(file, os.type() === 'Darwin' ? args : args.filter((arg) => arg !== '-c'), options);
    },
  };
});

describe('copyFileCloningLarge', () => {
  const realPlatform = process.platform;
  const onPlatform = (value: string): void => { Object.defineProperty(process, 'platform', { value }); };
  let dir: string;
  let source: string;
  let target: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clone-large-'));
    source = path.join(dir, 'source.db');
    target = path.join(dir, 'target.db');
    cp.calls = [];
    cp.fail = false;
    cp.onFail = () => {};
  });
  afterEach(() => {
    onPlatform(realPlatform);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/cloneLargeFile.test.ts:cleanup' });
  });

  const expectSeparateCopy = (size: number): void => {
    expect(fs.readFileSync(target).equals(Buffer.alloc(size, 7))).toBe(true);
    expect(fs.statSync(target).mode & 0o777).toBe(0o600);
    fs.writeFileSync(source, 'the live file moved on');
    expect(fs.statSync(target).size).toBe(size);
  };

  it('clones a large file on a Mac', () => {
    onPlatform('darwin');
    fs.writeFileSync(source, Buffer.alloc(CLONE_FROM_BYTES, 7), { mode: 0o600 });
    copyFileCloningLarge(source, target);
    expect(cp.calls).toEqual([['-c', source, expect.stringContaining(path.join(dir, '.clone-'))]]);
    expect(fs.readdirSync(dir).sort()).toEqual(['source.db', 'target.db']);
    expectSeparateCopy(CLONE_FROM_BYTES);
  });

  it('starts no process for a small file, or on another system', () => {
    onPlatform('darwin');
    fs.writeFileSync(source, Buffer.alloc(1024, 7), { mode: 0o600 });
    copyFileCloningLarge(source, target);
    expectSeparateCopy(1024);

    onPlatform('linux');
    fs.writeFileSync(source, Buffer.alloc(CLONE_FROM_BYTES, 7));
    copyFileCloningLarge(source, path.join(dir, 'other.db'));
    expect(fs.statSync(path.join(dir, 'other.db')).size).toBe(CLONE_FROM_BYTES);
    expect(cp.calls).toEqual([]);
  });

  it('writes the whole file itself when the clone fails part-way', () => {
    onPlatform('darwin');
    cp.fail = true;
    fs.writeFileSync(source, Buffer.alloc(CLONE_FROM_BYTES, 7), { mode: 0o600 });
    copyFileCloningLarge(source, target);
    expect(cp.calls).toHaveLength(1);
    expect(fs.readFileSync(target).equals(Buffer.alloc(CLONE_FROM_BYTES, 7))).toBe(true);
    expect(fs.readdirSync(dir).sort()).toEqual(['source.db', 'target.db']);
  });

  it.each([[undefined], ['an earlier whole copy']])('leaves no part of a file when the source goes away during the clone (target before: %s)', (earlier) => {
    onPlatform('darwin');
    cp.fail = true;
    cp.onFail = () => fs.renameSync(source, path.join(dir, 'gone.db'));
    fs.writeFileSync(source, Buffer.alloc(CLONE_FROM_BYTES, 7));
    if (earlier) fs.writeFileSync(target, earlier);
    expect(() => copyFileCloningLarge(source, target)).toThrow(/ENOENT/);
    expect(cp.calls).toHaveLength(1);
    expect(fs.readdirSync(dir).sort()).toEqual(earlier ? ['gone.db', 'target.db'] : ['gone.db']);
    if (earlier) expect(fs.readFileSync(target, 'utf8')).toBe(earlier);
  });

  it('reports a missing source as ENOENT, which the backup counts as a file that went away', () => {
    onPlatform('darwin');
    expect(() => copyFileCloningLarge(source, target)).toThrow(/ENOENT/);
    expect(cp.calls).toEqual([]);
  });

  it.each(['darwin', 'linux'])('copies a database file by a separate program whatever its size, and never makes the copy itself instead (%s)', (platform) => {
    onPlatform(platform);
    fs.writeFileSync(source, Buffer.alloc(1024, 7), { mode: 0o600 });
    copyDatabaseFile(source, target);
    expect(cp.calls).toHaveLength(1);
    expect(fs.readdirSync(dir).sort()).toEqual(['source.db', 'target.db']);

    cp.fail = true;
    expect(() => copyDatabaseFile(source, path.join(dir, 'second.db'))).toThrow(/^the database file source\.db could not be copied$/);
    cp.onFail = () => fs.renameSync(source, path.join(dir, 'gone.db'));
    expect(() => copyDatabaseFile(source, path.join(dir, 'second.db'))).toThrow(/ENOENT/);
    expect(fs.readdirSync(dir).sort()).toEqual(['gone.db', 'target.db']);
  });
});
