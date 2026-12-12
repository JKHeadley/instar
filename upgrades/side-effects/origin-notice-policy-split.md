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

One counted fixed wait (the 150 ms settle after a suppressed notice) moves with its case, so tests/unit/test-fixed-wait-ratchet.baseline.json moves one count from telegram-origin-notice-policy (2 to 1) to telegram-origin-notice-suppression (0 to 1); the total stays 337. The first version missed this and failed the ratchet in the group's full run (#4599, 21:14 PT 11 Dec).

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

v1 screen: run-585 (Mini, ended 17:25:11 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0 (Turns a76001d0). v2 changes only the fixed-wait baseline JSON (one count moved, total 337) and this file; a port of the ratchet counter over the group on main 41065bb9 shows zero files over. The group's full run #4599 (21:14 PT) failed only that ratchet.

## Second-pass review

**Reviewer:** Scaling the test line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 1b7444e7-6838-4cca-ac72-40dcb55fe7e4, harm-only, one round: "CONCUR on exact tree 79e4b1510ec3555489ffd1348d9062e3b91fa4f1. The 150 ms settle is present in the moved suppression test, and the baseline now assigns that one count to the new file while reducing the old file by one (2→1 and 0→1). The aggregate remains 337, so the ratchet tracks the wait at its new location without granting extra budget."
