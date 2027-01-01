# Side-Effects Review — Group: a new leader skips failed versions, and a kept promise asks if all is done

**Version / slug:** `group-no-second-test-and-one-question-after-a-promise`

**Change class:** correction — corrects: observed: on 30 December 2026 the backup machine took the lead and two minutes later asked for the tests of two changes again, although both had failed a few hours before under the machine that led before.; on 29 December 2026 request cards stood open although the promise behind them was delivered, because the delivery wrote only a note, and a second call with the proof was refused. — surface: the landing program after a takeover and the answer a session gets when it reports a promise as delivered, and the request card on the Work page

1. **Harm, one per member:** (1) Each machine knows only its own test results. After a takeover the new leader sent two versions to the test again that had already failed. While such a test runs, nothing else can land. (2) When a session reported a promise as delivered, the card of the request got a note and stayed open, and nobody asked whether that was all. Proof that came later was refused. So finished requests looked unfinished, and a rest that was still owed looked the same.
2. **Smallest change:** (1) Before the new leader asks for a test it reads the list of earlier results that GitHub keeps for exactly this version. If the newest finished one is a failed test, it does not ask. LIVE: the next takeover shows it in the log. (2) The answer to a delivery names the open card and asks one question, and the proof can be added after the delivery. LIVE: the next real delivery with a card is looked at after the installation.
3. **Left out:** (1) Versions whose test was cut or broke for another reason are tested again, as before. What may land is untouched. (2) A delivery alone never closes a card. Every approval a person gives and the time within which a promise can be opened again stay.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A machine that takes the lead does not test a failed version again | group-no-second-test-and-one-question-after-a-promise.md | upgrades/side-effects/no-second-test-and-one-question-after-a-promise.eli16.md |
| A delivered promise asks whether the whole request is done | group-no-second-test-and-one-question-after-a-promise.md | upgrades/side-effects/no-second-test-and-one-question-after-a-promise.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each uses a record that already exists before it goes on, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the takeover no setting is added. For the promise no setting is added.

## Side-effects questions

1. **Over-block:** A repeat ordered by hand that has not ended when the lead moves is not asked for again. Whoever ordered it orders it once more; the log names the change. An item the card does not have is refused with that reason, as before.
2. **Under-block:** A version with more than a hundred newer notes, or a list that cannot be read, is tested again as before. A session can ignore the question. The card then stays open, and the daily look at quiet cards asks again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** What is read can only prevent a request and never allow a landing. The existing checks for proof and for a finished request decide as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The takeover of 28 December left failed versions alone too, but read only the topmost result, which its own note had covered. The daily letter about quiet cards uses the same question; approvals are checked by the same record as before.
6. **External surfaces:** The log of the landing program gets one new line; The answer of the delivery route has new fields, and no page changes.
7. **Multi-machine posture:** Only the machine that holds the lead asks, and it remembers what it has read for this lead only. The machine that holds the promise writes on the card, also when the delivery was reported on another one; an older version ignores the item.
8. **Rollback cost:** revert the commit, or one member's files. After a revert a new leader tests such a version once more. Nothing is stored. After a revert deliveries write only their note again. Proof already recorded stays valid.

## Framework generality

The test line works the same for every agent program. The question stands in the answer of the server and is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the three new cases of 172 fail. With it all cases of the 224 named files pass; six more skip on Linux and the files that need a Mac ran there. A real takeover has not been tried.
- Without the change exactly the five planned cases of 76 fail. With it all 23001 cases of the 381 named files pass, none skipped.

## 6b. Operator-surface quality

No page shows the test line differently. No page for the promise changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. One existing action, the request for a test, happens less often; nothing new repeats. The question ends with a proof for each item or with the promise opened again.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A machine that takes the lead does not test a failed version again: 2026-12-28 #5573 "A New Leader Asks For Tests By Itself"; 2026-12-27 #5433 "A red run at GitHub asks only for its own files"; 2026-12-24 #5133 "A machine takes over a lapsed lead only with a witness".
  - A delivered promise asks whether the whole request is done: 2026-12-31 #5742 "Quiet request cards ask in one letter a day, and not before the promised day"; 2026-12-25 #5244 "Only a promise that answers a message gets a card"; 2026-12-25 #5217 "A finished promise takes its never-started card with it".
