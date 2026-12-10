# Side effects: the scan list covers every test that walks the tree

Rung 3 (a failure found only at the end of a full run). The pre-run Mini screen runs every file in `tests/whole-src-scan-tests.json` on every screen, because these tests list folders instead of importing the code a change touches, so no import-based selection reaches them. On 9 Dec 2026 `tests/unit/test-socket-path-ratchet.test.ts` failed #4459's full run; it walks `tests/` and was not on the list, so the screen never ran it.

## Summary
Adds 11 test files that walk the repository to the list: 8 unit tests (walking `tests/`, `scripts/`, the repo root, or `git ls-files`) and 3 that walk `src/` from the integration and e2e lanes (`tests/integration/migration-guarantee`, `tests/e2e/level1-reader-release-alive`, `tests/e2e/session-pool-pair-activation-alive`). About 20 Studio file-seconds more per screen. Data only: no code changes.

## Over-block
None. The list only adds files to a pre-run screen; it never decides a full run's verdict.

## Under-block
None added. Tests that walk only `dashboard/console`, `skills/`, `packages/` or `docs/` are left out (the screen leaves console tests out under the console gate); they can be added the same way if one ever fails a full run.

## Fit
One JSON file.

## Self-action
None.

## Signal and authority
Unchanged: the ratchet test checks only that each listed file exists, appears once, and that `pipeErrorGuard` is listed.

## Data and state
None.

## Rollback
Revert this commit.

## Screen

Mini run-461 (groups A+B together, Turns 96c86fe6): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 39e5f97e-c056-4674-87ed-32dda0873c17, harm-only, one round: "B: CONCUR. The 11 additions only make tree-walking tests run in focused screens; I see no named machine, data, credential, person, or money harm."
