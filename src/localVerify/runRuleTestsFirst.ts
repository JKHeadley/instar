/**
 * Rule tests first (spec docs/specs/local-verify-rule-tests-first.md): a bounded, diagnostic-only
 * run of the merged tree's `tests/rule-tests.json` before the full lanes. Modeled on
 * runFocusedPreflight: the same private temp/tmux directories, isolated process group and
 * quiescence check. It has no path to a pass: the full lanes still decide green.
 */
import { PreflightCleanupError, groupNotQuiescentReason } from './runFocusedPreflight.js';
import path from 'node:path';
import type { OrchestratorSeams } from './orchestrator.js';
import type { RuleTestsEvidence } from './record.js';
import { readUnhandledErrors } from './unhandledErrorsReporter.js';
import { preflightAssertionFailures, repeatedFailedFile } from './preflight.js';
import { RULE_TESTS_LIMITS, RULE_TESTS_LIST_PATH, selectRuleTests } from './ruleTestsFirst.js';


export interface RuleTestsFirstInput {
  seams: OrchestratorSeams;
  /** The run worktree: the merged tree the list is read from and the tests run in. */
  runDir: string;
  reportsDir: string;
  binDir: string;
  baseEnv: NodeJS.ProcessEnv;
  baseSha: string;
  headSha: string;
  /** The configured mode. Slice 1: 'enforce' behaves exactly like 'observe' (record only). */
  mode: 'observe' | 'enforce';
  startedAtMs?: number;
  /** True when the change edits tests/rule-tests.json. */
  listChanged: boolean;
  reporter: string | null;
  /** The parent active-work clock, already extended by exactly RULE_TESTS_LIMITS.totalMs. */
  activeRemainingMs(): number;
  onPid(pid: number): void;
}