- **Differs:** The new leader read only the topmost result; now it reads the list below its own note. The card took proof only together with the first delivery and lost the item on the way to another machine.

## Constitution check

Checked for each change by 31 December 2026 (one check for the takeover; one check for the promise), every run completed; every point is answered in the member's record: One completed check for the takeover with three findings, each answered in the record, One completed check for the promise with three possible points, all kept with their reasons and two texts more exact.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A machine that takes the lead does not test a failed version again

### What this change holds

Harm. On 30 December 2026 the backup machine took the lead at 07:20 and asked for two changes again at 07:22. Both had failed a few hours before. While such a test runs, nothing else can land.
Smallest change. Before the new leader asks for a test, it reads the list of earlier results that GitHub keeps for exactly this version. If the newest finished one is a failed test, it does not ask. One read per version and lead.
Left out. Results of tests that were cut or broke for another reason: such a version is tested again, as before. What may land is untouched.

### Decision points

One: whether the new leader asks for the test of a version. It is decided by the newest finished result on GitHub that our own account wrote.

### Over-block and under-block

Over-reach: a repeat ordered by hand that has not ended when the lead moves is not asked for again, because the newest finished result is still the old failure; whoever ordered it orders it once more, and the log names the change. Under-reach: a version with more than a hundred newer notes, or a list that cannot be read, is tested again as before.

### Failure modes

GitHub does not answer, or answers something unreadable: the test is asked for, as before. An error, a success, another account or another check in the list does not count as a failed test. A version that never failed can therefore not be left waiting by this.

### Self-action

None added. One existing action, the request for a test, happens less often.

### Class-Closure Declaration

`unbounded-self-action`: guard, a failed version is not asked for again after a takeover (tests/integration/green-pr-watcher-paging.test.ts).

### Signal vs authority

The result on GitHub is written by the same test service; it is read, not judged anew. It can only prevent a request, never allow a landing.

### Multi-machine posture

