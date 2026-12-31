# Side-Effects Review — Group: the Telegram reader follows quick updates, and promises come up sooner

**Version / slug:** `group-quick-updates-and-sooner-promises`

**Change class:** correction — corrects: observed: on 30 December 2026 more than half of the list waiting for the promise review were confirmed work orders whose day was still ahead and which another part already follows; a quiet run gets a generic reminder even when its conversation has a recent goal; after an update with a quick restart of the server the Telegram reader went on running the old version for good; the list that decides when a feature may be switched on for everyone counted a word that the log of the resume queue never writes, so a loss could not be seen there — surface: the list of rows due for the promise review of an agent and AutonomousProgressHeartbeat.remindQuietRun and the Telegram reader after an update and feature list for the maturation board

1. **Harm, one per member:** (1) An agent goes through its open promises regularly. The same list also holds work orders between its sessions, and each of these has its own day and its own reminder. The review read them all the same, so the real promises had to wait behind them. (2) The reminder asks an agent to say how its work goes without giving it the recent goal that is already at hand for that conversation. (3) The reader does not start itself anew while a planned restart of the server is under way. The mark of such a restart was taken away only when a check had seen the server down. A quick restart is over before the next check, so the mark stayed, and the reader kept its old version. This was seen on 30 December 2026 on one computer. (4) A list says for every new feature which numbers must be reached before it is switched on for everyone. For the queue that resumes interrupted sessions it counted a word that the log never writes, so expired entries looked like none. It also asked for more interruptions than happen in ordinary use.
2. **Smallest change:** (1) A confirmed, open order rests in the review while its day is ahead, unless that day was already moved twice. LIVE: with the installation, where the promise review is switched on. (2) The existing private reminder also quotes the goal and its time, when the conversation matches and the note is at most one hour old. LIVE: with the installation. (3) One comparison in an existing line: the mark holds for the five minutes that were always meant for it. LIVE: with the installation; a reader that runs today has to be started once by hand. (4) Four changed places in one list, and one case that compares the counted words with the source. LIVE: with the installation; no feature is switched on or off.
3. **Left out:** (1) Every real promise is reviewed as before, and so is an order whose day is past, which nobody confirmed, or for which a person waits. (2) When the reminder comes, who gets it, and the rules for sending a report stay. (3) The mark itself, and what it does while the server is away. A server that does not come back in five minutes is treated as before. (4) Every feature itself, every switch, the way the numbers are read, and all other entries of the list.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The promise review leaves a work order alone until its day is past | group-quick-updates-and-sooner-promises.md | upgrades/side-effects/quick-updates-and-sooner-promises.eli16.md |
| A quiet run can see its recent goal in a reminder | group-quick-updates-and-sooner-promises.md | upgrades/side-effects/quick-updates-and-sooner-promises.eli16.md |
| The Telegram reader also follows an update after a quick restart | group-quick-updates-and-sooner-promises.md | upgrades/side-effects/quick-updates-and-sooner-promises.eli16.md |
| Three features are judged by what their records hold | group-quick-updates-and-sooner-promises.md | upgrades/side-effects/quick-updates-and-sooner-promises.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small correction in the background, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the promise review a revert does. For the reminder a revert does. For the reader a revert does. For the feature list a revert does.

## Side-effects questions

1. **Over-block:** An order that becomes pointless before its day is no longer found by the review; whoever gave it can still take it back. Without a clear record of the session the goal is left out, although it could have helped. After a planned restart the reader still waits, but no longer than about ten minutes. One step on the board now waits openly for two conditions that its design required before.
2. **Under-block:** If the part that follows orders is switched off, an order still rests until its day. The note is written by a model and can still name an earlier goal; the reminder says that it may be wrong. The new start of the reader has not been tried in a real installation yet. Four interruptions are a small number, so the review of the resume queue still reads the single cases.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The promise review closes nothing by this rule. The quoted goal is data and allows nothing. The reader could start itself anew already. The feature list switches nothing on or off. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The part that follows orders keeps its own reminder. The goal is quoted as data and gives no order and no permission. The server must be healthy at every look of five minutes before the reader starts anew. The numbers feed a review that reads them together with the single cases.
6. **External surfaces:** None directly; promises come up sooner in the look of the agent; None; the reminder goes to the working session only; The reader of Telegram messages on each computer and the text of its status; The board for new features shows other numbers for three features.
7. **Multi-machine posture:** Each computer reviews its own rows, as before. Each computer reads only the note of a run that works on it. Each computer looks at its own reader and its own server. Every computer reads the feature list that comes with its version.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the orders appear in the list again. After a revert the reminder is generic again. After a revert a reader can stay on the old version again after a quick restart. After a revert the feature list counts the old word again.

