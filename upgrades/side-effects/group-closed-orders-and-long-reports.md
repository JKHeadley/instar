# Side-Effects Review — Group: closed orders are named, long reports stop nobody, saved files are whole

**Version / slug:** `group-closed-orders-and-long-reports`

**Change class:** correction — corrects: observed: found by reading the code on 26 December 2026, no case counted: a letter with a due date that is sent again word for word after its order was delivered or withdrawn is answered as if an order stood; on 26 December 2026 a reading of the code and a trial on the main branch showed that a write which takes only a part is not noticed, and that the cut file replaces the good one; on 26 December 2026 a report on spend by account held the whole server still for 29 seconds, and a report on use by project held it for 7 seconds — surface: the answer of POST /messages/send and the shared step that saves a whole file, and the four places that save the record of a long run and the reports on spend by account, on accounts that do not match, and on use by project

1. **Harm, one per member:** (1) One session can give another an order by sending a letter with a due date. When the same letter was sent again after that order was finished or withdrawn, the answer still named it as recorded, and the sender would wait for work that nobody owes. Found by reading the code; whether it has happened was not searched for. (2) Many parts of the server save a file in two steps: the new version is written beside the old one, then they are swapped. The first step asked the system to write once and did not read how much was written. On a nearly full disk only a part may be written, without an error, and the cut file then replaced the good one. Never seen in use; shown by a trial. (3) Somebody opens the report on spend by account. The program then added up all rows of the asked time on the same thread that also takes in messages and answers pages. On 26 December 2026 everything stood still for 29 seconds because of one such report, and for 7 seconds because of the report on use by project.
2. **Smallest change:** (1) The answer says that no order was recorded, names the closed order and its state, and says how to get a new one. The guide for agents gets half a sentence. (2) The first step goes on until everything is written, or fails with an error before the swap. Four places that save the record of a long run call this step instead of their own copy. A stop that cannot be saved is still noted, and the other runs still stop. (3) The three reads run in a worker beside the server: one small program that opens the file for reading only, asks the same questions and sends the rows back.
3. **Left out:** (1) The letter itself, which is sent as before, the rule that the same letter never makes two orders, and the answer of POST /orders to a repeated request, which already carries the state. (2) The names of the files, their rights, the swap itself and what is written. About 25 other places with a single write of their own keep it. (3) What the reports count, their filters, order and form, the files themselves, every other report, and how rows are written.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answer to a letter says that no order stands when the order it made before is closed | group-closed-orders-and-long-reports.md | upgrades/side-effects/closed-orders-and-long-reports.eli16.md |
| The shared step that saves a whole file writes every byte or fails before the swap | group-closed-orders-and-long-reports.md | upgrades/side-effects/closed-orders-and-long-reports.eli16.md |
| Reports on spend by account and use by project are read beside the server | group-closed-orders-and-long-reports.md | upgrades/side-effects/closed-orders-and-long-reports.eli16.md |

The members share src/server/routes.ts, in different routes: the answer to a letter, the report on use by project, and the stop of one long run. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was measured on a running server or read in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A save that cannot be completed now fails with an error, where it seemed to work before.
2. **Under-block:** An order that is closed in the moment after the answer is still named as standing. A disk that reports a complete write and loses it later is not covered. The other reads of the two ledger files stay on the thread of the server, among them the full coverage page, which is only computed on request.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** the members share src/server/routes.ts, but no route and no function. The repeated letter uses the field that already says why no order was recorded. Every caller of the shared step had to expect an error before, for a file that cannot be opened. The other two members do not change how a file is saved. The hourly copy of the usage ledger has a worker of its own and is not touched. Reads of one ledger file wait for each other, as before.
6. **External surfaces:** the answer to a repeated letter in one case, and half a sentence in the guide for agents; with a full disk, the request to stop one run answers with an error instead of "stopped"; the reports on spend by account, on accounts that do not match and on use by project; no page changes its look.
7. **Multi-machine posture:** each machine reads its own ledger files, and a closed order is found on the machine that took the letter, as before. Each machine saves its own files on its own disk.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The answers come from the server and are the same for claude-code, codex-cli and gemini-cli. The step that saves a file is the same for all of them.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The repeated letter: without the change exactly the two planned cases fail. With it, joined with the main branch of 26 December, 1,348 unit, 465 integration and 235 end-to-end cases pass; one is skipped, which the main branch itself skips.
- The saved file: without the change exactly the ten planned cases of 77 fail. With it, joined with the main branch of 26 December, 3,404 unit, 390 integration and 233 end-to-end cases pass; two are switched off in the main branch itself.
- The spending reports: without the change exactly the ten planned cases of 49 fail. With it, joined with the main branch of 26 December, 2,618 unit, 463 integration and 212 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new button. One new sentence, only when the stop of a long run cannot be saved.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The worker for a report ends with its answer, with an error or with the closing of the ledger. The step that saves a file writes on until every byte is written, or fails.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the repeated letter, two possible points, both answered in the record, one run for the saved file, three points, all answered in the record, one run for the spending reports, three possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A repeated letter says when its order was closed before

