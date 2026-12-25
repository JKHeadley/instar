# Side-Effects Review — Group: two things that made the server stand still are gone

**Version / slug:** `group-two-standstills-are-gone`

**Change class:** correction — corrects: observed: on 25 December 2026 between 09:05 and 10:05 a question for the inbox without a limit froze the server 4 times for more than two seconds and gave the asker nothing after 20 seconds; on 25 December 2026 between 09:05 and 10:05 the look of the watchdog for sessions stopped by a rate limit held the server for 23 seconds — surface: the answer to a question for the inbox or the outbox and the look of the watchdog for a rate limit

1. **Harm, one per member:** (1) A question for the inbox or the outbox without a limit read and sorted every stored message. On a server with a long history that froze it for more than two seconds, four times in one hour, and the asker gave up after 20 seconds with nothing. The outbox with a limit gave any messages, not the newest. (2) Every 30 seconds the watchdog looks at the screen of each session, to find one that a rate limit has stopped. The server stood still during each look: 23 seconds in one hour with about 30 sessions, more than any other single look of this kind.
2. **Smallest change:** (1) Without a limit both routes give the newest 200 and say whether there is more. The outbox uses the same short way as the inbox. (2) The round fetches the picture in the background, in the way that already exists for the other watchers, and then decides as before.
3. **Left out:** (1) the questions inside the server that need every message, the exact totals of the statistics, how messages are written, kept and delivered, and the limit of 200 that was already there. (2) how often is looked, how many lines, how a rate limit or a used-up account is recognised, the waiting times and what happens then. The switch that turns the background way off keeps its meaning.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Questions inside the server that need every message keep their full reading | group-two-standstills-are-gone.md | upgrades/side-effects/two-standstills-are-gone.eli16.md |
| How often it looks and what it decides stay the same | group-two-standstills-are-gone.md | upgrades/side-effects/two-standstills-are-gone.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An asker without a limit gets at most 200 messages at a time and can ask for the next page.
2. **Under-block:** A question with a filter that matches little, for example unread messages, still reads the whole store in small batches. The picture can be a few milliseconds older than before when it is judged; pictures 30 seconds apart are compared, so this changes nothing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The retry of deliveries, the start of the server and the check-in between agents ask the store directly and keep their full reading. Two looks at the same session at the same moment share one picture, as the background way already does.
6. **External surfaces:** the answer of the two routes has one more field, truncated; the server no longer stands still during the look of the watchdog.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Both changes treat claude-code, codex-cli and gemini-cli alike: the same picture of the screen is read, and the message store does not know the program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The question for the messages: without the repair 93 of 99 cases of the two test files pass and exactly the six planned ones fail; with it all 1123 cases of the 58 named files that run pass (664 unit, 334 integration, 125 end to end), 1 is switched off in main itself.
- The look of the watchdog: without the repair 9 of 11 cases of the test file pass and exactly the two planned ones fail; with it all 1157 cases of the 44 named files pass (1082 unit, 54 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The server answers more evenly, and a question for the messages is answered at once.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The watchdog looks as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: two for the question for the messages, one for the look of the watchdog.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A question for the messages without a limit gets the newest page

- **Harm:** a question for the inbox or the outbox without a limit read and sorted every stored message. On a server with a long history that froze it for more than two seconds, four times in one hour, and the asker gave up after 20 seconds with nothing. The outbox with a limit gave any messages, not the newest.
- **Smallest change:** without a limit both routes give the newest 200 and say whether there is more. The outbox uses the same short way as the inbox.
- **Left out on purpose:** the questions inside the server that need every message, the exact totals of the statistics, how messages are written, kept and delivered, and the limit of 200 that was already there.

### Summary of the change

GET /messages/inbox and GET /messages/outbox default to the existing cap of 200, read one more than the page and add truncated. queryOutbox uses readNewestInboxEnvelopes when a limit is given, sorts newest first and heeds the offset. Inner callers without a limit still read everything. Tier 1.

### Decision-point inventory

None added. The cap of 200 existed; it now also holds when no limit is named.

### 1. Over-block

An asker without a limit gets at most 200 messages at a time.

### 2. Under-block

A question with a filter that matches little, for example unread messages, still reads the whole store in small batches, because an old match must be found. This change helps the question without a filter. The statistics still read everything.

### 3. Level-of-abstraction fit

Simplest sound route: the two routes for the default, the store for the order.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The retry of deliveries, the start of the server and the check-in between agents ask the store directly and keep their full reading.

### 6. External surfaces

No page changes. The answer of the two routes has one more field, truncated.

### 7. Multi-machine posture

Each machine answers from its own store, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The default sits at the edge, where askers from outside come in; the inside is untouched. Four freezes of 2.1 to 2.5 seconds in the hour from 09:05 to 10:05 Pacific on 25 December 2026, each beside such a question. The gain is counted after the installation; reading the newest page still looks at the date of every file.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/message-store-bounded-inbox.test.ts, tests/integration/messaging-routes.test.ts. Four freezes of 2.1 to 2.5 seconds in the hour from 09:05 to 10:05 Pacific on 25 December 2026, each beside such a question. The gain is counted after the installation; reading the newest page still looks at the date of every file.

### Seen before

- **Searched:** every asker of the two routes and of the two store methods, the documentation, what has landed on these files, and open changes.
- **Found:** a short way to read only the newest messages exists since #4702, but only for the inbox and only with a limit. The outbox neither sorted nor heeded the offset.
- **Differs:** no page of the dashboard and no shipped script needs the whole list.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the fixed cap of 200 justified?** The cap is older than this change and already held for every question that named a limit. It refuses nothing: the answer says that there is more, and the offset gives the next 200. A program at the edge has nothing to judge here; the asker decides whether to go on.
- **Is it right that each machine answers from its own store?** This change neither sets nor alters where messages are kept. The two routes have always answered from the store of the machine that is asked; only the length of one answer changes.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order and named the solution, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The routes read one more than the page and give out only the page, so the note about more messages is true and not guessed.
2. A missing, negative or unreadable limit gives 200, which was the highest value before. A named limit works as before.
3. The outbox matches the sender, the kind and the priority, the same three as without a limit.
4. The order is the one of the inbox: newest first, equal times by the id.
5. An old unread message behind many read ones is still found, because the reading goes on until the page is full or the store ends.
6. The callers inside the server name no limit and still get everything; a test counts it.
7. The runs hold every test file that names the two routes, the two store methods or the store.

Tier 1. Runtime file: src/messaging/MessageStore.ts, src/server/routes.ts. Test file: tests/unit/message-store-bounded-inbox.test.ts, tests/integration/messaging-routes.test.ts.

- **Harm removed.** A question for the inbox or the outbox without a limit read and sorted every stored message. On a server with a long history that froze it for more than two seconds, four times in one hour, and the asker gave up after 20 seconds with nothing. The outbox with a limit gave any messages, not the newest.
- **Smallest change.** Without a limit both routes give the newest 200 and say whether there is more. The outbox uses the same short way as the inbox.
- **Left out on purpose.** The questions inside the server that need every message, the exact totals of the statistics, how messages are written, kept and delivered, and the limit of 200 that was already there.
- **Over-block and under-block.** An outside script that took the answer for the whole list now gets 200. The answer says so in the field truncated, and the offset gives the rest. A limit of 0 or one that cannot be read gave 50 until now and gives 200 from now on.
- **Failure.** If the store cannot be read, the route answers with an error as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers from its own store, as before.
- **External surfaces.** No page changes. The answer of the two routes has one more field, truncated.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every asker of the two routes and of the two store methods, the documentation, what has landed on these files, and open changes.
- **Found:** a short way to read only the newest messages exists since #4702, but only for the inbox and only with a limit. The outbox neither sorted nor heeded the offset.
- **Differs:** no page of the dashboard and no shipped script needs the whole list.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the fixed cap of 200 justified?** The cap is older than this change and already held for every question that named a limit. It refuses nothing: the answer says that there is more, and the offset gives the next 200. A program at the edge has nothing to judge here; the asker decides whether to go on.
- **Is it right that each machine answers from its own store?** This change neither sets nor alters where messages are kept. The two routes have always answered from the store of the machine that is asked; only the length of one answer changes.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The watchdog looks at the sessions in the background

- **Harm:** every 30 seconds the watchdog looks at the screen of each session, to find one that a rate limit has stopped. The server stood still during each look. With about 30 sessions that was 23 seconds in one hour, more than any other single look of this kind.
- **Smallest change:** the round fetches the picture in the way that already exists for the other watchers, in the background, and then decides as before.
- **Left out on purpose:** how often is looked, how many lines, how a rate limit or a used-up account is recognised, the waiting times and what happens then. The switch that turns the background way off keeps its meaning.

### Summary of the change

checkSession awaits the existing asynchronous capture and passes the text to checkRateLimited, which stays synchronous and takes the text as an optional second argument. The method that chooses between both ways is no longer private; the compiled SessionManager is the same. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. The check refuses nothing.

### 2. Under-block

The picture can be a few milliseconds older than before when it is judged. The check compares pictures that are 30 seconds apart, so this changes nothing.

### 3. Level-of-abstraction fit

Simplest sound route: the round of the watchdog, which already waits for other looks.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The same picture is read.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Two looks at the same session with the same number of lines at the same moment share one picture, as the background way already does.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine watches its own sessions, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The one look that was left over now goes the way of the others. 23 seconds of standstill in the hour from 09:05 to 10:05 Pacific on 25 December 2026, about 6.6 milliseconds for each look. Starting a look in the background still takes about 3.3 milliseconds, so about half of it goes away, not all. The gain is counted after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/SessionWatchdog-rate-limit-settle.test.ts. 23 seconds of standstill in the hour from 09:05 to 10:05 Pacific on 25 December 2026, about 6.6 milliseconds for each look. Starting a look in the background still takes about 3.3 milliseconds, so about half of it goes away, not all. The gain is counted after the installation.

### Seen before

- **Searched:** the round of the watchdog, every caller of this check, the ways to take the picture of a session, the switch for the background way, what has landed on these files, and open changes.
- **Found:** the other watchers of the server already take the picture in the background; this one was left over.
- **Differs:** the looks of other parts that still hold the server are not touched here.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of background calls judged or only fixed?** This change adds no limit. It uses the background way that the other watchers of the server already share, with the limit that is there today, whose purpose is that a slow terminal program cannot pile up calls. When it is reached, nothing is decided and nothing is refused: the look counts as empty, and the next one comes 30 seconds later. A judgment by a model for each look would cost far more than the look itself.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order, named the solution and wrote the cases for the round, so this is not an independent reading. The independent readings are those of Ladder Operations and Safe Build, both PASS.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The picture is fetched before the check begins; inside the check nothing is awaited, so its state cannot change halfway.
2. The background way gives no picture when the session is gone, the program fails or the time is over, like the direct one. It also gives none when its limit of calls at the same time is reached (found by Safe Build). Then the waiting time of that session starts again, so a stopped session is found one round or more later. It can only be late, never wrong.
3. With the switch off the direct way is taken, as before, and the gain is gone.
4. The check itself, its waiting times and its messages are unchanged.
5. In SessionManager.ts only the word private goes; the compiled file is the same, byte for byte.
6. The runs hold every test file that names SessionWatchdog, and two for SessionManager.ts that the test runner adds by itself.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts, src/core/SessionManager.ts. Test file: tests/unit/SessionWatchdog-rate-limit-settle.test.ts.

- **Harm removed.** Every 30 seconds the watchdog looks at the screen of each session, to find one that a rate limit has stopped. The server stood still during each look. With about 30 sessions that was 23 seconds in one hour, more than any other single look of this kind.
- **Smallest change.** The round fetches the picture in the way that already exists for the other watchers, in the background, and then decides as before.
- **Left out on purpose.** How often is looked, how many lines, how a rate limit or a used-up account is recognised, the waiting times and what happens then. The switch that turns the background way off keeps its meaning.
- **Over-block and under-block.** None known. If the picture cannot be taken, or too many background calls run at once, nothing is found this time and the waiting time starts again: a stopped session is then found later, never wrongly.
- **Failure.** A session that ends while the picture is taken gives no picture, and the round goes on, as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own sessions, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the round of the watchdog, every caller of this check, the ways to take the picture of a session, the switch for the background way, what has landed on these files, and open changes.
- **Found:** the other watchers of the server already take the picture in the background; this one was left over.
- **Differs:** the looks of other parts that still hold the server are not touched here.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of background calls judged or only fixed?** This change adds no limit. It uses the background way that the other watchers of the server already share, with the limit that is there today, whose purpose is that a slow terminal program cannot pile up calls. When it is reached, nothing is decided and nothing is refused: the look counts as empty, and the next one comes 30 seconds later. A judgment by a model for each look would cost far more than the look itself.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The same picture is read.
