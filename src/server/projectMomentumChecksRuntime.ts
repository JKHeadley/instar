/**
 * Project Momentum typed-check wiring (docs/specs/project-momentum-registry-additions.md §5.2).
 *
 * Builds the command runner and the check service from existing seams:
 * - every run goes through the pinned sandbox runtime (`SandboxRuntimeRunner`) with the confinement
 *   policy the feedback executor uses: reads of home, the agent home and credential paths denied, and
 *   writes only to the project tree and a temp directory, never its .git, .claude or .instar;
 * - every run asks for a host test-runner semaphore slot (suite or targeted lane); the semaphore's own
 *   degraded mode (`fail-open-admit`) admits a run without one;
 * - output passes the credential scrubber;
 * - ownership is read from the session ownership registry at fire time;
 * - the bound session is the running session for the conversation's Telegram topic (its cwd and framework).
 *   App conversations have no bound working tree yet, so their command checks are couldn't-check.
 * - each project's environment allowlist (variable NAMES only) is a machine-local file with mode 0600,
 *   never replicated or backed up; values are read at run time.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumCommandRunner, shellQuoteArgv, sha256 } from '../core/MomentumCommandRunner.js';
import { MomentumCheckService } from '../core/MomentumCheckService.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import type { SourceReading } from '../core/MomentumWaitCheck.js';
import { metricCheckReader } from './projectMomentumMetricCheck.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

export interface ChecksRuntimeDeps {
  stateDir: string;
  selfMachineId: string;
  enabled: () => boolean;
  holdsLease: () => boolean;
  union: () => MomentumUnionRead;
  ownerOf: (sessionKey: string) => string | null;
  runningSessions: () => Array<{ tmuxSession: string; telegramTopicId?: number; cwd?: string; framework?: string; startedAt: string }>;
  projectDir: string;
  readDocument?: (key: string, spec: string) => SourceReading;
  readPr: ((ref: string) => Promise<SourceReading>) | null;
  readCiRun: ((ref: string) => Promise<SourceReading>) | null;
  writeResult: (conversationKey: string, writerRole: 'server' | 'origin-runner', body: Record<string, unknown>) => { outcome: string };
}

/**
 * The command runner's path guards (§5.2), on real paths: a working tree may not be, contain, or sit inside the agent
 * home's .instar or .claude; a named path must resolve (symlinks followed) inside the tree and away from secret and
 * config directories; a tool must resolve inside the tree's own node_modules.
 */
export function commandPathGuards(agentHome: string): { workspaceAllowed: (cwd: string) => boolean; resolveInTree: (cwd: string, rel: string) => string | null; toolBin: (cwd: string, tool: string) => string | null } {
  const real = (p: string): string | null => { try { return fs.realpathSync(p); } catch { /* @silent-fallback-ok — an unresolvable path is null by contract, and every guard below treats null as refused (fail-closed) */ return null; } };
  const inside = (child: string, parent: string): boolean => { const r = path.relative(parent, child); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
  return {
    workspaceAllowed: (cwd) => {
      const w = real(cwd);
      const home = real(agentHome) ?? agentHome;
      if (!w) return false;
      // The agent home (or anything containing it) would expose its secrets; a tree inside its .instar or .claude is also refused.
      if (inside(home, w)) return false;
      if (inside(w, path.join(home, '.instar')) || inside(w, path.join(home, '.claude'))) return false;
      return true;
    },
    resolveInTree: (cwd, rel) => {
      const root = real(cwd);
      const r = root ? real(path.resolve(root, rel)) : null;
      if (!root || !r || !inside(r, root)) return null;
      const relReal = path.relative(root, r);
      if (/(^|\/)\.(instar|claude|git|ssh|aws|codex|gemini)(\/|$)|(^|\/)\.env(\.|$)/.test(relReal)) return null;
      return r;
    },
    toolBin: (cwd, tool) => {
      const root = real(cwd);
      const b = root ? real(path.join(root, 'node_modules', '.bin', tool)) : null;
      // The binary must resolve inside the tree's own node_modules (no network fetch, no binary from elsewhere).
      return root && b && inside(b, path.join(root, 'node_modules')) ? b : null;
    },
  };
}

/** Where a project's environment allowlist lives on this machine (never replicated). */
export function envAllowlistPath(stateDir: string, conversationKey: string): string {
  // Named by a hash of the key, so two keys can never share a file and no key can shape the path.
  return path.join(stateDir, 'project-momentum', 'env-allowlists', `${sha256(conversationKey).slice(0, 32)}.json`);
}

export function readEnvAllowlist(stateDir: string, conversationKey: string): string[] {
  try {
    const v = JSON.parse(fs.readFileSync(envAllowlistPath(stateDir, conversationKey), 'utf8')) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 64) : [];
  } catch { return []; } // @silent-fallback-ok: no allowlist ⇒ only the minimal base environment, the strict side
}

