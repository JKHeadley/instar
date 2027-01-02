# Side-Effects Review — Group: Finished orders stay finished at a takeover, and old notes are no longer searched daily

**Version / slug:** `group-finished-orders-and-note-walk`

**Change class:** correction — corrects: observed: Orders closed while another computer took the lead came back as open.; Once a day the source check read through the saved notes and reported statements without a source. Most of those findings were wrong, and the report kept them for good. — surface: orders between the sessions of one agent and the daily source check and its report

1. **Harm, one per member:** (1) An order closed in the short time between reading the list and marking the old copy came back as open. Sessions were reminded of finished work and did it or reported it again. (2) An agent could be sent to repair a note that was right, and every daily run spent model checks on the walk.
2. **Smallest change:** (1) The new lead folds in the last copy that the answer to the mark already carries. An action that meets an order just taken over is checked once more against the new holder. A computer that is still starting counts as not read. (2) A note is read only when somebody names the file. The sample of skipped lines, the saved retries of the walk and its entries in the report are dropped.
3. **Left out:** (1) No new store or job is added. Writing is not refused while a server starts, because that would stop every session to protect a few seconds. (2) Saves made by a shell command are noticed only when somebody names the file. The old findings go with the first run after the installation, up to a day later.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A closed order stays closed when another computer takes over | group-finished-orders-and-note-walk.md | upgrades/side-effects/finished-orders-and-note-walk.eli16.md |
| The daily source check no longer walks through old notes | group-finished-orders-and-note-walk.md | upgrades/side-effects/finished-orders-and-note-walk.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each stops work that nobody needs: finished orders done again, and right notes repaired, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the order takeover no setting is added. For the source check no setting is added, and settings that only the walk read have no effect any more.

## Side-effects questions

1. **Over-block:** An action on an order that has moved is tried once more, not refused. If the second try fails too, the session sees the error as before. No save and no message is held back by this change.
2. **Under-block:** If the old computer goes away for good before it answers the mark, a closing that stood only there cannot be read. A note without a source that nobody names is no longer found by itself.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The lead still decides which copy counts. No new right. What may be stopped or sent stays the same. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The change builds on the retry for an incomplete lookup of an order. A computer that could not be read is named in both. Messages and saves that could not be checked at the time are still looked at again. A file can still be checked when somebody names it.
6. **External surfaces:** None; an older computer answers the mark as before; The daily source report lists findings from messages and saves, and no longer from a walk through old notes.
7. **Multi-machine posture:** This repairs the change of the lead between computers. A computer with an older version answers as before. Each computer checks its own records, as before.
8. **Rollback cost:** revert the commit, or one member's files. For the order takeover: revert. Nothing stored has to be repaired. For the source check: revert. The walk would come back and judge the old notes again from the start; the cleared findings do not return.

## Framework generality

The order store belongs to the server and is the same for every framework. The same check runs for every agent framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly five of the 119 cases in its three test files fail. With it all 19708 cases of the 119 named files pass, none skipped. Two invented computers were used, no real change of the lead.
- Without the repair exactly eight of the 61 cases in its three test files fail. With it all 19829 cases of the 138 named files pass, none skipped.

## 6b. Operator-surface quality

No screen changes. No screen changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. No timer, start or repeat is added. The second try happens once inside one call. No timer, start or repeat is added. The daily run stays and does less.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A closed order stays closed when another computer takes over: 2027-01-02 #5877 "Group: an order lookup tells the agent when to try again"; 2026-12-25 #5272 "A new leading machine takes over the message the last one left unanswered".
  - The daily source check no longer walks through old notes: 2026-12-24 #5132 "The folder map gets finished after a start".
- **Differs:** The answer to the mark already carried the last copy, and it was thrown away. It is used now. The checks of messages and saves work at the moment of writing. The walk looked at old notes and is the part that goes.

## Constitution check

Checked for each change by 1 January 2027 (one check for the order takeover; one check for the source check), every run completed; every point is answered in the member's record: One completed check for the order takeover against 113 standards with two possible points; one changed the text, one is answered in the record, One completed check for the source check against 113 standards with two possible points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A closed order stays closed when another computer takes over

- **Harm:** An agent can run on several computers, and one of them leads. When the lead changes, the new one takes over the orders that sessions gave each other. If an order was closed in the short time between reading the list and marking the old copy, the closing stood only in the old copy, and the order came back as open. Sessions were then reminded of work that was done and did it or reported it again.
- **Smallest change:** The answer to the mark already carries the last copy of the other computer. The new lead now folds it in when it holds something new. An action that meets an order just taken over is checked once more against the new holder instead of being written into the old copy. A computer that is still starting counts as not read, not as having no orders.
- **Left out on purpose:** No new setting, store or job. Writing is not refused while a server starts, because that would stop every session to protect a few seconds.

