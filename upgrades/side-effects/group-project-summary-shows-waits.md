- **Harm:** A project could appear to be moving while all its steps were on hold or only a measurement was due.
- **Smallest change:** Use the same wait labels on the Work page and in the project summary. Put work ahead of these waits and mark which rows count as moving.
- **Left out on purpose:** The verdict and every restart stay as they are. Only the words, the order and which rows count as moving change.

# Side-Effects Review — Group: the project summary says when work is waiting

**Version / slug:** `group-project-summary-shows-waits`

**Change class:** correction — corrects: observed: a project waiting for a measurement could read as moving — surface: project summary and Work page

## Summary of the change

The summary adds a status label, an activity category for counting and a separate note about progress. The Work page shares the wait labels and sorts waits after other projects in the same state.

## Composition

The single member is upgrades/side-effects/project-summary-shows-waits.md, with its plain record upgrades/side-effects/project-summary-shows-waits.eli16.md and its release fragment upgrades/next/project-summary-shows-waits.md.

## Decision-point inventory

A recorded wait takes precedence over a measurement. A wait for your decision stays outside the group waiting on work.

## 1. Over-block

No action is blocked by the new labels.

## 2. Under-block

Readers using only the stored verdict can still count waits as movement. If a wait for a decision of the person and a dated wait of the agents are recorded at once, the dated wait is shown, as before this change. No case covers that.

## 3. Level-of-abstraction fit

Simplest sound route: The server already has the checks, deadlines and wait reasons when it prepares the rows.

## Framework generality

The server prepares the same labels regardless of the framework running the project.

## 4. Signal and authority

The display does not decide whether to restart work or ask a question. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new judgment is requested. The summary reads existing decisions.

## 5. Interactions

The next check time and permission to restart remain independent of the displayed words.

## 6. External surfaces

The project summary adds stateWords, activity and progressWords. The Work page keeps its existing state field. Both lists put moving work before waits. Beyond that their orders are their own.

## 7. Multi-machine posture

The summary formats dates in the configured time zone and falls back to local time.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A reader can tell why work is waiting without treating a wait as evidence of progress. Without the change, Work labels a lone measurement as moving and can put a held project ahead of active work. Checks and inspections lack the summary labels for report deadlines and dated waits. The summary can put a held inspection ahead of verified progress. The dashboard response lacks the wait label when timing is unknown, and a failed read lacks its own progress explanation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Preparing the summary starts no work and schedules no repeat.

## Evidence pointers

tests/e2e/chief-of-staff-alive.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/cos-measured-loop.test.ts and tests/unit/work-projects-quiet-stalled.test.ts. Without the change, Work labels a lone measurement as moving and can put a held project ahead of active work. Checks and inspections lack the summary labels for report deadlines and dated waits. The summary can put a held inspection ahead of verified progress. The dashboard response lacks the wait label when timing is unknown, and a failed read lacks its own progress explanation.

## Seen before

- **Searched:** The Work route and the project summary both read project checks.
- **Found:** Work already described held steps and dated waits.
- **Difference:** The summary now shares those words and both views recognize pending measurements.

## Constitution check

One completed run on 1 January 2027 at 09:33 Pacific, 113 standards, one possible point, answered.

- **Can a dated wait of the agents hide a decision the person still owes (Verify the State, Not Its Symbol)?** Only the short status line names one of the two waits, and it names the same one as before this change. The sign that a project needs the person is taken from the recorded wait itself and not from that line. So the row stays marked as needing them, and its place and its question stay as they are. This change only brings the same line to the summary that agents read.

## Second-pass review

**Reviewer:** Project Momentum read the code, Jobs and Projects read whether it does what was ordered, both by 1 January 2027. Neither wrote any of the code or the cases, and neither ran the tests. Jobs and Projects gave the order and finished this record.

**Verdict:** PASS

1. The saved verdict, the permission to restart and the time of the next check are passed on as they were. Only three fields for display are new in the summary.
2. The words for each state moved into one file that the page and the summary share. They are unchanged, except that a project with nothing left but a measurement now says so.
3. A wait for a decision of the person is never counted as waiting on the agents and does not sink in the list.
4. An open automatic check beside a measurement keeps the project at “Moving”.
5. If a wait for the person and a dated wait of the agents are recorded at once, the dated wait is shown. That was so before this change, and no case covers it.
