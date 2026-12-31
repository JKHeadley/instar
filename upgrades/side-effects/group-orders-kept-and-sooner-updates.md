# Side-Effects Review — Group: Codex sessions keep their orders, and other computers update sooner

**Version / slug:** `group-orders-kept-and-sooner-updates`

**Change class:** capability — ladder: not applicable: the list is read from orders that already exist and goes with a text the session gets anyway, and both existing switches turn it off

1. **Harm, one per member:** (1) When a Codex conversation is shortened, the session gets a text that says what the conversation is about and what it works on. The orders it still owes were not in it. A session could go on with its current work and not know that something else was due. (2) When the server started, it rebuilt a month of daily totals in one piece, and requests had to wait for it. Each restart could also shrink the total for the day exactly 30 days ago, because the records below it had begun to expire. (3) When the leading computer runs a new version, the computer that follows it waits 11 to 18 minutes for the public package registry to list that version, although the signed package is already there. For that time the two run different versions.
2. **Smallest change:** (1) The first text after a shortening ends with the open orders of this conversation, next day first, 1,800 bytes at most; what finds no room is counted. LIVE: with the installation, where orders are switched on. (2) The repair is queued when the database opens. It goes day by day, newest first, and requests get their turn between two days. LIVE: with the installation. (3) The leading computer adds one value to the notice it already sends: the commit its version was built from. The follower passes it to the installer, which already knows how to fetch and check the signed package. LIVE: once both computers run this version.
3. **Left out:** (1) Sessions on Claude Code, whose own summary keeps the end of the conversation, how orders are given, moved and closed, and conversations that are not a Telegram topic. (2) The scheduled cleanup, how long records are kept, and the form of the database. Totals that were lost before cannot be rebuilt. (3) The wait between two computers that may lead stays, and nothing is changed in how a package is checked.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A Codex session sees its open orders after its conversation was shortened | group-orders-kept-and-sooner-updates.md | upgrades/side-effects/orders-kept-and-sooner-updates.eli16.md |
| Repair daily usage totals one day at a time after restart | group-orders-kept-and-sooner-updates.md | upgrades/side-effects/orders-kept-and-sooner-updates.eli16.md |
| A computer that follows takes a new version from the signed release | group-orders-kept-and-sooner-updates.md | upgrades/side-effects/orders-kept-and-sooner-updates.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small change inside the server, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** Without a new version, switching the orders off removes the list with them. For the daily totals a revert does. For the following computer a revert does.

## Side-effects questions

1. **Over-block:** A session with many orders reads at most 1,800 bytes more after a shortening. A report opened right after a start can show the earlier total until its day is checked. When a signed package is there but does not fit, nothing is installed until the next attempt, where the registry was asked before.
2. **Under-block:** An order that stands only in the text of a letter is not in the list. With a shorter time for keeping records than the usual 30 days, other days can stay incomplete. A leading computer whose package names no commit sends none, and its followers wait for the registry as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list of open orders decides nothing. The daily totals decide nothing. The commit is only a hint where to look; what may be installed is decided by the version, the source and the signer of the package. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The list of open orders reads orders that exist and stores nothing. Each day of totals is one step of its own in the database, so a record written in between is counted once. The value stands beside the signature, so a computer that is one version behind still accepts the notice.
6. **External surfaces:** None; the list goes to the working session only; The start of the server and the reports of daily use and quality; One more value in the notice between computers of the same agent.
7. **Multi-machine posture:** An order is stored on the computer where it was given. The list asks every paired computer for one second at most and says when one did not answer. Each computer rebuilds its own daily totals from its own records. One computer sends the commit and the others read it; a computer that does not know the value ignores it.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the text after a shortening goes without the list; nothing was stored. After a revert the daily totals are rebuilt in one piece at the start again, and the oldest one can shrink. After a revert the following computer waits for the registry again; nothing was stored.

## Framework generality

The list of open orders goes to Codex sessions only, on purpose: Claude Code keeps the end of its conversation in its own summary. The daily totals are kept by the server and are the same for every agent program. The following computer installs the server, which is the same for every agent program.

## Self-action

unbounded-self-action: one timer is added.

## Tests

- Without the change exactly the eight planned cases fail. With it all 18741 cases of the 118 named files pass, none skipped.
- Without the change exactly the four planned cases fail. With it all 19338 cases of the 165 named files pass, none skipped.
- Without the change exactly the three planned cases fail. With it 9,218 cases of 303 test files pass; five more files need a signed-in Mac desktop and were left out.

