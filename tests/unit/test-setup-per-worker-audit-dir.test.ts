/**
 * Guard: the destructive-ops audit log in tests goes to a per-worker temp
 * folder, not the shared <cwd>/.instar/audit/destructive-ops.jsonl.
 *
 * tests/vitest-setup.ts sets INSTAR_AUDIT_LOG_DIR after its INSTAR_* strip.
 * The log stays on; only where it is written changes.
 */

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appendAuditEntry } from '../../src/core/SafeGitExecutor.js';

function isUnder(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const ENV = 'INSTAR_AUDIT_LOG_DIR';

describe('per-worker audit log folder for the whole test suite', () => {
  it('the setup sets an audit folder in the temp dir, outside the repo', () => {
    const dir = process.env[ENV];
    expect(dir).toBeTruthy();
    expect(path.isAbsolute(dir!)).toBe(true);
    expect(isUnder(dir!, os.tmpdir())).toBe(true);
    expect(isUnder(dir!, process.cwd())).toBe(false);
    expect(fs.statSync(dir!).isDirectory()).toBe(true);
  });

  it('the log stays on: an audit entry lands in the per-worker file', () => {
    expect(process.env.INSTAR_AUDIT_LOG_DISABLED).toBeUndefined();
    const file = path.join(process.env[ENV]!, 'destructive-ops.jsonl');
    const marker = `per-worker-audit-guard-${process.pid}-${Date.now()}`;
    appendAuditEntry({
      timestamp: new Date().toISOString(),
      executor: 'fs',
      operation: marker,
      target: path.join(process.env[ENV]!, 'none'),
      outcome: 'allowed',
    });
    expect(fs.readFileSync(file, 'utf8')).toContain(marker);
  });
});