- **Harm:** one session can give another an order by sending a letter with a due date. When the same letter was sent again after that order was finished or withdrawn, the answer still said that an order was recorded and named the closed one. The sender would wait for work that nobody owes. Found by reading the code. Whether it has happened was not searched for.
- **Smallest change:** the answer now says that no order was recorded, names the closed order and its state, and says how to get a new one. The guide for agents gets half a sentence.
- **Left out on purpose:** the letter itself, which is sent as before; the rule that the same letter never makes two orders; and the answer of POST /orders to a repeated request, which already carries the state.

### Summary of the change

recordOrderOfLetter returns orderNotRecorded when the order found is closed. Tier 1.

### Decision-point inventory

One: whether the order that a letter leads to is still open.

### 1. Over-block

None: the letter is always sent.

### 2. Under-block

An order that is closed in the moment after the answer is still named as standing.

### 3. Level-of-abstraction fit

Simplest sound route: the function that makes an order of a letter.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the answer comes from the server.

### 4. Signal and authority

No authority. It changes an answer and stops nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Needs the change that makes orders from a field of the letter.

### 6. External surfaces

The answer of POST /messages/send for one case, and half a sentence in the guide for agents.

### 7. Multi-machine posture

None. The closed order is found on the machine that took the letter, as before.

### 8. Rollback cost

Revert the commit.

### Conclusion

The answer is true for closed orders too. The fault was read in the code. How often it happens was not counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None added: no new timer, no loop, no new stored state.

### Evidence pointers

tests/integration/orders-routes.test.ts. The fault was read in the code. How often it happens was not counted.

### Seen before

- **Searched:** the orders store, its routes, the guide for agents, the design text and open changes.
- **Found:** the answer already has a field that says why no order was recorded; it is used here.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Is this the simplest route that holds?** Three were weighed. Making a new order for the same letter would break the older rule that a letter sent twice makes one order. Refusing the letter would stop a message that is right in itself. Saying in the answer what became of the order touches one function and stores nothing. The guards that exist stay as they are: one order for one letter, and the letter always goes out.
- **Is the fault shown, and shown to be gone?** By runs, not by reading: two new cases deliver or withdraw an order over the real route and send the same letter again. The record names the run without the change, in which exactly these two fail, and the run with it, in which all pass. How often it has happened to anybody was not counted, and the record says so.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change and read the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The letter goes out as before; only the answer becomes true.
2. Both closed states and a new text are tested.

Tier 1. Runtime file: src/server/routes.ts, src/data/awareness/orders-come-back.md. Test file: tests/integration/orders-routes.test.ts.

- **Harm removed.** One session can give another an order by sending a letter with a due date. When the same letter was sent again after that order was finished or withdrawn, the answer still said that an order was recorded and named the closed one. The sender would wait for work that nobody owes. Found by reading the code. Whether it has happened was not searched for.
- **Smallest change.** The answer now says that no order was recorded, names the closed order and its state, and says how to get a new one. The guide for agents gets half a sentence.
- **Left out on purpose.** The letter itself, which is sent as before; the rule that the same letter never makes two orders; and the answer of POST /orders to a repeated request, which already carries the state.
- **Over-block and under-block.** A sender that repeats a letter only to be safe now reads that no order was recorded, although the work is done. The answer says that it was delivered.
- **Failure.** None. It reads a state that the server already has in hand.
- **Does the server wait?** No.
- **Layer and authority.** No authority. It changes an answer and stops nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** None. The closed order is found on the machine that took the letter, as before.
- **External surfaces.** The answer of POST /messages/send for one case, and half a sentence in the guide for agents.
- **Rollback.** Revert the commit.
- LIVE: on with the installation

