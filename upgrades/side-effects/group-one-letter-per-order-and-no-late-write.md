# Side-Effects Review — Group: a letter with a date is one letter, and a late answer is not written

**Version / slug:** `group-one-letter-per-order-and-no-late-write`

**Change class:** correction — corrects: observed: on 2026-12-26 every letter that was sent as an order was followed by a second letter announcing the same order; on 26 December 2026 an answer that came after the end of the check was still written — surface: letters between sessions that carry a date and the check of missing account addresses at a start

1. **Harm, one per member:** (1) A letter from one session to another can carry a date and is then an order. On 26 December 2026 every such letter was followed seconds later by a second one that announced the same order with the same content, and each letter starts a whole round of work at its receiver. (2) At a start the agent looks up missing addresses of its subscription accounts for at most 30 seconds. An answer that came just after the end could still be written, although that account had been reported as not repaired. Seen on 26 December 2026 in a full test run, where the case failed once and passed on its second try.
2. **Smallest change:** (1) The letter ends with the number of its order, the date and how to close it. The second letter is sent only when the first did not reach its receiver at once or could not name the order. (2) One condition: before the write the program also asks whether the check is still running.
3. **Left out:** (1) An answer does not close the order, because "not yet" is an answer too. A receiver that is not running on this computer still gets the second letter. (2) The 30 seconds, the reported reasons and the checks of which account a login belongs to.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A letter with a date is one letter, no longer two | group-one-letter-per-order-and-no-late-write.md | upgrades/side-effects/one-letter-per-order-and-no-late-write.eli16.md |
| The check of missing account addresses writes nothing once it has ended | group-one-letter-per-order-and-no-late-write.md | upgrades/side-effects/one-letter-per-order-and-no-late-write.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and all were seen on or before 26 December 2026. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An answer that arrives in the very moment the check ends is thrown away; the next start asks again.
2. **Under-block:** A receiver that was busy, or that runs on another computer, still gets two letters.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The order is written down just before its letter leaves and counts only once the letter has left; the reminders before and after the date read it as before. The late answer is dropped before the write; nothing else reads it.
6. **External surfaces:** a letter with a date ends with one more line, and the second letter is left out where the first one arrived; nothing a person sees.
7. **Multi-machine posture:** each machine looks up its own accounts, as before. A letter to a session on another machine still gets its second letter.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted; orders that were written down stay and are reminded of as before.

## Framework generality

Letters and the check at a start are handled by the server: the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The letter that names its order: without the change exactly the planned cases fail. With it, joined with the main branch of 26 December, 4,030 unit, 939 integration and 414 end-to-end cases pass; 1 more is switched off in the main branch itself.
- The late answer: with the old code and the new test exactly the new case fails, 1 of 6: the late address was stored. With the change, joined with the main branch of 26 December, 586 cases in 23 files pass and none is skipped.

## 6b. Operator-surface quality

No new button and no page. The letter gets one line, with the number, the date and how to close the order.

## 6c. Delight the user

What was sent twice is sent once.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A letter that is sent again keeps the number of its order, and the check at a start still ends after 30 seconds.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the letter, three points, all answered in the text, one run for the late answer, against 113 rules, three remarks and none about the new condition; two missing reasons are given in the text now.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A letter that is an order names its own order

- **Harm:** A letter from one session to another can carry a date and is then an order. Every such letter was followed seconds later by a second one that announced the same order with the same content, and each costs the receiving session a whole turn.
- **Smallest change:** The letter ends with the number of its order, the date and how to close it. The second letter is sent only when the first did not reach its receiver or could not name the order.
- **Left out on purpose:** An answer to the letter does not close the order, because "not yet" is an answer too. A receiver that is not running on this computer has to be looked up first; no letter waits for that, so it still gets the second one.

### Summary of the change

For a receiver running here, POST /messages/send stores the order unconfirmed before the letter leaves and adds one line with its number, its date and how to close it. After the send OrderService.confirmLetter makes the order count and marks its notice as sent when the letter was delivered or read, otherwise as still to send. For every other receiver the order is recorded after the send, as before.

### Decision-point inventory

Two. Is the receiver a session running here, and can the order be stored? Then the letter names it; otherwise the letter leaves unchanged. Did the letter reach its receiver? Then no notice; otherwise the notice as before.

### 1. Over-block

Nothing is refused that was accepted before. The second letter is not sent when the first one was typed into its receiver. If the receiver overlooks the last line, the order still stands in its list at the next start and in the reminders around the date.

### 2. Under-block

A letter that was only stored, that waits, or whose receiver runs elsewhere is still followed by the notice, also when it arrives a moment later. Its receiver then gets the number twice, in the letter and in the notice. That is on purpose: an order announced twice is better than one nobody saw.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that sends the letter also knows its order.

### Framework generality

Letters and orders are the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The number in the letter only informs. Who gave the order is as unproven as before, and the record says so. Nothing is closed, refused or started by it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call. Whether an answer means that the order is done would need one; it stays with the receiver.

### 5. Interactions

