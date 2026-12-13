# Side-Effects Review — pre-push smoke discovery timing line

**Version / slug:** `pre-push-discovery-timing`
**Date:** `2026-12-13`
**Author:** `Echo`
**Change class:** no-behaviour-change — the pre-push smoke hook prints one added diagnostic line with discovery time and counts, and every test selection, cap, exit code and existing message stays the same.
**Side effects:** each local pre-push smoke run prints one more stdout line, PRE_PUSH_SMOKE_DISCOVERY, before any test starts, and nothing reads that line or stores it.
**Second-pass reviewer:** Project Momentum (Codex)

## Summary of the change

Partial rebuild of PR #3957 (original commit 98b314aa, "chore(test): report smoke listing time and selection size") on landed main 5be3008f, measurement part only. Main has since replaced the old selector with a direct path for shared inputs and a static breadth check, so the original selector edits are not carried. This rebuild does not retire #3957.

`scripts/lib/pre-push-scope.mjs` gains `createDiscoveryReporter({ now, log })`: it reads a monotonic clock (`performance.now()`) when created and, on the first `report(outcome, counts)` call only, prints `PRE_PUSH_SMOKE_DISCOVERY mode=<undetermined|direct|related> outcome=<no-changes|broad-skip|zero-tests|discovery-failed|selected> elapsed_ms=<n> changed=<n|unavailable> files=<n|unavailable> cases=<n|unavailable>`. Any value outside that fixed vocabulary prints as `undetermined`, `discovery-failed` or `unavailable`, so no file name, error text, environment value or command text can reach the line.

`scripts/pre-push-smoke.mjs` creates the reporter at startup and calls it at each existing selection outcome, directly before that outcome's existing message: changed-file read failure, no changes, the early changed-file cap skip, the static breadth skip, the post-listing file cap skip, zero test files, the three unusable-listing exits (in both listings), the case cap skip, zero test cases, and the selected outcome directly before `runAffectedSmoke`. Timing therefore stops before any test runs. The mode is set once the direct or related path is chosen.

## Seen before

- Searched: git history of scripts/pre-push-smoke.mjs and scripts/lib/pre-push-scope.mjs for listing timing and selection size reporting.
- Found: 2026-11-26, PR #3957 commit 98b314aa added a PRE_PUSH_SMOKE_LISTING line inside the old selector, never landed.
- Differs: this rebuild reports from a separate helper on the current selector, drops the exit-handler fallback so each run reports exactly once from its outcome, adds a zero-test and failure distinction with unavailable counts, and changes no selector code.

## Decision-point inventory

- None added or changed. The reporter is called beside existing decisions and returns nothing that a decision reads.

## 1. Over-block

None. No exit code, condition or early return was added or moved; the reporter cannot throw on its inputs (counts and outcome are coerced to the fixed vocabulary).

## 2. Under-block

None. The same selection, caps and failure exits run as before.

## 3. Level-of-abstraction fit

The formatting and once-only rule live in the existing helper module beside the other pure smoke helpers, so they are testable with an injected clock and logger. The script only places calls at its existing outcomes.

## 4. Signal vs authority compliance

Signal only: one human-read stdout line. No gate, verdict, retry or CI step parses it (no consumer of `PRE_PUSH_SMOKE_DISCOVERY` exists in scripts, src or .husky).

## 4b. Judgment-point check

No judgment: fixed outcome labels at existing code points.

## 5. Interactions

- The existing `PRE_PUSH_SMOKE_RESULT=VERIFY` line and all other messages are unchanged and still printed.
- An uncaught exception (for example a temp directory failure) exits without the line, as before; such a run is not a normal selection outcome.

## 6. External surfaces

One added stdout line from a local developer hook. No routes, config, persisted state or telemetry.

## 7. Multi-machine posture

Local to the machine running the pre-push hook. Nothing replicated.

## 8. Rollback cost

Revert the commit. No state or migration.

## Conclusion

Measurement only, narrow, no gate behaviour change. Ready for the separate screen and review.

## Evidence pointers

- `tests/unit/scripts/pre-push-discovery-timing.test.ts` (written, not run in this rebuild): reporter timing with an injected clock, once-only reporting, unavailable versus zero counts, vocabulary clamping, and script runs with fake git and npx on PATH for a related discovery failure (exit 1 and VERIFY message kept), a broad skip before any listing, direct zero tests, and a successful selection reported once before the fake test run starts. No push and no real Vitest run.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 7029097e42. I compared the hook with 5be3008f. The existing listing calls, selection rules, limits and exit decisions remain intact. The diagnostic uses a monotonic clock, distinguishes absent counts from zero and runs before test execution. Tests use synthetic command results for failed discovery, early skip, no tests and successful selection. Execution remains pending. This covers only measurement from #3957.