## 6b. Operator-surface quality

No page for the open orders. The pages with daily totals keep their form. No page for the following computer changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One timer is added; it walks through the days once after a start and ends. The list of open orders is read once after a shortening. One timer walks through the days once after a start and ends; closing the database ends it too. The following computer makes as many attempts as before, with the same limits.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A Codex session sees its open orders after its conversation was shortened: 2026-12-27 #5477 "Group: an agent on Codex still knows who it is and what its operator asked for after its conversation was shortened"; 2026-12-26 #5379 "A session sees at its start what a person of its conversation waits for"; 2026-12-27 #5520 "The middle and the long view reach the agent after a shortening".
  - Repair daily usage totals one day at a time after restart: Earlier landed changes: none near. Words searched: totals, calculations, usage, reconstructed, database, daily, retention, assumes.
  - A computer that follows takes a new version from the signed release: 2026-12-25 #5256 "A test machine can take the new release at the same time as its leading machine"; 2026-12-29 #5645 "A computer can be brought to the release the leading one runs".
- **Differs:** The text after a shortening was there; now it ends with the open orders. The repair at the start was there; now it goes in small steps. The installer knew the signed release already; now the follower names it the commit.

## Constitution check

Checked for each change by 30 December 2026 (one check for the open orders; one check for the daily totals; one check for the following computer), every run completed; every point is answered in the member's record: One completed check for the open orders with seven points; one was right and changed the code, six are answered in the record, One completed check for the daily totals with four questions, all answered in its record, One completed check for the following computer with three points, each answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A Codex session sees its open orders after its conversation was shortened

- **Harm:** when a Codex conversation is shortened, the session gets a text that says what the conversation is about and what it works on. The orders it still owes were not in it. A session could go on with its current work and not know that something else was due.
- **Smallest change:** the first text after a shortening now ends with the open orders of this conversation, next day first, each with its number and first words. The list is short, and what finds no room is counted.
- **Left out on purpose:** sessions on Claude Code, whose own summary keeps the end of the conversation; the text itself; how orders are given, moved and closed; conversations that are not a Telegram topic; appointments that are no order.

### Summary of the change

renderOpenOrders writes the list and withOpenOrders puts it below the text within 9,500 bytes, because Codex cuts a longer one in the middle: the list, else one line with the number, else the text alone. The route for that text asks the order service for the open and confirmed orders of exactly this conversation. The order runtime now hands out its own switch.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Three limits stay. If the text alone fills the room, which needs a text of many letters outside the Latin alphabet, nothing is said about orders, because Codex would cut the text itself. When one computer is silent, the orders of others that would have answered later than one second are missing too. The words of an order are cut to its beginning, so the list tells the session to read an order whole before it acts.

### 3. Level-of-abstraction fit

Simplest sound route: the route that already decides whether this text is due, after that decision.

### Framework generality

codex-cli only, on purpose. The route offers this text to Codex sessions alone; Claude Code gets its text on another way and keeps the end of its conversation, so claude-code and gemini-cli stay as they are. That Claude Code sessions still know their open work was read on shortened conversations before this was built.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The text keeps its own check sum and its boundary lines; the list stands below them. The note that the text has arrived is found by its first line, as before.

### 6. External surfaces

None.

### 7. Multi-machine posture

An order is stored on the computer where it was given. The list asks every paired computer, for one second at most. If one did not answer, the list says that it is not complete.

### 8. Rollback cost

Revert the commit. Nothing is stored. Without a new version: followThrough.enabled off removes the list together with the orders.

### Conclusion

A Codex session gets its open orders with the first text after a shortening. The words of an order are fenced as data of another session. That it also acts on them in time is not shown by the tests; it is looked at after the installation: overdue orders of Codex sessions are counted for one week before and after. Before it was built, the list was tried on copies of shortened Codex conversations. A reader who did not know which copy had the list counted the open pieces of work each one could name. With the list they named more, never fewer, and nothing closed was taken for open because of it. It was three conversations at one moment each: it shows that they know more, not yet that they act in time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The list is made fresh at each shortening. A closed order is not in the next one.

### Evidence pointers

tests/unit/codex-seed.test.ts, tests/e2e/context-budget-codex-seed-alive.test.ts. Before it was built, the list was tried on copies of shortened Codex conversations. A reader who did not know which copy had the list counted the open pieces of work each one could name. With the list they named more, never fewer, and nothing closed was taken for open because of it. It was three conversations at one moment each: it shows that they know more, not yet that they act in time.

