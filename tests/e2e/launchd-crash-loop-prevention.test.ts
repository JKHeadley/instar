/**
 * E2E test — launchd crash loop prevention after auto-update.
 *
 * Runs the two boot wrappers that installBootWrapper really writes (the bash one
 * for systemd and manual use, the Node one for launchd) against a stand-in shadow
 * install:
 *
 *   1. xattr cleanup of the installed files (quarantine)
 *   2. a missing install stops the boot instead of starting something else
 *   3. crash loop protection (history, progressive backoff)
 *
 * The check of a new install before the restart is UpdateChecker.validateCandidate,
 * tested in tests/unit/UpdateChecker-event-loop.test.ts.
 *
 * Uses the real filesystem, real wrappers and real xattr commands.
 * Does NOT require a running server or tmux.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { installBootWrapper } from '../../src/commands/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const isMacOS = os.platform() === 'darwin';

describe.each(['sh', 'js'] as const)('E2E: Launchd crash loop prevention (%s boot wrapper)', (kind) => {
  let projectDir: string;
  let stateDir: string;
  let shadowCli: string;
  let crashFile: string;
  let sleepLog: string;
  let wrapper: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-launchd-e2e-'));
    stateDir = path.join(projectDir, '.instar');
    crashFile = path.join(stateDir, 'state', 'boot-crashes.txt');
    shadowCli = path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'dist', 'cli.js');
    fs.mkdirSync(path.dirname(shadowCli), { recursive: true });
    fs.mkdirSync(path.dirname(crashFile), { recursive: true });
    installCli('console.log("instar-test-cli");');

    // The backoff calls `sleep` from PATH; this one only writes down for how long.
    sleepLog = path.join(projectDir, 'sleep.log');
    fs.mkdirSync(path.join(projectDir, 'bin'));
    writeStandInScript(path.join(projectDir, 'bin', 'sleep'), `#!/bin/sh\necho "$1" >> "${sleepLog}"\n`);

    wrapper = installBootWrapper(projectDir)[kind];
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/e2e/launchd-crash-loop-prevention.test.ts' });
  });

  function installCli(body: string): void {
    fs.writeFileSync(shadowCli, `#!/usr/bin/env node\n${body}\n`, { mode: 0o755 });
  }

  function boot() {
    return spawnSync(kind === 'sh' ? 'bash' : process.execPath, [wrapper], {
      encoding: 'utf-8',
      timeout: waitDeadlineMs(20_000),
      env: {
        ...process.env,
        PATH: [path.join(projectDir, 'bin'), path.dirname(process.execPath), process.env.PATH ?? ''].join(path.delimiter),
      },
    });
  }

  const crashes = () => fs.readFileSync(crashFile, 'utf-8').trim().split('\n');

  it('is executable, starts whatever version is installed now, and clears crash history on clean exit', () => {
    expect(fs.statSync(wrapper).mode & 0o111).toBeGreaterThan(0);
    fs.writeFileSync(crashFile, '1000000000\n1000000001\n');

    const first = boot();
    expect(first.stdout.trim()).toBe('instar-test-cli');
    expect(first.status).toBe(0);
    expect(fs.existsSync(crashFile)).toBe(false);

    installCli('console.log("v999.0.0");'); // an update between two boots
    expect(boot().stdout.trim()).toBe('v999.0.0');
  });

  it('stops with a clear error when the shadow install is missing and a restore was just tried', () => {
    SafeFsExecutor.safeUnlinkSync(shadowCli, { operation: 'tests/e2e/launchd-crash-loop-prevention.test.ts:missing-cli' });
    // The bash wrapper keeps this marker in seconds, the Node one in milliseconds.
    const marker = kind === 'sh' ? Math.floor(Date.now() / 1000) : Date.now();
    fs.writeFileSync(path.join(stateDir, 'shadow-install.heal-attempted'), `${marker}\n`);

    const result = boot();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Shadow install missing');
    expect(result.stdout).toBe('');
  });

  it('records each crash, passes the exit code on, backs off from the third crash and forgets them after a clean exit', () => {
    installCli('process.exit(42);');
    const started = Math.floor(Date.now() / 1000);
    for (let i = 0; i < 2; i++) expect(boot().status).toBe(42);
    expect(crashes()).toHaveLength(2);
    for (const stamp of crashes()) expect(Number(stamp)).toBeGreaterThanOrEqual(started);
    expect(fs.existsSync(sleepLog)).toBe(false);

    // Three crashes just now, whatever time the starts above took on a busy machine.
    const now = Math.floor(Date.now() / 1000);
    fs.writeFileSync(crashFile, `${now}\n${now}\n`);
    const third = boot();
    expect(third.status).toBe(42);
    expect(third.stderr).toContain('Crash loop detected (3 crashes in 120s)');
    expect(fs.readFileSync(sleepLog, 'utf-8').trim()).toBe('30');

    installCli('console.log("instar-test-cli");');
    expect(boot().status).toBe(0);
    expect(fs.existsSync(crashFile)).toBe(false);
  });

  it('trims crash file to 20 entries max', () => {
    fs.writeFileSync(crashFile, Array.from({ length: 25 }, (_, i) => `${1000000000 + i}`).join('\n') + '\n');
    installCli('process.exit(1);');

    boot();

    expect(crashes()).toHaveLength(20);
    expect(Number(crashes()[19])).toBeGreaterThan(1700000000); // the newest one is kept
  });

  it.skipIf(!isMacOS)('strips com.apple.quarantine from the installed files before starting them', () => {
    const attributes = () => execFileSync('xattr', [shadowCli], { encoding: 'utf-8' });
    execFileSync('xattr', ['-w', 'com.apple.quarantine', '0081;00000000;test;|com.apple.test', shadowCli]);
    expect(attributes()).toContain('com.apple.quarantine');

    expect(boot().stdout.trim()).toBe('instar-test-cli');

    expect(attributes()).not.toContain('com.apple.quarantine');
  });
});
