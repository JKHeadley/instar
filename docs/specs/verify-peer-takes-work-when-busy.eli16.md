# Local Verify: a peer that takes work while busy

Some test machines are shared. A laptop may run other projects all day, so its load reading sits above the line the test line calls "busy", and it is never offered a test run even though most of its processors are free. Until now there was no setting for that: the busy line is one fixed number for every machine.

This adds one opt-in for one machine at a time. On the coordinator, the machine's entry in `monitoring.localVerify.peers` can carry `"takesWorkWhenBusy": true`. With it:

- The machine is still offered a full verification when the resource check says `machine-busy` or `load-unknown`.
- It is still kept out when it is short of memory, below the size floor, or not in the pool. Those are about whether a run can work at all, not about sharing.
- While it reads busy it is offered pull requests only, never the check of `main`. (When the same machine has measured room it is an ordinary peer.) A false failure on `main` caused by a loaded machine would hold up every merge; a false failure on one pull request costs one run.
- Everything else still applies to it: it must run the same verifier version and rules as the coordinator, its own on/off switch is respected, and its results are signed and checked as for any peer.
- A machine that has measured room is always offered the run first. The opted-in machine only gets work the others cannot take right now.
- Every time the opt-in is used, the Local Verify log gets a `peer-busy-allowed` line naming the machine, the reason it overrode and the load reading (at most once per reason every ten minutes).

Changed by CMT-2085 (`local-verify-per-peer-lane-limit.md`): a machine that reads saturated, impaired or offline is no longer reached by the opt-in, the opted-in machine is a tie-breaker only when it has room outright, and the log line is now `peer-fit-decision` with decision `admitted-busy-optin`.

Only the exact value `true` counts. A missing setting, a string or a number leaves the machine exactly as it is today.

What it does not do: it does not change the busy line for sessions or other heavy work, and it does not lengthen the time limits for a test run. A machine that is too loaded to finish inside those limits will still fail its run, so give it enough shards. Three such failures in a row take it out of the line for half an hour and raise a notice, as for any peer.

"Busy" here also covers a machine whose own health reading says it is saturated or impaired (for example a slow event loop or a full session list), not only a high load number.

To turn it off, remove the setting. The next offer follows the normal rule again.
