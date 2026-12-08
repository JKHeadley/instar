/**
 * The fleet watchdog's heal 1 (missing shadow install) restores the RECORDED version
 * through the agent's restore helper, or refuses; it never chooses a version.
 * Spec: docs/specs/watchdog-heal-keeps-version.md.
 *
 * Runs the real watchdog template's try_self_heal (its function definitions sourced
 * without the main loop, the same way fleet-watchdog-escalation.test.ts does) against a
 * fixture project with the real helper and a recording npm stub. No launchd, no network.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.resolve(__dirname, '..', '..');
const WATCHDOG = path.join(ROOT, 'src', 'templates', 'scripts', 'instar-watchdog.sh');
const HELPER = path.join(ROOT, 'src', 'templates', 'scripts', 'instar-shadow-restore.mjs');

// The watchdog is a macOS launchd singleton; its sourcing trick is darwin-tested.
const itDarwin = process.platform === 'darwin' ? it : it.skip;

let tmp: string;
let projectDir: string;
let stateDir: string;
let logFile: string;
let npmLog: string;
let npmStub: string;

function fakeInstall(dir: string, version: string, opts: { noCli?: boolean } = {}): void {
  const pkg = path.join(dir, 'node_modules', 'instar');
  fs.mkdirSync(path.join(pkg, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'instar', version }));
  if (!opts.noCli) fs.writeFileSync(path.join(pkg, 'dist', 'cli.js'), '// fixture\n');
}

function healOnce(): { rc: number; log: string; npm: string[][] } {
  const script = `
    set +e
    tmp_src=$(mktemp)
    awk '/^recovered=0$/{print "return 0"; exit} {print}' "${WATCHDOG}" > "$tmp_src"
    source "$tmp_src"
    rm -f "$tmp_src"
    rc=0
    try_self_heal "${projectDir}" "ai.instar.heal-fixture" || rc=$?
    echo "RC=$rc"
  `;
  const r = spawnSync('bash', ['-c', script], {
    encoding: 'utf-8',
    timeout: 30_000,
    env: {
      ...process.env,
      HOME: tmp,
      INSTAR_WATCHDOG_LOG_FILE: logFile,
      INSTAR_WATCHDOG_STATE_DIR: path.join(tmp, 'watchdog-state'),
      INSTAR_WATCHDOG_LAUNCH_AGENTS_DIR: path.join(tmp, 'LaunchAgents'),
      INSTAR_WATCHDOG_NODE_BIN: process.execPath,
      INSTAR_WATCHDOG_NPM_CLI: npmStub,
    },
  });
  const m = /RC=(\d+)/.exec(r.stdout || '');
  const npm = fs.existsSync(npmLog)
    ? fs.readFileSync(npmLog, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];
  return { rc: m ? Number(m[1]) : -1, log: fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf-8') : (r.stderr || ''), npm };
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-heal-'));
  projectDir = path.join(tmp, 'agent');
  stateDir = path.join(projectDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  // Heal 2 must find a working node link, so only heal 1 is exercised.
  fs.mkdirSync(path.join(stateDir, 'bin'), { recursive: true });
  fs.symlinkSync(process.execPath, path.join(stateDir, 'bin', 'node'));
  fs.copyFileSync(HELPER, path.join(stateDir, 'instar-shadow-restore.mjs'));
  logFile = path.join(tmp, 'watchdog.log');
  npmLog = path.join(tmp, 'npm-calls.jsonl');
  npmStub = path.join(tmp, 'npm-cli-stub.js');
  fs.writeFileSync(npmStub, `
const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(npmLog)}, JSON.stringify(args) + '\\n');
if (args[0] === 'rebuild') process.exit(0);
const spec = args.find((a) => a.startsWith('instar@'));
const prefix = args[args.indexOf('--prefix') + 1];
if (!spec) process.exit(1);
const pkg = path.join(prefix, 'node_modules', 'instar');
fs.mkdirSync(path.join(pkg, 'dist'), { recursive: true });
fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'instar', version: spec.slice(7) }));
fs.writeFileSync(path.join(pkg, 'dist', 'cli.js'), '// stub\\n');
`);
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/watchdog-heal-keeps-version.test.ts:cleanup' });
});

describe('fleet watchdog heal 1 keeps the recorded version', () => {
  itDarwin('a development build with no local copy: HEAL-REFUSED, no npm call, no "latest" written', () => {
    const dev = '1.3.2215-dev.47914499405001.d68d1ae15a71';
    fakeInstall(path.join(stateDir, 'shadow-install'), dev, { noCli: true });
    const r = healOnce();
    expect(r.log).toMatch(/HEAL-REFUSED: ai\.instar\.heal-fixture — refused: .*development or prerelease build/);
    expect(r.rc).toBe(1);
    expect(r.npm).toHaveLength(0);
    const pkgJson = path.join(stateDir, 'shadow-install', 'package.json');
    expect(fs.existsSync(pkgJson) ? fs.readFileSync(pkgJson, 'utf-8') : '').not.toContain('latest');
  });

  itDarwin('a plain release recorded by the last migration: HEAL-OK at exactly that version', () => {
    fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: '1.3.2299' }));
    const r = healOnce();
    expect(r.log).toMatch(/HEAL-OK: ai\.instar\.heal-fixture — restored v1\.3\.2299/);
    expect(r.rc).toBe(0);
    expect(r.npm).toHaveLength(2); // install exact, then rebuild the native module
    expect(r.npm[0]).toContain('instar@1.3.2299');
    expect(r.npm[0]).toContain('--save-exact');
    const installed = JSON.parse(fs.readFileSync(path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'package.json'), 'utf-8'));
    expect(installed.version).toBe('1.3.2299');
  });

  itDarwin('the helper is missing: HEAL-REFUSED and nothing installed', () => {
    SafeFsExecutor.safeUnlinkSync(path.join(stateDir, 'instar-shadow-restore.mjs'), { operation: 'tests/integration/watchdog-heal-keeps-version.test.ts:helper-missing' });
    fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: '1.3.2299' }));
    const r = healOnce();
    expect(r.log).toMatch(/HEAL-REFUSED: ai\.instar\.heal-fixture — restore helper missing/);
    expect(r.npm).toHaveLength(0);
    expect(fs.existsSync(path.join(stateDir, 'shadow-install'))).toBe(false);
  });
});
