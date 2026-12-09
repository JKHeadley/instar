<!-- bump: patch -->
## What Changed
The stop check (the gate that asks whether a session stopped too early) now runs on one time budget, `monitoring.unjustifiedStopGate.timeBudgetMs`, default 8000 ms. Every wait comes from it: the gate gives the reviewer the full budget, keeps 400 ms of it for checking evidence, and the Stop hook waits the budget plus 500 ms, a number it now reads from the server's hot-path read instead of a fixed 2500 ms. A retry after a pause (the half-open probe) also gets the full budget. Before, the check had 2 seconds; on a busy machine real answers took about that long, every check timed out, and the pause never lifted (one machine ran six days that way).

Every check that fails open now writes a row to the stop-check log with the exact reason (timeout, provider unavailable, paused, probe already running, route error) and the pause state. While paused, the log gets at most one row per pause window; the rest are counted. If the pause lasts more than an hour, one health notice says so, naming when it started and the last failure. The Codex Stop hook registration for new installs allows enough time for the longer wait.

## What to Tell Your User
- **Stop checks work on busy machines again**: "When a session ends its turn, my check on whether it stopped too early now has enough time to answer, even when the machine is busy. The end of a turn can wait up to about 8 seconds for it, and if the check cannot answer, the session still stops as before."
- **Clearer records**: "If that check ever cannot answer, I now keep a record of why, and I raise one notice if it stays unavailable for more than an hour."

## Summary of New Capabilities
| Capability | How to Use |
|-----------|-----------|
| Configurable stop-check time budget | `monitoring.unjustifiedStopGate.timeBudgetMs` in config (1000 to 20000 ms, default 8000); restart applies it |
| Every fail-open in the stop-check log | `GET /internal/stop-gate/log` rows carry `failOpen` and `breakerJson` |
| Budget visible to the Stop hook | `GET /internal/stop-gate/hot-path` returns `timeBudget` |
| Long-pause notice | one `unjustifiedStopGate.breakerOpen` degradation per pause longer than 1 hour |

## Evidence
M5, 29 Nov to 5 Dec 2026: the stop-check pause stayed on for six days. The only real verdict took 1948 ms against a 2000 ms budget, 291+ checks were 2000 ms timeouts, and the half-open retries left no log rows. New tests: a 3 s verdict closes the pause under the default budget (and does not under the old 2000 ms); one log row per failure kind; bounded rows while paused; the one-hour notice fires once and not before; the hot-path read and the production construction path use the configured budget.