## Framework generality

The list for the promise review is made by the server and is the same for every agent program. The server writes the same reminder for every agent program. The Telegram reader is one program for every agent program. The feature list is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case fails. With it all 18735 cases of the 117 named files pass, none skipped.
- Without the change exactly the one planned case fails. With it all 18694 cases of the 116 named files pass, none skipped.
- Without the change exactly the one planned case fails. With it all 19297 cases of the 150 named files pass, none skipped.
- Without the change exactly the one planned case fails. With it all 19290 cases of the 143 named files pass, none skipped.

## 6b. Operator-surface quality

No page for the promise review changes. No page for the reminder changes. No page for the reader changes. The board for new features keeps its form; only numbers differ.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The promise review runs as often as before, with fewer rows. The reminder comes as often as before, at most once in three hours. The reader starts itself anew at most once for an update. The review of new features runs as often as before.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The promise review leaves a work order alone until its day is past: 2026-12-24 #5077 "The promise review reads real promises first"; 2026-12-28 #5612 "A day more than 24 hours ahead asks what the work waits for"; 2026-12-26 #5379 "An old promise comes back to its owner, and none is given up without a look".
  - A quiet run can see its recent goal in a reminder: Earlier landed changes: none near. Words searched: reminder, goal, recent, quotation, heartbeat, quiet, inaccurate, selected.
  - The Telegram reader also follows an update after a quick restart: 2026-12-29 #5691 "The Telegram reader takes up an update by itself".
  - Three features are judged by what their records hold: 2026-12-28 #5593 "A feature with an open condition is not called ready"; 2026-12-28 #5617 "The maturation board reads six logs where they are written".
- **Differs:** Orders that nobody confirmed were left out already; now confirmed ones rest too. The reminder was there; now it can name the goal. The reader followed after a slow restart already; now also after a quick one. The list was there; four places in it are corrected.

## Constitution check

Checked for each change by 30 December 2026 (one check for the promise review; one check for the reminder of a quiet run; one check for the reader; one check for the feature list), every run completed; every point is answered in the member's record: One completed check for the promise review with two points about one case, which led to a change, One completed check for the reminder of a quiet run with two points, both answered in its record, One completed check for the reader with four points, all answered in its record, One completed check for the feature list with two points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The promise review leaves a work order alone until its day is past

- **Harm:** An agent goes through its open promises regularly and asks of each one: is it kept, is it still wanted, does it need attention? The same list also holds work orders between the agent's sessions. A confirmed order has its own day and its own reminder. The review read them all the same, so it could not catch up, and the real promises had to wait behind them.
- **Smallest change:** one condition: a confirmed, open order rests in the review while its day is ahead, unless that day was already moved twice.
- **Left out on purpose:** Every real promise is reviewed as before. So is an order whose day is past, one that nobody confirmed and that did not come from a message, one whose day cannot be read, one whose day was moved twice, and every row a person waits for. The rules for closing, the limits and the order of the list stay too.

### Summary of the change

PromiseReview.ts gets one small function that reads an order's present state, and one condition in the list of due rows.

### Decision-point inventory

Does this row belong in the review now? The code decides it from stored facts: open, confirmed, its day, how often that was moved, and whether a person waits. No meaning is judged.

### 1. Over-block

Nothing is refused. A row rests, and it can still be read, closed or changed in every other way.

### 2. Under-block

An order with one day far ahead rests until then.

### 3. Level-of-abstraction fit

Simplest sound route: The list of due rows is made in one place, and both the queue and the count that starts the review use it.

### Framework generality

The list is made by the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. The rule closes nothing and tells nobody anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. The review has fewer rows to read.

