# Watchdog log tells the truth at the end of each run (plain-English overview)

**Change class:** correction — corrects: observed: the watchdog log said "Watchdog complete: N checked, all healthy" on runs where agents had failed their probe or were crash-looping with no fix, and every reload ignored launchctl's status, so a reload launchd refused was counted as recovered and reset the fail counter (found while building the bind-failure fix, #4715) — surface: `src/templates/scripts/instar-watchdog.sh` reload sites and closing log line

The watchdog checks every agent on a machine every five minutes and ends each run with one summary line. That line said "all healthy" even when some agents had failed their check and could not be fixed. Also, when the watchdog tried to restart an agent and the system refused, it still logged the restart, usually counted the agent as fixed, and sometimes forgot its earlier failures. Now a restart counts only when the modern restart command succeeds and the system lists the agent's job afterwards; the older command still runs as a fallback but never counts, because it reports success even when it does nothing, a refused one is written in the log, and the summary line says how many agents are still failing. A test runs the watchdog's real check in sixteen situations; the old file gets twelve of them wrong.

## Seen before

- **Searched:** the watchdog's earlier fixes.
- **Found:** 2026-12-09, a fix that made the summary line appear on every run.
- **Differs:** that one made the line appear; this one makes it accurate and stops counting refused restarts.
