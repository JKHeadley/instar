# Side-Effects Review — A stored-message receipt says what the database did

**Version / slug:** `group-row-write-reports-what-landed`

**Change class:** correction — corrects: observed: insertKeyedMessage answers "inserted" when the database kept no row, shown by a test that fails on the main of 23 December 2026 — surface: the answer of the message row writer and the count of a log import

## Three questions

1. **Harm removed, and how often:** no lost message was found: 0 of 46,667 logged Telegram messages lack a text, and all 472 conversations hold as many rows as they count (one agent, 23 December 2026). The fault itself is on main: two new test cases fail there. When a row lacks a required field the database drops it silently, the writer reports it as stored, and the count of the conversation rises.
2. **Smallest change:** the insert returns whether a row landed and leaves the count of the conversation alone when none did; the writer turns "no row" into one more counted refusal. About 18 lines of product code in two files, two test cases.
3. **Left out on purpose:** a field of its own for this in the answer of the rebuild route (a dropped row counts there as "missing fields", which it is), and any catching of errors: a database that cannot be written still fails loudly.

## What is known and what is inferred

- Known: with a missing text the old code answers "inserted" while the table holds no row (two cases in plain Node on the base, both fail with the old source).
- Known: a log import already skips a line without text or time, so that path cannot reach the fault today. The case for it makes the store drop a row on purpose.
- Known: rows carried from another machine are checked for a text before they are written.
- Not known: whether any real Telegram, Slack or app message ever arrived without a text on another agent.

## What changes

- `src/memory/TopicMemory.ts`: `insertMessage` returns true when a new row landed; `insertKeyedMessage` answers `not-landed` when none did; a log import counts that as missing fields and not as imported. The message count of the conversation rises only with a new row, so it also no longer rises when the same message is written twice.
- `src/memory/topicRowWriter.ts`: `not-landed` is a counted and reported refusal, like the other four.

## 1. Over-block

None. No row that was stored before is refused. A row without a time used to raise an error in the count that followed; it is a counted and reported refusal now.

## 2. Under-block

A caller of `insertMessage` that ignores the answer still learns nothing. The one such caller in the server writes rows without a real message number.

## 3. Level-of-abstraction fit

The database call is the only place that knows whether a row landed, so the answer starts there.

## 4. Signal vs authority compliance

No authority: a truthful answer and a count.

## 4b. Judgment-point check

No judgment point: the number of changed rows is read.

## 5. Interactions

The row carrier between machines treats the new refusal like every other one: it does not record the row as landed, and the gap stays visible.

## 6. External surfaces

None. The refusal counts gain one name.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

If a message could not be stored, that is visible instead of silently missing from memory.

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: read the answer the database gives anyway.

## 7. Multi-machine posture
machine-local BY DESIGN: each machine keeps its own message store; the answer concerns the local write.

## Team posture
No person's content is newly stored or shown; the refusal names the message number, not its text.

## 8. Rollback cost
Revert the commit. No stored format changes.

## Seen before

- **Searched:** the open pull requests, the history of both files, and all callers of the two insert functions
- **Found:** pull request 3262 by JKHeadley (16 November 2026), which found this fault and drew the repair; this change carries it onto the main of today
- **Differs:** the original adds a counter of its own to the import and to the rebuild route; here the existing count for missing fields takes it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
