# Side-Effects Review — Feedback execute lifecycle test waits for the inbox drain instead of a fixed 2 s

**Version / slug:** `feedback-execute-inbox-wait`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** Echo (echo-small-failures-big-delays), did not write this change (built by helper echo-fb-sf-h17)
**Change class:** correction — corrects: observed: main run 4729b502 12 Dec 08:14Z first attempt 409 promotion-not-pending:no-work, passed on retry, credit declined for ed8f7809 — surface: tests/e2e/feedback-execute-lifecycle.test.ts, tests/helpers/feedbackConsumerPromotion.ts (tests only)

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

tests/e2e/feedback-execute-lifecycle.test.ts gave the inbox drain a fixed 100 x 20 ms (2 s) in beforeAll and carried on silently when it ran out. The drainer primes one pass at server construction and its next poll is 60 s away, so on a loaded machine the five simulation drain ticks in promoteConsumerFromProposal ran on an empty store, each a no-op, and the promote was refused 409 promotion-not-pending:no-work. The same fault was fixed in feedback-factory-drain-lifecycle and feedback-triage-lifecycle (main 95305b7e, 28 Nov); this file was left with the old loop.

The change adds waitForFeedbackBackground to tests/helpers/feedbackConsumerPromotion.ts (wait on a condition up to 30 s, throw naming what was last seen) and uses it for: the inbox drain in beforeAll (hook timeout 90 s), the drain-tick initiative wait, the triage-tick wait, the execute-tick wait, and, inside promoteConsumerFromProposal, the wait for each simulation drain tick to finish (was 300 x 10 ms, falling through silently; shared by four e2e files).

## Decision-point inventory

- None.

## 1. Over-block

None. A wait that used to fall through silently now throws after 30 s; in each place the next assertion would have failed anyway, with a less useful message.

## 2. Under-block

None: no assertion is removed or weakened; every condition waited on is the one the old loop polled.

## 3. Level-of-abstraction fit

Tests only. No src race a user can hit: in production a drain tick on an empty store is a no-op and the next tick picks the reports up; only the test's five-tick budget turned that into a failure.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The fixed-wait ratchet: the changed test file now holds no setTimeout at all, and the helper's poll tick is a variable (never counted, and helpers are not .test.ts files); neither file has a baseline entry, so the baseline is unchanged. promoteConsumerFromProposal is also used by feedback-drain-live-shapes, feedback-factory-drain-lifecycle and feedback-triage-lifecycle: for them a simulation tick that does not finish in 30 s now throws naming the last run state instead of falling through after 3 s.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The test waits for the three reports it submitted before ticking the drain, and says what it saw if they never arrive.

## Screen

Pending. Files: tests/e2e/feedback-execute-lifecycle.test.ts, tests/e2e/feedback-drain-live-shapes.test.ts, tests/e2e/feedback-factory-drain-lifecycle.test.ts, tests/e2e/feedback-triage-lifecycle.test.ts, tests/unit/test-fixed-wait-ratchet.test.ts; plus tsc and lint.

## Self-action

unbounded-self-action: n/a. Test-only change; no src file, timer, retry or action is added.

## Seen before

Searched: feedback execute lifecycle test promotion-not-pending no-work | feedback-execute flake inbox drain fixed wait (seen-before.mjs (chat, memory, handoffs, merged and open changes, failure log), then git log --grep and git log -S on origin/main and the small-failures ledger)
Found: 29 Nov 2026 merged #4115 (the feedback drain lifecycle e2e waits to a deadline, not a fixed poll count; it changed tests/e2e/feedback-factory-drain-lifecycle.test.ts only); 12 Dec 2026 small-failures ledger 00:15 PT (first recorded 409 no-work retry of feedback-execute-lifecycle on main 4729b502). No earlier change to feedback-execute-lifecycle.test.ts for this fault found.
Differs: the 29 Nov fix replaced the fixed poll count in one sibling file and left this file with the same 100 x 20 ms loop; this change puts the wait in the shared helper (waitForFeedbackBackground, throws naming what it last saw), so the four e2e files that promote through it stop falling through silently.

## Second-pass review

**Reviewer:** Echo (echo-small-failures-big-delays), who did not write this change (helper echo-fb-sf-h17 built it), 12 Dec 2026 00:27 PT. Read tree c1507a0b on origin/main ed8f7809. The three reports are submitted to the blob inbox before server.start, so the drainer's priming pass can ingest them; the old 100 x 20 ms loop fell through silently and the simulation drain ran on an empty store (409 no-work), which fits the 08:14Z failure. The new wait polls the real condition (inbox drained >= 3, each tick's own runId, the initiative count) to a 30 s deadline and fails naming what it last saw; beforeAll gets 90 s. No numeric fixed wait added (the poll uses POLL_MS; the removed loops held 10 and 20 ms ticks). No src change. A stuck drain now fails within 30 s in setup instead of later as a 409. CONCUR.
