# Side-Effects Review — watchdog goes on to the next agent after a handled bind failure

**Version / slug:** `watchdog-bind-fail-continues`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Identity and Security Levels (non-author)`

**Change class:** correction — corrects: observed: on the first watchdog run after a boot, an agent whose lifeline was up before its server answered left every later agent unchecked for that cycle; handle_bind_fail returned the false verbosity check and set -e ended the run (#4489 made this handler reachable) — surface: `src/templates/scripts/instar-watchdog.sh` handle_bind_fail return status

## Summary of the change

`handle_bind_fail` ended on `$VERBOSE && log "FAIL-COUNT: ..."`. With VERBOSE=false (the default) that line is false, so the function returned 1. The main loop calls it without a guard, so under `set -euo pipefail` the whole run ended there, with no log line. That happens when a lifeline is up but its server has not answered yet, no automatic fix applies and the failure count is under the escalation count: exactly the first run after a boot. Every agent after that one went unchecked for the cycle. The function now ends with `return 0`. The pinned checksum in scripts/blocking-decision-surfaces-baseline.json is refreshed with a re-review note.

## Decision-point inventory

None added or changed. The same heal, counter and escalation steps run; only the function's exit status changes.

## 1. Over-block

None: the run now checks more agents, not fewer.

## 2. Under-block

A scan of every function in the template for a final statement that can return a stray false status found three: this one; record_last_good_node, which ends in `|| true`; and recovery_end_rule, an `if` with no else (status 0 when the condition is false). Only this one was faulty.

## 3. Level-of-abstraction fit

The function's own exit status, where the fault is. The call site is unchanged, so set -e still stops the run on a real error inside the handler.

## 4. Signal vs authority compliance

Unchanged.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The later agents in the same run now get their checks, heals and escalations one cycle sooner. The heal rate limit and the escalation count are per agent and unchanged.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface. The run's closing line now appears on these runs as it does on others.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine gets the template on its next update (PostUpdateMigrator overwrites the installed copy). Installed copies are not edited by hand.

## 8. Rollback cost

Revert the commit; the next update restores the old line.

## Migration parity

The existing template migration carries it; no new migration.

## Unverified, stated plainly

The test is darwin-gated like the other watchdog shell tests, so Linux CI skips it. The closing line still says "all healthy" on a run where agents failed their probe; that wording is unchanged here.

## Seen before

- **Searched:** the watchdog's earlier records and its history on main.
- **Found:** 2026-12-09, watchdog-probe-keeps-going (#4489): a failed probe's capture ended the run under set -e; that fix made this handler reachable on a failed probe.
- **Differs:** that fault was in the capture at the call site; this one is the handler's own return status after the call.

## Conclusion

A one-line fix with a test that fails on the old line: the second agent is now checked in the same run.

## Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 14 Dec 2026: CONCUR. The direct call keeps errexit for unhandled failures before the final return; the new return removes the quiet-mode false result; failures the script already tolerates stay tolerated, so exit zero alone does not certify every agent healthy. The test sources the real loop and checks both probes and completion; the template digest matches the baseline and the note describes the change. Static read only.
