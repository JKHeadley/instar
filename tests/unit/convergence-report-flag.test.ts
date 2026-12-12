// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tests for scripts/lib/convergence-report-flag.cjs, the reader the
 * .husky/pre-commit hook uses to decide whether to export
 * INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT=1.
 *
 * The bug this pins: the hook looked only in the git checkout (main checkout
 * root, then cwd). On a fleet of standalone agents the live config sits at
 * ~/.instar/agents/<agent>/.instar/config.json, no checkout path exists, and a
 * requireConvergenceReport=true there was never read. The flag was unreachable.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'lib', 'convergence-report-flag.cjs');
const require_ = createRequire(import.meta.url);
const { candidatePaths, requiresConvergenceReport } = require_(SCRIPT) as {
  candidatePaths: (o: { env?: NodeJS.ProcessEnv; home?: string; cwd?: string; mainRoot?: string }) => string[];
  requiresConvergenceReport: (paths: string[]) => string | null;
};

function writeConfig(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ specReview: { requireConvergenceReport: value } }));
}

function runCli(home: string, cwd: string, extraEnv: NodeJS.ProcessEnv = {}): number | null {
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: home, ...extraEnv };
  return spawnSync('node', [SCRIPT], { env, cwd, encoding: 'utf8' }).status;
}

describe('convergence-report-flag', () => {
  let tmp: string;
  let home: string;
  let cwd: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-flag-'));
    home = path.join(tmp, 'home');
    cwd = path.join(tmp, 'checkout');
    fs.mkdirSync(home, { recursive: true });
    fs.mkdirSync(cwd, { recursive: true });
  });

  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/convergence-report-flag.test.ts:cleanup' }); } catch { /* ignore */ }
  });

  it('reads the flag from a standalone agent home (the case that used to be unreachable)', () => {
    writeConfig(path.join(home, '.instar', 'agents', 'echo', '.instar', 'config.json'), true);
    expect(runCli(home, cwd)).toBe(0);
  });

  it('stays off when every agent home says false', () => {
    writeConfig(path.join(home, '.instar', 'agents', 'echo', '.instar', 'config.json'), false);
    writeConfig(path.join(home, '.instar', 'agents', 'dude', '.instar', 'config.json'), false);
    expect(runCli(home, cwd)).toBe(1);
  });

  it('stays off with no config anywhere (fail-open, unchanged)', () => {
    expect(runCli(home, cwd)).toBe(1);
  });

  it('turns on when ANY of several agents sets it (the flag only makes the gate stricter)', () => {
    writeConfig(path.join(home, '.instar', 'agents', 'a', '.instar', 'config.json'), false);
    writeConfig(path.join(home, '.instar', 'agents', 'b', '.instar', 'config.json'), true);
    expect(runCli(home, cwd)).toBe(0);
  });

  it('only a literal true counts', () => {
    writeConfig(path.join(home, '.instar', 'agents', 'a', '.instar', 'config.json'), 'true');
    expect(runCli(home, cwd)).toBe(1);
  });

  it('still honours the checkout paths', () => {
    writeConfig(path.join(cwd, '.instar', 'config.json'), true);
    expect(runCli(home, cwd)).toBe(0);
  });

  it('honours INSTAR_STATE_DIR and INSTAR_AGENT_HOME', () => {
    const stateDir = path.join(tmp, 'state');
    writeConfig(path.join(stateDir, 'config.json'), true);
    expect(runCli(home, cwd, { INSTAR_STATE_DIR: stateDir })).toBe(0);

    const agentHome = path.join(tmp, 'agent-home');
    writeConfig(path.join(agentHome, '.instar', 'config.json'), true);
    expect(runCli(home, cwd, { INSTAR_AGENT_HOME: agentHome })).toBe(0);
  });

  it('skips an unparseable config instead of crashing', () => {
    const bad = path.join(home, '.instar', 'agents', 'broken', '.instar', 'config.json');
    fs.mkdirSync(path.dirname(bad), { recursive: true });
    fs.writeFileSync(bad, '{not json');
    writeConfig(path.join(home, '.instar', 'agents', 'good', '.instar', 'config.json'), true);
    expect(runCli(home, cwd)).toBe(0);
  });

  it('lists the agent homes among the candidates, after the checkout paths', () => {
    fs.mkdirSync(path.join(home, '.instar', 'agents', 'echo'), { recursive: true });
    const paths = candidatePaths({ env: {}, home, cwd, mainRoot: '/main' });
    expect(paths).toEqual([
      path.join('/main', '.instar', 'config.json'),
      path.join('/main', 'instar.config.json'),
      path.join(cwd, '.instar', 'config.json'),
      path.join(cwd, 'instar.config.json'),
      path.join(home, '.instar', 'agents', 'echo', '.instar', 'config.json'),
    ]);
    expect(requiresConvergenceReport(paths)).toBeNull();
  });
});