### Summary of the change

FollowThroughPass.settleCopies merges the copy that a peer returns when its row is marked as adopted. OrderStore.appendEvents refuses an action on a marked row inside the same write (`order-adopted`), and OrderService.act then tries once more with a fresh reading. OrderStore.replaceBlock can include the row as it is at that moment. The peer reader names a starting peer as unreadable.

### Decision-point inventory

The holder is checked inside the write that adds the action, so that a mark cannot slip in between. An action that is already stored is acknowledged and not written twice.

### 1. Over-block

None.

### 2. Under-block

If the old computer goes away for good before it answers the mark, a closing that stood only there cannot be read.

### 3. Level-of-abstraction fit

Simplest sound route: It belongs to the takeover pass and the store of the orders, which already merge copies by their events.

### Framework generality

It works on the order store of the server and is the same for every framework.

### 4. Signal and authority

It gives no right. The lead still decides which copy counts, and a copy from another computer passes the same check as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Whether an event is missing in a copy is a comparison of ids. It asks for no judgment.

### 5. Interactions

It builds on the change that asks for a retry when a lookup of an order is incomplete. Both change the reading of one order; a computer that could not be read is named in both.

### 6. External surfaces

Orders between sessions of the same agent. No message to a person and nothing outside.

### 7. Multi-machine posture

This is a repair of the change of the lead. A computer with an older version answers the mark as before; its last copy is used if it sends one.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A closing made during a change of the lead reaches the computer that leads afterwards, as long as the old computer still answers the mark with its last copy. If it goes away for good before that, or runs an older version that sends no copy, a closing that stood only there stays missing, as before. Without the change, five cases fail. Four fail on their comparison: a closing between the reading and the mark, a closing that stands only in the own marker, a closing sent to a holder that has just changed, and a starting computer that was read as having no orders. The fifth, an action that one of two holders had already taken, stops at a refusal before its comparison. It shows only that the second try was missing: the refusal comes from the stand-in of the test, and the old program never gives it. The fault is shown by the other four.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The second try happens once inside one call. If the lead changes again in that moment, the session gets the error, nothing was written, and its next call reads the holder afresh. The pass repeats as before.

### Evidence pointers

tests/unit/orders-pass.test.ts, tests/unit/orders-store-service.test.ts and tests/unit/orders-wiring.test.ts. Without the change, five cases fail. Four fail on their comparison: a closing between the reading and the mark, a closing that stands only in the own marker, a closing sent to a holder that has just changed, and a starting computer that was read as having no orders. The fifth, an action that one of two holders had already taken, stops at a refusal before its comparison. It shows only that the second try was missing: the refusal comes from the stand-in of the test, and the old program never gives it. The fault is shown by the other four.

### Seen before

- **Searched:** the takeover pass, the store and the peer reader, and earlier changes of orders between computers.
- **Found:** The answer to the mark already carried the whole last copy; it was thrown away.
- **Difference:** The copy is used now. No new message between computers is needed.

### Constitution check

One completed run on 2 January 2027, 113 standards, two possible points.

- **Claims Carry Their Evidence and Its Limits:** right. The conclusion promised more than the change can hold. It now names both limits: an old computer that goes away for good before it answers, and an older version that sends no copy.
- **Judgment Within Floors:** the single second try is no refusal. Before this change a closing that met such a moment was accepted and then lost without a word. Now it is tried again with a fresh reading. If the lead changes a second time within the same call, the session gets the error, nothing has been written, and the next call starts with a fresh reading. The same closing is never written twice. No limit on the number of calls is added.

### Second-pass review

**Reviewer:** The Jobs and Projects session read the meaning and the code on 1 January 2027, and on 2 January the difference after the change was joined with the newer main branch. It wrote the order and none of the code, and it ran no tests.

**Verdict:** PASS on the code

1. In the first version every order was written once more at each change of the lead, because the answer of the other computer always holds the mark itself. Now there is a further write only when an event other than the mark is missing.
2. An action that one of two holders had already taken could be written a second time on the second try. It is now recognised by its id and answered with the order as it stands.
3. The holder is checked inside the same write that adds the action, so that a mark cannot slip in between.
4. A server that is still starting answers with its own reason. Only this reason counts as not read; a computer without orders is still read as having none.
5. The newer main branch brought a receipt for handed-in orders into the same place. Both parts stand side by side: the receipt is written only where the order is held, and a closing still goes through the check of the holder.

