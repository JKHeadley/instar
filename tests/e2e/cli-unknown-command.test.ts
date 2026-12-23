import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { cliOutcome } from '../helpers/cliOutcome.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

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
      timeout: waitDeadlineMs(5000),
    });
    const seen = cliOutcome(result, performance.now() - startedAt);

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
      timeout: waitDeadlineMs(5000),
    });
    const seen = cliOutcome(result, performance.now() - startedAt);

    expect(result.status, seen).toBe(0);
    expect(result.stdout, seen).toContain('Usage: instar');
    expect(result.stdout, seen).toContain('Commands:');
    expect(result.stdout, seen).not.toContain('Checking prerequisites');
    expect(result.stdout, seen).not.toContain('Welcome to Instar');
    expect(result.stderr, seen).toBe('');
    expect(result.error, seen).toBeUndefined();
  });
});
