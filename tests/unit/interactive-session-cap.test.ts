/**
 * spawnInteractiveSession must not launch through a shell string.
 *
 * The session cap and the launch flags are run for real in
 * session-manager-behavioral, session-resume and session-manager-confined-spawn.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('SessionManager — interactive launch', () => {
  it('spawnInteractiveSession checks maxSessions', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/core/SessionManager.ts'),
      'utf-8',
    );

    // Extract the spawnInteractiveSession method
    const methodStart = source.indexOf('async spawnInteractiveSession(');
    const methodEnd = source.indexOf('\n  /**', methodStart + 1);
    const method = source.slice(methodStart, methodEnd > -1 ? methodEnd : undefined);

    // Should check maxSessions
    expect(method).toContain('maxSessions');
    expect(method).toContain('listRunningSessions');
  });

  it('spawnInteractiveSession does NOT use bash -c (shell injection risk)', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/core/SessionManager.ts'),
      'utf-8',
    );

    // Extract the spawnInteractiveSession method
    const methodStart = source.indexOf('async spawnInteractiveSession(');
    const methodEnd = source.indexOf('\n  /**', methodStart + 1);
    const method = source.slice(methodStart, methodEnd > -1 ? methodEnd : undefined);

    // The cut really is the launching method, so the two checks below look at something.
    expect(methodStart).toBeGreaterThan(-1);
    expect(method).toContain('buildInteractiveLaunch');

    // Must NOT use bash -c (claudePath with spaces would break --dangerously-skip-permissions)
    expect(method).not.toContain("'bash', '-c'");
    expect(method).not.toContain('"bash", "-c"');
  });

  it('waitForClaudeReady has .catch() handler', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/core/SessionManager.ts'),
      'utf-8',
    );

    // The promise chain should have a .catch() to prevent unhandled rejection
    expect(source).toContain('waitForClaudeReady(tmuxSession');
    expect(source).toContain('.catch(');
  });
});
