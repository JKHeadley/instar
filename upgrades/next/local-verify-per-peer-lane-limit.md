<!-- bump: patch -->

## What Changed

A slower test machine can now be given its own time limits. Its entry in the coordinator's peer list may carry `deadlineScale`, from 1 to 2. Pull-request checks sent to it are then held to that many times the normal stall limits, with one firm end per run (two hours at 2). The scale never changes a pass or a fail. A scaled check is never carried through a coordinator restart, and checks of main and tie-break checks never go to a scaled machine. When a test machine is offered work, it is now called busy from how idle its processors really are over its last three samples, not from its load average, which we believe disk work inflates on these machines (not yet measured). A saturated or impaired machine is refused first, with its own reason, and so is a machine whose load is unmeasured and that is offline or has sent no load report for two minutes. A peer marked `takesWorkWhenBusy: true` (Pipeline Strategy's opt-in, #4144) is still offered pull requests when it reads busy, never main. A coordinator restart now waits for a peer's run up to the run's own end plus five minutes to import its result: 66 minutes for an unscaled run, up to 126 for a scaled one. Session placement elsewhere is unchanged.

## What to Tell Your User

If you run more than one test machine, a slower one can finish its checks instead of being cut off, and a machine is no longer skipped just because its load figure looks high while its processors are idle. You don't need to do anything. The time-limit setting is applied per machine by whoever looks after the machines.

## Summary of New Capabilities

Per-peer `deadlineScale` (1 to 2) and `busyLoadPerCore` (1 to 8) on Local Verify peer entries; a processor-idle busy reading at the peer seam (`machine-busy-cpu`, `machine-saturated`); the `takesWorkWhenBusy` opt-in no longer reaches a saturated, impaired or offline machine, and such a peer is never a tie-breaker; signed peer records carry `effectiveLimits`, checked on import (`peer-record-scale-mismatch`); one `peer-fit-decision` audit row per opt-in admission or refusal at reserve, replacing #4144's `peer-busy-allowed` event.

## Evidence

Reproduction: the controlled peer-fit case in tests/unit/local-verify-peer-deadline-scale.test.ts gives a machine a fresh processor-idle window of 50% and a load average of 4 per core. The previous load-average rule reports machine-busy for those inputs. The new peer rule reports available capacity, while a fresh window at 15% idle still reports machine-busy-cpu. The same test file checks coordinator restart holds of 66 minutes at scale 1 and 126 minutes at scale 2. We have yet to measure how often disk work raises the load average on the live fleet.