### 5. Interactions

The older rule for orders that nobody confirmed comes first and is unchanged. A day that the review itself has set for a row is still respected afterwards.

### 6. External surfaces

No page changes. The list is read by the agent's own review job.

### 7. Multi-machine posture

Each machine reviews its own rows, as before. An order that was moved or closed on another machine counts here once that change has arrived, as in the pass that follows orders.

### 8. Rollback cost

Revert the commit. The orders appear in the list again at the next run. Nothing stored has to be changed back.

### Conclusion

The review reads promises, and an order comes to it only when its own reminder was not enough. To be looked at after the installation, by 12 January 2027, by the session that built it: the length of the list just before and one day after, and whether an order appears in it once its day is past.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The rest ends by itself on the order's day.

### Evidence pointers

tests/unit/PromiseReview.test.ts. To be looked at after the installation, by 12 January 2027, by the session that built it: the length of the list just before and one day after, and whether an order appears in it once its day is past.

### Seen before

- **Searched:** the list of due rows, the count that decides whether the review starts, the replay of an order's history, and the pass that follows orders.
- **Found:** an earlier change already leaves out orders that came from a message and that nobody confirmed. Confirmed ones stayed in.
- **Used again:** the existing replay of an order, which gives its present day after every move and says whether it is open and confirmed.

### Constitution check

One completed run on the record on 30 December 2026 at 19:06 Pacific, 113 standards, 2 possible points about one and the same case, both right, and the code was changed:

- **An order whose day is moved again and again could rest for good if the pass that follows orders fails (Judgment Within Floors, Close the Loop):** right, and changed. An order rests only while its day was moved at most once. From the second move on the review reads it like any promise, whatever its day. A case holds this.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the meaning, on the final version

1. The reviewer read the whole change and the pass that follows orders.
2. An order that nobody confirmed must stay outside the new rule. The reviewer agrees: an older rule already covers those that came from a message.
3. The builder asked for a confirmed order with a day ahead that the review should still see. The reviewer found none: the pass reminds about every open, confirmed order, and passes over only a copy that another machine has adopted and follows.
4. Where the pass is off or fails, nothing is lost: the rest ends with the order's own day, and from then on the review sees it.
5. After a first pass the condition was changed: an order whose day was moved twice is reviewed again. The reviewer read the new version and compared its lines. The point was right: a day that is moved again and again never becomes past. Moves are counted in the order's own history, so a second move by any route ends the rest.
6. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/monitoring/PromiseReview.ts. Test file: tests/unit/PromiseReview.test.ts.

- **Harm removed.** An agent goes through its open promises regularly and asks of each one: is it kept, is it still wanted, does it need attention? The same list also holds work orders between the agent's sessions. A confirmed order has its own day and its own reminder. The review read them all the same, so it could not catch up, and the real promises had to wait behind them.
- **Smallest change.** One condition: a confirmed, open order rests in the review while its day is ahead, unless that day was already moved twice.
- **Left out on purpose.** Every real promise is reviewed as before. So is an order whose day is past, one that nobody confirmed and that did not come from a message, one whose day cannot be read, one whose day was moved twice, and every row a person waits for. The rules for closing, the limits and the order of the list stay too.
- **Over-block and under-block.** An order that turns out to be pointless before its day is no longer found by the review. Whoever gave it can still take it back, and it comes up when its day is past.
- **Failure.** Every doubt leads to a review: no readable day, no confirmation, a day moved twice, or a person who waits. If the pass that follows orders is off, the rest still ends with the order's day, and moving the day cannot lengthen it more than once.
- **Does the server wait?** Nothing waits for an answer. The rest of a row ends by the clock.
- **Layer and authority.** No new authority. The rule closes nothing and tells nobody anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reviews its own rows, as before. An order that was moved or closed on another machine counts here once that change has arrived, as in the pass that follows orders.
- **External surfaces.** No page changes. The list is read by the agent's own review job.
- **Rollback.** Revert the commit. The orders appear in the list again at the next run. Nothing stored has to be changed back.
- LIVE: on with the installation, where the promise review is switched on

### Seen before

