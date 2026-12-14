# Side-Effects Review — watchdog counts only accepted reloads and says how many agents are still failing

**Version / slug:** `watchdog-closing-line-truthful`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Identity and Security Levels (non-author)`

**Change class:** correction — corrects: observed: the watchdog log said "Watchdog complete: N checked, all healthy" on runs where agents had failed their probe or were crash-looping with no fix, and every reload ignored launchctl's status, so a reload launchd refused was counted as recovered and reset the fail counter (found while building the bind-failure fix, #4715) — surface: `src/templates/scripts/instar-watchdog.sh` reload sites and closing log line

## Summary of the change

All four reload sites used `launchctl bootstrap ... || launchctl load ... || true` and then logged RELOADED whatever happened. The crash-loop, stale-signal and unloaded sites also counted a recovery; the bind-failure site did not count one. The bind-failure and crash-loop sites also reset the fail counter. A new `reload_agent` succeeds only when `launchctl bootstrap` succeeded (it refuses a job that is still registered) and launchd then lists the job. The legacy `launchctl load` still runs when bootstrap is refused, as the fallback it always was, but it never counts as a reload: load and unload exit 0 even when they do nothing (launchctl(1): zero except on improper usage), and no launchctl read can tell a fresh load from an old job whose stop silently did nothing; a failed or timed-out lookup cannot be read as absence either. So a refused bootstrap is a failed reload: the failure, the fail count and any stale restart signal are kept, and the next cycle checks again. A listed job proves registration, not health. On success the site does what it did before (its reset where it had one, "RELOADED") and counts a reload, the bind-failure site included. On failure it logs "RELOAD-FAILED" and the agent counts as failing. A refusal preserves the prior failure count where a reset applied. It does not increment that count. A stale lifeline-restart signal is deleted only after an accepted reload; a refused stale restart leaves the signal available for a later eligible check until expiry. A `failing` counter counts each agent that fails its bind probe or is found crash-looping; an accepted reload in the same run moves it to the reload count. handle_bind_fail and check_stale_lifeline_signal touch no counter: they set BIND_RELOADED / STALE_RELOADED and the loop counts. A dry run over an agent that is not loaded counts it as failing (nothing was reloaded); before, it read "all healthy". The closing line reads "N checked, R reloaded, F still failing" when any are failing, "N checked, R reloaded" when some were reloaded, else "N checked, all healthy". The counter variable keeps its name `recovered` because five test files cut the script at the `recovered=0` line. The pinned checksum in scripts/blocking-decision-surfaces-baseline.json is refreshed with a note. tests/unit/always-available-guards.test.ts looked for the text "launchctl bootstrap" after the loop start to check that the always-available skip comes before any reload; that text now lives in reload_agent, so the test looks for the first `reload_agent "$plist"` instead (same order check).

## Decision-point inventory

None added. When to heal, when to reload, holds and escalation are unchanged; only what is counted and logged after a reload changes, plus the stale signal kept after a refused reload.

## 1. Over-block

None: no reload is skipped that ran before.

## 2. Under-block

"Reloaded" means launchd registered the job anew, not that the agent is healthy; the next cycle's probe checks health. When bootstrap is refused and the legacy load did work, this cycle still reports the agent as failing and keeps its fail count; the next cycle's probe sees it healthy and clears the count. Agents skipped under a recovery guard or hold, and loaded-but-idle agents, are not counted as failing; their own log lines are unchanged.

## 3. Level-of-abstraction fit

The counters live in the main loop beside `checked`; the helpers report through one flag each.

## 4. Signal vs authority compliance

Log text and counters only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

A refusal preserves the prior failure count where a reset applied (the bind-failure and crash-loop sites). It does not increment that count. A refused stale restart leaves the signal available for a later eligible check until expiry; a retry next cycle is not guaranteed, because a stopped job can enter the unloaded branch instead. Under set -e every reload_agent call is inside an if, so a refusal cannot end the run.

## 6. External surfaces

The watchdog's own log. Searched src, scripts and every test tier for "Watchdog complete", "all healthy", the `recovered=0` cut and "launchctl bootstrap": readers are watchdog-set-e-capture (shape still matches), watchdog-bind-fail-continues ("Watchdog complete: 2 checked", still matches), always-available-guards (updated as above), and the five tests that cut at `recovered=0` (name kept).

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine gets the template on its next update.

## 8. Rollback cost

Revert the commit.

## Migration parity

The existing template migration carries it.

## Unverified, stated plainly

The new test is darwin-gated like the other watchdog shell tests. Real launchd refusals were not produced; launchctl is a stub that models registration (a working bootout unregisters, a working bootstrap or load registers, the legacy pair can do nothing and exit 0). The stale-signal site runs its real check with a real signal file and the test's node. The function no longer reads launchctl before the fallback, so a failed or timed-out lookup there has nothing to mislead.

## Seen before

- **Searched:** the watchdog's earlier records.
- **Found:** 2026-12-09, watchdog-probe-keeps-going made the closing line print on every healthy run; it did not count failures or check reload status.
- **Differs:** this counts the agents left failing in the line and counts a reload only when launchd accepted it.

## Conclusion

The closing line no longer says "all healthy" about a run that left agents failing, and a refused reload is no longer counted or allowed to clear a failure count.

## Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 14 Dec 2026: CONCUR on the reload accounting. All four paths credit only a successful bootstrap followed by a listed label. The legacy load stays unconfirmed even if effective, preserving failure counts and any stale restart request. Registration alone makes no health claim. Checked the real-loop tests, the baseline and Bash syntax; no suite or live launchd run.
