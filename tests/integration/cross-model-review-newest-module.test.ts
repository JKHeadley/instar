/**
 * Integration tests — cross-model-review.mjs loads the NEWEST instar module and
 * validates its new flags (spec cross-model-reviewer-resolution-and-model §A, §E).
 *
 * The 2026-11-28 failure: the Studio checkout's `dist/` was a stale build (an
 * older tier map) and the ladder preferred it over the installed package, so
 * every codex review pinned a model the account refused. The wrapper now ranks
 * EXISTING candidates by package version, puts a checkout whose dist is older
 * than its own package.json below every install, and names what it skipped.
 *
 * These tests run the REAL script as a child process against fixture homes
 * whose candidates are symlinks to this checkout's built module under
 * different package.json versions and mtimes.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const execFileAsync = promisify(execFile);

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(REPO_ROOT, 'skills', 'spec-converge', 'scripts', 'cross-model-review.mjs');
const BUILT_DIST = path.join(REPO_ROOT, 'dist');
const BUILT_MODULE = path.join(BUILT_DIST, 'core', 'crossModelReviewer.js');

function baseEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env['INSTAR_CONFIG_PATH'];
  return env;
}

interface DetectReport {
  available: boolean;
  resolvedModulePath: string;
  resolvedModuleVersion?: string;
  skippedStaleModule?: { path: string; version: string | null; reason: string };
}

async function runScript(scriptPath: string, cwd: string, args: string[]) {
  return execFileAsync(process.execPath, [scriptPath, ...args], { cwd, env: baseEnv(), timeout: 60_000 });
}

/** A fixture agent home: wrapper installed under .claude, so ROOT is <home>/.claude. */
function makeHome(tmp: string, name: string): { home: string; wrapper: string } {
  const home = path.join(tmp, name);
  const scriptsDir = path.join(home, '.claude', 'skills', 'spec-converge', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });
  const wrapper = path.join(scriptsDir, 'cross-model-review.mjs');
  fs.copyFileSync(SCRIPT, wrapper);
  return { home, wrapper };
}

/** The checkout candidate: <home>/.claude/{dist -> built, src/, package.json}. */
function addCheckout(home: string, version: string, opts: { packageJsonNewerThanDist: boolean }): string {
  const root = path.join(home, '.claude');
  fs.symlinkSync(BUILT_DIST, path.join(root, 'dist'), 'dir');
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  const pkg = path.join(root, 'package.json');
  fs.writeFileSync(pkg, JSON.stringify({ name: 'instar', version }), 'utf-8');
  const distMtime = fs.statSync(BUILT_MODULE).mtimeMs;
  const when = new Date(opts.packageJsonNewerThanDist ? distMtime + 120_000 : distMtime - 365 * 24 * 3600 * 1000);
  fs.utimesSync(pkg, when, when);
  return path.join(root, 'dist', 'core', 'crossModelReviewer.js');
}

/** The installed candidate: <home>/.instar/shadow-install/node_modules/instar. */
function addInstall(home: string, version: string): string {
  const pkgRoot = path.join(home, '.instar', 'shadow-install', 'node_modules', 'instar');
  fs.mkdirSync(pkgRoot, { recursive: true });
  fs.symlinkSync(BUILT_DIST, path.join(pkgRoot, 'dist'), 'dir');
  fs.writeFileSync(path.join(pkgRoot, 'package.json'), JSON.stringify({ name: 'instar', version }), 'utf-8');
  return path.join(pkgRoot, 'dist', 'core', 'crossModelReviewer.js');
}