- **Searched:** the list of due rows, the count that decides whether the review starts, the replay of an order's history, and the pass that follows orders.
- **Found:** an earlier change already leaves out orders that came from a message and that nobody confirmed. Confirmed ones stayed in.
- **Used again:** the existing replay of an order, which gives its present day after every move and says whether it is open and confirmed.

### Constitution check

One completed run on the record on 30 December 2026 at 19:06 Pacific, 113 standards, 2 possible points about one and the same case, both right, and the code was changed:

- **An order whose day is moved again and again could rest for good if the pass that follows orders fails (Judgment Within Floors, Close the Loop):** right, and changed. An order rests only while its day was moved at most once. From the second move on the review reads it like any promise, whatever its day. A case holds this.

### Framework generality

The list is made by the server and is the same for every program a session runs in.

## Member: A quiet run can see its recent goal in a reminder

- **Harm:** The reminder asks an agent to explain its progress without giving it the recent goal already available for that conversation.
- **Smallest change:** Add the time and a short quotation of the goal to the existing private reminder when the conversation matches.
- **Left out on purpose:** The reminder schedule, recipient selection and rules for sending updates stay the same.

### Summary of the change

The heartbeat checks for a single interactive session whose record and reverse lookup match the topic. It reads the current local summary and quotes at most 180 characters of the goal, with its observation time. It rejects future summaries and those older than an hour.

### Decision-point inventory

The existing quiet reminder is the only entry point.

### 1. Over-block

An ambiguous match leaves the agent with the usual reminder.

### 2. Under-block

A recent goal can be inaccurate. The reminder labels it as fallible data and gives its time.

### 3. Level-of-abstraction fit

Simplest sound route: The existing heartbeat can use the local summary without a new watcher or model call.

### Framework generality

The server prepares the same reminder for each supported agent framework.

### 4. Signal and authority

The quotation supplies context only. It grants no permission and cannot authorize an action. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The same reminder still goes to the selected session. The observation is excluded from heartbeat status.

### 6. External surfaces

Only the private reminder to the running session changes. The dashboard and notification controls are unchanged.

### 7. Multi-machine posture

Each machine reads only the run’s local conversation summary. No new data travels between machines.

### 8. Rollback cost

Revert the heartbeat change and its tests. No saved summary needs to change.

### Conclusion

An agent can check its work against a recent goal before replying. The fresh goal case failed on the previous implementation. All 32 tests in the selected file passed in each of three focused runs with the change.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change creates no new work loop. The existing reminder interval and stop conditions still apply.

### Evidence pointers

tests/unit/AutonomousProgressHeartbeat.test.ts. The fresh goal case failed on the previous implementation. All 32 tests in the selected file passed in each of three focused runs with the change.

### Seen before

A session name can remain registered to an earlier conversation. The live record and the reverse lookup must both match the run before the reminder can include a goal.

### Constitution check

One completed run on 30 December 2026 at 17:24 Pacific, 113 standards checked, two possible points, both answered. Neither says that the change stops the agent or asks it for anything.

- **Is one hour a limit without a reason (Judgment Within Floors)?** The hour does not judge whether a goal still matters. It says how long an automatic note counts as a recent observation. The note is written anew while a conversation goes on, so an old one means that nobody has looked since. An older goal may still be true; then the agent gets the reminder it gets today, and it still has its own conversation and plan. Nothing is stopped or refused. That a long run with an old note gets no goal is a limit, and it is named.
- **Is the goal cut without a word (Never Silently Cut the Data a Decision Depends On)?** No. A goal longer than 180 characters ends with an ellipsis inside the quotation marks, so the agent sees that something is missing. The reminder also says that the observation may be wrong and is only data. Nothing is decided from the quotation: the agent reads its own work before it writes.

### Second-pass review

**Reviewer:** echo-project-momentum
**Verdict:** PASS on the revised code, 30 December 2026

The first review found that a reused session name could carry the goal of another conversation. The revised code requires a unique live interactive match and agreement between the session record and reverse lookup. The fallback reminder keeps its existing destination and omits the quotation. The tests cover a valid match, stale registration, a conflicting record, a job session and unusable summaries.