### Seen before

- **Searched:** the orders store, its routes, the guide for agents, the design text and open changes.
- **Found:** the answer already has a field that says why no order was recorded; it is used here.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Is this the simplest route that holds?** Three were weighed. Making a new order for the same letter would break the older rule that a letter sent twice makes one order. Refusing the letter would stop a message that is right in itself. Saying in the answer what became of the order touches one function and stores nothing. The guards that exist stay as they are: one order for one letter, and the letter always goes out.
- **Is the fault shown, and shown to be gone?** By runs, not by reading: two new cases deliver or withdraw an order over the real route and send the same letter again. The record names the run without the change, in which exactly these two fail, and the run with it, in which all pass. How often it has happened to anybody was not counted, and the record says so.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the answer comes from the server.

## Member: A saved file is complete, or the old one stays

- **Harm:** many parts of the server save a file in two steps: write the new version beside the old one, then swap them. That is meant to keep the old file safe if something goes wrong. But the first step asked the system to write only once and did not read how much was written. On a nearly full disk only a part may be written, and no error comes. The cut file then replaced the good one. This was never seen in use; it was shown on 26 December 2026 in a trial with a simulated full disk, where 20 of 240 bytes were left.
- **Smallest change:** the first step now goes on until everything is written, or it fails with an error before the swap. Four places that save the record of a long run had a copy of the same steps; they now call the shared step. When all runs are stopped and one record cannot be saved, the others still stop. When one run is stopped and the record cannot be saved, the wish to stop is still noted, waiting starts are cancelled, and the answer is an error.
- **Left out on purpose:** the names of the files, their rights, the swap itself, and what is written. Other parts that have a write step of their own are not touched.

### Summary of the change

atomicWriteFileSync in SafeFsExecutor.ts writes the bytes with writeFileSync on the open file, which repeats until all are written. AutonomousSessions.ts calls it for its four saves instead of repeating the steps. The stop of all runs handles each record on its own, and the request to stop one run finishes its other steps before it answers with the error.

### Decision-point inventory

One: is the whole content written? If not, there is no swap.

### 1. Over-block

A save that cannot be completed now fails with an error where it seemed to work before. That is the purpose.

### 2. Under-block

A disk that reports a complete write and loses it later is not covered; the step already asks the system to put the data on the disk before the swap.

### 3. Level-of-abstraction fit

Simplest sound route: the shared step itself, so that all its callers have it at once.

### Framework generality

It is about the one step that writes a new version of a file before it takes the place of the old one.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

All callers of the shared step already had to expect an error, for a file that cannot be opened. The callers of a stop catch it; the stop of all runs now goes on to the next record. In the request to stop one run, the note of the stop and the cancelling of waiting starts no longer depend on the save.

### 6. External surfaces

None in daily use. With a full disk, the request to stop one run answers with an error instead of "stopped".

### 7. Multi-machine posture

Each machine saves its own files on its own disk; nothing crosses to another one.

### 8. Rollback cost

Reverting the commit brings the single write back; no stored data has a new form.

### Conclusion

A file that is saved this way is complete, or it is still the old one. Nothing extra is read after the installation, because the case needs a full disk. A save that fails now reaches the caller as an error, and a record that cannot be saved in a stop of all runs is reported by name in the list of degraded parts. Before, both were silent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats itself beyond the one save.

### Evidence pointers

tests/unit/SafeFsExecutor-atomicWrite.test.ts, tests/unit/AutonomousSessions.test.ts, tests/e2e/saved-stop-after-restart.test.ts. Nothing extra is read after the installation, because the case needs a full disk. A save that fails now reaches the caller as an error, and a record that cannot be saved in a stop of all runs is reported by name in the list of degraded parts. Before, both were silent.