Tier 1. Runtime file: src/orders/FollowThroughPass.ts, src/orders/OrderService.ts, src/orders/OrderStore.ts and src/orders/orderWiring.ts. Test file: tests/unit/orders-pass.test.ts, tests/unit/orders-store-service.test.ts and tests/unit/orders-wiring.test.ts.

- **Harm removed.** An agent can run on several computers, and one of them leads. When the lead changes, the new one takes over the orders that sessions gave each other. If an order was closed in the short time between reading the list and marking the old copy, the closing stood only in the old copy, and the order came back as open. Sessions were then reminded of work that was done and did it or reported it again.
- **Smallest change.** The answer to the mark already carries the last copy of the other computer. The new lead now folds it in when it holds something new. An action that meets an order just taken over is checked once more against the new holder instead of being written into the old copy. A computer that is still starting counts as not read, not as having no orders.
- **Left out on purpose.** No new setting, store or job. Writing is not refused while a server starts, because that would stop every session to protect a few seconds.
- **Over-block and under-block.** None known. An action on an order that has moved is tried once more, not refused. If the second try fails too, the session sees the error as before.
- **Failure.** If the other computer does not answer or sends a copy that fails the check, the mark counts as not accepted, the pass notes it, and the next pass tries again, as before.
- **Does the server wait?** At most one more reading of the other computers, and only for an action that meets an order just taken over.
- **Layer and authority.** It gives no right. The lead still decides which copy counts, and a copy from another computer passes the same check as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a repair of the change of the lead. A computer with an older version answers the mark as before; its last copy is used if it sends one.
- **External surfaces.** Orders between sessions of the same agent. No message to a person and nothing outside.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** the takeover pass, the store and the peer reader, and earlier changes of orders between computers.
- **Found:** The answer to the mark already carried the whole last copy; it was thrown away.
- **Difference:** The copy is used now. No new message between computers is needed.

### Constitution check

One completed run on 2 January 2027, 113 standards, two possible points.

- **Claims Carry Their Evidence and Its Limits:** right. The conclusion promised more than the change can hold. It now names both limits: an old computer that goes away for good before it answers, and an older version that sends no copy.
- **Judgment Within Floors:** the single second try is no refusal. Before this change a closing that met such a moment was accepted and then lost without a word. Now it is tried again with a fresh reading. If the lead changes a second time within the same call, the session gets the error, nothing has been written, and the next call starts with a fresh reading. The same closing is never written twice. No limit on the number of calls is added.

### Framework generality

It works on the order store of the server and is the same for every framework.

## Member: The daily source check no longer walks through old notes

- **Harm:** Once a day the source check read through the saved notes and reported statements without a source. Most of those findings were wrong, and the report kept them for good. An agent could be sent to repair a note that was right, and every daily run spent model checks on the walk.
- **Smallest change:** Read a note only when somebody names the file. Drop the sample of skipped lines, the saved retries of the walk, and its entries in the report. Leave the lines of the walk out of the second look at unchecked entries.
- **Left out on purpose:** Saves made by a shell command, and notes of sessions without a check before saving, are noticed only when somebody names the file. The old findings go with the first run after the installation, up to a day later; until then the status and the line at session start still show them. Starting the check by hand removes them at once.

### Summary of the change

Read a note only when somebody names the file. Drop the sample of skipped lines, the saved retries of the walk, and its entries in the report. Leave the lines of the walk out of the second look at unchecked entries.

### Decision-point inventory

The choice is made once, at the start of a run: no named files, no notes read.

### 1. Over-block

Nothing is blocked. The check reports only.

### 2. Under-block

Saves made by a shell command, and notes of sessions without a check before saving, are noticed only when somebody names the file. The old findings go with the first run after the installation, up to a day later; until then the status and the line at session start still show them. Starting the check by hand removes them at once.

### 3. Level-of-abstraction fit

Simplest sound route: The walk ends inside the daily check itself, so every caller gets the same behavior.

### Framework generality

The rule is the same for every framework that uses the source check.

### 4. Signal and authority

The check only reports. It changes no note and stops nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The model still judges each statement. Which files are read is decided by the request alone.

### 5. Interactions

The check before saving a note, the second look at messages and saves, and the reading back of refused saves stay. Retries of named files carry their own mark, so clearing the old ones spares them.

### 6. External surfaces

The daily report and the line at session start can become shorter. The two numbers of the removed sample are no longer part of the status. No new page, setting or notice is added.

### 6b. Operator-surface quality

The daily report no longer lists findings from a walk through old notes. No controls or new wording are added.

### 6c. Delight the user

A person who reads the report sees only findings from messages, saves and files somebody asked about. No screen layout changes.

- Screenshots: no visible change — the same report appears in the same place with fewer lines.

### 7. Multi-machine posture

One computer runs the daily check at a time, as before. Each computer clears its own saved state on its first run.

