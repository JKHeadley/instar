// safe-fs-allow: test file — reads test sources only.

/**
 * Ratchet (CMT-2823, follow-up to the shared unixSocketPath helper of 5 Dec 2026):
 * a test that LISTENS on a Unix socket under a temp or state folder must build the
 * path with unixSocketPath(dir, name). A raw path.join(dir, 'x.sock') goes over the
 * 104-byte macOS limit under a deep TMPDIR (Local Verify's run folders), and listen()
 * then fails with EINVAL, which reddened E2E runs. This scan finds every
 * path.join(..., '<name>.sock') in tests/. Each one must be wrapped, or be listed
 * below with the reason it never reaches listen()/connect() (file fixtures, string
 * assertions, existence checks).
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const TESTS = path.join(ROOT, 'tests');

/** file (repo-relative) → why its raw `.sock` joins never open a socket. */
const NOT_A_LISTENER: Record<string, string> = {
  'tests/unit/SafeFsExecutor.test.ts': 'writes a plain file named listener.sock to test unlink rules',
  'tests/unit/localVerify/helper/sandboxProperty.test.ts': 'checks that a sandbox leaves no socket file behind (existsSync)',
  'tests/unit/localVerify/safeGitCarveOut.test.ts': 'a path string for carve-out rules; never opened',
  'tests/e2e/telegram-origin-causal-retire-alive.test.ts': 'asserts the byte length of the real runtime path',
  'tests/e2e/threadline/threadline-mcp-proxy-mode.test.ts': 'asserts that no socket file exists (existsSync)',
  'tests/unit/unixSocketPath.test.ts': "the helper's own test: expected values and the fits-unchanged case",
  'tests/unit/test-socket-path-ratchet.test.ts': 'this scan',
};

/** A raw join or resolve ending in a .sock name; one level of nested calls inside, e.g. path.join(temporaryState(), 'x.sock'). */
const RAW_SOCK = /path\.(?:join|resolve)\((?:[^()]|\([^()]*\))*\.sock['"`]\s*\)/;

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'fixtures' && entry.name !== 'node_modules') walk(full, out); }
    else if (/\.(ts|mts|js|mjs)$/.test(entry.name)) out.push(full);
  }
}

describe('tests build Unix socket paths with unixSocketPath', () => {
  it('the scan pattern sees the shapes that reddened runs', () => {
    expect(RAW_SOCK.test("path.join(temporaryState(), 'notice.sock')")).toBe(true);
    expect(RAW_SOCK.test("path.join(dir, 'tmux.sock')")).toBe(true);
    expect(RAW_SOCK.test("path.resolve(os.tmpdir(), `x-${id}.sock`)")).toBe(true);
    expect(RAW_SOCK.test("unixSocketPath(temporaryState(), 'notice.sock')")).toBe(false);
  });

  it('no test joins a raw .sock path outside the reviewed list', () => {
    const files: string[] = [];
    walk(TESTS, files);
    const offenders: string[] = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file).split(path.sep).join('/');
      if (NOT_A_LISTENER[rel]) continue;
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (RAW_SOCK.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders, 'use unixSocketPath(dir, name) from src/core/unixSocketPath.ts, or add the file to NOT_A_LISTENER with its reason').toEqual([]);
  });

  it('every listed exception still exists and still has a raw .sock join (no stale entries)', () => {
    for (const rel of Object.keys(NOT_A_LISTENER)) {
      if (rel === 'tests/unit/test-socket-path-ratchet.test.ts') continue;
      const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(RAW_SOCK.test(text), `${rel} no longer needs its exception`).toBe(true);
    }
  });
});