The reviewed diff matches 379e0f134ea1b54f69db45cb168862851feac89f on aeb3a8708b2a312495809e42087cabe910ceeb3e. The test-only commit is 217d3896f6fca5c4ce08b5b6cf207fb66a86f8b6. The reviewer checked the code and read the focused test receipts. Afterwards two lines of the test changed: it now removes its temporary folder through SafeFsExecutor, as the repository rule asks (heads b6e3933999ff42651508565271a38e524835fafe and 607a71117ad9500be170f70b80d7cc26ac750fdf). The product code is the reviewed code. Full verification and live behavior remain separate.

Tier 1. Runtime file: src/monitoring/AutonomousProgressHeartbeat.ts. Test file: tests/unit/AutonomousProgressHeartbeat.test.ts.

- **Harm removed.** The reminder asks an agent to explain its progress without giving it the recent goal already available for that conversation.
- **Smallest change.** Add the time and a short quotation of the goal to the existing private reminder when the conversation matches.
- **Left out on purpose.** The reminder schedule, recipient selection and rules for sending updates stay the same.
- **Over-block and under-block.** A missing session record can leave out useful context. A recent summary can still describe an earlier goal.
- **Failure.** Missing, malformed or unreadable summaries leave the original reminder intact.
- **Does the server wait?** The server reads one local summary synchronously only when an eligible reminder is due. It makes no network request.
- **Layer and authority.** The quotation supplies context only. It grants no permission and cannot authorize an action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads only the run’s local conversation summary. No new data travels between machines.
- **External surfaces.** Only the private reminder to the running session changes. The dashboard and notification controls are unchanged.
- **Rollback.** Revert the heartbeat change and its tests. No saved summary needs to change.
- LIVE: To be looked at after the installation: a quiet test run with a current goal and a second run with a stale summary. Only the first reminder should include a quote. Neither reminder should send an extra notification.

### Seen before

A session name can remain registered to an earlier conversation. The live record and the reverse lookup must both match the run before the reminder can include a goal.

### Constitution check

One completed run on 30 December 2026 at 17:24 Pacific, 113 standards checked, two possible points, both answered. Neither says that the change stops the agent or asks it for anything.

- **Is one hour a limit without a reason (Judgment Within Floors)?** The hour does not judge whether a goal still matters. It says how long an automatic note counts as a recent observation. The note is written anew while a conversation goes on, so an old one means that nobody has looked since. An older goal may still be true; then the agent gets the reminder it gets today, and it still has its own conversation and plan. Nothing is stopped or refused. That a long run with an old note gets no goal is a limit, and it is named.
- **Is the goal cut without a word (Never Silently Cut the Data a Decision Depends On)?** No. A goal longer than 180 characters ends with an ellipsis inside the quotation marks, so the agent sees that something is missing. The reminder also says that the observation may be wrong and is only data. Nothing is decided from the quotation: the agent reads its own work before it writes.

### Framework generality

The server prepares the same reminder for each supported agent framework.

## Member: The Telegram reader also follows an update after a quick restart

- **Harm:** the reader does not start itself anew while a planned restart of the server is under way. The mark of such a restart was taken away only when a check had seen the server down. A quick restart is over before the next check, so the mark stayed and the reader kept its old version. Seen on 30 December 2026 on one machine: the reader still ran the version of nine hours before, although a newer one had been installed three times since.
- **Smallest change:** one comparison in an existing line. The mark now holds for the five minutes that were always meant for it. No new setting, file or timer.
- **Left out on purpose:** the mark itself and what it does while the server is away stay as they are. A server that does not come back within five minutes is treated as before.

### Summary of the change

getStatus in ServerSupervisor.ts says that a planned restart is under way only within maintenanceWaitMs after it began, the limit that isPendingPlannedRestart already uses.

### Decision-point inventory

Whether a planned restart is still under way: its start is no older than its window.

### 1. Over-block

After a quick restart the reader still waits five minutes for the mark and five undisturbed minutes, although the server is back. That is on purpose: the restart may be one of several.

### 2. Under-block

A planned restart that takes longer than five minutes no longer counts as planned here. The server is then not healthy, and that alone already holds the reader back.

### 3. Level-of-abstraction fit

Simplest sound route: the watcher of the server owns the mark and its window, so the limit lies there and not in the reader.

