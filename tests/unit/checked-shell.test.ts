/**
 * scripts/lib/checked.sh: shell checks whose failure always stops the script.
 *
 * Caller-level fixtures (the lesson from 14 Dec 2026: the helper was tested, the callers' decisions were not).
 * Each case runs a small CALLER script that sources the helper and makes a decision, then prints AFTER. For every
 * condition other than a definite answer the caller must STOP: non-zero exit, "STOP: " on stderr, and AFTER never
 * printed. Conditions: a missing path (ENOENT), a dangling link, a path under an unreadable folder (EACCES), a
 * path under a regular file (ENOTDIR), and a failed hash.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const LIB = path.resolve(__dirname, '../../scripts/lib/checked.sh');
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0; // root ignores EACCES
let W = '';
let P: Record<'missing' | 'dangling' | 'locked' | 'notdir' | 'file' | 'same' | 'other' | 'dir', string>;

beforeAll(() => {
  W = fs.mkdtempSync(path.join(os.tmpdir(), 'checked-shell-'));
  fs.writeFileSync(path.join(W, 'file'), 'a\n');
  fs.writeFileSync(path.join(W, 'same'), 'a\n');
  fs.writeFileSync(path.join(W, 'other'), 'b\n');
  fs.mkdirSync(path.join(W, 'dir'));
  fs.mkdirSync(path.join(W, 'locked'));
  fs.writeFileSync(path.join(W, 'locked', 'child'), 'x\n');
  fs.chmodSync(path.join(W, 'locked'), 0o000);
  fs.symlinkSync('nowhere', path.join(W, 'dangling'));
  P = {
    missing: path.join(W, 'missing'),
    dangling: path.join(W, 'dangling'),
    locked: path.join(W, 'locked', 'child'),
    notdir: path.join(W, 'file', 'child'),
    file: path.join(W, 'file'),
    same: path.join(W, 'same'),
    other: path.join(W, 'other'),
    dir: path.join(W, 'dir'),
  };
});

afterAll(() => {
  fs.chmodSync(path.join(W, 'locked'), 0o700);
  SafeFsExecutor.safeRmSync(W, { recursive: true, force: true, operation: 'tests/unit/checked-shell.test.ts:afterAll' });
});

function caller(body: string, vars: Record<string, string> = {}) {
  const env = { ...process.env, ...vars };
  const r = spawnSync('/bin/bash', ['-c', `. "$LIB"\n${body}\necho AFTER`], { encoding: 'utf-8', env: { ...env, LIB }, timeout: 20_000 });
  return { code: r.status, signal: r.signal, out: r.stdout ?? '', err: r.stderr ?? '' };
}

function expectStop(r: ReturnType<typeof caller>, code = 1) {
  expect(r.out).not.toContain('AFTER');
  expect(r.signal).toBeNull();
  expect(r.code).toBe(code);
  expect(r.err).toMatch(/^STOP: /m);
}

const DECIDE = 'if chk_exists "$X"; then echo present; else echo absent; fi';

describe('chk_exists: the decision as a caller makes it', () => {
  it('a missing path is absent, and the script goes on', () => {
    const r = caller(DECIDE, { X: P.missing });
    expect(r.out).toBe('absent\nAFTER\n');
    expect(r.code).toBe(0);
  });
  it('a dangling link is present (it is there; only its target is not)', () => {
    expect(caller(DECIDE, { X: P.dangling }).out).toBe('present\nAFTER\n');
  });
  it('a regular file and a folder are present', () => {
    expect(caller(DECIDE, { X: P.file }).out).toBe('present\nAFTER\n');
    expect(caller(DECIDE, { X: P.dir }).out).toBe('present\nAFTER\n');
  });
  it.skipIf(isRoot)('a path under an unreadable folder stops the caller (never read as absent)', () => {
    expectStop(caller(DECIDE, { X: P.locked }));
  });
  it('a path under a regular file (not a folder) stops the caller', () => {
    expectStop(caller(DECIDE, { X: P.notdir }));
  });
  it('an empty path stops the caller', () => {
    expectStop(caller(DECIDE, { X: '' }));
  });
  it('a shell function named python3 is never used: an existing file is not read as absent', () => {
    expectStop(caller('python3() { return 1; }; chk_absent "$X"', { X: P.file }));
    expectStop(caller('python3() { echo ENOENT; }; chk_absent "$X"', { X: P.file }));
  });
  it.skipIf(isRoot)('the contract is direct calls: inside $(...) a stop ends only the sub-shell (kit-lint flags this use)', () => {
    const r = caller('x=$(chk_exists "$X"; echo sub); echo "got:$x"', { X: P.locked });
    expect(r.err).toMatch(/^STOP: /m);
    expect(r.out).toContain('got:\n'); // the sub-shell stopped before "sub"; the caller was not stopped
  });
});

describe('chk_absent / chk_present: assertions', () => {
  it('chk_absent passes only a definite absence', () => {
    expect(caller('chk_absent "$X" packet', { X: P.missing }).out).toBe('AFTER\n');
    expectStop(caller('chk_absent "$X" packet', { X: P.file }));
    expectStop(caller('chk_absent "$X" packet', { X: P.dangling }));
    expectStop(caller('chk_absent "$X" packet', { X: P.notdir }));
  });
  it.skipIf(isRoot)('chk_absent stops on an unreadable path (the in-flight marker case)', () => {
    expectStop(caller('chk_absent "$X" "in-flight marker"', { X: P.locked }));
  });
  it('chk_present stops on a missing path and passes a dangling link', () => {
    expectStop(caller('chk_present "$X" config', { X: P.missing }));
    expect(caller('chk_present "$X" config', { X: P.dangling }).out).toBe('AFTER\n');
  });
});

describe('chk_regular', () => {
  it('passes a regular file; stops a link, a folder and a missing path', () => {
    expect(caller('chk_regular "$X"', { X: P.file }).out).toBe('AFTER\n');
    expectStop(caller('chk_regular "$X"', { X: P.dangling }));
    expectStop(caller('chk_regular "$X"', { X: P.dir }));
    expectStop(caller('chk_regular "$X"', { X: P.missing }));
  });
});

describe('hashes', () => {
  it('chk_hash sets exactly 64 lowercase hex', () => {
    const r = caller('chk_hash "$X" H; echo "$H"', { X: P.file });
    expect(r.out).toMatch(/^[0-9a-f]{64}\nAFTER\n$/);
  });
  it('chk_hash assigns the caller variable whatever its name, and reads it back', () => {
    for (const name of ['out', 'rc', 'py', 'H']) {
      const r = caller(`chk_hash "$X" ${name}; echo "$${name}"`, { X: P.file });
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/^[0-9a-f]{64}\nAFTER\n$/);
    }
  });
  it('chk_hash stops on a read-only, reserved or invalid variable name', () => {
    expectStop(caller('readonly H=old; chk_hash "$X" H', { X: P.file }));
    expectStop(caller('chk_hash "$X" __chk_out', { X: P.file }));
    expectStop(caller('chk_hash "$X" 1bad', { X: P.file }));
  });
  it('chk_hash stops on a missing file, a link and a folder', () => {
    expectStop(caller('chk_hash "$X" H', { X: P.missing }));
    expectStop(caller('chk_hash "$X" H', { X: P.dangling }));
    expectStop(caller('chk_hash "$X" H', { X: P.dir }));
  });
  it('chk_same_hash: same bytes 0, different bytes 1', () => {
    const d = 'if chk_same_hash "$A" "$B"; then echo same; else echo diff; fi';
    expect(caller(d, { A: P.file, B: P.same }).out).toBe('same\nAFTER\n');
    expect(caller(d, { A: P.file, B: P.other }).out).toBe('diff\nAFTER\n');
  });
  it('two failed hashes never compare equal: the caller stops', () => {
    expectStop(caller('if chk_same_hash "$A" "$B"; then echo same; else echo diff; fi', { A: P.missing, B: `${P.missing}2` }));
  });
  it('chk_hash_is: a matching pin passes; a different pin, a short pin and a missing file stop', () => {
    const pin = caller('chk_hash "$X" H; echo "$H"', { X: P.file }).out.split('\n')[0];
    expect(caller(`chk_hash_is "$X" ${pin}`, { X: P.file }).out).toBe('AFTER\n');
    expectStop(caller(`chk_hash_is "$X" ${pin}`, { X: P.other }));
    expectStop(caller('chk_hash_is "$X" 0000', { X: P.file }));
    expectStop(caller(`chk_hash_is "$X" ${pin}`, { X: P.missing }));
  });
});

describe('chk_step', () => {
  it('a command that succeeds goes on; one that fails stops with that same exit status', () => {
    expect(caller('chk_step demo true').out).toBe('AFTER\n');
    const r = caller('chk_step demo sh -c "exit 7"');
    expectStop(r, 7);
    expect(r.err).toContain('demo failed with exit 7');
  });
  it('checks only the final status: a function that ignores its own inner failure is not stopped (documented limit)', () => {
    const r = caller('set -e; f() { false; echo continued; }; chk_step demo f');
    expect(r.out).toBe('continued\nAFTER\n');
  });
});
