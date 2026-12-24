/**
 * T10 (frozen acceptance list, step3/acceptance-tests.md) — job launch record, full lifecycle
 * (spec job-launch-intent-record, Testing → E2E; docs/E2E-TESTING-STANDARD.md).
 *
 * Tests the complete PRODUCTION path by booting the REAL server the way an operator does:
 *   `node dist/cli.js server start --foreground --no-telegram --dir <project>` (startServer in
 *   src/commands/server.ts). There is no shared, separately callable init function for
 *   SessionManager + JobScheduler + AgentServer — startServer builds them inline — so the whole
 *   CLI boot is the closest real path (the same approach as
 *   conversation-graph-normal-cli-owned-boot.test.ts). Nothing is constructed by hand here.
 *   1. GET /jobs/:slug/history returns 200 (Phase 1: the route is alive, not 503).
 *   2. A job declaring `thinkingMode: low` is loaded by the production loader (GET /jobs).
 *   3. It is triggered over HTTP and spawned in a REAL tmux session running a mock claude binary.
 *   4. Its run row carries `launch.applied` thinkingMode low on argv, and the spawned process
 *      really received `--effort low`.
 *   5. The mock answers `--version` only outside the project. The async version probe runs
 *      from a neutral temp directory and records 2.1.322. If the first observation catches the
 *      row before the patch, the two observations differ only in launch.cliVersion and any
 *      completion fields written in the meantime.
 *   6. The scheduler's memory gate is still live on this boot: with the limit moved below the
 *      host's reading, a trigger is refused with reason memory-pressure and starts nothing.
 *
 * Host memory: startServer always wraps `scheduler.canRunJob` with the MemoryPressureMonitor gate
 * (src/commands/server.ts, "Wire memory gate into scheduler"); `monitoring.memoryMonitoring: false`
 * is not read there. The monitor reads the REAL host, so on a machine at 75%+ memory use every
 * trigger here was refused ("Job admission refused by live scheduler") and steps 3-5 failed on a
 * correct product. The limits are therefore set in the agent's own
 * `.instar/state/memory-thresholds.json`, the file the monitor loads at boot and the
 * `PATCH /monitoring/memory/thresholds` route writes: out of reach for steps 1-5, then below any
 * reading for step 6. No host reading decides either side.
 *
 * Prerequisite: dist/ is built from the tree under test (`npm run build`); the test fails, not
 * skips, when dist/cli.js is missing. It skips only when no tmux is installed.
 * Red on main: the feature is not alive (no `launch` on the row).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detectTmuxPath } from '../../src/core/Config.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { routeEngineClisToFixtures, type FixtureEngineClis } from '../helpers/fixtureEngineClis.js';
import { removeTempTree, stopChildAndWait } from '../helpers/stopAndRemove.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = path.join(ROOT, 'dist', 'cli.js');
const tmuxPath = detectTmuxPath();
const describeMaybe = tmuxPath ? describe : describe.skip;
const SLUG = 'launch-e2e-low';
// Contains SLUG, so the tmux cleanup below also covers a session it should never start.
const GUARD_SLUG = `${SLUG}-guard`;
// A memory reading is a percentage, so a limit of 101 can never be reached.
const UNREACHABLE_MEMORY_LIMIT = 101;

type Launch = { cliVersion: string; requested: { thinkingMode?: string }; applied: Array<Record<string, unknown>>; dropped: unknown[] };
type Row = Record<string, unknown> & { runId: string; launch?: Launch };

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const addr = srv.address();
  if (!addr || typeof addr === 'string') throw new Error('fixture-port');
  await new Promise<void>((r) => srv.close(() => r()));
  return addr.port;
}
async function until<T>(fn: () => Promise<T | undefined>, ms: number): Promise<T | undefined> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { const v = await fn(); if (v !== undefined) return v; } catch { /* not ready yet */ }
    await pause(200);
  }
  return undefined;
}

