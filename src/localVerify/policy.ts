/**
 * The optional focused preflight cannot loosen full-suite merge criteria.
 * The fixed policy local-verify runs under (spec local-verify-merge-authority.md §2).
 *
 * Deadlines are constants reviewed at Acceptance, never derived from a run's own
 * history. `policyHash` covers everything a record's verdict depends on (lanes,
 * inventory rules, harness globs, toolchain list, deadlines): a journal entry
 * written under a different policy is not trusted at boot and is re-verified.
 */

import crypto from 'node:crypto';
import { LANES, INVENTORY_INCLUDE, INVENTORY_EXCLUDE, type LaneName } from './inventory.js';
import { HARNESS_GLOBS, TOOLCHAIN_PACKAGES, TOOLCHAIN_SCOPES } from './harnessClassifier.js';
import { PREFLIGHT_LIMITS } from './preflight.js';

const MIN = 60_000;

export interface LocalVerifyDeadlines {
  fetchMs: number;
  npmCiMs: number;
  /** Build plus every lint step, shared. */
  buildLintMs: number;
  lanes: Record<LaneName, number>;
  /** Overall active-work deadline, excluding only slot / single-flight waits. */
  totalActiveMs: number;
  /** Small bookkeeping git steps (merge-tree, commit-tree, worktree add, diff, status). */
  gitStepMs: number;
}

export const LOCAL_VERIFY_DEADLINES: Readonly<LocalVerifyDeadlines> = Object.freeze({
  fetchMs: 5 * MIN,
  npmCiMs: 10 * MIN,
  buildLintMs: 15 * MIN,
  // Hang limits, not speed targets: the two-worker unit lane measured about 43 minutes on 2026-12-10.
  // On 2026-12-15 the 45-minute integration limit cut off a run with one file left.
  lanes: Object.freeze({ unit: 60 * MIN, integration: 60 * MIN, e2e: 60 * MIN }),
  totalActiveMs: 120 * MIN,
  gitStepMs: 2 * MIN,
});

export const LOCAL_VERIFY_LIMITS = Object.freeze({
  /** Wait in place for a foreign full suite before lane 2 or 3, then re-queue. */
  waitInPlaceMs: 30 * MIN,
  /** Poll interval while waiting in place. */
  holderPollMs: 30_000,
  queueCap: 10,
  /**
   * PRs labelled `merge-throughput` may queue past `queueCap` by at most this many: a full
   * queue of ordinary PRs must not keep out the work that speeds the queue up (2026-10-26:
   * two labelled PRs answered queue-full for hours, so their priority never applied).
   */
  throughputOverflow: 5,
  /**
   * Isolation re-run (Throughput budget, evidence-per-run "known-flaky"): a lane whose ONLY
   * problem is 1..N failed files re-runs exactly those files, one at a time: once, or
   * `isolationRerunImportRelatedPasses` times for an import-related file whose failed tests
   * `main` has shown flaky (spec local-verify-import-related-rerun.md). More than N failed
   * files is a real break (no re-run). The cap across a whole verify is `isolationRerunBudget`.
   * N equals that budget (was 3): one shared cause, such as a loaded machine, hits several files
   * at once, and a cap of 3 refused exactly that case (Studio main a53ed93f, 12 Dec 2026: five
   * integration files, none re-run; Chief 12:02). A real break still fails, because a file clears
   * only by passing alone, and the whole-verify budget still bounds the cost.
   */
  isolationRerunMaxFiles: 6,
  /**
   * The alone re-run budget shared by every lane of one verify. It counts FILES: a named retry
   * of one file costs 1 however many of its tests failed. Was 3, shared with the per-lane cap
   * above: on main adc2966c (2026-12-10) one unit file's 3 failed tests spent it all and three
   * integration files that failed on timing got no re-run, so main was red (Chief 53556791).
   * Was 6: on main 126956c6 (2026-12-23) three re-run files passed and four unit files that failed
   * on time limits got none, so a 48-minute check was lost. At most FLAKY_RETRIED_MAX (record.ts):
   * a record names no more files than that, and a longer list would be cut without a word.
   */
  isolationRerunBudget: 10,
  /** Consecutive solo passes, each by name, that clear an import-related file with main evidence. */
  isolationRerunImportRelatedPasses: 3,
  /**
   * The e2e lane runs as this many vitest shards at once (spec "Parallel lanes"). Each
   * shard has its own TMPDIR and tmux server. Measured on the Studio 2026-10-22: one
   * e2e process 23-25 min; two shards 11 and 20 min, beside the other two lanes.
   */
  e2eShards: 3,
  /**
   * The integration lane runs as this many processes (spec "Balanced shards"). Each has its
   * own TMPDIR and tmux server, and stays at one worker inside, so the in-process port-reuse
   * race the single worker avoids cannot cross processes.
   */
  integrationShards: 2,
  /** Unit-lane workers while the lanes run at once (pinned in the lane's env). */
  unitWorkersParallel: 4,
  /** Oldest queued entry waiting longer than this (capacity waits included) raises `local-verify:starved`. */
  starvedAfterMs: 3 * 60 * MIN,
  /** Automatic re-runs of an `error` outcome. */
  errorAutoRetries: 1,
  keepFailedWorktrees: 3,
  /** Records are kept while the PR is open plus this long. */
  retentionAfterCloseMs: 14 * 24 * 60 * MIN,
  journalCap: 500,
  auditRotateBytes: 5 * 1024 * 1024,
  auditKeepFiles: 10,
  /** Grace between SIGTERM and SIGKILL of a cancelled run's process group. */
  cancelGraceMs: 10_000,
});