### Seen before

- **Searched:** the code that hands a Codex session its text after a shortening, the order list, and the daily list for the giver of an order.
- **Found:** the daily list goes to the one who gave an order, and an order that is overdue comes back as a letter.
- **Differs:** nothing told the session that owes an order about it right after a shortening.

### Constitution check

The check was run once: 113 standards, seven possible points, answered here. One was right and changed the code.

- **Is something lost without a word?** In one case it was: when the orders could not be read at all, only the log said so. Changed: the text now says it. When the text alone fills what Codex takes whole, nothing is added, because Codex would then cut the text itself in the middle.
- **Why only Codex?** Claude Code keeps the end of its conversation. Shortened conversations of both were read before this was built: sessions on Claude Code still knew their open work, sessions on Codex did not. Gemini has no such text after a shortening to add a list to.
- **Why only Telegram topics?** The existing text after a shortening exists for these conversations only. The list is added to it and makes no new way.
- **Is one second too short for another computer?** It is a floor under the text itself: the caller waits three seconds and would otherwise get nothing. A slow computer is named as a gap in the list, and the full list stays one request away.
- **Does an order live on one computer only?** Yes, as today; this change does not move the storage. The list says when it is not complete.
- **Does it need a ladder of stages?** No. It reads existing records, stores nothing, and two existing switches turn it off at once.
- **How is it measured afterwards?** Five shortenings of Codex conversations on another day are looked at, and overdue orders of Codex sessions are counted for one week before and after.

### Second-pass review

**Reviewer:** Codex Builder One, another session than the builder. The code was built by Context Budget. The first version was also read whole by Claude Builder Three.

**Verdict:** PASS on the code, on 30 December 2026, by reading and with 42 own checks of the list. The first version did not pass.

1. First version refused by both readers: with a long text the heading of the list was still written and the whole could become longer than Codex takes. Repaired: the list, else one line with the number, else the text alone.
2. First version refused by Claude Builder Three: the list also came when orders were switched off. Repaired: the live switch is asked.
3. First version refused by Claude Builder Three: an error while reading the orders cost the session its whole text. Repaired: the error is logged, and the text goes without the list and says that orders could not be read.
4. Found by Codex Builder One in the second version: the short line did not say that a computer was not read. Repaired: it says "at least".
5. The words of an order cannot leave their fence, also when they are cut in the middle; tried with invented orders by both readers.
6. Only orders that are open, confirmed and owed by exactly this conversation are listed.
7. Limit that stays: the wait of one second covers the other computers, not the reading on this one.
8. The readers did not run the test files. The runs are named in this record.
9. After the constitution check one source line changed: orders that cannot be read at all are said in the text. Codex Builder One read this final version and passed it: with 203 texts around the limit the text stayed whole, and the sentence was added only when it fitted.

Tier 1. Runtime file: src/monitoring/contextLayers/codexSeed.ts, src/orders/orderWiring.ts, src/server/routes.ts. Test file: tests/unit/codex-seed.test.ts, tests/e2e/context-budget-codex-seed-alive.test.ts.

- **Harm removed.** When a Codex conversation is shortened, the session gets a text that says what the conversation is about and what it works on. The orders it still owes were not in it. A session could go on with its current work and not know that something else was due.
- **Smallest change.** The first text after a shortening now ends with the open orders of this conversation, next day first, each with its number and first words. The list is short, and what finds no room is counted.
- **Left out on purpose.** Sessions on Claude Code, whose own summary keeps the end of the conversation; the text itself; how orders are given, moved and closed; conversations that are not a Telegram topic; appointments that are no order.
- **Over-block and under-block.** A session on a conversation with many orders reads at most 1,800 bytes more after a shortening.
- **Failure.** If the orders cannot be read at all, the session gets its text without the list, one line in it says that orders could not be read, and the log says why. If only another computer is silent, the orders of this one are listed and the list says it is not complete.
- **Does the server wait?** One second at most for the other computers, once after a shortening. The caller waits three seconds.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** An order is stored on the computer where it was given. The list asks every paired computer, for one second at most. If one did not answer, the list says that it is not complete.
- **External surfaces.** None.
- **Rollback.** Revert the commit. Nothing is stored. Without a new version: followThrough.enabled off removes the list together with the orders.
- LIVE: after the installation: five shortenings of Codex conversations on another day, whether the list stands below the text and matches the open orders

