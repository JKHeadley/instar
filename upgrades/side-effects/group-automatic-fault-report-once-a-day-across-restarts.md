# Side-Effects Review — The same automatic fault report is filed once a day, also across a restart

**Version / slug:** `group-automatic-fault-report-once-a-day-across-restarts`

**Change class:** correction — corrects: observed: on 24 December 2026 four server starts within an hour filed the same three fault reports four times — surface: the list of bug reports

## Three questions

1. **Harm removed, and how often:** 996 of the last 1,000 bug reports (23 December 10:54 to 24 December 18:56) were automatic reports of one feature. The other four were automatic as well: a report that a person or a session had filed was no longer in the list, which holds 1,000. Since 24 December 18:00 a fault is filed only once a day, but that rule forgets at every server start: four starts between 18:00 and 18:56 filed the same three faults four times, 12 reports instead of 3.
2. **Smallest change:** before an automatic fault report is filed, the store of the reports looks whether one with the same title is on file from the last 24 hours. If so, that one is the answer.
3. **Left out on purpose:** the rule inside the running program stays as it is; it saves reading the list at each occurrence. The faults behind the reports (the machines do not share their list of conversations) are repaired elsewhere. The reports already stored are not deleted.

## What is known and what is inferred

- Known: the title of an automatic report holds the feature and the reason, so another reason is another report and is filed at once.
- Known: every occurrence is still written to the local record of faults and to the log; only the repeated report is not filed.
- Known: after an update the same fault is filed again once 24 hours have passed since its last report, not at the start of the new version.
- Known, a limit: a fault whose report is pushed out of the list of 1,000 within a day would be filed once more.
- Known: a stored report whose date cannot be read does not count, so the new one is filed.
- Inferred: the load is lower than before; one reading of the list takes the place of a sending and a writing.

## What changes

- `src/core/FeedbackManager.ts`: the look into the stored list before an automatic fault report is filed.
- `tests/unit/feedback-auto-retry.test.ts`: one new case: the same report again after a restart, another reason, two equal reports that are not automatic, and the next day.

## 1. Over-block

An automatic report with the same feature and reason is not filed a second time within 24 hours, even if the cause is a different one. The local record keeps both.

## 2. Under-block

A reason that carries a changing number makes a new title each time and is filed each time, as before.

## 3. Level-of-abstraction fit

In the store of the reports, the one place that outlives a restart. No second file for the same knowledge.

## 4. Signal vs authority compliance

No authority over a person: reports that a person or a session files are never compared or held back.

## 4b. Judgment-point check

No judgment: the same title within 24 hours.

## 5. Interactions

The retry of reports that could not be sent works on the stored list and is not touched: a report that is on file but not yet sent is still sent by it.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A person who opens the list of reports finds their own reports in it.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: one report per fault and day, whatever the server does. Saving the memory of the running program in a file of its own was left out: the same knowledge would then stand in two places. Guard: the new test starts a new store on the same file.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine has its own list and files its own faults, as before.

## Team posture
Who may see or act stays as it is: the list of reports is read with the same access as before, nothing private is shared, and a person without access is refused in the same places.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of both files, open pull requests on them, and the night list
- **Found:** the change that files a fault once a day (24 December 2026)
- **Differs:** that one stops the repeats while the server runs; this one stops those that each start brings.

## Constitution check

24 December 2026, 21:07 PT, on the final text: one run, completed, 112 standards, one point: the 24 hours are a fixed boundary, and the same fault coming back after 23 hours 59 minutes is not filed again. Answer: the boundary is not new; it is the one that has been in force inside the running program since 24 December 2026, and this change only keeps it across a restart. No occurrence is lost: each one stands in the local record and in the log. Reports of a person or a session are not touched.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24.
