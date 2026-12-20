/**
 * CMT-3964, child-process proof against the BUILT package: the plain `instar migrate` forms an
 * updater spawns exit 0 with one flushed JSON line and change nothing, even when the full CLI
 * cannot load or never returns; `--now` and every other form go to the full CLI.
 *
 * These need `npm run build` (dist/cli.js = entry, dist/cli-full.js = full CLI). Without it they
 * are SKIPPED, shown as skipped, never passed. Set INSTAR_REQUIRE_BUILT_CLI=1 (the evidence runs
 * do) to turn a missing build into a failure.
 */
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dist = path.join(process.cwd(), 'dist');
const cli = path.join(dist, 'cli.js');
const built = fs.existsSync(cli) && fs.existsSync(path.join(dist, 'cli-full.js'))
  && fs.readFileSync(cli, 'utf8').includes('deferPlainUpdaterMigrate');

if (!built && process.env.INSTAR_REQUIRE_BUILT_CLI === '1') {
  throw new Error('INSTAR_REQUIRE_BUILT_CLI=1 but dist/cli.js is not the built entry; run npm run build');
}

function treeHashes(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else out[path.relative(root, p)] = createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  };
  walk(root);
  return out;
}

function run(entry: string, args: string[], cwd: string, timeout = 25_000) {
  return spawnSync(process.execPath, [entry, ...args], { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'], timeout });
}

function expectDeferred(r: ReturnType<typeof run>) {
  expect(r.error).toBeUndefined();
  expect(r.signal).toBeNull();
  expect(r.status).toBe(0);
  const lines = r.stdout.trim().split('\n');
  expect(lines).toHaveLength(1);
  const parsed = JSON.parse(lines[0]);
  expect(parsed.deferred).toBe(true);
  expect(parsed.upgraded).toEqual([]);
  expect(parsed.errors[0]).toContain('instar migrate --now --dir <same dir>');
}

describe.skipIf(!built)('built dist/cli.js: plain migrate defers (CMT-3964)', () => {
  let project: string;

  beforeEach(() => {
    project = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-migrate-defer-'));
    fs.mkdirSync(path.join(project, '.instar', 'state'), { recursive: true });
    // `migrate --now` loads config, which refuses to run when no Claude CLI is found. CI runners
    // have none (ci-monitor 2026-12-20, run 50590479763: "Claude CLI not found", exit 1), while a
    // dev machine does — which is why this passed on macOS. Point config at a stub so the test
    // exercises migration, not the runner's PATH.
    const fakeClaude = path.join(project, 'fake-claude');
    fs.writeFileSync(fakeClaude, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    fs.writeFileSync(path.join(project, '.instar', 'config.json'), JSON.stringify({ projectName: 'defer-test', port: 1, sessions: { claudePath: fakeClaude } }, null, 2));
    fs.writeFileSync(path.join(project, '.instar', 'state', 'last-migrated-version.json'), JSON.stringify({ version: '1.3.2215', migratedAt: '2026-12-01T00:00:00.000Z' }));
    // A user command sharing a group with an Instar command: what the legacy fallback would drop.
    fs.mkdirSync(path.join(project, '.codex'), { recursive: true });
    fs.writeFileSync(path.join(project, '.codex', 'hooks.json'), JSON.stringify({ hooks: { SessionStart: [{ hooks: [
      { type: 'command', command: 'node .instar/hooks/instar/session-start.js' },
      { type: 'command', command: './my-own-hook.sh' },
    ] }] } }, null, 2));
  });

  afterEach(() => { SafeFsExecutor.safeRmSync(project, { recursive: true, force: true, operation: 'migrate-defers-child-process.test cleanup' }); });

  it.each([
    [['migrate', '--dir', '<P>']],
    [['migrate', '-d', '<P>']],
    [['migrate', '--dir=<P>']],
    [['migrate']],
  ])('%j exits 0 with one JSON line and leaves every project file byte-identical', (form) => {
    const before = treeHashes(project);
    const args = form.map((a) => a.replace('<P>', project));
    expectDeferred(run(cli, args, project));
    expect(treeHashes(project)).toEqual(before);
  });

  it('--now runs the full migration in place: status 0, full parsed result, real files written', () => {
    // `--now` loads the full config, which stops with 'Claude CLI not found' on a host without one, as
    // GitHub's runners are. Name a stand-in, so this checks the migration and not the host.
    const standIn = path.join(project, 'claude-stand-in');
    fs.writeFileSync(standIn, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const configPath = path.join(project, '.instar', 'config.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    fs.writeFileSync(configPath, JSON.stringify({ ...config, sessions: { ...config.sessions, claudePath: standIn } }, null, 2));
    const before = treeHashes(project);
    const r = run(cli, ['migrate', '--now', '--dir', project], project, 120_000);
    // Carry the child's output into the failure: on CI this has exited 1 while passing on macOS,
    // and a bare `expected 1 to be +0` gives the next reader nothing to diagnose with.
    const diag = `stderr:\n${r.stderr}\nstdout (tail):\n${(r.stdout ?? '').slice(-4000)}`;
    expect(r.error, diag).toBeUndefined();
    expect(r.signal, diag).toBeNull();
    expect(r.status, diag).toBe(0);
    const parsed = JSON.parse(r.stdout.trim().split('\n').pop() as string);
    expect(parsed.deferred).toBeUndefined();
    expect(Array.isArray(parsed.upgraded)).toBe(true);
    expect(parsed.upgraded.length).toBeGreaterThan(0);
    expect(Array.isArray(parsed.errors)).toBe(true);
    const after = treeHashes(project);
    expect(Object.keys(after).length).toBeGreaterThan(Object.keys(before).length);
    expect(Object.keys(after).some((f) => f.startsWith(path.join('.instar', 'hooks', 'instar')))).toBe(true);
  });

  it('--version still goes to the full CLI', () => {
    const r = run(cli, ['--version'], project);
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe(JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).version);
  });
});

describe.skipIf(!built)('disposable package: plain migrate never loads the full CLI (CMT-3964)', () => {
  let pkg: string;

  function makePackage(fullCli: string | null) {
    pkg = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-entry-only-'));
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ type: 'module' }));
    fs.mkdirSync(path.join(pkg, 'commands'));
    fs.copyFileSync(cli, path.join(pkg, 'cli.js'));
    fs.copyFileSync(path.join(dist, 'commands', 'postUpdateMigrateCommand.js'), path.join(pkg, 'commands', 'postUpdateMigrateCommand.js'));
    if (fullCli !== null) fs.writeFileSync(path.join(pkg, 'cli-full.js'), fullCli);
    return path.join(pkg, 'cli.js');
  }

  afterEach(() => { if (pkg) SafeFsExecutor.safeRmSync(pkg, { recursive: true, force: true, operation: 'migrate-defers-child-process.test cleanup' }); });

  it('defers with no full CLI and no node_modules at all', () => {
    const entry = makePackage(null);
    expectDeferred(run(entry, ['migrate', '--dir', pkg], pkg, 10_000));
  });

  it('defers when the full CLI throws on import, and --now reaches that failure', () => {
    const entry = makePackage("throw new Error('heavy dependency unavailable');\n");
    expectDeferred(run(entry, ['migrate', '--dir', pkg], pkg, 10_000));
    const now = run(entry, ['migrate', '--now', '--dir', pkg], pkg, 10_000);
    expect(now.status).not.toBe(0);
    expect(now.stderr).toContain('heavy dependency unavailable');
  });

  it('defers promptly when the full CLI blocks forever, and --help reaches the block', () => {
    const entry = makePackage('setInterval(() => {}, 1000);\nawait new Promise(() => {});\n');
    const started = Date.now();
    expectDeferred(run(entry, ['migrate', '--dir', pkg], pkg, 10_000));
    expect(Date.now() - started).toBeLessThan(10_000);
    const help = run(entry, ['--help'], pkg, 2_000);
    expect(help.error && (help.error as NodeJS.ErrnoException).code).toBe('ETIMEDOUT');
  });
});