### Seen before

- **Searched:** the code that hands a Codex session its text after a shortening, the order list, and the daily list for the giver of an order.
- **Found:** the daily list goes to the one who gave an order, and an order that is overdue comes back as a letter.
- **Differs:** nothing told the session that owes an order about it right after a shortening.

### Constitution check

The check was run once: 113 standards, seven possible points, answered here. One was right and changed the code.

- **Is something lost without a word?** In one case it was: when the orders could not be read at all, only the log said so. Changed: the text now says it. When the text alone fills what Codex takes whole, nothing is added, because Codex would then cut the text itself in the middle.
- **Why only Codex?** Claude Code keeps the end of its conversation. Shortened conversations of both were read before this was built: sessions on Claude Code still knew their open work, sessions on Codex did not. Gemini has no such text after a shortening to add a list to.
- **Why only Telegram topics?** The existing text after a shortening exists for these conversations only. The list is added to it and makes no new way.
- **Is one second too short for another computer?** It is a floor under the text itself: the caller waits three seconds and would otherwise get nothing. A slow computer is named as a gap in the list, and the full list stays one request away.
- **Does an order live on one computer only?** Yes, as today; this change does not move the storage. The list says when it is not complete.
- **Does it need a ladder of stages?** No. It reads existing records, stores nothing, and two existing switches turn it off at once.
- **How is it measured afterwards?** Five shortenings of Codex conversations on another day are looked at, and overdue orders of Codex sessions are counted for one week before and after.

### Framework generality

codex-cli only, on purpose. The route offers this text to Codex sessions alone; Claude Code gets its text on another way and keeps the end of its conversation, so claude-code and gemini-cli stay as they are. That Claude Code sessions still know their open work was read on shortened conversations before this was built.

## Member: Repair daily usage totals one day at a time after restart

- **Harm:** Opening the metrics database held up requests while the server rebuilt a month of totals. Each restart could also shrink the total for the day exactly 30 days ago as its underlying records expired.
- **Smallest change:** Queue the repairs when the database opens. Alternate usage and quality calculations, newest day first, and give requests a turn between transactions.
- **Left out on purpose:** The scheduled cleanup and explicit repair calls still run synchronously. Record retention and the database format stay the same. The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.

### Summary of the change

After a restart the server checks daily totals one day at a time so it can answer requests between days.

### Decision-point inventory

- Usage repair covers today through 29 days ago. Quality repair still includes day 30. All grades for the selected decisions enter the ranking, even those recorded on other days.
- The timer belongs to one open ledger. Closing that ledger cancels the timer. The timer alone cannot keep a process running.
- The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.

### 1. Over-block

Requests can still wait for one daily transaction.

### 2. Under-block

A write between turns is included once when its day is rebuilt.

### 3. Level-of-abstraction fit

Simplest sound route: The existing database permissions and report readers stay the same.

### Framework generality

The same ledger handles every feature and model. Each transaction replaces one day using its underlying records.

### 4. Signal and authority

This changes the timing of local calculations only. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new model judgment or permission decision is introduced.

### 5. Interactions

The scheduled cleanup and explicit repair calls still run synchronously. Record retention and the database format stay the same.

### 6. External surfaces

Server startup and the daily usage and quality reports.

### 7. Multi-machine posture

The timer belongs to one open ledger. Closing that ledger cancels the timer. The timer alone cannot keep a process running.

### 8. Rollback cost

Reverting the change restores synchronous startup repair, including its risk of reducing the oldest daily total. It cannot reconstruct expired entries.

### Conclusion

Daily totals can briefly show their earlier values while the check runs. With the usual 30 days of records, the server keeps the saved total for the day whose records have begun to expire. Earlier losses cannot be recovered from missing records. In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new request for the person to answer.

### Evidence pointers

tests/unit/feature-metrics-spend-rollup.test.ts. In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

### Seen before

In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

### Constitution check

The completed run on December 30, 2026 covered 113 standards and raised four questions.