### Framework generality

A small program of its own, the Telegram reader, takes in what a person writes and hands it to the server. Since 29 December 2026 it starts itself anew after an update, once the server has been undisturbed for five minutes.

### 4. Signal and authority

It gives no new authority. The reader could already start itself anew; it was held back by an old mark. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The mark is read by the renewal of the reader, by the status text and by the self-check of the reader part, which could until now call a server that did not answer a planned restart, because an old mark still hung. The handling of a server that is away uses its own check, which had the same limit already.

### 6. External surfaces

The Telegram reader of the own machine and the text of its status command.

### 7. Multi-machine posture

Each machine looks at its own reader and its own server. Nothing is asked of another machine.

### 8. Rollback cost

Reverting the commit brings back the readers that stay old after a quick restart. Nothing is stored, so nothing is left over.

### Conclusion

The reader follows an update after a quick restart as well as after a slow one. To be looked at after the installation that follows the one that brings it: on two machines the reader runs the new version without a hand.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The mark is replaced by the next planned restart. It is kept in memory only.

### Evidence pointers

tests/unit/lifeline/drift-restart-keeps-server.test.ts. To be looked at after the installation that follows the one that brings it: on two machines the reader runs the new version without a hand.

### Seen before

- **After a quick restart:** the mark of the planned restart ends after five minutes. Then the five undisturbed minutes of the reader begin, so it follows about ten minutes after the restart.
- **After a slow restart:** the mark is taken away when the server is seen again, as before.
- **The status text of the reader** no longer speaks of a planned restart hours after it was over.
- **The first time needs a hand:** a reader that runs today does not contain this repair. It is started once after the installation that brings it.
- **Not tried on a real installation yet:** the proof is the test and the reading. The look after the next installation is named below.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 30 December 2026, against 113 standards. The run named four points; all are answered here.

- **Five minutes for the mark and five undisturbed minutes.** This change adds no wait. It ends one that had no end: before it, the reader was held back for good. Both times existed already and stay as they are. The harm of holding too long was seen on 30 December 2026; the five minutes only delay a new start that nobody waits for.
- **The age of the mark instead of the real state of the restart.** The real state is asked as well: the server must be healthy at every look of the five undisturbed minutes, and a server that is away holds the reader back whatever the mark says. The mark is needed for one thing only, the moments in which a restart is planned and the old server still answers. Taking it away at the first healthy look would end it in just those moments, because a check cannot tell the old server from the new one. So its own window ends it.
- **The first time needs a hand.** A program that is running cannot learn a rule it does not contain. The start is done by those who install, once per machine, as part of that installation. The person who uses the agent does nothing, and later updates need no hand.
- **The look on two machines.** It has an owner and an entry in the list of looks that is worked through after an installation.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 30 December 2026, by reading, without running tests; read on 097d7ff5eeb44244a755432015ea8e8225239632

- All four places that read the mark were looked at: the renewal of the reader, its status text, and two in the self-check of the reader part.
- The check for a server that is away already used the same window of five minutes.
- A mark that was never set stays "no". A restart that really takes longer is still held by the server not being healthy.
- No finding. The record says that a reader running today needs one start by hand.

Tier 1. Runtime file: src/lifeline/ServerSupervisor.ts. Test file: tests/unit/lifeline/drift-restart-keeps-server.test.ts.

- **Harm removed.** The reader does not start itself anew while a planned restart of the server is under way. The mark of such a restart was taken away only when a check had seen the server down. A quick restart is over before the next check, so the mark stayed and the reader kept its old version. Seen on 30 December 2026 on one machine: the reader still ran the version of nine hours before, although a newer one had been installed three times since.
- **Smallest change.** One comparison in an existing line. The mark now holds for the five minutes that were always meant for it. No new setting, file or timer.
- **Left out on purpose.** The mark itself and what it does while the server is away stay as they are. A server that does not come back within five minutes is treated as before.
- **Over-block and under-block.** Over-block and under-block: how long the mark of a planned restart holds the reader back.
- **Failure.** If the server does not come back, the reader stays, as before.
- **Does the server wait?** Nobody waits longer. The reader compares two times it already holds. No model is asked.
- **Layer and authority.** It gives no new authority. The reader could already start itself anew; it was held back by an old mark. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own reader and its own server. Nothing is asked of another machine.
- **External surfaces.** The Telegram reader of the own machine and the text of its status command.
- **Rollback.** Reverting the commit brings back the readers that stay old after a quick restart. Nothing is stored, so nothing is left over.
- LIVE: on with the installation; the reader is started once by hand on the Mini, the M5 and Mama PC

