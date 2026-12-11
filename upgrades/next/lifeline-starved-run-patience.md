<!-- bump: patch -->
## What Changed

The lifeline restarts an agent server that is alive but not answering health checks. When the machine is CPU-starved it already waits, but only up to 30 checks (about 5 minutes) before restarting anyway. On 11 Dec the Studio lead was starved by its own main verify run, and a full main run takes 30 to 33 minutes. The lifeline restarted the server about every 17 minutes, each restart cancelled the run that caused the load, and the loop fed itself (boots at 11:06, 11:22, 11:39 and 11:42). Now, while the box is starved and a Local Verify run is in flight on the same machine (the run's own inflight.json names a live process), the lifeline waits up to 270 checks (about 45 minutes), longer than one full run. When the box is not starved, or no run is in flight, nothing changes: the cap stays 30. The cost is that a server that is truly hung on a starved machine with a run in flight restarts up to 40 minutes later than before.

## What to Tell Your User

When your agent is running its own test checks and the computer is overloaded, the agent's watchdog no longer restarts it every few minutes. Those restarts did not help and cancelled the very check that was causing the load. It now waits for the check to finish, up to about 45 minutes.

## Summary of New Capabilities

While CPU-starved with a local-verify run in flight on the same machine, the lifeline defers a restart of an alive-but-unresponsive server for up to 270 checks instead of 30.

## Evidence

Studio, 11 Dec 2026: the lifeline log reads "Server alive but unresponsive (18 checks) AND the box is CPU-starved (sustained load ratio 8.09 > 1.5)" then "Server process alive but unresponsive for 30 checks (~300s) — restarting", at 11:05 and again about every 17 minutes. A main verify (runVerifyMain, pr 0) was in flight each time, and the server stalled the same way after every restart. Unit tests cover deferring from 31 to 269 checks when starved with a run in flight, restarting at 270, restarting at 30 when starved with no run, no change when not starved, a throwing run check reading as no run, and the inflight.json reader (live pid, missing file, bad pid, bad JSON, dead pid).