/**
 * Bounds of the import-related re-run rule (spec local-verify-import-related-rerun.md, Limits).
 * Every one is a record, store or wire bound; passing one only ever makes a file ineligible.
 */
export const IMPORT_RELATED_RERUN = Object.freeze({
  /** Failed test names kept on one `flakyRetried` entry; a file with more failed tests is ineligible. */
  recordNames: 20,
  /** Main-flaky test names kept per file in the history and offered per file (two runs' worth). */
  namesPerFile: 40,
  /** A test name longer than this is left out whole, never shortened (the peer parser's path bound). */
  nameChars: 300,
  /** A stored failure line (bounded with its disclosure). */
  lineChars: 400,
  /** Files offered on the wire (the peer parser's existing refusal threshold). */
  wireFiles: 200,
  /** The serialized isolation input, in UTF-8 bytes (the server's body limit is 12 MB). */
  wireBytes: 8 * 1024 * 1024,
  /** One named failure's whole message in the run log. */
  failureFullChars: 8000,
  /** A solo run's failure text in the failure detail (the helper's disclosure counts inside it). */
  rerunMessageChars: 1000,
  /** Run logs are kept this long: the full-output pointers rest on them (the review reads 14 days). */
  runLogKeepMs: 30 * 24 * 60 * MIN,
  /** Refusal entries of one kind on a `run-detail` audit line (the true count rides beside them). */
  auditRefusals: 10,
});

export const LOCAL_VERIFY_IDENTITY = Object.freeze({ name: 'local-verify', email: 'noreply@local' });

function stable(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
}

export function computePolicyHash(): string {
  const policy = {
    lanes: LANES,
    inventoryInclude: INVENTORY_INCLUDE,
    inventoryExclude: INVENTORY_EXCLUDE,
    harnessGlobs: HARNESS_GLOBS,
    toolchain: { packages: TOOLCHAIN_PACKAGES, scopes: TOOLCHAIN_SCOPES },
    deadlines: LOCAL_VERIFY_DEADLINES,
    e2eShards: LOCAL_VERIFY_LIMITS.e2eShards,
    integrationShards: LOCAL_VERIFY_LIMITS.integrationShards,
    unitWorkersParallel: LOCAL_VERIFY_LIMITS.unitWorkersParallel,
    preflight: PREFLIGHT_LIMITS,
  };
  return crypto.createHash('sha256').update(stable(policy)).digest('hex');
}
