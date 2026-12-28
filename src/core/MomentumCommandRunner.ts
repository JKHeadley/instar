/**
 * The Project Momentum command-check runner (docs/specs/project-momentum-registry-additions.md §5.2).
 *
 * Runs a node's `command` check and records a server-only `check-result` (writerRole `origin-runner`).
 * No session can post a result, and a session's word that a check passed never counts.
 *
 * Rules, in order, for each due node revision:
 * - Origin: only the machine where the node record was written runs it, from its own local copy.
 * - Ownership at fire time: this machine must still own the conversation, before and after the run.
 * - Cadence: one run in flight per node revision (repeat requests join it); at most every 30 minutes.
 *   A durable `started` marker is written before each run, so the floor survives a restart.
 * - A bound, live session with a stated framework and working directory must exist. A working directory that
 *   is, contains, or sits inside the agent home is refused: the sandbox would let a check read its secrets.
 * - The command passes the allowlist policy (MomentumCommandPolicy). Every named path is re-checked against
 *   its real path (symlinks resolved) inside the tree, and the tool runs from the tree's own node_modules/.bin.
 * - Every run is sandboxed (the pinned sandbox runtime, workspace-write confinement). No sandbox: couldn't-check,
 *   never an unsandboxed run, whatever the session's framework.
 * - Every run asks for a host test-runner semaphore slot. A refused or timed-out acquisition is couldn't-check
 *   and doesn't count toward the streak (it was only waiting in the queue).
 * - A pass needs exit 0 and, for a test run, a reported test count above zero with no failures. Exit 0 with no
 *   tests run is couldn't-check (`no-tests-ran`), never a pass.
 * - The artifact is hashed from its real path inside the tree. Output is scrubbed of credentials and clamped.
 */
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import { planCommandCheck, buildCheckEnv, classifyFailure, readTestCount, type PlannedCommand } from './MomentumCommandPolicy.js';

export const COMMAND_MIN_INTERVAL_MS = 30 * 60_000;
export const COMMAND_TIMEOUT_MS = 10 * 60_000;
export const OUTPUT_TAIL_CHARS = 2_000;

/** `report` is the test runner's JSON report file (written into the check's own temp dir), never console output. */
export interface CommandExecution { exitCode: number | null; timedOut: boolean; output: string; report?: string | null }

export interface CommandRunnerDeps {
  selfMachineId: string;
  ownsConversation: (conversationKey: string) => boolean;
  /** The bound, live session for the conversation, or null. `framework` and `cwd` must both be stated. */
  boundSession: (conversationKey: string) => { cwd: string | null; framework: string | null; envAllowlist: string[] } | null;
  /** False for a working directory the sandbox can't keep away from the agent's secrets (the agent home). */
  workspaceAllowed: (cwd: string) => boolean;
  /** The real path of a relative path inside the tree (symlinks resolved), or null when missing or outside it. */
  resolveInTree: (cwd: string, rel: string) => string | null;
  /** The real path of the tool's binary in the tree's own node_modules/.bin, or null. */
  toolBin: (cwd: string, tool: string) => string | null;
  /** Hold a host test-runner slot for the duration of `run`; null when the slot could not be had. */
  withTestSlot: <T>(lane: 'suite' | 'targeted', fileCount: number, run: () => Promise<T>) => Promise<T | null>;
  /** Run the binary in the sandbox; null when the sandbox isn't available (never an unsandboxed fallback). */
  execute: (bin: string, plan: PlannedCommand, env: Record<string, string>, timeoutMs: number) => Promise<CommandExecution | null>;
  hashFile: (realPath: string) => string | null;
  scrub: (text: string) => string;
  writeResult: (conversationKey: string, body: Record<string, unknown>) => { outcome: string };
  processEnv: Readonly<Record<string, string | undefined>>;
  now?: () => number;
}

export interface CommandNode {
  conversationKey: string;
  nodeId: string;
  acceptanceHash: string;
  origin: string;
  check: { type: string; spec: string; artifact?: string };
}

export type RunOutcome =
  | { ran: true; passed: boolean; exitCode: number | null; artifactHash: string }
  | { ran: false; couldNotCheck: string; countsTowardStreak: boolean; recorded: boolean }
  | { ran: false; skipped: string };

/** The spec of a `command` check is a JSON argv array, e.g. ["npx","vitest","run","tests/unit/a.test.ts"]. */
export function parseCommandSpec(spec: string): { argv: string[] } | null {
  try {
    const v = JSON.parse(spec) as unknown;
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? { argv: v as string[] } : null;
  } catch { /* @silent-fallback-ok — a spec that is not JSON is null by contract, the same as a non-argv array; the caller records the check as couldn't-check */ return null; }
}

export class MomentumCommandRunner {
  private inFlight = new Map<string, Promise<RunOutcome>>();
  private lastRunAt = new Map<string, number>();