If the order cannot be stored before the send, the letter leaves unchanged and the order is tried once more after it, as before; the sender is told when there is none. If only the last step fails, the letter names an order that does not count yet: the receiver can still close it, the sender is told that it was not recorded, and it ends by itself after seven days. The text of the letter is not changed; the line stands after it. The number is made from the letter without that line, so the same letter keeps its number. The specification docs/specs/orders-come-back.md and its short version say so in the same change.

### 6. External surfaces

An internal letter between sessions of one agent has one more line at its end. No person gets it.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The order is stored on the computer that sends the letter, and the one that holds the lead takes it over, as before. Only a receiver running on the same computer gets the line; for every other the notice comes as before. If the lead takes the order over between the two steps, it is confirmed there and announced as before. No record changes its form, so an older computer reads it.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

An order whose letter reached its receiver is announced once; every other order is announced as before. The tests run the real routes, store and pass: a letter that arrived names its order, no second letter follows, and the number in it closes the order; a letter that was only stored is followed by one notice; a letter that never left gives no order that counts, and sent again it is the order; when the order cannot be stored the letter leaves without a number and the sender is told; the same letter twice is one order with one number. The running server is tested with one letter from end to end.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added; fewer letters are sent than before.

### Evidence pointers

tests/integration/orders-routes.test.ts, tests/unit/orders-store-service.test.ts, tests/e2e/orders-come-back-alive.test.ts. The tests run the real routes, store and pass: a letter that arrived names its order, no second letter follows, and the number in it closes the order; a letter that was only stored is followed by one notice; a letter that never left gives no order that counts, and sent again it is the order; when the order cannot be stored the letter leaves without a number and the sender is told; the same letter twice is one order with one number. The running server is tested with one letter from end to end.

### Seen before

- **Searched:** the earlier changes to orders and to letters between sessions, and the changes in work on the same files.
- **Found:** a letter became an order by its date field in an earlier change, which kept the notice that orders without a letter need. The state of an order that is stored but does not count yet exists already. Nobody else works on this part.
- **Changed:** the moment the order is stored, one line in the letter and one condition for the notice. No second way to announce an order was built.

### Constitution check

One completed run, three points, each answered here. The conclusion of this record was corrected because of it; the code stays.

- **Verify the state, not its symbol (the conclusion said that such an order arrives once):** right. It said more than the change does. It now says that an order is announced once when its letter reached the receiver, and that every other order is announced as before.
- **Judgment within floors (an order that does not count yet ends after seven days):** the rule exists already for every order that nobody confirmed and is not touched. An order gets there from a letter only when its last step fails; the sender is told in the same answer that nothing was recorded and can send the letter again, which finds the same order and makes it count.
- **Close the loop (such an order ends without anybody closing it):** the same case. Before this change a failed write left no order at all; now the receiver can still close it by the number in its letter, and its end after seven days is written into its history.

### Second-pass review

**Reviewer:** Ladder Operations

PASS by Ladder Operations (5fae638b, 26 December) on red ff01b1eb and fix 0b672624, by reading: the order stands before the letter leaves and counts only after it; a second send finds the same number and the same text; an order that does not count yet owes nobody anything and ends by itself after seven days; a receiver elsewhere keeps the notice. If storing fails only at the second step, the sender hears it and the number still closes the entry. Asked for one sentence in this record: a letter that was only stored gives its receiver the number twice.

Carried by the same reader (908374ce) to red e17bf01d and fix c71b1742, built on the change to the order list: the source lines are the same; one line of the end-to-end test and the checksum of the specification differ. Carried again (6458cfe5) to red 20c43929 and fix 513d9e0b on the release that holds the change to the order list: one comment moved by one line.

Tier 1. Runtime files: src/server/routes.ts, src/orders/OrderService.ts, src/orders/OrderStore.ts. Test files: tests/integration/orders-routes.test.ts, tests/unit/orders-store-service.test.ts, tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** A letter from one session to another can carry a date and is then an order. Every such letter was followed seconds later by a second one that announced the same order with the same content, and each costs the receiving session a whole turn.
- **Smallest change.** The letter ends with the number of its order, the date and how to close it. The second letter is sent only when the first did not reach its receiver or could not name the order.
- **Left out on purpose.** An answer to the letter does not close the order, because "not yet" is an answer too. A receiver that is not running on this computer has to be looked up first; no letter waits for that, so it still gets the second one.
- **Over-block.** Nothing is refused that was accepted before. The second letter is not sent when the first one was typed into its receiver. If the receiver overlooks the last line, the order still stands in its list at the next start and in the reminders around the date.
- **Under-block.** A letter that was only stored, that waits, or whose receiver runs elsewhere is still followed by the notice, also when it arrives a moment later. Its receiver then gets the number twice, in the letter and in the notice. That is on purpose: an order announced twice is better than one nobody saw.
- **Failure.** If the order cannot be stored before the send, the letter leaves unchanged and the order is tried once more after it, as before; the sender is told when there is none. If only the last step fails, the letter names an order that does not count yet: the receiver can still close it, the sender is told that it was not recorded, and it ends by itself after seven days.
- **Does the server wait?** No lookup is added. The order is written before the send instead of after it, by the same local write, and once more when it counts.
- **Layer and authority.** The number in the letter only informs. Who gave the order is as unproven as before, and the record says so. Nothing is closed, refused or started by it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The order is stored on the computer that sends the letter, and the one that holds the lead takes it over, as before. Only a receiver running on the same computer gets the line; for every other the notice comes as before. If the lead takes the order over between the two steps, it is confirmed there and announced as before. No record changes its form, so an older computer reads it.
- **External surfaces.** An internal letter between sessions of one agent has one more line at its end. No person gets it.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the earlier changes to orders and to letters between sessions, and the changes in work on the same files.
- **Found:** a letter became an order by its date field in an earlier change, which kept the notice that orders without a letter need. The state of an order that is stored but does not count yet exists already. Nobody else works on this part.
- **Changed:** the moment the order is stored, one line in the letter and one condition for the notice. No second way to announce an order was built.

