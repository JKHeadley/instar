# Side-Effects Review — Codex version probe gets a 10x deadline in tests

## Summary of the change

`tests/vitest-setup.ts` sets `INSTAR_CODEX_VERSION_PROBE_SCALE=10` for every test file, unless the file or the runner already set it. The line sits after the setup's `INSTAR_*` environment scrub, which would otherwise delete it. Test runners then give the Codex `--version` probe 20 seconds instead of 2. This is a test-only change (PR #4362, head 967dace1). No product code, test selection, coverage threshold, runner configuration or dependency changes.

Motivation, kept separate from proof. Observed (motivating, untraced): a group-08 Mini screen failed in ProjectRoundExecution with no probe timing recorded. Demonstrated (controlled, Mini): with the fixture's `--version` answer delayed 3 s, a traced run without this change read a 2000 ms deadline, cached an unreadable version and launched the wrong model (29/31). With this change it read scale 10, a 20000 ms deadline and the right model (31/31; codexCapabilities 23/23).

## 1. Over-block

None. The setting only lengthens a deadline inside test processes. It refuses nothing.

## 2. Under-block

A genuinely wedged Codex fixture now takes up to 20 s instead of 2 s to fail in a test. Tests that assert the production deadline or wedged-process behaviour set the scale to 1 for their own run, and still pass (codexCapabilities 23/23 with explicit scale=1 cases). The production deadline is unchanged.

## 3. Level-of-abstraction fit

The shared test setup is the one place every test file passes through, so the setting reaches every file without per-file edits. Files that set the variable themselves keep their own value.

## 4. Signal vs authority compliance

Not applicable: no gate, sentinel or decision point is added or changed.

## 5. Interactions

Reviewed together with #3645 (approval-request delivery) on base 22bbc7ac: the combined projection 9c61eeba (tree 4b814c14) changes seven test paths. #3645's six approval tests do not read the Codex probe scale. The installed group classifier flags only `tests/vitest-setup.ts` (harness path), with no added skips and no removed tests.

## 6. External surfaces

None. Nothing ships to agents; the file is test setup only.

## 7. Rollback cost

Delete the 16 added lines in `tests/vitest-setup.ts`. No state, migration or config to undo.

## Conclusion

Safe to compose. Evidence: exact-head member screen of 967dace1 (receipt 4ef161be: 536 passed, 0 failed, 0 skipped); breadth screen 634/634 (receipt b5f3f330); controlled timeout proof (receipt b214963b, trace a9d63311).

## Second-pass review

**Reviewer:** Token Pacing (echo-token-pacing), independent cumulative review, 2026-12-06 07:28–07:29 Pacific

Verdict: concur with the cumulative test and harness change on base 22bbc7acd034c6a4d122b16a6d04ed460981fc79, head 9c61eeba987e20b27c53d689bf7bb05afa7b2c3f, tree 4b814c146d7d3a8495f8b7834fc10ca2b244b5e0. The reviewer did not author either member or the composition. Findings: the setting applies after inherited settings are stripped; the production deadline remains unchanged and existing tests verify that deadline and wedged-process behaviour; a genuinely stuck fixture can take longer to fail; no change to test selection, coverage thresholds, runner configuration or dependencies. Full review: `.instar/state/handoffs/verifier-resilience-20261204/4362-after-direct-19-review/independent-cumulative-review.md` in the agent home, SHA-256 c70be7bcb770c4c61cf2e2874c155418b5f70e54a472ace73a500697ebc43cb5.

## Evidence pointers

- PR #4362, source head 967dace11980893c746099a4e4bd3d41ca1156cf.
- Member receipt 4ef161be; breadth receipt b5f3f330; controlled receipt b214963b with trace a9d63311.