machine-local BY DESIGN: only the machine that holds the lead asks, and what it has read is kept in its memory for this lead only. The shared place is GitHub, which every machine can read.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** every place that asks for a test, every place that reads the results on GitHub, and the earlier changes to both.
- **Found:** the takeover of 28 December 2026 (#5573) already left failed versions alone, but it read only the topmost result, which the new leader's own note had covered by then.
- **Differs:** the list below that note is read now.

### Constitutional review

One run on 30 December 2026: three findings, each answered.
- **Accepted Intake Must Drain** (a repeat ordered by hand that is still waiting when the lead moves): true, and the paper says so under over-reach. The order lay in the queue of the machine that led before, and nothing on GitHub tells the new leader that somebody had asked. Whoever ordered it orders it once more; the log names the change. A repeat ordered from the new leader itself always runs; a case tests that.
- **Verify the State, Not Its Symbol** (a repeat succeeds, but the earlier answer stays in memory): it cannot hold a change back. What was read is used only for versions of which the leader has no result of its own. A repeat runs on the leader and leaves its own result there, and from then on that result decides. A new lead begins with an empty memory.
- **Judgment Within Floors** (a failure under more than a hundred newer notes is not found): true, and named under under-reach. The version is then tested once more, exactly as before this change. It costs one test and lets nothing through. On the morning in question the failure lay under two notes.

### Second-pass review

**simplestRobustRoute** Outcome: after a takeover only versions without a known failure are tested. Failure prevented: up to half an hour of test time for each known failure, just when a machine is missing. Simpler route: ask the test computer for its record; it fails when the test ran on the machine that is gone. Guard: the case with the covered failure.

**Reviewer:** Small Failures, who did not write this change, read it on 30 December 2026 against the program: CODE PASS on 92818460. Read: the whole change, the function that gives out the places of a round, the way a request is made, and where a failed status gets its words. A version that never failed cannot be left waiting: an unreadable list, no answer, an error, another account and another check all ask for the test as before. No harm was seen in leaving a failed version alone also after main has turned green, because the leader before would not have tested it again either. The loop ends: a round goes on only when a version read for the first time had failed, and that one leaves the list at once.

The reader named one case to know, without asking for a change: a repeat ordered by hand that has not ended when the lead moves is not asked for again. It stands under over-reach.

## Member: A delivered promise asks whether the whole request is done

- **Harm:** A person's request has a card, and the promise made for it is recorded beside it. When the session reported the promise as delivered, the card got a note and stayed open, and nobody asked whether that was all. A session that noticed and sent the proof later was told that the promise had already ended. So finished requests looked unfinished, and a rest that was still owed looked the same.
- **Smallest change:** the answer to a delivery names the open card and asks one question, and the proof can be added after the delivery.
- **Left out on purpose:** A delivery alone never closes a card. The proof is written only when the session names the item it proves. The rule for cards with several promises stays, and so do every approval that a person gives and the time within which a promise can be opened again.

### Summary of the change

WorkBoardRequestGate.ts takes proof after a delivery and asks the question. CommitmentMutation.ts does the same for a delivery that comes from another machine. routes.ts lets the second call through and explains one refusal. The server start passes the board to that part.

### Decision-point inventory

Is the whole request done? The session that did the work decides, never the code. The code only sees whether a card is still open, whether another promise on it is open, and whether this proof is already there.

### 1. Over-block

An item the card does not have is refused with that reason, as before. Another card cannot be named at all, because the card always comes from the promise itself.

### 2. Under-block

A session can ignore the question. The card then stays open, and the daily look at quiet cards asks again.

### 3. Level-of-abstraction fit

Simplest sound route: The moment of the delivery is the one time when the session that knows the answer is present. So the question stands in the answer to that call.

### Framework generality

The answer comes from the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. The existing checks for proof and for a finished request decide as before, also on approvals of a person. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The daily letter about quiet cards uses the same question. A card with a finish that is recorded already is left as it is. Approvals are checked by the same record as before, and a refusal is passed on in the answer.

### 6. External surfaces

The answer of the delivery route has new fields, and the route that opens a promise again explains one refusal. On the Work page a finished request closes sooner. No page changes.

### 7. Multi-machine posture

The machine that holds the promise writes on the card, also when the delivery was reported on another one. The item now travels with it, and the answer comes back the same way. A machine with an older version ignores the item, as today: the promise still keeps the text of the proof, the answer has no card in it, and the item can be sent once more.

### 8. Rollback cost

Revert the commit. Deliveries write their note as before. Proof that was already recorded stays valid.

### Conclusion

The one who knows is asked at the right moment, and the answer can be given in one call. The listed cases show this before the merge. In addition, the session that ordered it looks after the installation at the next real delivery with a card: what its answer asked and what became of the card, and whether a card older than a day is still open although all its promises are delivered.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question ends with a proof for each item or with the promise opened again for the rest.

### Evidence pointers

tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/integration/promise-review-routes.test.ts and tests/e2e/agent-work-cards-alive.test.ts. The listed cases show this before the merge. In addition, the session that ordered it looks after the installation at the next real delivery with a card: what its answer asked and what became of the card, and whether a card older than a day is still open although all its promises are delivered.

### Seen before

- **Searched:** the route that takes a delivery, the way a delivery travels to the machine that holds the promise, the note on the card, and the route that opens a promise again.
- **Found:** the card already took proof with the first delivery when the item was named and a text was given. A message number alone was not enough, a later call was refused, and on the way to another machine the item was lost.
- **Used again:** the existing records for proof and for a finished request with all their checks, and the link that puts a new promise for the same message on the same card.

### Constitution check

One completed run on 30 December 2026 at 20:55 Pacific, 113 standards, 3 possible points. All three are kept, two texts are more exact:

- **The fixed time within which a promise can be opened again (Judgment Within Floors):** kept, it is the rule of today and not part of the change. The rest of a request is not lost after it: a new promise for the same message comes onto the same card, and the answer now says so.
- **A machine with an older version ignores the item:** kept, as today, until that machine is updated. The promise keeps the text of the proof, the answer names no card, and the item can be sent once more. The paper says this now.
- **A look after the installation (No Deferrals):** the work is complete and its cases run before the merge. The look at the next real delivery comes in addition, and the text says so now.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, a session that did not write the code, on 30 December 2026. It wrote the order for this change and these papers.

**Verdict:** PASS on the code and its meaning, on the second version

1. The reviewer read the whole difference and the parts around it: the records for proof and for a finished request, the link of a repeated promise to its card, and the route that opens a promise again.
2. While another promise on the card is open, or cannot be read, nothing is finished and nothing is asked.
3. A request that needs a person's approval meets the same check as before, and the refusal stands in the answer.
4. A second call writes no second note, no second proof and no second finish. When the first one stopped halfway, the second completes it.
5. The card always comes from the promise. An item of another card cannot be named.
6. First version: a promise too old to be opened again answered with a bare code, although the new question sends sessions there. Changed: the answer now says what to do.
7. On 31 December 2026 the change was carried to release 1.3.3085. The reviewer compared the added and removed lines with the version read before: they are identical.
8. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/core/WorkBoardRequestGate.ts, src/core/CommitmentMutation.ts, src/server/routes.ts and src/commands/server.ts. Test file: tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/integration/promise-review-routes.test.ts and tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** A person's request has a card, and the promise made for it is recorded beside it. When the session reported the promise as delivered, the card got a note and stayed open, and nobody asked whether that was all. A session that noticed and sent the proof later was told that the promise had already ended. So finished requests looked unfinished, and a rest that was still owed looked the same.
- **Smallest change.** The answer to a delivery names the open card and asks one question, and the proof can be added after the delivery.
- **Left out on purpose.** A delivery alone never closes a card. The proof is written only when the session names the item it proves. The rule for cards with several promises stays, and so do every approval that a person gives and the time within which a promise can be opened again.
- **Over-block and under-block.** The question can come for a request that is really finished. It costs the session one more call.
- **Failure.** A promise on the card that cannot be read counts as open: no question, nothing closed. If the first call stopped between the proof and the finish, the next one completes it. If the card cannot be written, the delivery itself still counts and the answer says what went wrong.
- **Does the server wait?** Nothing waits. The card is written in the same call as before.
- **Layer and authority.** No new authority. The existing checks for proof and for a finished request decide as before, also on approvals of a person. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the promise writes on the card, also when the delivery was reported on another one. The item now travels with it, and the answer comes back the same way. A machine with an older version ignores the item, as today: the promise still keeps the text of the proof, the answer has no card in it, and the item can be sent once more.
- **External surfaces.** The answer of the delivery route has new fields, and the route that opens a promise again explains one refusal. On the Work page a finished request closes sooner. No page changes.
- **Rollback.** Revert the commit. Deliveries write their note as before. Proof that was already recorded stays valid.
- LIVE: on with the installation, where request cards are switched on

### Seen before

- **Searched:** the route that takes a delivery, the way a delivery travels to the machine that holds the promise, the note on the card, and the route that opens a promise again.
- **Found:** the card already took proof with the first delivery when the item was named and a text was given. A message number alone was not enough, a later call was refused, and on the way to another machine the item was lost.
- **Used again:** the existing records for proof and for a finished request with all their checks, and the link that puts a new promise for the same message on the same card.

### Constitution check

One completed run on 30 December 2026 at 20:55 Pacific, 113 standards, 3 possible points. All three are kept, two texts are more exact:

- **The fixed time within which a promise can be opened again (Judgment Within Floors):** kept, it is the rule of today and not part of the change. The rest of a request is not lost after it: a new promise for the same message comes onto the same card, and the answer now says so.
- **A machine with an older version ignores the item:** kept, as today, until that machine is updated. The promise keeps the text of the proof, the answer names no card, and the item can be sent once more. The paper says this now.
- **A look after the installation (No Deferrals):** the work is complete and its cases run before the merge. The look at the next real delivery comes in addition, and the text says so now.

### Framework generality

The answer comes from the server and is the same for every program a session runs in.