describeMaybe('E2E: job launch record lifecycle (real CLI boot)', () => {
  let temporary: string;
  let project: string;
  let argvLog: string;
  let paneClaude: string;
  let clis: FixtureEngineClis | undefined;
  let childEnv: NodeJS.ProcessEnv = {};
  let child: ChildProcess | undefined;
  let output = '';
  let base = '';
  const token = crypto.randomUUID();
  const projectName = `e2e-job-launch-${crypto.randomUUID().slice(0, 8)}`;

  const api = async (route: string, body?: unknown, method?: 'PATCH') => {
    const res = await fetch(base + route, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) as Record<string, unknown> };
  };
  const history = async () => (await api(`/jobs/${SLUG}/history`)).data.runs as Row[] | undefined;

  beforeAll(async () => {
    expect(fs.existsSync(CLI), 'dist/cli.js is missing: run `npm run build` before the e2e lane').toBe(true);
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-e2e-job-launch-'));
    project = path.join(temporary, 'project');
    const stateDir = path.join(project, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });

    // Mock claude: answers --version like the real CLI, logs every launch argv, then stays up
    // (so no completion row lands while the version patch is being compared).
    argvLog = path.join(temporary, 'mock-claude-argv.log');
    paneClaude = path.join(temporary, 'pane-claude.txt');
    const claudePath = path.join(temporary, 'bin', 'claude');
    fs.mkdirSync(path.dirname(claudePath), { recursive: true });
    fs.writeFileSync(claudePath, `#!/bin/bash
if [ "$1" = "--version" ]; then
  # The project-side retainer gets no version. The neutral async probe gets an immediate
  # answer from a Bash builtin so no extra processes consume its two-second budget.
  cd -P . || exit 1
  case "$PWD/" in ${JSON.stringify(fs.realpathSync(project) + '/')}*) exit 1 ;; esac
  printf '%s\\n' '2.1.322 (Claude Code)'
  exit 0
fi
# A built-in job of the throwaway agent (the boot-time health check, commitment detection, ...)
# is not under test: it exits at once and is not logged, so it neither holds one of the job
# slots for two minutes (it did: the trigger below answered 'queued', #4106 on 2026-11-29 and
# another PR on 2026-11-27, three tests failing together) nor adds a second --effort to the log.
case "\${INSTAR_JOB_SLUG:-}" in ''|${JSON.stringify(SLUG)}|${JSON.stringify(GUARD_SLUG)}) ;; *) exit 0 ;; esac
# What the job's own tmux pane resolves (a one-shot call started by the server is not in a pane).
if [ -n "\${TMUX:-}" ] && [ "\${INSTAR_JOB_SLUG:-}" = ${JSON.stringify(SLUG)} ]; then { command -v claude; command -v security; } > ${JSON.stringify(paneClaude)}; fi
printf '%s\\n' "--launch--" "$@" >> ${JSON.stringify(argvLog)}
echo "Mock Claude session started"
sleep 120
`);
    fs.chmodSync(claudePath, 0o755);

    fs.writeFileSync(path.join(stateDir, 'jobs.json'), JSON.stringify([{
      slug: SLUG, name: 'Launch E2E', description: 'Job declaring thinkingMode low', schedule: '0 0 1 1 *',
      priority: 'high', expectedDurationMinutes: 5, model: 'haiku', enabled: true,
      execute: { type: 'prompt', value: 'Quick test' }, thinkingMode: 'low',
    }, {
      slug: GUARD_SLUG, name: 'Launch E2E memory gate', description: 'Triggered only while the memory gate is closed', schedule: '0 0 1 1 *',
      priority: 'high', expectedDurationMinutes: 5, model: 'haiku', enabled: true,
      execute: { type: 'prompt', value: 'Quick test' },
    }], null, 2));
    // Pin the scheduler's memory gate open (see "Host memory" in the header): the real host's
    // reading must not decide whether this file's triggers are admitted.
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'memory-thresholds.json'), JSON.stringify({
      warning: UNREACHABLE_MEMORY_LIMIT, elevated: UNREACHABLE_MEMORY_LIMIT, critical: UNREACHABLE_MEMORY_LIMIT,
    }));
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
      projectName, projectDir: project, host: '127.0.0.1', port, authToken: token, dashboardPin: `synthetic-${crypto.randomUUID()}`,
      secrets: { forceFileKey: true }, developmentAgent: false,
      threadline: { relayEnabled: false, spawn: { drainEnabled: false } },
      // Ten slots, not two: a boot on a five-minute mark starts built-in jobs too, and two of them held both
      // slots past the 90 s budget below (2026-12-23). The slot limit itself is not under test here.
      scheduler: { enabled: true, maxParallelJobs: 10, jobsFile: path.join(stateDir, 'jobs.json'), allowOnThrowawayAgent: true }, // a temp-dir agent is a throwaway; the scheduler refuses jobs there without this
      memoryPrivacy: { enabled: false }, messaging: [], tunnel: { enabled: false }, updates: { autoApply: false }, feedback: { enabled: false }, telemetry: { enabled: false },
      sessions: { framework: 'claude-code', tmuxPath, claudePath, frameworkBinaryPaths: { 'claude-code': claudePath }, maxSessions: 10, completionPatterns: ['Session ended'] },
      enabledFrameworks: ['claude-code'],
      multiMachine: { meshTransport: { enabled: false, tailscaleEnabled: false } },
      monitoring: {
        systemReview: { enabled: false }, quotaTracking: false, memoryMonitoring: false, watchdog: { enabled: false }, telemetry: { enabled: false },
        sessionReaper: { enabled: false }, agentWorktreeReaper: { enabled: false, githubMergeCheck: false }, externalHogSentinel: { enabled: false },
        orphanedWorkSentinel: { enabled: false }, mcpProcessReaper: { enabled: false }, codexArmSessionSweeper: { enabled: false },
        bootHealthBeacon: { enabled: false }, rateLimitSentinel: { enabled: false }, socketDisconnectSentinel: { enabled: false },
      },
    }, null, 2));
    // Same crypto initializer as normal init.
    await new MachineIdentityManager(stateDir).generateIdentity({ role: 'awake' });

    const env: NodeJS.ProcessEnv = {};
    for (const k of ['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'SHELL', 'USER', 'LOGNAME', 'TERM']) if (process.env[k] !== undefined) env[k] = process.env[k];
    env.INSTAR_TEST_JOB_LAUNCH_VERSION_PROBE_SCALE = '5';
    env.INSTAR_TEST_REGISTRY_DIR = path.join(temporary, 'registry');
    env.npm_config_cache = path.join(temporary, 'npm-cache');
    // The child is a test process too: mark it, and give it its own HOME.
    env.VITEST = 'true';
    env.HOME = path.join(temporary, 'home');
    fs.mkdirSync(env.HOME, { recursive: true });
    // No real engine CLI from the server or its panes, whichever way the code looks one up.
    clis = routeEngineClisToFixtures(env, temporary);
    childEnv = env;
    child = spawn(process.execPath, [CLI, 'server', 'start', '--foreground', '--no-telegram', '--dir', project], { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout!.on('data', (c) => { output += String(c); });
    child.stderr!.on('data', (c) => { output += String(c); });
    const up = await until(async () => {
      if (child!.exitCode !== null) throw new Error('exited');
      const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2000) });
      return r.status === 200 ? true : undefined;
    }, 60_000);
    expect(up, `the real server did not come up (exit ${child.exitCode}):\n${output.slice(-4000)}`).toBe(true);
  }, 90_000);

  afterAll(async () => {
    // Wait for the server to really exit (SIGKILL included) before removing what it wrote into.
    await stopChildAndWait(child);
    // By socket, so it can never reach the machine's own tmux server.
    if (clis) { try { execFileSync(tmuxPath!, ['-S', clis.tmuxSocket, 'kill-server'], { env: childEnv, stdio: 'ignore', timeout: 10_000 }); } catch { /* no tmux server */ } }
    // A late writer can still add an entry for a moment (ENOTEMPTY on the Studio, 6 and 13 Dec 2026): retry, then warn, never fail the file.
    if (clis) await removeTempTree(clis.tmuxDir, 'tests/e2e/job-launch-lifecycle.test.ts:cleanup-tmux', 5_000);
    if (temporary) await removeTempTree(temporary, 'tests/e2e/job-launch-lifecycle.test.ts:cleanup');
  }, 45_000);

  it('Phase 1: the history route is alive (200, not 503)', async () => {
    expect((await api(`/jobs/${SLUG}/history`)).status).toBe(200);
  });

  it('the production loader keeps thinkingMode on the scheduled job', async () => {
    const res = await api('/jobs');
    expect(res.status).toBe(200);
    const jobs = (Array.isArray(res.data) ? res.data : (res.data.jobs as unknown[])) as Array<Record<string, unknown>>;
    const loaded = jobs.find((j) => j.slug === SLUG);
    expect(loaded, 'the job was not loaded by the real server').toBeDefined();
    expect(loaded!.thinkingMode, 'the production loader dropped thinkingMode').toBe('low');
  });

  it('the memory gate runs on the pinned limits, not on the host reading', async () => {
    const memory = await api('/monitoring/memory');
    expect(memory.status).toBe(200);
    expect(memory.data.thresholds, 'the server did not load the pinned memory limits').toEqual({
      warning: UNREACHABLE_MEMORY_LIMIT, elevated: UNREACHABLE_MEMORY_LIMIT, critical: UNREACHABLE_MEMORY_LIMIT,
    });
    expect(memory.data.state, `host reading ${String(memory.data.pressurePercent)}%`).toBe('normal');
  });

  let firstRow: Row | undefined;
  it('trigger → the run row carries launch.applied low', async () => {
    const trig = await api(`/jobs/${SLUG}/trigger`, { reason: 'e2e-job-launch' });
    expect(trig.status, `trigger refused: ${JSON.stringify(trig.data)}\n${output.slice(-3000)}`).toBe(200);
    // 'queued' is a correct answer too: a built-in job may be launching on this fresh boot and hold
    // a slot for a moment. The mock above ends built-in jobs at once; the session monitor (5 s tick,
    // sessions younger than 15 s skipped) then completes each one and runs the queue, one job per
    // pass in priority order, so the run row still has to appear within the 90 s budget.
    expect(['triggered', 'queued'], `unexpected trigger result: ${JSON.stringify(trig.data)}`).toContain(trig.data.result);
    const runs = await until(async () => { const r = await history(); return r && r.length > 0 ? r : undefined; }, trig.data.result === 'queued' ? 90_000 : 15_000);
    expect(runs, `no run row appeared:\n${output.slice(-3000)}`).toBeDefined();
    firstRow = structuredClone(runs![0]);
    // A refused start also writes a row, without a framework and with its reason in `error`.
    expect(firstRow.framework, `unexpected framework; the row's error field says: ${String(firstRow.error)}`).toBe('claude-code');
    expect(firstRow.launch, 'the run row has no launch record — the feature is not alive').toBeDefined();
    // Ordering (start row written before the probe settles) is proved deterministically by T5's deferred probe.
    // Here the first HTTP observation may legitimately already carry the patch, so accept either value.
    expect(['unknown', '2.1.322'], 'cliVersion must be unknown or the launched binary version').toContain(firstRow.launch?.cliVersion);
    expect(firstRow.launch!.requested).toEqual({ thinkingMode: 'low' });
    expect(firstRow.launch!.applied).toEqual([{ feature: 'thinkingMode', requestedValue: 'low', value: 'low', channel: 'argv' }]);
    expect(firstRow.launch!.dropped).toEqual([]);
  }, 110_000);

  it('the spawned process really received --effort low', async () => {
    // Wait for the launch that carries the flag, not for the first launch line. On a loaded
    // verifier (main 70780484, 2026-11-28 16:52 PST) the log already held a `--launch--` block
    // with no `--effort` when this read happened, so the assertion saw `[]`. The server's own
    // headless one-shot calls spawn the same configured binary with `-p <prompt> --model …` and
    // no `--effort` (anthropic-headless oneShotCompletion.ts / agenticSessionHeadless.ts, resolved
    // through frameworkBinaryPaths['claude-code']), and the mock logs every invocation whose $1 is
    // not --version, so such a block can land before the job's own argv (where `--effort` is
    // argv[2], one printf write). The flag still has to appear within the budget; when it does not,
    // the whole argv log is in the failure message so the extra launch is named, not guessed at.
    const readArgv = () => (fs.existsSync(argvLog) ? fs.readFileSync(argvLog, 'utf-8') : '');
    const seen = await until(async () => (readArgv().includes('--effort') ? true : undefined), 15_000);
    const log = readArgv();
    expect(seen, `mock claude was never launched with --effort; argv log:\n${log}`).toBe(true);
    const argv = log.split('\n');
    const at = argv.flatMap((a, i) => (a === '--effort' ? [i] : []));
    expect(at, `mock claude was not launched with exactly one --effort; argv log:\n${log}`).toHaveLength(1);
    expect(argv[at[0] + 1], `--effort carried the wrong level; argv log:\n${log}`).toBe('low');
    // Written by the mock before its argv line, from the job's own pane: the pane resolves the
    // stand-ins, not this machine's CLI or keychain tool.
    expect(fs.existsSync(paneClaude), 'the job did not run in a tmux pane').toBe(true);
    expect(fs.readFileSync(paneClaude, 'utf-8')).toBe(`${clis!.standIn('claude')}\n${clis!.standIn('security')}\n`);
  }, 20_000);

  it('the CLI version lands on the row; the row differs from before ONLY in launch.cliVersion', async () => {
    expect(firstRow?.launch, 'no launch record to patch').toBeDefined();
    const patched = await until(async () => {
      const r = (await history())?.[0];
      return r?.launch?.cliVersion === '2.1.322' ? r : undefined;
    }, 20_000);
    expect(patched, 'no cliVersion 2.1.322 on the launch record').toBeDefined();
    // Whole-row check: apart from launch.cliVersion (and completion fields, which the scheduler may have
    // written meanwhile), the patched row equals the first observed row.
    const strip = (r: Row) => { const { result, completedAt, durationSeconds, outputSummary, error, ...rest } = r as Record<string, unknown>; void result; void completedAt; void durationSeconds; void outputSummary; void error; return rest; };
    expect(strip(patched as Row)).toEqual(strip({ ...firstRow!, launch: { ...firstRow!.launch!, cliVersion: '2.1.322' } } as Row));
  }, 25_000);

  // The other side of the boundary, on the same production boot: the pin above must not have
  // removed the gate. Last in the file, and the gate stays closed to the end: the scheduler books
  // a retry for a refused job, which must not start a session during teardown.
  it('memory gate closed → the trigger is refused as memory-pressure and starts nothing', async () => {
    // A limit of 0 is at or below every reading, so this is "elevated" on any host.
    const closed = await api('/monitoring/memory/thresholds', { warning: 0, elevated: 0 }, 'PATCH');
    expect(closed.status, JSON.stringify(closed.data)).toBe(200);
    expect((closed.data.currentState as { state?: string }).state).toBe('elevated');
    const trig = await api(`/jobs/${GUARD_SLUG}/trigger`, { reason: 'e2e-memory-gate' });
    expect(trig.status, `the gate admitted a job under elevated memory pressure: ${JSON.stringify(trig.data)}`).toBe(409);
    expect(trig.data).toMatchObject({ slug: GUARD_SLUG, result: 'skipped', error: 'Job admission refused by live scheduler' });
    const skips = await api(`/skip-ledger?slug=${GUARD_SLUG}`);
    expect((skips.data.events as Array<{ reason: string }>).map((e) => e.reason)).toEqual(['memory-pressure']);
    const events = (await api('/events?type=job_skipped')).data as unknown as Array<{ summary: string }>;
    expect(events.map((e) => e.summary).filter((line) => line.includes(GUARD_SLUG)))
      .toEqual([expect.stringMatching(/skipped — memory-pressure \(Memory pressure elevated \(\d+(\.\d+)?%\) — session spawn blocked\)$/)]);
    expect((await api(`/jobs/${GUARD_SLUG}/history`)).data.runs, 'a refused job must leave no run row').toEqual([]);
    // The refused job must have no session. Asked of tmux by the guard job's own slug, not by
    // counting every call the mock binary received: the mock logs all of them, and on a loaded
    // machine another call lands in that log (2026-11-16, PR 3227: two launch lines, neither the
    // guard job's), which failed this test on a correct product.
    let sessions = '';
    try { sessions = execFileSync(tmuxPath!, ['-S', clis!.tmuxSocket, 'list-sessions', '-F', '#{session_name}'], { encoding: 'utf-8', env: childEnv }); } catch { /* no tmux server: no session either */ }
    expect(sessions.split('\n').filter((name) => name.includes(GUARD_SLUG)), 'a refused job must not start a session').toEqual([]);
  }, 30_000);
});
