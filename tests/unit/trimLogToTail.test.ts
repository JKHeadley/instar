import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { trimLogToTail } from '../../src/core/trimLogToTail.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MB = 1024 * 1024;

describe('trimLogToTail', () => {
  let dir: string;
  let logPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-trim-log-'));
    logPath = path.join(dir, 'server.log');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/trimLogToTail.test.ts:20' });
  });

  it('cuts a 6 MB log to its last 1 MB, starting on a line boundary', () => {
    // 100-byte lines, each with a 3-byte character, so the 1 MB offset lands mid-line.
    const line = (i: number) => `${String(i).padStart(8, '0')} é€ ${'x'.repeat(84)}\n`;
    const lines: string[] = [];
    for (let i = 0; i < 63_000; i++) lines.push(line(i));
    const full = Buffer.from(lines.join(''), 'utf-8');
    expect(full.length).toBeGreaterThan(6 * MB);
    fs.writeFileSync(logPath, full);

    trimLogToTail(logPath, 5 * MB, MB);

    const kept = fs.readFileSync(logPath);
    expect(kept.length).toBeLessThanOrEqual(MB);
    expect(kept.length).toBeGreaterThan(MB - 200);
    expect(full.subarray(full.length - kept.length).equals(kept)).toBe(true);
    expect(/^\d{8} é€ x/.test(kept.subarray(0, 40).toString('utf-8'))).toBe(true);
  });

  it('leaves a log at or under the limit untouched', () => {
    const small = 'one\ntwo\n';
    fs.writeFileSync(logPath, small);
    trimLogToTail(logPath, 5 * MB, MB);
    expect(fs.readFileSync(logPath, 'utf-8')).toBe(small);
  });

  it('throws when the log does not exist, as the old inline code did', () => {
    expect(() => trimLogToTail(logPath, 5 * MB, MB)).toThrow();
  });
});
