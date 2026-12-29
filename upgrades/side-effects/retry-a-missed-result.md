# Pick up a finished check after a missed reply: side effects

**Change class:** correction — corrects: observed: A missed reply from a running check could delay its finished result by a minute. — surface: polling for peer verification results

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts and src/localVerify/peer.ts. Test file: tests/unit/localVerify/peerWorksThroughRestart.test.ts, tests/unit/localVerify/peerVerifier.test.ts.

- **Harm removed.** A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.
- **Smallest change.** When a machine says a check is running and the next reply is lost or says the check is unknown, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.
- **Left out on purpose.** The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.
- **Over-block and under-block.** A genuinely lost attempt can take about a minute and a half longer to recognize. A delayed coordinator may take longer.
- **Failure.** If the extra request also misses, it adds no failure, extends no period of silence and cannot end the attempt. The next regular request is due a minute after the first missed request. The coordinator checks every thirty seconds, so recognizing a truly lost run can take about a minute and a half longer than before. A delayed coordinator can take longer still.
- **Does the server wait?** If the extra request also misses, it adds no failure, extends no period of silence and cannot end the attempt. The next regular request is due a minute after the first missed request. The coordinator checks every thirty seconds, so recognizing a truly lost run can take about a minute and a half longer than before. A delayed coordinator can take longer still.
- **Layer and authority.** The coordinator reads the same attempt from the same peer. Existing holds and the run deadline still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.
- **External surfaces.** When another computer is checking a change and misses a reply, your agent can now pick up the result sooner. You do not need to change any settings.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The existing peer verification setting still controls where the check runs.

## Seen before

A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.

## Constitution check

The review checked 113 standards and raised two concerns.

- Judgment Within Floors. The retry uses the same roughly five-second cadence as an active run. It asks for a result once without starting another run. A peer that recovers later can still wait for the next ordinary poll. Additional probes would increase load during an outage. The follow-up measurement counts results collected more than fifteen seconds after completion.
- Capacity Safety. The extra read consumes the pending retry before contacting the peer. A second miss cannot arm another retry. A later running answer can start a new cycle, but only within the original run deadline. The short polling interval limits frequency. Neither the read nor its result extends that deadline. The repeated-miss test checks the ordinary clock. The total bound across repeated cycles follows from the deadline check in the code.

## Framework generality

The coordinator uses its existing peer client on every session engine.
