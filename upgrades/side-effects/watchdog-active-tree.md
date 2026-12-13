# Side-Effects Review — the watchdog leaves a command alone while its process tree is working

**Version / slug:** `watchdog-active-tree`

**Change class:** correction — corrects: observed: on 12 Dec 2026 the SessionWatchdog's stuck-command path stopped live loops: the test line's lane runner `bash q4.sh` at 09:07 PT after 7,201,000 ms (the 2 h hard ceiling), and the same shape at 07:06, 07:09 and 07:26 PT; each was idle itself while its children kept starting processes — surface: stuck-child selection in SessionWatchdog.checkSession

## Summary of the change

- `src/monitoring/processTreeActivity.ts` (new): `descendantPids` (one snapshot, whole subtree), `DescendantSpawnTracker` (did a pid below this process appear since its previous sighting; first sighting = false; samples kept 30 min, as the CPU tracker), and `ACTIVE_TREE_MAX_MS` = 6 h.
- `src/monitoring/SessionWatchdog.ts`: every poll, for every child of the session's framework process, it records the descendant set and the subtree CPU. The CPU goes through a SEPARATE `TestRunnerProgressTracker`, so the test-runner protection's samples and verdicts are unchanged. In stuck-child selection, after the existing test-runner and poll-loop checks, a child whose tree started a process or used at least 1 s of CPU (the tracker's existing threshold) since the previous poll, and whose own elapsed time is within 6 h, is skipped with `continue`. The judge and the hard ceiling are therefore never reached for it on that poll. Its children are still considered on their own, so a hung command below an active one is still selected. One log line per pid.

Harm prevented: a live loop (a lane runner, a watcher) cut off mid-run. That cost the line a lost screen and, after a restart, doubled loops (Chief 09:26 PT).

## Decision points
- **What counts as work:** a new descendant process, or CPU growth of at least 1 s in at least 20 s (the existing tracker's floors). Pane output is NOT used: the stopped loops wrote to files, not the pane (the Chief's 09:28 ruling accepts this).
- **Bound:** 6 h from the process's own start (`elapsedMs`), which no process can reset; the same cap as `INSTAR_LONG_RUN`. Past it the normal rules apply.
- **First sighting** (a new process, or a watchdog restart): no comparison yet, so it is judged as before on that one poll.
- **Unchanged:** the judge prompt, the hard ceiling value, the test-runner and push protections, the escalation ladder, and every command whose tree is quiet.

## Can a truly hung command keep itself alive past 6 h? (Identity's question, Chief 09:28)
No. The skip applies only while `elapsedMs <= 6 h`, and `elapsedMs` comes from `ps etime` for that pid: a process cannot lower it. Restarting creates a new pid, which a hung process does not do. Within the 6 h, a hung command is spared only if its tree keeps starting processes or burning CPU. A process blocked on a read or a lock does neither. A busy spin or a retry loop does, and is stopped at 6 h by the judge or the ceiling, as before. A hung CHILD under an active parent is still selected on its own.

## Fit
Same family as the declared long-run (`INSTAR_LONG_RUN`) and the test-runner CPU progress: evidence that a command is working, bounded, re-evaluated every poll, never a permanent exclusion.

## Self-action

unbounded-self-action: n/a. No action is added; the change only withholds an interrupt, bounded at 6 h per process.

## Signal vs authority
Process activity is a signal that withholds a destructive action. It never triggers one.

## Multi-machine posture
Per machine and per process. Nothing is replicated.

## Rollback cost
Revert the commit. There is no state, config or migration; the trackers are in memory.

## Seen before

Searched: watchdog stuck command lane runner hard ceiling | INSTAR_LONG_RUN declared long-run | test runner CPU progress (the day's audit ledger, CMT-4059, the merged declared long-run and test-runner progress changes)
Found: 2026-12-10 declared long-run (INSTAR_LONG_RUN, capped at 6 h) after the watchdog stopped screenwatch.sh at 2 h 28 min; the test-runner CPU progress tracker (testRunnerProgress.ts)
Differs: the declared long-run needs the command to opt in, and the lane runner did not; the CPU tracker is used only for recognised test runners and pushes. This change applies process-tree activity to every command, within the same 6 h cap.

## Second-pass review

**Reviewer:** Identity (echo-identity-and-security-levels), reader named by the Chief 09:28 PT, an independent session that wrote none of this change, 12 Dec 2026 09:38 PT: CONCUR on exact tree 98577e24 for booked screening: "The new exemption compares the sampled PID's process elapsed time to a fixed six-hour bound, not time since last activity; new descendants or CPU cannot renew that PID's exemption. At the first poll over the bound ordinary selection applies. This is an upper bound on the added exemption, not a promise of a kill at exactly six hours: prior independent protections and polling still apply." Asked that the boundary and stuck-descendant fixtures stay in the screen (both are in tests/unit/watchdog-active-tree.test.ts). Static read; the screen carries the behavioural evidence.