### Seen before

- **Tried by hand before the tests:** with text and with plain bytes, with Node 22 and Node 24. When the rest can be written, all 240 bytes are there. When it cannot, the error reaches the caller, the old file is whole and nothing is left beside it.
- **Limit:** it was never seen in use. It needs a nearly full disk.
- **Limit:** about 25 other places in the code save a file with a single write of their own. They keep it, because it was never seen in use and each would need its own proof. The list is kept by the team, and whoever changes one of them next calls the repaired step.
- **Limit:** when the disk is full, a stop of a long run cannot be saved. Now this is an error. Before, the record was cut and the stop was reported as done.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named three points; all are answered here.

- **About 25 other places keep their single write.** They were looked at and left on purpose: the fault was never seen in use, and each place would need its own proof. The list is kept with the notes of the team that hands out the work.
- **No reading after the installation.** The case needs a full disk. What changes is that it is no longer silent: the caller gets an error, and a record that cannot be saved in a stop of all runs is reported by name.
- **Why four places kept their own write steps.** They do not any more. The point was right: all four now call the shared step, and 39 lines became 17.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026 (c5dc16ee), head 99873770394d7cf83ec09d00007c1ce903027d0d

- The stop after a failed save keeps its own order; the Telegram stop needs the error and still gets it.
- Two other places write a file in one step in the same way and stay a note for their owners.
- Not beside another change of routes.ts without a look at the join.

Tier 1. Runtime file: src/core/SafeFsExecutor.ts, src/core/AutonomousSessions.ts, src/server/routes.ts. Test file: tests/unit/SafeFsExecutor-atomicWrite.test.ts, tests/unit/AutonomousSessions.test.ts, tests/e2e/saved-stop-after-restart.test.ts.

- **Harm removed.** Many parts of the server save a file in two steps: write the new version beside the old one, then swap them. That is meant to keep the old file safe if something goes wrong. But the first step asked the system to write only once and did not read how much was written. On a nearly full disk only a part may be written, and no error comes. The cut file then replaced the good one. This was never seen in use; it was shown on 26 December 2026 in a trial with a simulated full disk, where 20 of 240 bytes were left.
- **Smallest change.** The first step now goes on until everything is written, or it fails with an error before the swap. Four places that save the record of a long run had a copy of the same steps; they now call the shared step. When all runs are stopped and one record cannot be saved, the others still stop. When one run is stopped and the record cannot be saved, the wish to stop is still noted, waiting starts are cancelled, and the answer is an error.
- **Left out on purpose.** The names of the files, their rights, the swap itself, and what is written. Other parts that have a write step of their own are not touched.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let through.
- **Failure.** The error reaches the caller before the swap. The shared step removes the unfinished new version, and the old file keeps its content.
- **Does the server wait?** No wait is added. In the usual case it is one write as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine saves its own files on its own disk; nothing crosses to another one.
- **External surfaces.** None in daily use. With a full disk, the request to stop one run answers with an error instead of "stopped".
- **Rollback.** Reverting the commit brings the single write back; no stored data has a new form.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the tests:** with text and with plain bytes, with Node 22 and Node 24. When the rest can be written, all 240 bytes are there. When it cannot, the error reaches the caller, the old file is whole and nothing is left beside it.
- **Limit:** it was never seen in use. It needs a nearly full disk.
- **Limit:** about 25 other places in the code save a file with a single write of their own. They keep it, because it was never seen in use and each would need its own proof. The list is kept by the team, and whoever changes one of them next calls the repaired step.
- **Limit:** when the disk is full, a stop of a long run cannot be saved. Now this is an error. Before, the record was cut and the stop was reported as done.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named three points; all are answered here.

- **About 25 other places keep their single write.** They were looked at and left on purpose: the fault was never seen in use, and each place would need its own proof. The list is kept with the notes of the team that hands out the work.
- **No reading after the installation.** The case needs a full disk. What changes is that it is no longer silent: the caller gets an error, and a record that cannot be saved in a stop of all runs is reported by name.
- **Why four places kept their own write steps.** They do not any more. The point was right: all four now call the shared step, and 39 lines became 17.

