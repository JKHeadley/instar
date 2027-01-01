# Late and important open tasks go to the agent’s daily work list: side effects

**Change class:** correction — corrects: observed: late tasks of the agent became reminders for the owner, and important tasks without a date could stay unseen — surface: the open tasks an agent keeps for itself

Tier 1. Runtime file: src/core/EvolutionManager.ts, src/server/routes.ts, src/server/AgentServer.ts, src/intentAlignment/IntentReview.ts, src/core/PostUpdateMigrator.ts, src/commands/init.ts, src/scaffold/templates.ts, the template of the job evolution-overdue-check with its script, and the removed src/monitoring/UndatedActionResurfacer.ts with its settings. Test file: tests/integration/daily-check-scripts.test.ts, tests/integration/evolution-actions-patch-route.test.ts, tests/unit/evolution-fast-track-lane.test.ts, tests/unit/intent-alignment-review.test.ts, tests/unit/PostUpdateMigrator-scriptJobs.test.ts, tests/e2e/daily-job-upgrade.test.ts and tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** Open tasks of the agent that were late became reminders for the owner, although only the agent can do them. Important tasks without a date could stay unseen for good.
- **Smallest change.** The check that already runs every four hours puts both kinds of tasks on one work list, and the daily review gives that list to the agent session that coordinates the work.
- **Left out on purpose.** Each computer checks its own tasks. A job that somebody changed by hand keeps what it does. No task is closed by the program.
- **Over-block and under-block.** Tasks of low and medium priority without a date are left where they are. Priority is what the agent wrote down itself.
- **Failure.** If the list cannot be refreshed, the job says why: missing settings, no connection, no answer in ten seconds, or the number of the answer. “HTTP 200” as a reason means: answered, but not readable. Neither the answer nor a key is written down. The old job wrote a notice that the check of outgoing text could refuse or that took too long; the new one writes none.
- **Does the server wait?** The check runs as a job beside the conversations and ends after ten seconds at the latest. A failed handoff to the coordinating session is tried again at the next check only while the daily review is off. With the review on, the next full review tries again.
- **Layer and authority.** The agent still has to prove that a task is done before it records it. Standing on the list changes nothing in a task. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer lists the tasks it holds itself, and the list says nothing about others. No owner that all computers agree on is needed. The daily message is sent by the leading computer when the coordinating session runs there. Otherwise the list stays on its computer and nobody is told until that is so again; the route shows it at any time.
- **External surfaces.** One route to read the list, one job, one part of the daily message and the guide for the agent. The owner loses a notice and gets none instead.
- **Rollback.** Revert the commit. An agent whose own jobs.json was upgraded keeps the new text of this one job; put the old text back there, otherwise its check for late tasks stays silent.
- LIVE: on with the installation

## Seen before

- **Searched:** the check for late tasks, the separate reminder for undated tasks, the daily review of requests and the page for notices.
- **Found:** two ways for one need; one wrote to the owner, the other needed a setting of its own before it could run on several computers and stood still without a word when one computer lacked it.
- **Difference:** one list, read in the daily review that exists already. The separate reminder, its settings and its two guides are removed.

## Constitution check

One completed run on 1 January 2027 at 09:58 Pacific, 113 standards, three possible points, all answered.

- **Why does an important task without a date wait fourteen days (Judgment Within Floors)?** The days decide only when the daily message begins to remind. A new critical task is in the list of open tasks from the first minute, and every session can take it up at once. With a date it comes up on that day. The older reminder that is removed here had no such waiting time. By default it only rehearsed; on a development agent it was live, and it stopped when a machine without the owner setting joined. So there a task without a date can come up later than it once did, but it comes up again at all.
- **Why does the message name ten tasks (Judgment Within Floors)?** It is a letter to a session, and the list itself has no limit. The message gives the total and the late count, and critical tasks stand first. So an eleventh one is seen as a number in the message and as a row in the list. The session chooses what it takes up first.
- **Why does each computer list only its own tasks (Always a Multi-Machine Entity)?** Today every computer keeps its own tasks under its own numbers, and this change does not alter that. One common list would first need numbers that are unique and a rule for two answers to one task. The record says plainly that the list speaks for its own computer only.

## Framework generality

Jobs, list and daily message are the same for every framework. The guide is written for all of them.
