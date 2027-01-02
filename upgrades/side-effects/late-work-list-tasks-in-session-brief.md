# A task unanswered for three days still shows at session start when a coordinator is named: side effects

**Change class:** correction — corrects: observed: when a coordinating session was named and could not receive letters on the leading computer, tasks on the agent work list stayed hidden from session briefs — surface: getSessionBrief in EvolutionManager

Tier 1. Runtime file: src/core/EvolutionManager.ts. Test file: tests/unit/evolution-fast-track-lane.test.ts.

- **Harm removed.** When a coordinating session was named to handle the agent work list, starting sessions no longer saw that list in their start-of-session brief. If the named coordinator was not running on the leading computer and no letter could leave, an old important task without a due date was named in no session. An overdue task that is neither critical nor marked fast-track was named for seven days after its due date, and then in no session either.
- **Smallest change.** Change the work-list filter in getSessionBrief so that any task already marked late after three days without an answer is included even when a coordinating session is named. Tasks that have waited less than three days remain hidden from the brief while a coordinator is named.
- **Left out on purpose.** Nothing is sent to the person using the agent, and the brief still shows only task identifiers and where to read the list. Tasks waiting fewer than three days still go only to the coordinator. The brief does not check whether the coordinator is reachable or which session is starting, keeps oldest-first order at the six-identifier limit, and keeps showing a late task until it gets a new due date or is closed with a resolution.
- **Over-block and under-block.** Any starting session on the same computer sees late tasks once three days pass, even if the named coordinator is running and has not updated the task yet, and even if the starting session belongs to another topic or role. A dated overdue task also appears in the fast-track section of the same brief.
- **Failure.** If the local work list has not been refreshed or has no waiting entries, the Agent work list line is omitted as before. Nothing throws or blocks session start.
- **Does the server wait?** No. The filter runs in memory over the already-loaded work list when the brief is built.
- **Layer and authority.** The brief grants no new authority and changes no task status. It prints identifiers, points the session to the existing local work-list endpoint and says to keep this within agent sessions. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer builds its session brief from its own local action-queue file and workSince timestamps. Sessions starting on the computer that refreshes the work list see late tasks after three days; another computer without local workSince entries does not.
- **External surfaces.** No new route, setting, file, or user message. The existing Agent work list line inside getSessionBrief now includes late entries when hasCoordinator is true.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: any work-list task that has waited three days without a new due date or closing note appears in the Agent work list line of session briefs on that computer even when a coordinating session is named.

## Seen before

- **Searched:** getSessionBrief, actionWork, refreshActionWork, actionWorkLetter and updateAction in src/core/EvolutionManager.ts.
- **Found:** getSessionBrief dropped the entire work list whenever hasCoordinator was true, leaving late tasks invisible if the named coordinator did not receive a letter.
- **Difference:** late tasks (three days or more in workSince) now pass through the filter even when hasCoordinator is true, while tasks under three days stay hidden.

## Constitution check

One completed run, 113 standards, three possible points, answered here. Nothing was changed for them.

- **Should an urgent overdue task show sooner than after three days?** The supervising session gets it with the next daily letter, whatever its priority. When that letter cannot leave, an overdue task still counts in the fast-track section of the brief from its due date. An important task without a due date is seen by no session before the third day. The three days are not new: they are the existing mark for a task that got no answer. This change only adds a second place where such a task shows, so nothing is seen later than before.
- **Can six old tasks hide a seventh?** The line names the six oldest and always gives the total, so a seventh is counted even when it is not named, and the line points to the complete list. The limit of six stood there before and keeps the brief short. Rotating the names would be a change of its own; the papers name the limit.
- **Why only on the computer that keeps the list?** The list is kept on that computer and the brief reads it there. Sessions on another computer do not get the line, as before this change. Carrying the list to every computer is a larger change; the papers name it as a limit.

## Framework generality

Every agent framework that reads the session brief from EvolutionManager receives the same rendered lines.