### Seen before

- **After a quick restart:** the mark of the planned restart ends after five minutes. Then the five undisturbed minutes of the reader begin, so it follows about ten minutes after the restart.
- **After a slow restart:** the mark is taken away when the server is seen again, as before.
- **The status text of the reader** no longer speaks of a planned restart hours after it was over.
- **The first time needs a hand:** a reader that runs today does not contain this repair. It is started once after the installation that brings it.
- **Not tried on a real installation yet:** the proof is the test and the reading. The look after the next installation is named below.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 30 December 2026, against 113 standards. The run named four points; all are answered here.

- **Five minutes for the mark and five undisturbed minutes.** This change adds no wait. It ends one that had no end: before it, the reader was held back for good. Both times existed already and stay as they are. The harm of holding too long was seen on 30 December 2026; the five minutes only delay a new start that nobody waits for.
- **The age of the mark instead of the real state of the restart.** The real state is asked as well: the server must be healthy at every look of the five undisturbed minutes, and a server that is away holds the reader back whatever the mark says. The mark is needed for one thing only, the moments in which a restart is planned and the old server still answers. Taking it away at the first healthy look would end it in just those moments, because a check cannot tell the old server from the new one. So its own window ends it.
- **The first time needs a hand.** A program that is running cannot learn a rule it does not contain. The start is done by those who install, once per machine, as part of that installation. The person who uses the agent does nothing, and later updates need no hand.
- **The look on two machines.** It has an owner and an entry in the list of looks that is worked through after an installation.

### Framework generality

A small program of its own, the Telegram reader, takes in what a person writes and hands it to the server. Since 29 December 2026 it starts itself anew after an update, once the server has been undisturbed for five minutes.

## Member: Three features are judged by what their records hold

- **Harm:** A list says for every new feature which numbers must be reached before it is switched on for everyone. On 30 December 2026 the list was compared with the real logs. For the queue that resumes interrupted sessions it counted a word that the log never writes, so expired entries looked like none. It also asked for more interruptions in two weeks than happen in ordinary use, so the feature could never be judged. For the check of writing places the list did not name two conditions that its own design sets. Two switches stood in no entry at all.
- **Smallest change:** four changed places in one list, and one case that compares the counted words with the source.
- **Left out on purpose:** every feature itself, every switch, the way the numbers are read, and all other entries of the list.

### Summary of the change

feature-ladders.json: a corrected word and reachable numbers for the resume queue, an open condition for the write check, and two new entries.

### Decision-point inventory

None in code. The numbers feed a review that reads them together with the single cases.

### 1. Over-block

None. One step on the board now says openly that it waits for two conditions; its design required them before as well.

### 2. Under-block

Four interruptions are a small number. A rare fault can be missed with it, so the review still reads the single cases.

### 3. Level-of-abstraction fit

Simplest sound route: the change stands in the list itself. Writing the old word into the log would have made two words for one event.

### Framework generality

The list is the same for every program a conversation runs in.

### 4. Signal and authority

No new authority. No feature is switched on or off. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is asked.

### 5. Interactions

The step of the write check is not offered as ready while its condition stands. The two new entries move together with the takeover feature and are never switched on alone.

### 6. External surfaces

The board for new features shows changed text and numbers for these entries. No page, button or setting is new.

### 7. Multi-machine posture

The list comes with the installed version and is the same on every computer. Each computer still reads its own logs. Nothing is sent between them.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The three features are judged by what their logs and designs really hold. To be looked at after the installation (ACT-2800): the board shows the queue with the new measure, the write check with its open condition, and the two new entries as parts of the takeover feature.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The condition of the write check ends when its list is reviewed and the rule is replaced. The two new entries name their review day.

### Evidence pointers