export function writeEnvAllowlist(stateDir: string, conversationKey: string, names: string[]): void {
  const p = envAllowlistPath(stateDir, conversationKey);
  fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 });
  const tmp = `${p}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(names.slice(0, 64)), { mode: 0o600 });
  fs.renameSync(tmp, p);
}

export async function buildChecksRuntime(d: ChecksRuntimeDeps): Promise<{ runner: MomentumCommandRunner; service: MomentumCheckService }> {
  const { SandboxRuntimeRunner } = await import('../feedback-factory/execute/ConfinedRunner.js');
  const { buildSandboxRuntimeSettings } = await import('../feedback-factory/execute/executePolicy.js');
  const { getHostTestRunnerSemaphore, resolveTestRunnerPaths } = await import('../core/hostTestRunnerSemaphore.js');
  const { scrubOutputText } = await import('../core/outputCredentialScrub.js');
  const sandbox = new SandboxRuntimeRunner({ settingsDir: path.join(d.stateDir, 'project-momentum', 'sandbox') });

  const agentHome = path.resolve(path.dirname(d.stateDir));

  const runner = new MomentumCommandRunner({
    selfMachineId: d.selfMachineId,
    ownsConversation: (key) => {
      const t = /^telegram:(\d+)$/.exec(key);
      const owner = d.ownerOf(t ? t[1] : key);
      return owner === null || owner === d.selfMachineId; // no record ⇒ this machine (single-machine or unregistered)
    },
    boundSession: (key) => {
      const t = /^telegram:(\d+)$/.exec(key);
      if (!t) return null; // app conversations have no bound working tree yet
      const topic = Number(t[1]);
      const s = d.runningSessions().filter((x) => x.telegramTopicId === topic).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
      if (!s) return null;
      // Never guess: a session without a stated framework or working directory is couldn't-check.
      return { cwd: s.cwd ?? null, framework: s.framework ?? null, envAllowlist: readEnvAllowlist(d.stateDir, key) };
    },
    ...commandPathGuards(agentHome),
    withTestSlot: async (lane, fileCount, run) => {
      const sem = getHostTestRunnerSemaphore();
      let id: string | null = null;
      try {
        const got = await sem.acquire({ lane, runClass: 'background', fileCount, budgetMs: lane === 'suite' ? 15 * 60_000 : 60_000 });
        // 'fail-open-admit' is the semaphore's own degraded mode (its bookkeeping failed): the run is admitted without a slot.
        if (got.kind === 'acquired') id = got.id;
      } catch {
        return null; // capacity timeout or storm ceiling: only waiting in the queue, never a failed check
      }
      try { return await run(); } finally { if (id) sem.release(id); }
    },
    execute: async (bin, plan, env, timeoutMs) => {
      // Every check runs sandboxed, whatever the session's framework; no sandbox means no run.
      if (!sandbox.available().ok) return null;
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-check-'));
      try {
        const settings = buildSandboxRuntimeSettings({
          workspace: plan.cwd, tmpDir, depsCache: path.join(plan.cwd, 'node_modules'), agentHome,
          publishClone: path.join(tmpDir, 'no-publish-clone'), testRunnerHoldersFile: resolveTestRunnerPaths().holders, homeDir: os.homedir(),
        });
        // Test runs write their JSON report into the check's own temp dir, read back after the run.
        const reportPath = path.join(tmpDir, 'report.json');
        const args = plan.requiresTestCount ? [...plan.args, `--outputFile=${reportPath}`] : plan.args;
        const r = await sandbox.run({ command: shellQuoteArgv([bin, ...args]), cwd: plan.cwd, settings, env: { ...env, TMPDIR: tmpDir }, timeoutMs });
        let report: string | null = null;
        if (plan.requiresTestCount) { try { const st = fs.lstatSync(reportPath); if (st.isFile() && st.size < 20 * 1024 * 1024) report = fs.readFileSync(reportPath, 'utf8'); } catch { report = null; } } // @silent-fallback-ok: no report ⇒ no-tests-ran, never a pass
        return { exitCode: r.exitCode, timedOut: r.timedOut, output: `${r.stdout}\n${r.stderr}`, report };
      } finally {
        try { SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'project-momentum check temp dir' }); } catch { /* @silent-fallback-ok: a leftover temp dir is reclaimed by the OS */ }
      }
    },
    hashFile: (realPath) => {
      try {
        const st = fs.statSync(realPath);
        if (!st.isFile() || st.size > 50 * 1024 * 1024) return null;
        return sha256(fs.readFileSync(realPath));
      } catch { return null; } // @silent-fallback-ok: a missing artifact makes the check couldn't-check, never passed
    },
    scrub: (s) => scrubOutputText(s),
    writeResult: (key, body) => d.writeResult(key, 'origin-runner', body),
    processEnv: process.env,
  });

  const service = new MomentumCheckService({
    enabled: d.enabled,
    holdsLease: d.holdsLease,
    readUnion: d.union,
    runner,
    readDocument: d.readDocument,
    readPr: d.readPr,
    readCiRun: d.readCiRun,
    readMetric: metricCheckReader,
    writeServerResult: (key, body) => d.writeResult(key, 'server', body),
  });
  return { runner, service };
}