export async function runRuleTestsFirst(i: RuleTestsFirstInput): Promise<RuleTestsEvidence> {
  const { seams, runDir, reportsDir, binDir } = i;
  const t0 = i.startedAtMs ?? seams.now();
  const evidence: RuleTestsEvidence = {
    // Enforcement (ending a run on a stable red) lands with the red mark and tombstone in slice 2;
    // until then an 'enforce' setting is recorded as configured and only observed.
    mode: i.mode, enforced: false, outcome: 'skip', reason: 'indeterminate', elapsedMs: 0,
    listLength: 0, filesRun: [], truncated: false, listChanged: i.listChanged,
    headSha: i.headSha, baseSha: i.baseSha,
  };
  const artifacts: string[] = [];
  const finish = (outcome: RuleTestsEvidence['outcome'], reason: string): RuleTestsEvidence => {
    evidence.outcome = outcome;
    evidence.reason = reason;
    evidence.elapsedMs = Math.min(RULE_TESTS_LIMITS.totalMs, Math.max(0, seams.now() - t0));
    return evidence;
  };
  const deadline = () => Math.min(
    RULE_TESTS_LIMITS.totalMs - (seams.now() - t0) - RULE_TESTS_LIMITS.teardownReserveMs,
    i.activeRemainingMs() - RULE_TESTS_LIMITS.teardownReserveMs,
  );
  const step = async (name: string, args: string[], report: string) => {
    const ms = deadline();
    if (ms <= 0) return { status: null, timeout: true };
    artifacts.push(report);
    const temp = seams.fs.mkdtemp('lv-tmp-');
    const tmux = seams.fs.mkdtemp('lv-tmux-');
    const errors = `${report}.errors.json`;
    if (i.reporter) artifacts.push(errors);
    const env = { ...i.baseEnv, TMPDIR: temp, TMUX_TMPDIR: tmux,
      ...(i.reporter ? { LOCAL_VERIFY_UNHANDLED_ERRORS_FILE: errors } : {}) };
    let r;
    try {
      r = await seams.exec(path.join(binDir, 'vitest'), args, {
        cwd: runDir, env, deadlineMs: Math.max(1, ms), isolatedGroup: true, onPid: i.onPid,
      });
    } finally {
      // A failed temp cleanup leaves a possible test side effect: do not start full lanes.
      try { await seams.fs.removeTree(temp); await seams.fs.removeTree(tmux); }
      catch (e) { throw new PreflightCleanupError(`rule-tests ${name}: temporary files could not be removed: ${String(e)}`); }
    }
    if (r.quiescent !== true) throw new PreflightCleanupError(`rule-tests ${name}: ${groupNotQuiescentReason(r)}`);
    return { status: r.status, signal: r.signal, aborted: r.aborted, timeout: r.deadlineKilled,
      report: seams.fs.readFile(report), errors: i.reporter ? readUnhandledErrors(seams.fs.readFile(errors)) : null };
  };
  const runArgs = (report: string, files: readonly string[]) => ['run', '--config', 'vitest.push.config.ts', '--allowOnly=false',
    '--reporter=json', ...(i.reporter ? [`--reporter=${i.reporter}`] : []), `--outputFile.json=${report}`, ...files];
  try {
    const sel = selectRuleTests(seams.fs.readFile(path.join(runDir, RULE_TESTS_LIST_PATH)),
      (file) => seams.fs.exists(path.join(runDir, file)));
    evidence.listLength = Math.min(sel.listLength, 10_000);
    if (!sel.ok) return finish('skip', sel.reason);
    evidence.filesRun = sel.files;
    evidence.truncated = sel.truncated;

    const firstReport = path.join(reportsDir, 'rule-tests-first.json');
    const first = await step('first-run', runArgs(firstReport, sel.files), firstReport);
    if (first.timeout) return finish('timeout', 'first-run-timeout');
    if (first.status === null || first.signal || first.aborted) return finish('error', 'first-run-interrupted');
    const firstFailed = preflightAssertionFailures(first.report ?? null, runDir, sel.files);
    if (!firstFailed) return finish('error', 'first-report-indeterminate');
    if (first.status === 0 && firstFailed.length === 0) return finish('pass', 'first-run-green');
    if (first.status === 0 || firstFailed.length === 0) return finish('error', 'first-status-report-mismatch');
    if (first.errors !== 0) return finish('error', 'first-unhandled-unknown-or-nonzero');

    // Retry only the listed files that reported an assertion failure.
    const retryReport = path.join(reportsDir, 'rule-tests-retry.json');
    const retry = await step('retry', runArgs(retryReport, firstFailed), retryReport);
    if (retry.timeout) return finish('timeout', 'retry-timeout');
    if (retry.status === null || retry.signal || retry.aborted) return finish('error', 'retry-interrupted');
    const retryFailed = preflightAssertionFailures(retry.report ?? null, runDir, firstFailed);
    if (!retryFailed) return finish('error', 'retry-report-indeterminate');
    if (retry.status === 0 && retryFailed.length === 0) return finish('pass', 'retry-green');
    if (retry.status === 0 || retryFailed.length === 0) return finish('error', 'retry-status-report-mismatch');
    const repeated = repeatedFailedFile(firstFailed, retryFailed, first.errors ?? null, retry.errors ?? null);
    if (!repeated) return finish('error', 'not-stable-assertion-red');
    evidence.repeatedFailedFile = repeated;
    return finish('red', 'observed-stable-red');
  } finally {
    for (const artifact of artifacts) {
      try { await seams.fs.removeTree(artifact); }
      catch (e) { throw new PreflightCleanupError(`rule-tests report cleanup failed: ${String(e)}`); }
    }
    const elapsed = Math.max(0, seams.now() - t0);
    evidence.elapsedMs = Math.min(RULE_TESTS_LIMITS.totalMs, elapsed);
    if (elapsed > RULE_TESTS_LIMITS.totalMs) {
      evidence.outcome = 'timeout';
      evidence.reason = 'aggregate-timeout';
      delete evidence.repeatedFailedFile;
    }
  }
}