tests/unit/feature-ladders-coverage.test.ts. To be looked at after the installation (ACT-2800): the board shows the queue with the new measure, the write check with its open condition, and the two new entries as parts of the takeover feature.

### Seen before

- **Searched:** the three entries, the logs they name, the code that writes these logs, and the designs behind them.
- **Found:** the log of the queue writes "ttl-expired" for an entry whose waiting time ran out. The design of the write check refuses live use until its list of writing places is complete and reviewed.
- **Used again:** the field for an open condition, which other entries already have, and the disposition for a part of a larger feature.
- **Differs:** the numbers can now be reached and seen.
- **Honest limit:** the measure of the queue counts expired entries only. Dropped entries and used-up attempts are recorded elsewhere and are not part of it.

### Constitution check

One completed run on the final record on 30 December 2026 at 15:09 Pacific, 113 standards, 2 possible points, answered here:

- **Four interruptions in two weeks (Judgment Within Floors):** the number is not new. This change lowers it from twenty, which ordinary use never reaches, to four. It stops nothing: the feature runs on, and the board only says whether there is enough to judge. The review reads the single cases together with the number and can speak about three good ones as well.
- **The look after the installation (No Deferrals):** it is recorded as ACT-2800 with a day, and closes with the date of the look.

### Second-pass review

**Reviewer:** Project Momentum, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the code

1. The counted event is the one the resume queue writes when a waiting time runs out.
2. Four entries in two weeks and the condition on the write check fit the sources.
3. Both new entries belong to the takeover feature.
4. The reader asked for one repair before the seal, and it is in the head that is sealed here: the list no longer says that this is the only word for a loss. It says that the measure counts expired entries only, because dropped entries are recorded under another word.
5. The case checks the spelling of the words only. It does not prove how often they occur.
6. The reader ran no tests. The test runs are listed apart. Machine Stewardship wrote the change, these papers and the package; another session reads the package.

Tier 1. Runtime file: src/data/feature-ladders.json. Test file: tests/unit/feature-ladders-coverage.test.ts.

- **Harm removed.** A list says for every new feature which numbers must be reached before it is switched on for everyone. On 30 December 2026 the list was compared with the real logs. For the queue that resumes interrupted sessions it counted a word that the log never writes, so expired entries looked like none. It also asked for more interruptions in two weeks than happen in ordinary use, so the feature could never be judged. For the check of writing places the list did not name two conditions that its own design sets. Two switches stood in no entry at all.
- **Smallest change.** Four changed places in one list, and one case that compares the counted words with the source.
- **Left out on purpose.** Every feature itself, every switch, the way the numbers are read, and all other entries of the list.
- **Over-block and under-block.** Nothing is refused by this change.
- **Failure.** A list that cannot be read is refused as a whole, as before. A case checks that it can be read.
- **Does the server wait?** Nobody waits.
- **Layer and authority.** No new authority. No feature is switched on or off. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list comes with the installed version and is the same on every computer. Each computer still reads its own logs. Nothing is sent between them.
- **External surfaces.** The board for new features shows changed text and numbers for these entries. No page, button or setting is new.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the three entries, the logs they name, the code that writes these logs, and the designs behind them.
- **Found:** the log of the queue writes "ttl-expired" for an entry whose waiting time ran out. The design of the write check refuses live use until its list of writing places is complete and reviewed.
- **Used again:** the field for an open condition, which other entries already have, and the disposition for a part of a larger feature.
- **Differs:** the numbers can now be reached and seen.
- **Honest limit:** the measure of the queue counts expired entries only. Dropped entries and used-up attempts are recorded elsewhere and are not part of it.

### Constitution check

One completed run on the final record on 30 December 2026 at 15:09 Pacific, 113 standards, 2 possible points, answered here:

- **Four interruptions in two weeks (Judgment Within Floors):** the number is not new. This change lowers it from twenty, which ordinary use never reaches, to four. It stops nothing: the feature runs on, and the board only says whether there is enough to judge. The review reads the single cases together with the number and can speak about three good ones as well.
- **The look after the installation (No Deferrals):** it is recorded as ACT-2800 with a day, and closes with the date of the look.

### Framework generality

The list is the same for every program a conversation runs in.
