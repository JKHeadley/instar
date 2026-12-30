---
title: Promises
description: Find recorded promises, see who needs to act and learn how to close, drop or reopen a promise.
---

When your agent says "I'll tell you when the backup is done", that is a promise. Instar writes
promises down, so they do not get lost when a conversation ends or the server restarts. Open the
"Promises" page when you want to know what your agent still owes you, or what is waiting for your
answer.

You find it in the web console under "Work". At the top it says how many promises are waiting on
you, or "Nothing is waiting on you."

## The page

| Section | What is in it |
|---|---|
| "Waiting on you" | Your agent cannot go on without your answer or approval. |
| "High priority" | Open promises marked as important. |
| "I'm handling" | The agent's own open promises. |
| "Older, still open" | Open promises with no recent activity. Age alone never counts as done. |
| "Closed this week" | Promises marked "Done", "Dropped" or "Expired" in the last seven days. |

Tap any of the last three sections to expand it. You can filter by "High", "Normal", "Low" and
"Not assessed". If a due date has passed, the page says so. That alone cannot tell you whether
the agent kept the promise.

With several machines the page also shows the promises kept on the others, with the machine's name.
Machines that sent none are named, because they may just not have answered.

## One promise

Tap a row to see what you asked, what your agent promised, the due date and what comes next.
**How this came about** shows the saved history. The available actions depend on the promise.

- "Reply in the conversation" opens the chat where it was made.
- "Mark as done" closes a promise of the agent.
- "I handled this" closes a reminder that waited on you. It sends no reply and approves nothing.
- "Resume reminders" starts paused status messages again.
- "Drop this promise" closes it without it being done. You give a reason, and the reason is kept.
- "Undo — reopen" is there when your agent's own review closed the promise. Say why it should stay
  open and it goes back on the list.

## How a promise is written down

- **When your agent records a promise**, it saves what you asked and how it answered. It can
  record a one-time action, a standing rule or a setting. If the setting changes, the agent can
  try to restore it when permitted.
- **When your agent promises an update by a particular time** in a Telegram topic, it can record a dated
  promise automatically. A later message from the agent in that topic can close it. Automated
  notices and messages from you don’t count. If no update arrives and live reminders are enabled,
  the agent can post a reminder after a 15-minute grace period.
- **After a conversation**, a check can look for promises the agent missed.

Automatic capture of dated updates normally follows the check-in reminder setting. It is on by
default for development agents and off for other agents. You can change it separately with
`commitments.promisedUpdateCapture.enabled`.

At the start of a session, the agent can see up to 20 open promises. Up to eight high-priority
promises come first. Promises with status updates fill the remaining places.

## How promises are reviewed

The `promise-review` job checks promises that are due for review. For each it can keep the promise, give it a priority or a new date, or propose to close it.

- Every closure needs a written reason, and "done" needs evidence that the server tries to check.
- Something a person is waiting for is not put away without evidence.
- There is a limit per run and per day.
- When a review closes a promise, you can usually undo that decision for 30 days. Open the promise
  on the computer that holds it and give a reason. The time limit is configurable.
- Unless `commitments.promiseReview.closureDryRun` is set to `false`, the review only writes down what it would have closed.

The review is on for development agents and off for others until it is switched on.

## Withdrawing and deciding

When you drop a promise, you give a reason for closing it without marking it done. If you withdrew
a standing rule yourself and want it back, tell your agent again so it can record a new promise.

When a promise waits for your decision, approving it gives the next step back to the agent.
Declining withdraws the promise. You can add a note. For a local promise linked to Telegram,
the agent also tries to post your decision in that topic.

## For developers

### Read and record promises

- `GET /commitments` lists promises. Use `status=active` for active promises, `priority=high` for
  high priority or `scope=mesh` to include copies from other machines. The priority filter accepts
  a comma-separated list of `high`, `normal`, `low` and `unset`.
- `GET /commitments/:id` reads one promise. `POST /commitments` records one and requires `type`,
  `userRequest` and `agentResponse`.
- `GET /commitments/context` and `GET /commitments/active-context` are what a session is shown.
- `PATCH /commitments/:id` changes dates, reminders and priority of an open promise. A new
  `nextUpdateDueAt` past an older time is refused until that time is moved in the same call.
- `POST /commitments/verify` checks the promises that can be checked, such as settings.

### Change a promise

- `POST /commitments/:id/deliver` marks it done. Without one sentence of proof or a message number the
  answer is `proof-needed` and it stays open.
- `POST /commitments/:id/withdraw` (reason required), `POST /commitments/:id/resume` (reminders),
  `POST /commitments/:id/reopen` (reason required). Times that have passed are dropped and stay in the
  history, so nobody is told at once that it is late.
- `POST /commitments/:id/decide` is approve or decline for a promise that waits on the owner.
- `POST /commitments/:id/transition` changes who has the next step and what it waits for.
- `POST /commitments/:id/probe` records a check on an external dependency.
- `POST /commitments/:id/revalidate` lets a revived session state again what it is about to do.

### Review and reminders

- `GET /commitments/review/queue` lists promises due for review. Use `peek=1` to preview them.
  `POST /commitments/review/apply` submits the review decisions.
- `GET /commitments/check-in-reminder` shows the reminder state, and
  `POST /commitments/check-in-reminder/pass` runs one pass. It only sends live reminders when
  `commitments.checkInReminder.dryRun` is `false`.
- `GET /commitments/escalation-metrics` shows outcomes for promises whose sessions ended.

### Related components

`CommitmentTracker` holds the promises and `PromiseBeacon` sends status messages.
`CommitmentSentinel` looks for promises nobody recorded. `PromisedUpdateCapture` turns a named
update time into a dated promise. `PromiseReview` checks each review decision.

`CommitmentsSync` copies promises between machines. When forwarding is enabled, the agent can
send a `CommitmentMutation` to the computer that holds a promise. A `202` response with
`queued: true` means the request is waiting for delivery. Check the promise again to see
whether the change took effect.

`CommitmentSweeper` notes when a promise in the shared record has expired without changing the
entry. `PurposeCommitments` counts a project’s open promises as part of its work.

See also [The Work page](/features/work-page) and [Evolution System](/features/evolution).
