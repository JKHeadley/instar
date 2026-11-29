# Side-Effects Review — live graph fixture retries a build changed mid-snapshot

**Version / slug:** `graph-live-fixture-deflake`
**Date:** `2026-11-28`
**Author:** `echo (Telegram Parity; flaky-file repair owner assigned by Throughput, due 2026-11-30 18:00 PT)`
**Second-pass reviewer:** `Codex CLI, read-only, different model family (see Second-pass review)`

## Summary of the change

Test-only. `tests/helpers/conversation-graph-frozen-dist.mjs`: `freezeGraphDist` now goes through `retryChangedSnapshot` (up to 4 attempts, 60 s budget checked before and after each wait, waits of 2, 4 and 6 s), which retries only `fixture-build-changed-during-snapshot`; each attempt is a fresh copy held to the unchanged consistency checks, and a failed attempt's copy is removed before the next. The error now carries `fixtureRelativeModule` (the first changed path, from `firstChange`), which the live server already prints as `module=`. New unit test `tests/unit/conversation-graph-frozen-dist-retry.test.ts` (11 cases, including a real copy changed mid-snapshot).

Evidence for the cause: 11 failed-then-passed runs and 2 outright failures of `tests/e2e/conversation-graph-live-fixture.test.ts` in the week of 22-28 November, all `live-fixture-exited-1: fixture-build-changed-during-snapshot`; the latest on the M5 at 19:10 PT on 28 November.

## Decision-point inventory

None in shipped code. The test fixture decides whether to retry its own snapshot.

## 1. Over-block

Not applicable; no product behaviour changes.

## 2. Under-block

The consistency check is unchanged per attempt. As before, a writer that pauses with a half-written build for a whole attempt could pass it; this change does not widen that.

## 3. Level-of-abstraction fit

Retried at the snapshot helper, the one place that knows the failure is a moving build.

## 4. Signal vs authority compliance

Not applicable (test code).

## 4b. Judgment-point check

None.

## 5. Interactions

Adds at most about 12 s of waits plus up to three extra copies inside the e2e test's 180 s startup wait; the 60 s retry budget keeps a final copy, cleanup and server start inside it.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — test code only.

## 7. Multi-machine posture

Not applicable.

## 8. Rollback cost

Revert the two test files.

## Evidence pointers

- `tests/unit/conversation-graph-frozen-dist-retry.test.ts`: 11 of 11 on the M5.
- The e2e file itself runs on the Studio or Laptop (the M5 runs no e2e by hand); requested with the handoff.

## Second-pass review

**Reviewer:** Codex CLI (`codex exec --sandbox read-only`), a different model family, no author context, three rounds; CONCUR on round 3. Fixed along the way: a shared time budget for retries (rechecked after each wait), the built-module path in the failure name, and a real-copy test proving the first copy's whole folder is gone before the retry and the returned copy holds the new bytes.