### 8. Rollback cost

Revert the commit. The walk would come back and judge the old notes again from the start; the cleared findings do not return.

### Conclusion

The daily source check no longer walks through old notes. Without the change, eight planned cases fail by comparison: old and new notes are checked, old retries use up checks, and old findings stay in the report. With the change they pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The daily run still happens once a day. Retries wait longer each time and stay within ten a run.

### Evidence pointers

tests/unit/attribution/AttributionAudit.test.ts, tests/unit/attribution/writeDiff.test.ts, tests/e2e/attribution-feature-alive.test.ts. Without the change, eight planned cases fail by comparison: old and new notes are checked, old retries use up checks, and old findings stay in the report. With the change they pass.

### Seen before

- **Searched:** I compared the daily check, its report, its saved state and the jobs that read the report.
- **Found:** The report merges every list with the one before, so old findings would have stayed after the walk ended.
- **Difference:** The first run after the update clears them once.

### Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Can a note without a source now stay unnoticed?** Yes, when it was saved by a shell command or in a session without a check before saving. The text names this limit. Most findings of the daily walk were wrong, and they sent an agent to repair notes that were right; that harm was seen, and it weighs more. Messages and ordinary saves are checked as before, and those that could not be checked at the time are still looked at again.
- **Is an automatic look replaced by somebody remembering a file?** Only for old notes. What is said and saved today is still checked by itself. Naming a file is an addition for a case somebody already doubts.

### Second-pass review

**Reviewer:** Constitutional Alignment, another session than the builder.

**Verdict:** PASS on the code on 1 January 2027 (message 51354f98).

1. The daily run reads no notes. Named files keep their twenty checks, ten retries, filter and order.
2. The reviewer found that the report and the record would have kept the walk's old findings. The first run after the update now clears them, and a run that is cut off clears again next time.
3. Lines of the walk no longer take a turn from waiting messages and do not count as backlog.
4. An undo brings the walk back, but not the cleared findings. It would judge those notes again from the start.
5. The reviewer read the source and did not run the tests. The results stand in the evidence.

Tier 1. Runtime file: src/core/attribution/AttributionAudit.ts, src/core/attribution/attributionRuntime.ts, src/core/attribution/AttributionBudget.ts, src/core/attribution/attributionScope.ts, src/core/attribution/prefilter.ts. Test file: tests/unit/attribution/AttributionAudit.test.ts, tests/unit/attribution/writeDiff.test.ts, tests/e2e/attribution-feature-alive.test.ts.

- **Harm removed.** Once a day the source check read through the saved notes and reported statements without a source. Most of those findings were wrong, and the report kept them for good. An agent could be sent to repair a note that was right, and every daily run spent model checks on the walk.
- **Smallest change.** Read a note only when somebody names the file. Drop the sample of skipped lines, the saved retries of the walk, and its entries in the report. Leave the lines of the walk out of the second look at unchecked entries.
- **Left out on purpose.** Saves made by a shell command, and notes of sessions without a check before saving, are noticed only when somebody names the file. The old findings go with the first run after the installation, up to a day later; until then the status and the line at session start still show them. Starting the check by hand removes them at once.
- **Over-block and under-block.** Nothing new is stopped. The daily run makes fewer checks.
- **Failure.** If the report or the state cannot be saved, the old mark stays and the next run clears again. A source that cannot be reached for a named file is tried again later.
- **Does the server wait?** The daily run does less work than before. No new request is made.
- **Layer and authority.** The check only reports. It changes no note and stops nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** One computer runs the daily check at a time, as before. Each computer clears its own saved state on its first run.
- **External surfaces.** The daily report and the line at session start can become shorter. The two numbers of the removed sample are no longer part of the status. No new page, setting or notice is added.
- **Rollback.** Revert the commit. The walk would come back and judge the old notes again from the start; the cleared findings do not return.
- LIVE: on with the installation

### Seen before

- **Searched:** I compared the daily check, its report, its saved state and the jobs that read the report.
- **Found:** The report merges every list with the one before, so old findings would have stayed after the walk ended.
- **Difference:** The first run after the update clears them once.

### Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Can a note without a source now stay unnoticed?** Yes, when it was saved by a shell command or in a session without a check before saving. The text names this limit. Most findings of the daily walk were wrong, and they sent an agent to repair notes that were right; that harm was seen, and it weighs more. Messages and ordinary saves are checked as before, and those that could not be checked at the time are still looked at again.
- **Is an automatic look replaced by somebody remembering a file?** Only for old notes. What is said and saved today is still checked by itself. Naming a file is an addition for a case somebody already doubts.

### Framework generality

The rule is the same for every framework that uses the source check.