  constructor(private readonly d: CommandRunnerDeps) {}

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  /** Run (or join) the check for one node revision. `lastResultAt` includes durable `started` markers. */
  run(node: CommandNode, opts: { lastResultAt: number | null } = { lastResultAt: null }): Promise<RunOutcome> {
    const key = `${node.conversationKey}\u0000${node.nodeId}\u0000${node.acceptanceHash}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const p = this.runOnce(node, opts).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, p);
    return p;
  }

  private record(node: CommandNode, body: Record<string, unknown>): boolean {
    try {
      return this.d.writeResult(node.conversationKey, { nodeId: node.nodeId, acceptanceHash: node.acceptanceHash, recordedAt: new Date(this.now()).toISOString(), ...body }).outcome === 'emitted';
    } catch { return false; } // @silent-fallback-ok: an unwritten result is re-derived by the next due run; nothing reads it as passed
  }

  private couldNot(node: CommandNode, reason: string, countsTowardStreak = true): RunOutcome {
    const recorded = this.record(node, { outcome: 'couldnt-check', reason, countsTowardStreak });
    return { ran: false, couldNotCheck: reason, countsTowardStreak, recorded };
  }

  private async runOnce(node: CommandNode, opts: { lastResultAt: number | null }): Promise<RunOutcome> {
    const now = this.now();
    if (node.check.type !== 'command') return { ran: false, skipped: 'not-a-command-check' };
    if (node.origin !== this.d.selfMachineId) return { ran: false, skipped: 'not-origin-machine' };
    const floorKey = `${node.conversationKey}\u0000${node.nodeId}`;
    const last = Math.max(opts.lastResultAt ?? 0, this.lastRunAt.get(floorKey) ?? 0);
    if (last > 0 && now - last < COMMAND_MIN_INTERVAL_MS) return { ran: false, skipped: 'not-due' };
    if (!this.d.ownsConversation(node.conversationKey)) return this.couldNot(node, 'not-owner');
    const session = this.d.boundSession(node.conversationKey);
    if (!session) return this.couldNot(node, 'no-bound-session');
    if (!session.cwd || !session.framework) return this.couldNot(node, 'session-framework-or-cwd-unknown');
    if (!this.d.workspaceAllowed(session.cwd)) return this.couldNot(node, 'workspace-is-agent-home');
    const spec = parseCommandSpec(node.check.spec);
    if (!spec) return this.couldNot(node, 'command-not-an-argv-array');
    const plan = planCommandCheck(spec, session.cwd);
    if (!plan.ok) return this.couldNot(node, plan.reason);
    for (const p of plan.paths) if (!this.d.resolveInTree(plan.cwd, p)) return this.couldNot(node, 'path-missing-or-outside-tree');
    if (!node.check.artifact) return this.couldNot(node, 'no-artifact-named');
    const artifactReal = this.d.resolveInTree(plan.cwd, node.check.artifact);
    if (!artifactReal) return this.couldNot(node, 'artifact-missing-or-outside-tree');
    const bin = this.d.toolBin(plan.cwd, plan.tool);
    if (!bin) return this.couldNot(node, `tool-not-installed:${plan.tool}`);
    const env = buildCheckEnv(session.envAllowlist, this.d.processEnv);
    // Hashed before and after: the sandbox can write to the tree, so the tested content must not change mid-run.
    const hashBefore = this.d.hashFile(artifactReal);
    if (!hashBefore) return this.couldNot(node, 'artifact-missing-or-outside-tree');

    // A durable marker before the run: the 30-minute floor holds across a restart even if the run never finishes.
    this.lastRunAt.set(floorKey, now);
    this.record(node, { outcome: 'started' });
    let exec: CommandExecution | null | undefined;
    try {
      exec = await this.d.withTestSlot(plan.lane, Math.max(1, plan.testFiles.length), () => this.d.execute(bin, plan, env, COMMAND_TIMEOUT_MS)) as CommandExecution | null | undefined;
    } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.checks.runner', primary: 'Run the command check in the sandbox test slot', fallback: 'Record the check as could-not-check (runner-error)', reason: `command runner threw: ${err instanceof Error ? err.message : String(err)}`, impact: 'This command check gives no pass or fail this time; it counts as could-not-check and is retried after the run floor.' });
      exec = undefined;
    }
    if (exec === undefined) return this.couldNot(node, 'runner-error');
    if (exec === null) return this.couldNot(node, 'sandbox-unavailable-or-no-slot', false);
    if (!this.d.ownsConversation(node.conversationKey)) return this.couldNot(node, 'not-owner-after-run');
    const artifactHash = this.d.hashFile(artifactReal);
    if (!artifactHash) return this.couldNot(node, 'artifact-missing-or-outside-tree');
    if (artifactHash !== hashBefore) return this.couldNot(node, 'artifact-changed-during-run');
    if (exec.timedOut) return this.couldNot(node, 'timeout');
    // The count comes only from the runner's report file, never from console output a test could print.
    const reported = plan.requiresTestCount ? (exec.report ? readTestCount(exec.report) : null) : null;
    const tail = this.d.scrub(exec.output.slice(-8_000)).slice(-OUTPUT_TAIL_CHARS);
    if (exec.exitCode === 0) {
      if (plan.requiresTestCount && (!reported || reported.total === 0)) return this.couldNot(node, 'no-tests-ran');
      if (reported && reported.failed > 0) return this.couldNot(node, 'exit-0-with-failed-tests');
      this.record(node, { passed: true, outcome: 'passed', exitCode: 0, artifactHash, testsRun: reported?.total ?? null, outputTail: tail });
      return { ran: true, passed: true, exitCode: 0, artifactHash };
    }
    const cls = classifyFailure(exec.exitCode, tail, reported);
    if (cls !== 'failed') return this.couldNot(node, cls.replace('couldnt-check:', ''));
    this.record(node, { passed: false, outcome: 'failed', exitCode: exec.exitCode, artifactHash, testsRun: reported?.total ?? null, outputTail: tail });
    return { ran: true, passed: false, exitCode: exec.exitCode, artifactHash };
  }
}

/** Quote an argv array for a POSIX shell (the sandbox runner takes one command string). */
export function shellQuoteArgv(argv: ReadonlyArray<string>): string {
  return argv.map((a) => (/^[A-Za-z0-9_./:=@%+-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`)).join(' ');
}

export function sha256(buf: Buffer | string): string { return crypto.createHash('sha256').update(buf).digest('hex'); }
