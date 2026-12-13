# Side-Effects Review — swap work gate counts Claude background tasks at an idle prompt as idle

**Version / slug:** `swap-gate-claude-background-idle`
**Date:** `2026-12-12`
**Author:** `echo (Echo Bugs session)`
**Second-pass reviewer:** `independent reviewer subagent (see below)`
**Change class:** correction — corrects: observed: on 12 Dec 2026 at 12:22 PT a standing Claude session sat idle at its prompt, its footer showing done with 1 monitor still running and 2 background tasks, yet the swap ledger refused every account move for it as session-busy because the work-state probe counted its background Bash shells as an in-flight turn — surface: a Claude session at an idle prompt can be moved to another account while it keeps background tasks or monitors running

## Summary of the change

Tier 1. Five source files. `SessionManager.checkSessionWorkState` gains an opt-in `ownBackgroundIdle`. When it is set AND the pane footer was read and shows no working indicator, the child-process leg skips every Claude tool shell (`CLAUDE_TOOL_SHELL_PATTERN`, the snapshot shell Claude uses for each Bash call) together with everything that shell started. `computeHasActiveProcesses` gains an `idleSubtrees` parameter for that (default empty, so every other caller is unchanged). Only the swap work gate in `src/commands/server.ts` sets the flag, beside its existing `residentHelpersIdle`. When setting those shells aside is what made the session idle, the probe reports it (`report.ownBackgroundEnded`); `SwapWorkGate` carries it as `ownBackgroundEnded` on an idle result, and `SessionRefresh` appends one plain line to the restarted session's prompt (`OWN_BACKGROUND_ENDED_NOTE`): its background Bash tasks and monitors were ended by the move, re-arm monitors and re-run any background command it was waiting on. Why the footer: Claude runs foreground and background Bash the same way (same snapshot shell, detached, output to a task file), so no process attribute separates them; a foreground Bash call always shows the working footer, so with the footer idle a live tool shell is a background task or monitor. That guarantee rests on the current hint strings in `CLAUDE_WORKING_INDICATORS` (`esc to interrupt`, `ctrl+t to hide tasks`, `tokens · esc`): if a Claude Code update renames them, or an overlay hides the footer, a foreground call could read idle at the swap gate with no process-level backstop for Claude tool shells.

## Decision-point inventory

- Swap work gate turn leg — modify — a Claude session at an idle prompt with background tasks reads idle instead of working (swap gate only).
- Every other reader of checkSessionWorkState (rebalance, conversation move gate, inject gates, momentum, the work-state route in routes.ts, the layer-capture mid-turn read) — pass-through — no flag, unchanged.
- Swap respawn prompt — modify — one fixed line appended only when the background exemption decided the verdict.

---

## 1. Over-block

Before: every Claude session that keeps a background monitor or background Bash task (all standing sessions do) read busy forever, so the swap gate refused every move. After: those read idle at an idle prompt. No new refusal is added.

## 2. Under-block

A move can now happen while a background task runs; the restart ends the session's background tasks and monitors. Unlike the manual workaround (the session stops its own monitors, then moves), this is not the session's own choice, and a session waiting at its prompt on a background build or test would otherwise never learn the run was killed and would stall. So the restarted session is told, in its respawn prompt, that its background tasks and monitors were ended and to re-arm and re-run them. The note is added only when setting the shells aside is what made the session idle. A small race remains: a turn that starts between the pane capture and the process read can read idle; the swap already had a similar window after its probe. A foreground Bash call is never exempted (working footer). An unreadable footer exempts nothing. A child that is not a Claude tool shell still reads working. Codex tool shells are not exempted. The autonomous-mode stop hook is deliberately NOT exempted: a move while it runs could drop the prompt that continues an autonomous run, so that session stays busy until the hook returns.

## 3. Level-of-abstraction fit

The probe already combines the footer and the process tree; this narrows the process leg using the footer it already read, behind an opt-in like `residentHelpersIdle`, instead of adding a new probe.

## 4. Signal vs authority compliance

- [x] No new authority: the swap gate keeps its existing authority; one of its inputs reads idle in one more case.

## 4b. Judgment-point check

Not a competing-signals point: it is a deterministic reading of two existing signals (footer and process tree) with fail-closed defaults (unreadable footer or unknown child reads working).

## 5. Interactions

- Kill-side readers (reap guard, job wake reaper, update gate, recovery veto) use BASELINE_PROCESS_PATTERNS or other paths, not this flag; unchanged.
- The existing `residentHelpersIdle` path is unchanged and composes (both flags set at the swap gate).
- No races: the probe is read-only.

## 6. External surfaces

No route, config or state change. A moved session whose background tasks were ended gets one fixed line in its respawn prompt. The swap ledger records fewer session-busy refusals.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — account moves simply stop being refused for idle sessions.

## 7. Multi-machine posture

Machine-local by design: the probe reads the local tmux pane and process tree of a session on this machine. No durable state.

## 8. Rollback cost

Pure code: revert. No state written.

---

## Conclusion

Clear to ship after the focused unit tests pass in the screen. Hand-run on scratch fixtures before review: idle footer with a background shell and its child reads idle under the swap flags; without the flag, with a working footer, with an unreadable footer, or with a non-shell child it reads working.

---

## Second-pass review

Independent non-author reviewer subagent (read only, no tests run), two passes on 12 Dec 2026.

Pass 1 (CHANGES NEEDED): the code and tests were correct, but a clean idle verdict would end a session's background build or test run with no note, so a session waiting on it would stall. Fixed: the probe reports when the background exemption decided the verdict, and the restarted session is told in its prompt; the records now name that harm, the hint-string dependency, the pane/process race and two more pass-through readers.

Pass 2 (CHANGES NEEDED, one test edit): an accidental replace had dropped the proactive caller class from two existing proactive-swap tests; restored. The reviewer confirmed the report is set only when the exemption turned working into idle, is carried only on an idle verdict, is added on both idle exits, cannot meet the mitigation block, and that every reader of the probe and gate result and every one-argument dep still type-checks. Traced the new tests and the pinned server.ts line as passing.

Remaining note, accepted: with dryRun on, an exemption-idle session also gets the note; accurate, since the move ends the tasks either way.

---

## Evidence pointers

- Observed refusals: swap ledger inFlight turn true for an idle session at 12:22 PT on 12 Dec 2026 (footer: done, 1 monitor still running, 2 background tasks); a second idle session held busy by its autonomous stop hook at 12:43 PT.
- Live process read on 12 Dec: foreground and background Claude tool shells are both detached snapshot shells writing to a task output file; monitors use sockets. No process attribute separates foreground from background.
- Tests: tests/unit/mcp-children-are-baseline.test.ts (new describe block, both sides of each rule, the report; pinned swap-gate line updated), tests/unit/swap-work-gate.test.ts (signal carried only on an idle verdict), tests/unit/session-refresh-work-gate.test.ts (note appended on the idle and reactive-grace paths, absent on a plain idle).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a code probe change, not a prompt, hook, config, skill or standards text; no self-triggered controller is added).
