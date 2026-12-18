import { describe, expect, it } from 'vitest';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Exact spawn error codes reported by name; any other code is 'other'. */
const SPAWN_ERROR_CODES = new Set(['ETIMEDOUT', 'ENOENT', 'EACCES', 'EAGAIN', 'ENOBUFS', 'ENOMEM', 'EPERM', 'EPIPE']);

/** One line naming the CLI's outcome (status, signal, error category, elapsed time, output sizes),
 *  never its output text or a path, so a failed assertion says whether the CLI answered or was cut. */
function outcome(result: SpawnSyncReturns<string>, elapsedMs: number): string {
  const code = (result.error as NodeJS.ErrnoException | undefined)?.code;
  const category = result.error ? (typeof code === 'string' && SPAWN_ERROR_CODES.has(code) ? code : 'other') : 'none';
  return `cli outcome: status=${result.status} signal=${result.signal ?? 'none'} error=${category} elapsedMs=${Math.round(elapsedMs)}`
    + ` stdoutBytes=${Buffer.byteLength(result.stdout ?? '')} stderrBytes=${Buffer.byteLength(result.stderr ?? '')}`;
}

describe('CLI unknown command handling', () => {
  it('exits clearly for an unknown top-level command instead of entering setup', () => {
    const cli = path.join(process.cwd(), 'dist', 'cli.js');
    if (!fs.existsSync(cli)) {
      return;
    }

    const startedAt = performance.now();
    const result = spawnSync(process.execPath, [cli, 'dev:claim-checkk'], {
      cwd: process.cwd(),
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    });
    const seen = outcome(result, performance.now() - startedAt);

    expect(result.status, seen).toBe(1);
    expect(result.stderr, seen).toContain("error: unknown command 'dev:claim-checkk'");
    expect(result.stderr, seen).toContain("Run 'instar --help' for available commands.");
    expect(result.stdout, seen).not.toContain('Interactive setup wizard');
    expect(result.error, seen).toBeUndefined();
  });

  it('prints help for the implicit help command instead of entering setup', () => {
    const cli = path.join(process.cwd(), 'dist', 'cli.js');
    if (!fs.existsSync(cli)) {
      return;
    }

    const startedAt = performance.now();
    const result = spawnSync(process.execPath, [cli, 'help'], {
      cwd: process.cwd(),
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    });
    const seen = outcome(result, performance.now() - startedAt);

    expect(result.status, seen).toBe(0);
    expect(result.stdout, seen).toContain('Usage: instar');
    expect(result.stdout, seen).toContain('Commands:');
    expect(result.stdout, seen).not.toContain('Checking prerequisites');
    expect(result.stdout, seen).not.toContain('Welcome to Instar');
    expect(result.stderr, seen).toBe('');
    expect(result.error, seen).toBeUndefined();
  });
});