### Constitution check

One completed run, three points, each answered here. The conclusion of this record was corrected because of it; the code stays.

- **Verify the state, not its symbol (the conclusion said that such an order arrives once):** right. It said more than the change does. It now says that an order is announced once when its letter reached the receiver, and that every other order is announced as before.
- **Judgment within floors (an order that does not count yet ends after seven days):** the rule exists already for every order that nobody confirmed and is not touched. An order gets there from a letter only when its last step fails; the sender is told in the same answer that nothing was recorded and can send the letter again, which finds the same order and makes it count.
- **Close the loop (such an order ends without anybody closing it):** the same case. Before this change a failed write left no order at all; now the receiver can still close it by the number in its letter, and its end after seven days is written into its history.

### Framework generality

Letters and orders are the same for every agent framework; the change does not look at which one runs.

## Member: A late answer is not written after the check has ended

### Three questions

1. **Harm removed, and how often:** an answer that arrives after the check of missing account addresses has ended can still be written, although the check has reported that account as not repaired. Seen on 26 December 2026 in a full test run: the test failed once and passed on its second try. Where a test is not repeated, the same case turns the whole run red.
2. **Smallest change:** one condition: before the write the program also asks whether the check is still running.
3. **Left out on purpose:** the 30-second limit, the reported reasons and the checks of which account a login belongs to stay as they are. No setting.

### What is known and what is inferred

- Known: an account whose answer comes too late stays unrepaired until the owner asks for the repair again or the agent starts the next time. That was already the rule; the change only keeps it in the last moment too.

### What changes

- `src/core/SubscriptionAccountEmailRepair.ts`: the last question before a write asks for the end of the check as well as for the wall clock.
- `tests/unit/subscription-account-email-repair.test.ts`: one new case. Its wall clock stands still, so only the end of the check can refuse the write.

### 1. Over-block

An answer in the last moment, about a thousandth of a second, is refused where it was written before. It had already been reported as not repaired.

### 2. Under-block

None known: there is one place that writes in this check, and it asks both questions.

### 3. Level-of-abstraction fit

In the check itself, which alone knows whether it has ended.

### 4. Signal vs authority compliance

No permission is touched. The write needs one more condition than before, never one less.

### 4b. Judgment-point check

None: the check has ended or it has not.

### 5. Interactions

The repair that the owner starts by hand does not use this check and is unchanged. The part that writes the address already accepts such a condition.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

What the agent reports about an account and what it has stored stay the same thing.

### Self-action
none new. The check runs once at a start, as before.

### Simplest robust route
simplestRobustRoute: Required outcome: nothing is written after the check has reported its result. Longer waiting in the test is out: it would only hide the case again. Failure prevented: a stored address that contradicts the report. Guard: the new case fails without the change on every run, not by chance.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine checks its own accounts at its own start, because the proof is the login itself, and a login lies on the disk of one machine. Nothing is sent to or read from another machine here.

### Team posture
Who may see: the account list with its addresses is read by the owner through the signed-in dashboard, as before; team members get no new view. Who may act: a repair by hand needs the PIN of the owner, as before. Nothing is shared further.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the check, the part that writes, its tests, its design document, open and landed changes to the same files
- **Found:** the design says the check settles at its deadline and later repairs need a fresh attempt; the timer and the wall clock were compared as if they were one clock
- **Differs:** a private measurement on Node 24 saw the timer end before the wall clock in 1 of 400 tries, on Node 22 in none of 400.

### Constitution check

one completed run on 26 December 2026, 20:15 Pacific time, against 113 rules: three remarks, none about the condition that this change adds. (1) Judgment Within Floors: the 30-second limit has no shown basis. The limit is older than this change and is not touched. (2) Always a Multi-Machine Entity: the reason for checking per machine was missing; it is now given below. (3) An Instar Agent Always Serves a Team: the roles were not named; they are now. Only these sentences were changed after the run.

### Second-pass review

**Reviewer:** Operations (cc85d113, a2b5a1ca and f2b22769, 26 December): CODE PASS, one condition and one case, carried to the sealing base line by line. VERDICT: PASS.
