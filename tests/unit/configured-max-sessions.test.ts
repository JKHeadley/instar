/**
 * The resume-queue drainer and liveness reconciler share one session-cap check.
 * It read only the legacy top-level maxSessions, so an agent configured with
 * sessions.maxSessions (24 on the Studio) was held at the fallback 10 and the
 * drainer never revived anything while more than 10 sessions ran.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { configuredMaxSessions } from '../../src/core/configuredMaxSessions.js';

describe('configuredMaxSessions', () => {
  it('reads the live sessions.maxSessions key', () => {
    expect(configuredMaxSessions({ sessions: { maxSessions: 24 } }, 10)).toBe(24);
  });
  it('the nested key wins over a legacy top-level key', () => {
    expect(configuredMaxSessions({ sessions: { maxSessions: 24 }, maxSessions: 6 }, 10)).toBe(24);
  });
  it('falls back to the legacy top-level key when the nested key is absent', () => {
    expect(configuredMaxSessions({ maxSessions: 6 }, 10)).toBe(6);
  });
  it('falls back to the given default when neither key is set', () => {
    expect(configuredMaxSessions({}, 10)).toBe(10);
    expect(configuredMaxSessions({ sessions: {} }, 10)).toBe(10);
  });
  it('keeps a configured 0 (nullish, not falsy)', () => {
    expect(configuredMaxSessions({ sessions: { maxSessions: 0 } }, 10)).toBe(0);
  });
});

describe('server-boot wiring: the drainer/reconciler session cap reads sessions.maxSessions', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
  it('sharedSessionCountOk uses configuredMaxSessions, not the legacy key alone', () => {
    const start = src.indexOf('const sharedSessionCountOk = (): boolean =>');
    expect(start).toBeGreaterThan(-1);
    const body = src.slice(start, src.indexOf(', 10);', start) + ', 10);'.length);
    expect(body).toContain('configuredMaxSessions(');
    expect(body).not.toContain('(config as { maxSessions?: number }).maxSessions ?? 10');
    expect(src).toContain("import { configuredMaxSessions } from '../core/configuredMaxSessions.js';");
  });
});
