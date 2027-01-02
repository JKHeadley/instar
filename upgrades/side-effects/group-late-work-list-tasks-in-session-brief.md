- **Harm:** When a coordinating session was named to handle the agent work list, starting sessions no longer saw that list in their start-of-session brief. If the named coordinator was not running on the leading computer and no letter could leave, an old important task without a due date was named in no session. An overdue task that is neither critical nor marked fast-track was named for seven days after its due date, and then in no session either.
- **Smallest change:** Change the work-list filter in getSessionBrief so that any task already marked late after three days without an answer is included even when a coordinating session is named. Tasks that have waited less than three days remain hidden from the brief while a coordinator is named.
- **Left out on purpose:** Nothing is sent to the person using the agent, and the brief still shows only task identifiers and where to read the list. Tasks waiting fewer than three days still go only to the coordinator. The brief does not check whether the coordinator is reachable or which session is starting, keeps oldest-first order at the six-identifier limit, and keeps showing a late task until it gets a new due date or is closed with a resolution.

# Side-Effects Review — Group: a task unanswered for three days still shows at session start when a coordinator is named

**Version / slug:** `group-late-work-list-tasks-in-session-brief`

**Change class:** correction — corrects: observed: when a coordinating session was named and could not receive letters on the leading computer, tasks on the agent work list stayed hidden from session briefs — surface: getSessionBrief in EvolutionManager

## Summary of the change

Update getSessionBrief in EvolutionManager to include work-list tasks marked late after three days even when a coordinating session is named, while keeping newer entries hidden from the brief when a coordinator is named.

## Composition

The single member is upgrades/side-effects/late-work-list-tasks-in-session-brief.md, with its plain record upgrades/side-effects/late-work-list-tasks-in-session-brief.eli16.md and its release fragment upgrades/next/late-work-list-tasks-in-session-brief.md.

## Decision-point inventory

With hasCoordinator false, all waiting tasks appear as before. With hasCoordinator true, tasks waiting under three days stay hidden and tasks at or past three days appear marked LATE, up to six identifiers ordered oldest wait first. Both overdue tasks of any priority and undated high or critical tasks older than fourteen days enter the work list.

## 1. Over-block

None. The change adds late items to a read-only brief line and refuses no action.

## 2. Under-block

The brief does not check whether the coordinator is reachable before showing late tasks, does not stop showing a late task when its status is set to in_progress, and keeps showing a late task past day seven until it gets a new due date, a closing status with a resolution, or leaves the queue. At the six-identifier cap, older low-priority late tasks can hide a newer high or critical late task.

## 3. Level-of-abstraction fit

Simplest sound route: Filtering directly in getSessionBrief keeps the single brief renderer shared by every session-start hook without adding a new job, timer, or store.

## Framework generality

Every agent framework that reads the session brief from EvolutionManager receives the same rendered lines.

## 4. Signal and authority

The brief grants no new authority and changes no task status. It prints identifiers, points the session to the existing local work-list endpoint and says to keep this within agent sessions. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The existing EVOLUTION FAST-TRACK lines in getSessionBrief are unchanged and still ignore hasCoordinator, so a dated overdue task past day three can appear in both blocks. The coordinator letter and its daily clock are unchanged. The line in the brief now also says to keep the list within agent sessions, with and without a coordinator.

## 6. External surfaces

No new route, setting, file, or user message. The existing Agent work list line inside getSessionBrief now includes late entries when hasCoordinator is true.

## 6b. Operator-surface quality

No dashboard page, card, form, or user message changes. The only text affected is an internal session-start brief line read by agent sessions.

## 6c. Delight the user

- Screenshots: no visible change — one filter and one sentence inside getSessionBrief change; no page, card, button, or message to the person changes.

## 7. Multi-machine posture

Each computer builds its session brief from its own local action-queue file and workSince timestamps. Sessions starting on the computer that refreshes the work list see late tasks after three days; another computer without local workSince entries does not.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A task on the agent work list that goes unanswered for three days can no longer stay hidden from session briefs simply because a coordinating session is named. Without the change, the planned check fails on its assertion: a task that has waited three days does not appear in the Agent work list line of getSessionBrief when a coordinating session is named, while nothing appears in that line before day three.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no recurring job, timer, or message. A task leaves the brief once it is given a new due date, completed or cancelled with a resolution, or removed from the active queue.

## Evidence pointers

tests/unit/evolution-fast-track-lane.test.ts. Without the change, the planned check fails on its assertion: a task that has waited three days does not appear in the Agent work list line of getSessionBrief when a coordinating session is named, while nothing appears in that line before day three.

## Seen before

- **Searched:** getSessionBrief, actionWork, refreshActionWork, actionWorkLetter and updateAction in src/core/EvolutionManager.ts.
- **Found:** getSessionBrief dropped the entire work list whenever hasCoordinator was true, leaving late tasks invisible if the named coordinator did not receive a letter.
- **Difference:** late tasks (three days or more in workSince) now pass through the filter even when hasCoordinator is true, while tasks under three days stay hidden.

## Constitution check

One completed run, 113 standards, three possible points, answered here. Nothing was changed for them.

- **Should an urgent overdue task show sooner than after three days?** The supervising session gets it with the next daily letter, whatever its priority. When that letter cannot leave, an overdue task still counts in the fast-track section of the brief from its due date. An important task without a due date is seen by no session before the third day. The three days are not new: they are the existing mark for a task that got no answer. This change only adds a second place where such a task shows, so nothing is seen later than before.
- **Can six old tasks hide a seventh?** The line names the six oldest and always gives the total, so a seventh is counted even when it is not named, and the line points to the complete list. The limit of six stood there before and keeps the brief short. Rotating the names would be a change of its own; the papers name the limit.
- **Why only on the computer that keeps the list?** The list is kept on that computer and the brief reads it there. Sessions on another computer do not get the line, as before this change. Carrying the list to every computer is a larger change; the papers name it as a limit.

## Second-pass review

**Reviewer:** Constitutional Alignment, another session than the builder.

**Verdict:** PASS on the code, on 1 January 2027 (message 3bb3bd76).

1. The reviewer read the difference on its first head and again after one sentence was added to the line; the second verdict replaces the first.
2. The reviewer's points for the papers are in the plain summary: what now happens after three days, that at most six tasks are named beside the total, and that a computer on which no new session starts still tells nobody.
3. The older case about the brief without a named session stays valid: its name now describes the first three days.
4. After this verdict one missing import in a test was repaired. The source is the one the reviewer read.
5. The full suite was not run by the reviewer; the results stand in the evidence.