### Framework generality

It is about the one step that writes a new version of a file before it takes the place of the old one.

## Member: A long spending report no longer stops the agent for everybody

- **Harm:** somebody opens the report on spend by account. The program then added up all rows of the asked time on the same thread that also takes in messages and answers pages. On 26 December 2026 everything stood still for 29 seconds because of one such report, and for 7 seconds because of the report on use by project. Messages came late, pages did not load, and it looked as if the agent was gone.
- **Smallest change:** the three reads run in a worker beside the server: one small program that opens the file for reading only, asks the same questions and sends the rows back.
- **Left out on purpose:** what the reports count, their filters, order and form, the files themselves, every other report, and how rows are written.

### Summary of the change

servedAggregatesAsync, accountMismatchesAsync and byProjectAsync hand SQL and values to SqliteReadOffThread, which starts SqliteRead.worker; that opens the file read-only with a busy time of five seconds. One call starts one worker, however many intervals it asks for. The text of each query is held once and used by both ways. Reads of one file run one after the other; equal questions share one run. The routes await the answer. Closing a ledger ends its worker.

### Decision-point inventory

The former direct reads stay for files held in memory, which only tests use. For a real file there is no quiet way back to the thread of the server.

### 1. Over-block

Nothing new is refused.

### 2. Under-block

The other reads of these files stay on the thread of the server, among them the full coverage page (full=1), which counts the accounts that do not match along with other figures and is only computed on request. No standstill was seen from them.

### 3. Level-of-abstraction fit

Simplest sound route: the two ledgers, because each knows its own file and when it is closed.

### Framework generality

No difference: the reports cover claude-code, codex-cli and all others in the same way.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made and no model is called.

### 5. Interactions

The hourly copy of the ledger has a worker of its own and is not touched. The new worker file is named in the test that lists every direct opening of a database.

### 6. External surfaces

The reports on spend by account, on accounts that do not match and on use by project. No page changes its look, and no setting is added.

### 7. Multi-machine posture

Each machine reads its own files in its own worker. A report over several machines still asks each one.

### 8. Rollback cost

Revert the commit to go back; the reports are then read on the thread of the server again.

### Conclusion

A long report takes its time beside the program and no longer inside it. The two standstills were measured on 26 December 2026. The report itself takes as long as before; that it no longer holds up anything else is shown by the tests and is measured again after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A read ends with rows, with an error or with the closing of the ledger. No worker stays behind.

### Evidence pointers

tests/unit/token-ledger.test.ts, tests/unit/UsageLedger.servedAccount.test.ts, tests/unit/SqliteRegistry-wiring.test.ts, tests/integration/usage-served-account-routes.test.ts and tests/integration/tokens-sessions-until.test.ts. The two standstills were measured on 26 December 2026. The report itself takes as long as before; that it no longer holds up anything else is shown by the tests and is measured again after the installation.

### Seen before

- **Searched:** the record of standstills, both files with their readers, the worker that already copies this file each hour, tests and open changes.
- **Found:** the worker way exists and works for the hourly copy; these reads were still done on the thread of the server.
- **Not a repeat:** earlier changes moved the hourly copy and the reading of transcripts away, not these reports.

### Constitution check

One completed run on 26 December 2026: 113 rules were checked. The result is three possible points and no certain fault, answered here:

- **Judgment Within Floors, the five seconds.** The worker opens the file for reading only and waits at most five seconds for a lock. That is the waiting time most stores of this program already use, not a new figure of this change. If a lock ever lasts longer, the report answers with an error and can be asked again; nothing is lost and nothing is written. A plan of repeated tries would add a second rule for a case that has not been seen.
- **Judgment Within Floors, one read at a time.** Reads of one file wait for each other, as they did before, when the whole server waited with them. New is only that nobody else waits. One worker at a time also keeps the memory of the reads within one fixed bound. The limit is real and is named here: a short report behind a long one still waits, and there is no upper bound for the number of waiting reads. The same question asked twice at once is read once.
- **Bug-Fix Evidence Bar.** Right that the tests do not measure the live server. The tests show that another request is answered while a report is held back. Whether the standstill is gone in daily use is measured after the installation, in the same record of standstills in which the fault was found, and until then it is not claimed.

