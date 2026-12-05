# Side-effects review: dead job pane sweep parses on tmux 3.6a

**Version / slug:** `tmux-sweep-no-tab-separator`
**Date:** `2026-12-05`
**Author:** `echo (Small Failures, Big Delays)`
**Tier:** `1`
**Second-pass reviewer:** `not required (one format string and its parse; the sweep's decisions are unchanged)`
**Change class:** `Change class: correction — corrects: observed: tmux 3.6a prints a tab in list-sessions -F output as an underscore (Mac Mini probe, 5 Dec 2026), so the dead job pane sweep never removed a dead pane on 3.6a — surface: the dead job pane sweep on machines running tmux 3.6a`

## Summary of the change

`SessionManager.sweepDeadJobPanes` asked tmux for `#{session_name}\t#{pane_dead}` and split each line on a tab. tmux 3.6a escapes control characters in format output as `_` (probed on the Mac Mini, 3.6a: `agentx-job-a_1`; the Studio, 3.8: `agentx-job-a\t1`), so on 3.6a `dead` was always undefined and the sweep removed nothing. The format is now `#{pane_dead} #{session_name}`: the one-character field first, then the rest of the line as the name, so a name containing spaces still parses.

Found because `tests/unit/dead-job-pane-cleanup.test.ts` failed six sweep assertions only on 3.6a machines (Mac Mini wrapper and M5 screen), which dropped unrelated pull requests (#4242) from tonight's screens.

New `tests/unit/tmux-format-no-control-chars.test.ts` scans every string literal holding `#{...}` in src and refuses a control-character escape or a literal tab; it found this one only (59 format literals scanned), and a self-test proves it flags the original line.

## Decision-point inventory

The sweep's filters are unchanged (job-name prefix, dead pane, no running record, this agent's home and a job slug in the session environment, all panes dead). Only how the line is read changes.

## 1. Over-block

No issue identified: nothing new is refused.

## 2. Under-block

Before this, on 3.6a the sweep removed nothing; now it removes what it always meant to. A session name cannot hold a newline, so line splitting is unchanged.

## 3. Level-of-abstraction fit

Fixed where the format is chosen. The guard test is the class fix: any future tmux format with a tab or control separator fails it.

## 4. Signal vs authority compliance

Not applicable: no new authority. The sweep's existing authority (removing this agent's own dead job panes) now works on 3.6a as designed.

## 5. Interactions

On 3.6a machines, a backlog of dead job panes may be removed on the first passes, bounded by the sweep's existing per-pass attempt budget (50).

## 6. External surfaces

None beyond the tmux sessions the sweep already owns.

## 7. Multi-machine posture

Machine-local by design: each machine sweeps its own tmux server. This makes 3.6a machines behave like 3.8 ones.

## 8. Rollback cost

Revert the commit; no state.
