- **Harm:** A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.
- **Smallest change:** When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.
- **Left out on purpose:** The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

# Side-Effects Review — Group: pick up a finished check after a missed reply

**Version / slug:** `group-retry-a-missed-result`

**Change class:** correction — corrects: observed: A missed reply from a running check could delay its finished result by a minute. — surface: polling for peer verification results

## Summary of the change

When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.

## Composition

The single member is upgrades/side-effects/retry-a-missed-result.md, with its plain record upgrades/side-effects/retry-a-missed-result.eli16.md and its release fragment upgrades/next/retry-a-missed-result.md.

## Decision-point inventory

- When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.
- A genuinely lost attempt can take about a minute and a half longer to recognize. A delayed coordinator may take longer.

## 1. Over-block

A genuinely lost attempt can take about a minute and a half longer to recognize. A delayed coordinator may take longer.

## 2. Under-block

The extra read still checks the attempt and result through the existing verification path.

## 3. Level-of-abstraction fit

Simplest sound route: When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.

## Framework generality

The coordinator uses its existing peer client on every session engine.

## 4. Signal and authority

The coordinator reads the same attempt from the same peer. Existing holds and the run deadline still apply. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

## 6. External surfaces

When another computer is checking a change and misses a reply, your agent can now pick up the result sooner. You do not need to change any settings.

## 7. Multi-machine posture

The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run. The tests use a controlled clock to check a late success, two misses, the decision to give up after a restart and holds placed before or after the first miss.

## Class-Closure Declaration

`unbounded-self-action`: closure guard. Each running-to-missing transition allows one extra result read. The retry marker is consumed before the request. A second miss returns to the original polling schedule. Repeated running reports cannot extend the run deadline, and no extra read starts beyond that deadline.

## Evidence pointers

tests/unit/localVerify/peerWorksThroughRestart.test.ts, tests/unit/localVerify/peerVerifier.test.ts. The tests use a controlled clock to check a late success, two misses, the decision to give up after a restart and holds placed before or after the first miss.

## Seen before

A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.

## Constitution check

The review checked 113 standards and raised two concerns.

- Judgment Within Floors. The retry uses the same roughly five-second cadence as an active run. It asks for a result once without starting another run. A peer that recovers later can still wait for the next ordinary poll. Additional probes would increase load during an outage. The follow-up measurement counts results collected more than fifteen seconds after completion.
- Capacity Safety. The extra read consumes the pending retry before contacting the peer. A second miss cannot arm another retry. A later running answer can start a new cycle, but only within the original run deadline. The short polling interval limits frequency. Neither the read nor its result extends that deadline. The repeated-miss test checks the ordinary clock. The total bound across repeated cycles follows from the deadline check in the code.

## Second-pass review

**Reviewer:** Ladder Operations

**Verdict:** PASS on the code

Codex Builder One wrote the change. The reviewer compared the final pair with the previous pair line by line. A held change keeps its ordinary result checks. The extra request is excluded when the change is already on hold at the miss and when a hold starts before the retry. The test for a held attempt adopted after restart retains its original assertions.

The rerun used batch b178 on release 0535a794 in run 52415984313. The original test head 2b92f722335266a30192356298674a1f1490cf71 ran as 71d707e22f1a614697c53ab1e79b01f6ac5c3e29, tree 2116e08c9f0a82fc542a08f4331c496df25560b9. All three failed titles match the plan exactly and 520 cases passed. The repair afff89b395df681c751046099d2e4c2ea9d79904 ran as 4c4606e3e8d5664ca893b6aef9ee0ff400320394, tree 24b10f22b1afa025cfa125c67de21573f0e2886e. Both the peer verifier and the restart file passed, 598 cases in all. The rerun covers the earlier failure in the restart file.

For each hosted head, git diff --name-only against its release candidate (3c6aa64e for the test and 73b4418d for the repair) returned no paths for LocalVerifyService.ts, peer.ts, peerVerifier.test.ts and peerWorksThroughRestart.test.ts. The full joined run remains due.

The remaining 48 files refer to the service that changed after the first run. The Mini completed them first on 73b4418d joined with 4d0af041. Receipt scr-jlostrun5G-9098c38b records the joined head 9098c38b. All 2,640 cases passed.
