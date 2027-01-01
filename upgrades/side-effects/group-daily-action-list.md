- **Harm:** Open tasks of the agent that were late became reminders for the owner, although only the agent can do them. Important tasks without a date could stay unseen for good.
- **Smallest change:** The check that already runs every four hours puts both kinds of tasks on one work list, and the daily review gives that list to the agent session that coordinates the work.
- **Left out on purpose:** Each computer checks its own tasks. A job that somebody changed by hand keeps what it does. No task is closed by the program.

# Side-Effects Review — Group: late and important open tasks go to the agent’s daily work list

**Version / slug:** `group-daily-action-list`

**Change class:** correction — corrects: observed: late tasks of the agent became reminders for the owner, and important tasks without a date could stay unseen — surface: the open tasks an agent keeps for itself

## Summary of the change

The job that looked for late tasks wrote a notice for the owner. It now refreshes a work list on the server. The daily review of requests gives the list to the coordinating session. The older, separate reminder for important tasks without a date is taken out, with its settings and its two routes.

## Composition

The single member is upgrades/side-effects/daily-action-list.md, with its plain record upgrades/side-effects/daily-action-list.eli16.md and its release fragment upgrades/next/daily-action-list.md.

## Decision-point inventory

Which tasks stand on the list: a day that has passed, or high and critical priority, older than fourteen days and no usable day. Dates and priority decide, no model.

## 1. Over-block

A refused answer names what is missing. An update without a usable field is now refused, where it was accepted and lost before.

## 2. Under-block

The message names ten tasks at most. The rest stands in the list, and its number is in the message.

## 3. Level-of-abstraction fit

Simplest sound route: The check and the daily review exist already and now share one list. The separate reminder with its own settings is not needed any more.

## Framework generality

Jobs, list and daily message are the same for every framework. The guide is written for all of them.

## 4. Signal and authority

The agent still has to prove that a task is done before it records it. Standing on the list changes nothing in a task. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

Dates and priority are compared. No model is asked and no new judgment is made.

## 5. Interactions

A job changed by hand and a job that is switched off stay as they are. A session of this computer sees a short form of the list and the way to the whole one when no coordinator is named.

## 6. External surfaces

One route to read the list, one job, one part of the daily message and the guide for the agent. The owner loses a notice and gets none instead.

## 7. Multi-machine posture

Each computer lists the tasks it holds itself, and the list says nothing about others. No owner that all computers agree on is needed. The daily message is sent by the leading computer when the coordinating session runs there. Otherwise the list stays on its computer and nobody is told until that is so again; the route shows it at any time.

## 8. Rollback cost

Revert the commit. An agent whose own jobs.json was upgraded keeps the new text of this one job; put the old text back there, otherwise its check for late tasks stays silent.

## Conclusion

Late tasks and important tasks without a date reach the one who can do them, and the owner is not asked. Without the change, the cases get no work list, the job still writes to the page of the owner, and the script says the same sentence for a refused request, a missing answer and missing settings.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The job refreshes one list and writes one line. The same list again makes no second message on the same day.

## Evidence pointers

tests/integration/daily-check-scripts.test.ts, tests/integration/evolution-actions-patch-route.test.ts, tests/unit/evolution-fast-track-lane.test.ts, tests/unit/intent-alignment-review.test.ts, tests/unit/PostUpdateMigrator-scriptJobs.test.ts, tests/e2e/daily-job-upgrade.test.ts and tests/e2e/intent-alignment-alive.test.ts. Without the change, the cases get no work list, the job still writes to the page of the owner, and the script says the same sentence for a refused request, a missing answer and missing settings.

## Seen before

- **Searched:** the check for late tasks, the separate reminder for undated tasks, the daily review of requests and the page for notices.
- **Found:** two ways for one need; one wrote to the owner, the other needed a setting of its own before it could run on several computers and stood still without a word when one computer lacked it.
- **Difference:** one list, read in the daily review that exists already. The separate reminder, its settings and its two guides are removed.

## Constitution check

One completed run on 1 January 2027 at 09:58 Pacific, 113 standards, three possible points, all answered.

- **Why does an important task without a date wait fourteen days (Judgment Within Floors)?** The days decide only when the daily message begins to remind. A new critical task is in the list of open tasks from the first minute, and every session can take it up at once. With a date it comes up on that day. The older reminder that is removed here had no such waiting time. By default it only rehearsed; on a development agent it was live, and it stopped when a machine without the owner setting joined. So there a task without a date can come up later than it once did, but it comes up again at all.
- **Why does the message name ten tasks (Judgment Within Floors)?** It is a letter to a session, and the list itself has no limit. The message gives the total and the late count, and critical tasks stand first. So an eleventh one is seen as a number in the message and as a row in the list. The session chooses what it takes up first.
- **Why does each computer list only its own tasks (Always a Multi-Machine Entity)?** Today every computer keeps its own tasks under its own numbers, and this change does not alter that. One common list would first need numbers that are unique and a rule for two answers to one task. The record says plainly that the list speaks for its own computer only.

## Second-pass review

**Reviewer:** Constitutional Alignment and Claude Builder One read the code, Jobs and Projects read whether it does what was ordered, all by 1 January 2027. None of them wrote the code, and none ran the tests. Jobs and Projects gave the order and finished this record.

**Verdict:** PASS

1. The reason a failed job gives was the same for every cause before. Constitutional Alignment tried the new script with eleven different answers; each gives its own plain reason.
2. “HTTP 200” as a reason can look like a success. It means that the server answered and the answer was not readable. Both readers accept it with this sentence.
3. After both readings one sentence of the plan text in src/data/feature-ladders.json became shorter, because that text has a limit. Nothing else changed.
4. A task leaves the list only with a future day, a proof or a reason. The program closes none.
5. The list names only the tasks of its own computer, and it says so.
