# Side-Effects Review — The telegram-origin notice policy test is split in two

**Version / slug:** `origin-notice-policy-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: telegram-origin-notice-policy took 95 to 107 s in all 22 Studio full runs on 11 Dec, 16 cases each waiting out a real five-second config refresh one after another in one file — surface: tests/e2e/telegram-origin-notice-policy.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

The boot harness (worker compile in beforeAll, per-case cleanup in afterEach, boot()) moves unchanged into originNoticeHarness() in tests/helpers/originNoticeBoot.ts, which each of the two test files calls once at module top level. Eight cases stay in tests/e2e/telegram-origin-notice-policy.test.ts; eight move to tests/e2e/telegram-origin-notice-suppression.test.ts.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

None: the same cases, each once, with the same waits and timeouts.

## 3. Level-of-abstraction fit

The time is a fixed five-second config refresh inside src (TelegramOriginBoot refreshConfig); shortening it would need a src option, so this tests-only car only splits. A later src car could add a refresh-interval option for tests.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

Each file compiles its own origin workers (about one more second in total). Hooks register from the helper module, as tests/helpers/conversation-graph-runtime.ts already does. The two names do not contain one another.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same 16 cases in two files the test line can run in parallel.

## Screen

run-585 (Mini, ended 17:25:11 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0 (Turns a76001d0).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 76ca1294-ec8e-4a59-97c9-e96933d70a00, harm-only, one round: "CONCUR on exact tree 0dc93af8e98427d5782b905f6a7e84e8e07cd61f. The helper is invoked synchronously at module top level in each test file, so its beforeAll/afterEach hooks register in that file's root suite before the describe blocks register their tests. ... the two beforeAll compilations do not collide."
