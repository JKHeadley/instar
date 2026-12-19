# Side-Effects Review — Telegram Grant Test Clock Group

**Version / slug:** group-telegram-grant-test-clock
**Change class:** no-behaviour-change — only the Telegram delivery tests simulate elapsed time. The production clock, worker and delivery rules are unchanged.

## What this composition holds

One test change. The member record is telegram-grant-test-clock.md. Its only code file is tests/unit/telegram-origin/late-capacity.test.ts.

## Decision points

Two cases advance time before permission is requested. One advances time after permission is consumed. The latter checks consumption succeeded and the send was blocked.

## Self-action

unbounded-self-action: none. The test adds no retry, loop or scheduled work.

## Signal vs authority

The test observes the real grant decision and substitutes the network.

## Multi-machine posture

The clock change stays in the test process. No install is needed.

## Rollback cost

Revert the test change and its records together.

## Seen before

- **Searched:** The Telegram delivery test history and earlier clock changes in upgrades/side-effects.
- **Found:** 2026-11-18 telegram-late-capacity and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** The first established when permission to send expires. The second replaced polling delays in account tests. Here three delivery cases advance the caller clock after real replies.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The reviewer verified that the three checks retain the real results and that cleanup restores the clock even if closing the worker fails.