describe('cross-model-review.mjs: newest module wins (§A)', () => {
  let tmp: string;

  beforeAll(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'xmr-newest-')));
  });

  afterAll(() => {
    if (tmp && fs.existsSync(tmp)) {
      SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'xmr-newest-test' });
    }
  });

  it('preconditions: the built module exists in this checkout', () => {
    expect(fs.existsSync(BUILT_MODULE)).toBe(true);
  });

  it('an older checkout build is skipped for a newer installed package, and the skip is named', async () => {
    const { home, wrapper } = makeHome(tmp, 'older-checkout');
    const checkout = addCheckout(home, '1.0.0', { packageJsonNewerThanDist: false });
    const installed = addInstall(home, '9.9.9');
    const { stdout, stderr } = await runScript(wrapper, home, ['--detect-only']);
    const report = JSON.parse(stdout) as DetectReport;
    expect(report.resolvedModulePath).toBe(installed);
    expect(report.resolvedModuleVersion).toBe('9.9.9');
    expect(report.skippedStaleModule).toEqual({ path: checkout, version: '1.0.0', reason: 'older-version' });
    expect(stderr).toContain('skipped ' + checkout);
    expect(stderr).toContain('older version');
  });

  it('a checkout whose dist is older than its package.json sorts below an install whatever its version', async () => {
    const { home, wrapper } = makeHome(tmp, 'stale-checkout');
    const checkout = addCheckout(home, '99.0.0', { packageJsonNewerThanDist: true });
    const installed = addInstall(home, '1.0.0');
    const { stdout, stderr } = await runScript(wrapper, home, ['--detect-only']);
    const report = JSON.parse(stdout) as DetectReport;
    expect(report.resolvedModulePath).toBe(installed);
    expect(report.resolvedModuleVersion).toBe('1.0.0');
    expect(report.skippedStaleModule?.path).toBe(checkout);
    expect(report.skippedStaleModule?.reason).toBe('dist-older-than-package.json');
    expect(stderr).toContain('rebuild');
  });

  it('a fresh checkout build NEWER than the install still wins (a developer testing a change)', async () => {
    const { home, wrapper } = makeHome(tmp, 'newer-checkout');
    const checkout = addCheckout(home, '2.0.0', { packageJsonNewerThanDist: false });
    addInstall(home, '1.0.0');
    const { stdout, stderr } = await runScript(wrapper, home, ['--detect-only']);
    const report = JSON.parse(stdout) as DetectReport;
    expect(report.resolvedModulePath).toBe(checkout);
    expect(report.resolvedModuleVersion).toBe('2.0.0');
    expect(report.skippedStaleModule).toBeUndefined();
    expect(stderr).not.toContain('skipped');
  });

  it('on a version tie a freshly built checkout wins (its dist is newer than its own package.json)', async () => {
    const { home, wrapper } = makeHome(tmp, 'tie-fresh');
    const checkout = addCheckout(home, '5.0.0', { packageJsonNewerThanDist: false });
    addInstall(home, '5.0.0');
    const { stdout } = await runScript(wrapper, home, ['--detect-only']);
    const report = JSON.parse(stdout) as DetectReport;
    expect(report.resolvedModulePath).toBe(checkout);
  });

  it('on a version tie a stale checkout loses to the installed package', async () => {
    const { home, wrapper } = makeHome(tmp, 'tie-stale');
    const checkout = addCheckout(home, '5.0.0', { packageJsonNewerThanDist: true });
    const installed = addInstall(home, '5.0.0');
    const { stdout } = await runScript(wrapper, home, ['--detect-only']);
    const report = JSON.parse(stdout) as DetectReport;
    expect(report.resolvedModulePath).toBe(installed);
    expect(report.skippedStaleModule?.path).toBe(checkout);
  });

  it('a lone candidate with no readable version still loads (the pre-fix installed layout)', async () => {
    const { home, wrapper } = makeHome(tmp, 'no-version');
    const pkgRoot = path.join(home, '.instar', 'shadow-install', 'node_modules', 'instar');
    fs.mkdirSync(pkgRoot, { recursive: true });
    fs.symlinkSync(BUILT_DIST, path.join(pkgRoot, 'dist'), 'dir');
    const { stdout } = await runScript(wrapper, home, ['--detect-only']);
    const report = JSON.parse(stdout) as DetectReport;
    expect(fs.realpathSync(report.resolvedModulePath)).toBe(fs.realpathSync(BUILT_MODULE));
    expect(report.resolvedModuleVersion).toBeUndefined();
  });

  it('--state-dir records an observation line that carries its kind', async () => {
    const { home, wrapper } = makeHome(tmp, 'observe');
    addInstall(home, '1.0.0');
    const stateDir = path.join(home, 'state-root');
    await runScript(wrapper, home, ['--detect-only', '--state-dir', stateDir]);
    const lines = fs
      .readFileSync(path.join(stateDir, 'state', 'framework-activation-history.jsonl'), 'utf-8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as { kind?: string; frameworks?: Record<string, boolean> });
    expect(lines).toHaveLength(1);
    expect(lines[0].kind).toBe('observation');
    expect(typeof lines[0].frameworks).toBe('object');
  });
});

describe('cross-model-review.mjs: flag validation (§E)', () => {
  async function expectUsageFailure(args: string[], fragment: string) {
    let failed = false;
    try {
      await runScript(SCRIPT, REPO_ROOT, args);
    } catch (err) {
      failed = true;
      const e = err as { code?: number; stderr?: string };
      expect(e.code).toBe(1);
      expect(e.stderr).toContain(fragment);
    }
    expect(failed, `expected exit 1 for ${args.join(' ')}`).toBe(true);
  }

  it('--codex-model accepts exactly sol or astra', async () => {
    await expectUsageFailure(['--detect-only', '--codex-model', 'gpt-5.5'], '--codex-model accepts exactly: sol, astra');
  });

  it('--codex-model is refused with a non-codex --family', async () => {
    await expectUsageFailure(
      ['--spec', 'docs/specs/cross-model-reviewer-resolution-and-model.md', '--family', 'gemini-cli', '--codex-model', 'sol'],
      '--codex-model only applies to codex-cli',
    );
  });

  it('--run-id is bounded to a safe character set', async () => {
    await expectUsageFailure(['--detect-only', '--run-id', 'bad id/with spaces'], '--run-id must be');
  });

  it('a valid --codex-model and --run-id pass argument parsing', async () => {
    const { stdout } = await runScript(SCRIPT, REPO_ROOT, ['--detect-only', '--codex-model', 'sol', '--run-id', 'run-2026-11-28:abc']);
    expect(JSON.parse(stdout)).toHaveProperty('available');
  });
});