1. The usage repair covers the 30 most recent calendar days. With the default retention, the preceding day has already begun losing records. Replacing its total with a partial sum was observed in the restart test. The server controls raw usage retention separately from the ledger. A shorter setting can still leave partial days inside this window, and a longer setting can leave an additional complete day unchecked. Adapting the repair to changes in retention requires knowing which records have already expired. This change makes no completeness claim for custom settings.
2. The first import of older per-model history begins only when the table is empty at opening. If interrupted after writing some days, the next start repairs the recent window but can miss older days. The source records remain subject to normal expiry. A durable progress record would be needed to distinguish a partially completed import from retained historical totals. This is a known limitation for older databases.
3. Each server opens its own feature-metrics.db in its server data directory. It recalculates local totals from local records in the same database. No machine directs a peer to rebuild totals. Each daily replacement is one database transaction.
4. One timer alternates usage and quality repairs and releases the event loop after each day. Rebuilding just the days since the last start would miss a failed write with an older timestamp. Rechecking the recent window avoids a last-start marker and a separate worker. Closing the database cancels the next step. This covers ordinary restarts within the window, with the first-import limitation above.

### Second-pass review

**Reviewer:** Token Pacing

**Verdict:** Code review passed on December 30, 2026 for fb28abd5 on aeb3a870. The reviewer reread the full startup function after the clock failure in the second revision and checked the third revision against the bundle. The reviewer did not run the candidate tests.

The first review reproduced a shrinking daily total using invented entries. The revision keeps the stored total for the partially expired day. It also checks whether the per-model table is empty before yielding for the first time. This lets an older day enter the initial import even when a new decision receives a grade immediately after opening. The test suite covers both corrections. Interrupting that initial import can still leave older per-model history incomplete.

Tier 1. Runtime file: src/monitoring/FeatureMetricsLedger.ts. Test file: tests/unit/feature-metrics-spend-rollup.test.ts.

- **Harm removed.** Opening the metrics database held up requests while the server rebuilt a month of totals. Each restart could also shrink the total for the day exactly 30 days ago as its underlying records expired.
- **Smallest change.** Queue the repairs when the database opens. Alternate usage and quality calculations, newest day first, and give requests a turn between transactions.
- **Left out on purpose.** The scheduled cleanup and explicit repair calls still run synchronously. Record retention and the database format stay the same. The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.
- **Over-block and under-block.** The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.
- **Failure.** If the clock fails while a repair is being scheduled or running, the ledger stays open and can record and report usage once the clock works again. If a daily transaction fails, its previous values remain. Recent days are checked again on the next start. An interruption during the first import into an empty per-model table can leave older days missing if that table is no longer empty on restart.
- **Does the server wait?** Daily totals can briefly show their earlier values while the check runs. With the usual 30 days of records, the server keeps the saved total for the day whose records have begun to expire. Earlier losses cannot be recovered from missing records.
- **Layer and authority.** This changes the timing of local calculations only. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The timer belongs to one open ledger. Closing that ledger cancels the timer. The timer alone cannot keep a process running.
- **External surfaces.** Server startup and the daily usage and quality reports.
- **Rollback.** Reverting the change restores synchronous startup repair, including its risk of reducing the oldest daily total. It cannot reconstruct expired entries.
- LIVE: To be looked at after the installation: compare the startup pause and check the stored boundary total across restarts.

### Seen before

In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

### Constitution check

The completed run on December 30, 2026 covered 113 standards and raised four questions.

1. The usage repair covers the 30 most recent calendar days. With the default retention, the preceding day has already begun losing records. Replacing its total with a partial sum was observed in the restart test. The server controls raw usage retention separately from the ledger. A shorter setting can still leave partial days inside this window, and a longer setting can leave an additional complete day unchecked. Adapting the repair to changes in retention requires knowing which records have already expired. This change makes no completeness claim for custom settings.
2. The first import of older per-model history begins only when the table is empty at opening. If interrupted after writing some days, the next start repairs the recent window but can miss older days. The source records remain subject to normal expiry. A durable progress record would be needed to distinguish a partially completed import from retained historical totals. This is a known limitation for older databases.
3. Each server opens its own feature-metrics.db in its server data directory. It recalculates local totals from local records in the same database. No machine directs a peer to rebuild totals. Each daily replacement is one database transaction.
4. One timer alternates usage and quality repairs and releases the event loop after each day. Rebuilding just the days since the last start would miss a failed write with an older timestamp. Rechecking the recent window avoids a last-start marker and a separate worker. Closing the database cancels the next step. This covers ordinary restarts within the window, with the first-import limitation above.

### Framework generality

The same ledger handles every feature and model. Each transaction replaces one day using its underlying records.

## Member: A computer that follows takes a new version from the signed release

### What this change holds