What this record does not prove: how long a report itself takes. The full page on coverage still counts on the thread of the server, together with other figures and only when it is asked for.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading the whole change beside the former files. The proof is the runs named in this record, not this reading.

1. The first version started one worker for every interval of a question. With many intervals a machine could have answered too late. Now all intervals of one call go into one worker, with a case of its own.
2. The full coverage page still counts on the thread of the server, together with other figures and only on request. The title and the notes speak of the three reports only.
3. The same worker code stood in both ledgers. It is one small file now.
4. An error that comes after the answer is still heard, so it cannot end the program.

Tier 1. Runtime file: src/monitoring/SqliteRead.worker.ts and src/monitoring/sqliteReadOffThread.ts (both new), src/monitoring/TokenLedger.ts, src/monitoring/UsageLedger.ts, src/monitoring/servedAccountReport.ts, src/server/routes.ts and src/server/usageAccountRoutes.ts. Test file: tests/unit/token-ledger.test.ts, tests/unit/UsageLedger.servedAccount.test.ts, tests/unit/SqliteRegistry-wiring.test.ts, tests/integration/usage-served-account-routes.test.ts and tests/integration/tokens-sessions-until.test.ts.

- **Harm removed.** Somebody opens the report on spend by account. The program then added up all rows of the asked time on the same thread that also takes in messages and answers pages. On 26 December 2026 everything stood still for 29 seconds because of one such report, and for 7 seconds because of the report on use by project. Messages came late, pages did not load, and it looked as if the agent was gone.
- **Smallest change.** The three reads run in a worker beside the server: one small program that opens the file for reading only, asks the same questions and sends the rows back.
- **Left out on purpose.** What the reports count, their filters, order and form, the files themselves, every other report, and how rows are written.
- **Over-block and under-block.** A report can start a little later when another one is still being read, because one read runs at a time for each file.
- **Failure.** If the worker cannot start, cannot read the file or ends without an answer, the report shows its former error. Nothing is written and nothing else is affected.
- **Does the server wait?** Yes, one: a second, different report on the same file waits until the first one is read. Before, everything waited.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own files in its own worker. A report over several machines still asks each one.
- **External surfaces.** The reports on spend by account, on accounts that do not match and on use by project. No page changes its look, and no setting is added.
- **Rollback.** Revert the commit to go back; the reports are then read on the thread of the server again.
- LIVE: on with the installation; there is no switch.

### Seen before

- **Searched:** the record of standstills, both files with their readers, the worker that already copies this file each hour, tests and open changes.
- **Found:** the worker way exists and works for the hourly copy; these reads were still done on the thread of the server.
- **Not a repeat:** earlier changes moved the hourly copy and the reading of transcripts away, not these reports.

### Constitution check

One completed run on 26 December 2026: 113 rules were checked. The result is three possible points and no certain fault, answered here:

- **Judgment Within Floors, the five seconds.** The worker opens the file for reading only and waits at most five seconds for a lock. That is the waiting time most stores of this program already use, not a new figure of this change. If a lock ever lasts longer, the report answers with an error and can be asked again; nothing is lost and nothing is written. A plan of repeated tries would add a second rule for a case that has not been seen.
- **Judgment Within Floors, one read at a time.** Reads of one file wait for each other, as they did before, when the whole server waited with them. New is only that nobody else waits. One worker at a time also keeps the memory of the reads within one fixed bound. The limit is real and is named here: a short report behind a long one still waits, and there is no upper bound for the number of waiting reads. The same question asked twice at once is read once.
- **Bug-Fix Evidence Bar.** Right that the tests do not measure the live server. The tests show that another request is answered while a report is held back. Whether the standstill is gone in daily use is measured after the installation, in the same record of standstills in which the fault was found, and until then it is not claimed.

What this record does not prove: how long a report itself takes. The full page on coverage still counts on the thread of the server, together with other figures and only when it is asked for.

### Framework generality

No difference: the reports cover claude-code, codex-cli and all others in the same way.
