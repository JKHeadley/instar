# Side-Effects Review — Group: non-blocking tmux session checks on for every agent

**Version / slug:** `group-tmux-async-hot-path-fleet`

**Change class:** capability — ladder: entry: monitoring.tmuxResilience.asyncHotPath

1. **Harm:** a slow shared tmux server freezes every agent that still checks its sessions the blocking way. Counted once, in the incident behind the spec (2026-06-22): about 15 s frozen out of every 66 s for about 17 h, with 934 false wake events. No count exists for other agents today.
2. **Smallest change:** one line in server.ts reads a missing switch as on. One more keeps the wake guard where it was, because it read the same switch. Updates stop deleting a saved `false`. "restart sessions" ends a session only on a clear answer, because the switch would have let one slow answer end a live one. The ladder's harm line counts the harm.
3. **Left out:** the wake guard, the in-flight marker (B) and the slow-tmux notice (C) for other agents; any claim about false wakes; an automatic grader for dead verdicts; older texts that still describe the switch as development-only (the parent spec's D5 and test plan, docs/specs/framework-permission-prompt-robustness.md, docs/specs/session-monitor-nonblocking-reads.eli16.md).

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The async tmux hot path is on when `monitoring.tmuxResilience.asyncHotPath.enabled` is missing; only an explicit `false` turns it off and updates keep it; the wake guard stays on development agents; "restart sessions" ends only a session that is clearly gone; the ladder harm line counts wrong dead verdicts | group-tmux-async-hot-path-fleet.md | docs/specs/tmux-event-loop-resilience.md (D6); docs/specs/tmux-event-loop-resilience.eli16.md |

This group has one member. It names its reviewer and records its decision points and rollback.

## Summary

Tier 1 declared, below the risk floor (fleet rollout signal): nothing is written to configs, so a revert undoes it, and `enabled: false` undoes it for one agent. The code that goes live already runs on the development agent, with evidence rows since 20 November; this change moves a switch. No spec review round; the parent spec is converged and approved, and D6 names this step.

## Decision points

- **Base:** 003fec91.
- **The bar was changed by the change that has to pass it.** The ladder's harm line was "0 errors in 14 days" and read 3 (9, 11 and 16 December), state "hold". An error row there is a tmux call that failed quickly, after which the session is kept. A live session wrongly called dead was booked as `fired` and would have passed. The new line is "wrong dead verdicts, at most 0". Operations, not the author, agreed to it on 2026-12-22, on two conditions: the wake guard is split off, and the undecidable cases are reported separately.
- **The reading.** 24 November to 22 December 2026, one development agent on one fast Mac: 7,032 dead verdicts compared with each session's own model calls. None found wrong. 303 could not be decided. Of 125 Codex verdicts, 123 had no usable record. Silence alone does not prove death, so the claim is "none found wrong", not "proven right". For Codex it rests on the code: the liveness check returns dead for has-session only on a definite "absent", where the sync path returned dead on any failure, and reads the pane the same way.
- **The spec's second criterion is not met and not claimed.** D6 also names zero false wakes. With the switch on, 224 were logged in about 75 hours on 7 to 10 December and none in 75 minutes on 22 December; there is no log with it off. The part of this switch that acts on wakes, the wake guard, therefore stays on development agents.
- **How the new line gets its number.** Nothing grades verdicts automatically. A review records right, wrong or unknown through `POST /maturation/evidence`. With fewer than 20 verdicts graded right the line reads "no data", never a pass, and "unknown" does not count toward the 20. Limits: below 20 a single wrong grade does not raise an alarm by itself; a verdict graded twice counts twice; the grading route exists only where the ladder is on, so the line measures development agents; and because the entry is now at its last rung, the line informs a review and blocks nothing.
- **Read in code, not saved as a default.** Saving `enabled: true` in every config would have survived a revert.

- **Found by the reviewer: "restart sessions" could end live sessions.** The command took the list of running sessions and ended each one the blocking check called dead. With the switch off, that list had already dropped every session that did not answer, so it took a good answer and then a bad one moments later. With it on, the list holds every recorded session and one answer slower than 5 seconds was enough. It was already so on development agents; no case is known. The command now asks through the tri-state check, ends only a definite "gone" right after that session's own check, and says how many it could not check.
- **Found by the operations reviewer: the same harm with the switch off.** There the shared check still reads a timeout as dead. This command now uses the tri-state check and the recorded list whatever the switch says; the monitor's off path is unchanged. A session counts as cleaned up only when ending it worked. Two tests run the real `SessionManager`, switch on and off, against a stand-in tmux that hangs; two more cover the replies.

## Side-effects questions

1. **Over-block:** none; nothing new refuses anything. A session whose tmux answers stay unclear is kept and asked again at the next check, so a dead one can stay listed for longer. On the development agent the longest unbroken run of such answers for one session, 16 to 22 December, was about 18 minutes (counted by the author from the feature's evidence log).
2. **Under-block:** a session that hangs in silence is still not seen, as before. Slow or small machines were not measured.
3. **Level of abstraction:** the switch stays where it was read, in server.ts.
4. **Signal vs authority:** a dead verdict ends the record of a session. That authority existed before; it now needs a definite answer from tmux, where a timeout used to be enough. That holds for the regular monitor check. Inbound Telegram and the forward route still use the blocking check, unchanged.
5. **Interactions:** the switch also selects the async versions of pane capture, process checks, completion detection and key sending in the session monitor, and of the session health poll (`SessionMonitor`). With it on, `listRunningSessions()` returns the recorded sessions without asking tmux each time, so a session that just ended can be listed until the next monitor tick. Two small differences follow from the limit of four calls in flight: when it is reached, the monitor's one repeat of Enter for a stuck paste can be skipped, so that message waits for the next one; and a Codex session that ends on a rate limit can be recorded without that reason. Slack and app delivery pick from the same recorded list, so a message to a session that vanished a moment ago takes a readiness wait and a respawn and is kept. A crashed pane that tmux still shows with a prompt could receive a message until the next monitor tick, and Slack would report it as delivered; the window is narrow. The wake handler is unchanged on every agent, except that a hand-set `true` on a non-development agent no longer turns on its guard.
6. **External surfaces:** two new reply texts, only in answer to "restart sessions"; no unprompted message, no model call, no new route. New rows from this feature in `logs/feature-evidence.jsonl` on every agent (bounded and rotated by that log).
7. **Multi-machine posture:** machine-local by design: tmux belongs to one host.
8. **Rollback cost:** one agent: `monitoring.tmuxResilience.asyncHotPath.enabled: false` and a restart. Everyone: revert the commit; no config cleanup.

## Migration parity

Existing agents get it from the code; nothing is installed or saved. `migrateConfigTmuxResilienceDevGate` used to delete a saved `asyncHotPath.enabled: false` on every update, which would have removed the way back; it now leaves that value alone and still handles the other two switches.

## Self-action

unbounded-self-action: none; none added. No new loop or retry.

## Seen before

- **Searched:** the source history of the switch, the ladder entry and the parent spec (2026-12-22).
- **Found:** #4878 (queue pace) and #4950 (machine self-maintenance) turned a development-only feature on for every agent the same way, by reading a missing switch as on.
- **Differs:** the first to change its own harm line in the same step; that is stated above and in the PR text.

## Second-pass review

**Reviewer:** independent non-author subagent of Echo, fresh context, static reading only, 2026-12-22. First read: HOLD, because "restart sessions" could end live sessions while tmux was slow; it also found that "unknown" grades counted toward a pass, and several sentences that were too strong. Second read, after the repair: **CONCUR**, with two small points: end each session right after its own check, and report the unclear ones in a mixed result. Both are done as it proposed, and its wording corrections are in; that reviewer did not read the final handler. Echo's operations reviewer then read it and held the package, because with the switch off a timeout still counted as dead; this version carries the repair it asked for, and it reads the delta before the draft. Operations agreed to the new harm line and to splitting off the wake guard (2026-12-22). Tests, types and hooks run in the draft and the screen.