Harm. When the leading computer runs a new version, the computer that follows it waits for the public package registry to list that version, 11 to 18 minutes, although the signed package of the same version is already there. For that time the two run different versions.
Smallest change. The leading computer adds one value to the notice it already sends: the commit its version was built from. The follower passes it to the installer, which already knows how to fetch and check the signed package.
Left out. No new setting, no new route, no new check and no new way to install; the wait between two computers that may lead stays.

### Decision points

None is added. The follower decides as before whether and when to install; the installer decides as before whether a package is valid.

### Over-block and under-block

Over-block: when a signed package exists for the commit but is not valid, nothing is installed, where the registry was asked before. That is wanted: a release whose signature does not fit is a reason to stop, and the leading computer names a newer version soon. Under-block: a leading computer whose own package names no commit sends none, and its followers wait for the registry as today.

### Failure modes

The leading computer already has a newer version on disk and has not restarted: the file no longer describes the running version, so no commit is sent. The file cannot be read: no commit is sent, the notice goes out all the same. The value is malformed on arrival: it is dropped, the notice counts. The release cannot be reached: the installer turns to the registry, as it does today. A wrong but well-formed value: it can delay an update, because no package is found for it (then the registry) or one that does not fit (then nothing is installed until the next attempt); it can never bring in another package. An older follower: it drops the unknown value and its signature check reads the same bytes.

### Level of abstraction

The value travels in the notice that starts the installation, and the check stays where the package is read. No second check stands in the follower.

### Interactions

The wait after the leading computer's start, the closing of the test line, the one reservation per attempt and the limits on repeated attempts are unchanged. An attempt that ends with an invalid package counts as a failed attempt, like every other failed installation.

### Signal vs authority

The value is a lookup hint without authority. The version the follower installs stays in the signed part. What may be installed is decided by the package's version, source and signer.

### Self-action

`none added`: no new loop, timer or retry.

### Class-Closure Declaration

`hint-lost-between-two-parts`: guard, one case holds that the follower hands on exactly what the leading computer sent, and one that a follower which does not know the value still accepts the signature (tests/unit/line-steward-peer.test.ts, tests/unit/line-steward-verifier-advert.test.ts).

### Multi-machine posture

This is about several machines: one sends, the others read. A mixed pair works in both directions, because each side treats the value as optional.

### Team posture

No person, permission or conversation is involved.

### Cases that hold the limits

No package there: the registry is used (tests/unit/AutoUpdater-development-artifact.test.ts). A proof that does not fit: nothing is installed (the same file and tests/unit/released-package.test.ts). A follower that does not know the value: the signature still counts (tests/unit/line-steward-verifier-advert.test.ts).

### Rollback cost

Take the commit back. Nothing is stored.

### Simplest robust route

`simplestRobustRoute`: yes. Start: the follower knows the version and not its source. End state: it asks for the signed package first and the registry second. Two simpler ways were looked at. Asking the release for the version alone does not work, because the proof is bound to a commit. Signing the value would stop every follower that is one release behind. Limits: one value per notice, one fetch per installation with the installer's own time limit, and the existing limits on repeated attempts.

### Seen before

- **Searched:** the notice of the leading computer, the installer of an exact version, and the way to the signed release.
- **Found:** the installer already takes a source commit and already fetches and checks the signed package; the route that installs one named version already passes it on.
- **Differs:** only the follower that acts by itself had no commit to pass.

### Constitutional review

One run on 30 December 2026 over the whole text and the change: three findings, each answered; the third added the section on the simplest robust route.
- **Judgment Within Floors** (the size limit of the notice now also covers the new value): the largest notice whose every field is legal has 1117 bytes, with the new value 1172, and the limit is 1536. So no valid notice can be refused because of it; the case with the largest notice carries the value.
- **Verify the State, Not Its Symbol** (the same version on disk does not prove that the running code came from that commit): right, and nothing rests on it. The value only says where to look; the package itself is checked for version, source and signer before anything is installed.
- **Simplest Robust Route** (the judgement was not written down): it is now, in the section of that name.

### Second-pass review

**Reviewer:** Machine Stewardship, who did not write it, read the code and the cases on 30 December 2026: CODE PASS on 32d6e2cd. The code and the cases are the same in this commit; only the papers were changed after that reading. Looked at besides: a release whose tag does not sit directly on its source commit would count as invalid. In the last 150 releases the tag's only parent is the source commit in all 150. Identity and Security Levels confirmed that the commit is only a hint where to look and that a proof that does not fit still stops the installation.
