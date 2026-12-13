# Side-Effects Review — watchdog keeps going after one failed probe

**Version / slug:** `watchdog-probe-keeps-going`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (22cf6634)

## Summary of the change

`src/templates/scripts/instar-watchdog.sh` captured the bind probe as `probe_out=$(probe_server_identity ...)` then `probe_rc=$?`. Under `set -euo pipefail` a nonzero probe ended the whole run, so later launchers were never checked. Now `probe_rc=0; probe_out=$(...) || probe_rc=$?`, the pattern the script already uses for the restore helper. And the closing `Watchdog complete: N checked, all healthy` line, written only with --verbose before, is now written on every healthy run: on the M5 a quiet healthy watchdog wrote nothing and looked dead while launchd ran it every 300 s. Test: `tests/unit/watchdog-set-e-capture.test.ts`.

## Decision-point inventory

None added. The existing probe result now reaches its existing handler (`handle_bind_fail`).

## 1. Over-block

None: the run now does more checks, not fewer.

## 2. Under-block

A scan of the script found no other capture-then-`$?` site; the test keeps it that way.

## 3. Level-of-abstraction fit

The one line that captured the exit code.

## 4. Signal vs authority compliance

Unchanged: the probe result feeds the same heal path as before.

## 4b. Judgment-point check

No LLM judgment.

## 5. Interactions

`handle_bind_fail` now runs on a failed probe, as the code intended; it already rate-limits heals per launcher.

## 6. External surfaces

The watchdog's own log gains one line per run (every 5 minutes); the script already trims that log to 500 lines once it passes 1000.

## 7. Multi-machine posture

Each machine gets the template on its next update (PostUpdateMigrator overwrites the installed copy).

## 8. Rollback cost

Revert the commit; the next update restores the old line.

## Screen

Turns screen mwdg2 on 367d797a (Mini, 12:24 PT): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (14390/14393, 0 failed, tsc 0); lint rc=1 only on lint-blocking-decisions-declared (the watchdog's declared sha). Final tree re-declares it (scripts/blocking-decision-surfaces-baseline.json, sha refreshed, re-review note: no decision added) and shortens one comment to two-line-free form; no behaviour change since the screen and the CONCUR (37155d7b on v1, 22cf6634 on v2). Turns re-runs lint and the two test files on the final tree.

## Class-Closure Declaration

The class is "a captured command's failure ends the watchdog run under set -e". The test rejects any capture followed by a bare `$?` anywhere in the script, so every current and future site is covered.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 22cf6634, harm-only, one round: "CONCUR. The added completion line is a single bounded log entry per healthy run, making a quiet watchdog run visible. I found no named harm in this change."
