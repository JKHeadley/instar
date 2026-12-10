/**
 * sameLockfile decides whether a new worktree may reuse the shared install.
 * Reusing an install built from a different lockfile gave branches the wrong
 * packages (Version Compatibility rows 30 Nov, 1 Dec, 6 Dec).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sameLockfile } from '../../src/core/InstarWorktreeManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('sameLockfile', () => {
  let a: string;
  let b: string;
  beforeEach(() => {
    a = fs.mkdtempSync(path.join(os.tmpdir(), 'lock-a-'));
    b = fs.mkdtempSync(path.join(os.tmpdir(), 'lock-b-'));
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(a, { recursive: true, force: true, operation: 'tests/unit/sameLockfile.test.ts:cleanup-a' });
    SafeFsExecutor.safeRmSync(b, { recursive: true, force: true, operation: 'tests/unit/sameLockfile.test.ts:cleanup-b' });
  });

  it('THE DEFECT: different lockfiles do not match', () => {
    fs.writeFileSync(path.join(a, 'package-lock.json'), '{"v":1}');
    fs.writeFileSync(path.join(b, 'package-lock.json'), '{"v":2}');
    expect(sameLockfile(a, b)).toBe(false);
  });

  it('CONTROL: identical lockfiles match', () => {
    fs.writeFileSync(path.join(a, 'package-lock.json'), '{"v":1}');
    fs.writeFileSync(path.join(b, 'package-lock.json'), '{"v":1}');
    expect(sameLockfile(a, b)).toBe(true);
  });

  it('one side missing does not match', () => {
    fs.writeFileSync(path.join(a, 'package-lock.json'), '{"v":1}');
    expect(sameLockfile(a, b)).toBe(false);
    expect(sameLockfile(b, a)).toBe(false);
  });

  it('neither side has a lockfile: matches (no evidence of a difference)', () => {
    expect(sameLockfile(a, b)).toBe(true);
  });
});
