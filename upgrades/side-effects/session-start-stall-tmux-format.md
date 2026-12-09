# Side-Effects Review — session-start stall car 1: pane list without tab separators

**Version / slug:** `session-start-stall-tmux-format`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (8b42017e)

## Summary of the change

PR #4450 (session-start-stall) added `SessionManager.getRunningSessionPanePids`, which reads every running session's pane from one `tmux list-panes -a -F` call. Its format separated fields with tabs, which `tests/unit/tmux-format-no-control-chars.test.ts` forbids: without a UTF-8 locale tmux prints a tab as `_`, so the split never matches and the sampler sees no session pids. The format is now `#{pane_pid} #{window_active} #{session_name}`, the split is `/^(\d+) 1 (.*)$/`, and the unit test's sample output uses spaces.

## Decision-point inventory

None. A parsing change only.

## 1. Over-block

None.

## 2. Under-block

None new. Pid and window_active cannot contain spaces, and the session name is the last field, so a name containing a space still parses whole.

## 3. Level-of-abstraction fit

Unchanged: the same method, the same single tmux call.

## 4. Signal vs authority compliance

Not applicable: the result feeds the resource sampler's pid list only.

## 4b. Judgment-point check

No LLM judgment.

## 5. Interactions

Callers see the same pid list as before on a machine with a UTF-8 locale, and now also on one without.

## 6. External surfaces

None.

## 7. Multi-machine posture

Per machine, unchanged.

## 8. Rollback cost

Revert the commit.

## Screen

Turns screen m4450f on the Mini, tree 1f71b4a1 on c3467905 merged with main 82913f0f: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (unit 14399/14402, 3 pending, 0 failed; integration 16/16; tsc rc=0, lint rc=0), merged with main 82913f0f, 11:29 (Turns 992e6675).

## Class-Closure Declaration

The class is "a tmux format string separated by control characters". `tmux-format-no-control-chars.test.ts` already guards every format string in src; this fix makes #4450 pass that guard. No other member is known.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 8b42017e, harm-only, one round: "The parser captures the PID and active-window flag as the first two fixed fields, then preserves the remainder of the line as the session name, including spaces. The change addresses tmux's non-UTF-8 tab rendering and only affects the resource sampler's PID list."
