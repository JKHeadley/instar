# Side-Effects Review — the vitest setup drops every inherited GIT_* variable before tests run

**Version / slug:** `vitest-setup-git-env-all`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper gitenv2)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (8510881d)

## Summary of the change

`tests/vitest-setup.ts` deleted only five git variables (`GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`, `GIT_COMMON_DIR`) in each test worker. #4471 (938e4ba8) strips every `GIT_*` name only inside the pre-push smoke runner. Two pre-push paths start vitest without that runner: the full-suite path (`npm run test:push`) and `scripts/pre-push-e2e-scope.mjs`. On those, any other name git exports to a hook (`GIT_PREFIX`, `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT`, `GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_NAMESPACE` and others) still reached a test that runs git in a temp repository. The five deletes become one loop that deletes every `process.env` key starting with `GIT_`. The test git identity (`GIT_AUTHOR_NAME` and the other three) is set later in the same file, so it is set again. `tests/unit/vitest-setup-git-env-strip.test.ts` gains one case: every remaining `GIT_*` key must be one of the four identity names. Tests only; no product code.

## Decision-point inventory

None in product code. The test worker environment loses every inherited `GIT_*` name.

## 1. Over-block

A developer who sets `GIT_CONFIG_GLOBAL` or `GIT_CONFIG_NOSYSTEM` in their shell to isolate git config loses that inside tests; tests then read the normal global config, as they already do in CI. No test reads those names. A parent-supplied author identity is replaced by the test identity, which is more hermetic.

## 2. Under-block

A setup file runs in workers only, so globalSetup and the vitest main process on the push and e2e paths are still not covered (the smoke path is covered by #4471). `vitest.contract.config.ts` has no setup file and is on no pre-push path; unchanged. `tests/helpers/git-test-env.ts` `sanitizedGitEnv()` still lists five names; it builds from `process.env`, which no longer holds any other `GIT_*` name.

## 3. Level-of-abstraction fit

The one setup file that the unit, integration, e2e and push configs all load, replacing a hand list with the whole prefix.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

Tests that set `GIT_DIR` or `GIT_AUTHOR_NAME` themselves save and restore inside the test, after setup ran; unaffected. `tests/unit/supertest-retry-alias.test.ts` and `tests/unit/mac-desktop-helper-budget.test.ts` read this file's text; neither assertion changes. `tests/vitest-setup.ts` is a shared smoke input, so the smoke tier widens for this change.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test harness, host-local.

## 8. Rollback cost

Revert the commit. No state.

## Screen

mgitenv2 GREEN-FOCUSED (Turns 7fa67fc5). `tests/vitest-setup.ts` runs for every test, so a focused screen cannot prove it; this car's real proof is its full run.

## Class-Closure Declaration

The class is "a git hook's exported GIT_* variables reach tests that run git, so a test can act on the real repository being pushed". #4471 closed it for the pre-push smoke runner. This change closes it inside every test worker on every config that loads `tests/vitest-setup.ts` (unit, integration, e2e, push), which covers the full-suite and pre-push-e2e paths named as #4471's follow-up. Remaining member: globalSetup and the vitest main process on the push and e2e paths, which a worker setup file cannot reach.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 8510881d, harm-only, one round: "clearing every inherited GIT_* prevents Git directory/index/config overrides from steering test subprocesses into another repository; the four test identity variables are restored afterward."
