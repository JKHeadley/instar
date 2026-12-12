# Side-Effects Review — The telegram-origin routes test is split in two

**Version / slug:** `origin-routes-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: telegram-origin-routes took 70 to 72 s in every Studio full run after 14:32 PT on 11 Dec, about 35 s in 28 runtime opens each waiting a real 1.25 s quiet window and about 31 s in one case waiting a real 30 s retry backoff, all in one file — surface: tests/integration/telegram-origin-routes.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

appHarness, browserHarness and the two shared hooks move unchanged into tests/helpers/telegramOriginRoutesHarness.ts; each test file calls registerOriginRoutesHooks() at module level. The pacing case ("paces an uncharged local refusal") and the last two cases move to tests/integration/telegram-origin-held-recovery-http.test.ts; the original keeps its other 25 active and 5 skipped cases. In tests/unit/test-fixed-wait-ratchet.baseline.json the one counted wait moves from the old file name to the new one; the total stays the same.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

None: every case appears once, with the same waits and assertions.

## 3. Level-of-abstraction fit

The waits are real intervals in src (the runtime's 1.25 s quiet window, a 30 s retry backoff); shortening them would need src options, so this tests-only car only splits.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The harness module's variables are reset by each file's hooks, and each test file runs in its own module instance. The fixed-wait ratchet sees the same total.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same cases in two files the test line can run in parallel.

## Screen

run-592 (Mini, 11 Dec evening): GREEN-FOCUSED, tsc 0, lint 0; telegram-origin-routes 34.2 s (Turns 1ec2309f).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 359e94d6-c275-4dd4-a7c3-10518c98051d, harm-only, one round: "CONCUR on exact tree 1801559ed779ae08a6cb066e03b034822dd11918. The extracted runtimes array, worker URL and signing key are module-scoped, but Vitest's default per-file isolation gives each test file its own module instance ... I found no concrete harm."
