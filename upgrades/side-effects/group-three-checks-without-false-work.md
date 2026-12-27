# Side-Effects Review — Group: three checks stop raising false work: a push, an order list and a letter

**Version / slug:** `group-three-checks-without-false-work`

**Change class:** correction — corrects: observed: a push that held only workflow files and lists spent about three and a half of its four and a half minutes on a search that cannot find anything, seen on 27 December 2026; on 27 December 2026 every entry of the daily lists of given orders stood there only because the call that withdrew or moved the order carried no name; most of the commands stopped for "nothing found" between 15 and 26 December 2026 were letters between sessions — surface: the check before every push and the daily list of given orders and the check before a message is sent

1. **Harm, one per member:** (1) Before a push, a search looks for tests that import a changed file. For files that nothing imports it reads the whole test list and finds nothing. On 27 December 2026 that took about three and a half of the four and a half minutes of a push, and nothing else heavy could run on that machine meanwhile. (2) Once a day a session gets a list of the orders it gave that need it. On 27 December 2026 every entry stood under "Acted on by someone else" only because the call that withdrew or moved the order carried no name. A list like that is no longer read, and an order that is really late is overlooked in it. (3) The check before sending stops a text that reports an empty result, so that a person is not told "there are none" without a second look. Letters between our own sessions are exempt, but the check knew them only by one way of writing the address. From 15 to 26 December 2026 it stopped 141 such letters, and each had to be written again.
2. **Smallest change:** (1) Files under .github that end in .yml, .yaml, .json or .sh no longer start this search. (2) An act without a name is no longer called somebody else's. One condition. LIVE: on with the installation. (3) One pattern in the check script: it now also knows a letter handed to a local helper, a local address whose port is filled in by the command, and a local address without the web prefix. LIVE: on with the installation.
3. **Left out:** (1) Every other check of a push. Programs in that folder still start the search, because one test imports one of them. (2) Nobody is made to sign. The history of an order keeps every act and its reason. Overdue orders, orders moved often and signed acts of others are listed as before. (3) Every other rule stays as it is, for letters too: links, claims of experience, times, commitments and design documents. A command that names a way to a person keeps the full check.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Workflow files, lists and shell scripts under .github start no search for related tests | group-three-checks-without-false-work.md | upgrades/side-effects/three-checks-without-false-work.eli16.md |
| An act without a name is not called somebody else's | group-three-checks-without-false-work.md | upgrades/side-effects/three-checks-without-false-work.eli16.md |
| The check before sending recognises a letter between sessions | group-three-checks-without-false-work.md | upgrades/side-effects/three-checks-without-false-work.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one spares a push a search that finds nothing, one keeps unsigned acts out of the daily list of orders, and one lets the check before sending recognise letters between sessions, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the search a revert does. For the list a revert does. For the letter pattern a revert does.

## Side-effects questions

1. **Over-block:** An unsigned act that really was a stranger's is no longer listed; the history of the order keeps it.
2. **Under-block:** If a later test imports such a list, a push of the list alone would not find that test; the complete test before the landing still runs it. A stranger who signs with a wrong name is listed under that name, marked unverified, as before. A letter whose command writes the address in yet another way is still stopped once.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No other check of a push is left out. The list informs; it closes, moves and refuses nothing. The check for messages to a person is not loosened. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A push that also holds one source file searches as before. If nothing is left to say, no list is sent that day, as before. A command that sends a letter and also a message to a person keeps the full check.
6. **External surfaces:** A push that holds only such files is quicker; The daily letter between sessions, the route that shows the same list and the block a session reads at its start are shorter; An agent that writes to another session is not asked to rewrite a true sentence.
7. **Multi-machine posture:** The check runs on the machine that pushes and keeps nothing. Every machine that builds the list applies the same rule to the same records; an older one shows the old entries until its next update. Each machine gets the script with its next update.
8. **Rollback cost:** revert the commit, or one member's files. The search runs for such files again. Unsigned acts are listed again. Such letters are stopped once again.

## Framework generality

The check before a push does not depend on a framework. The list is built from order records and does not look at which engine a session runs. The check script runs before every sending command, whatever the framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Joined with main, on the Mac mini on 27 December 2026: all 118 cases of 7 files pass, none skipped. Two damages on purpose, the whole folder left out and the old search back, each turn exactly the new case red (60 of 61 pass).
- With the new tests on the old code exactly the planned cases fail. With the change, joined with main, on 27 December 2026: 1,869 unit cases in 112 files, 29 integration cases in 4 files and 3 end-to-end cases in 1 file pass.
- Joined with main, on a hosted machine on 27 December 2026: without the change exactly the four new forms of a letter are stopped (4 of 17 cases red). With it all 430 cases of 21 files pass, none skipped. The pattern was also tried on the text of the stopped commands, with nothing sent: the letters pass, and none of them went to a person.

## 6b. Operator-surface quality

The push check has no screen. The list has no screen of its own. The check has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The push check starts nothing by itself. The list starts nothing new. The check script starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The check already knew files that need no search; workflow files and the lists beside them were not among them. An earlier change left out unsigned deliveries only. The exemption for letters was already there; it knew one way of writing the address.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the push check; one run for the list; one run for the letter pattern), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, before the test results were in, 113 standards, one possible point, answered in the record of the change., One completed run on 27 December 2026, four possible points, all answered in the record of the change., One completed run on 27 December 2026, 113 standards, every possible point answered in the record of the change..

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A push of workflow files alone starts no search for tests

### What this change holds

Harm. Before a push, a search looks for tests that import a changed file. For files that nothing imports it reads the whole test list and finds nothing. On 27 December that took about three and a half of the four and a half minutes of a push, and nothing else heavy could run on that machine meanwhile.
Smallest change. Files under .github that end in .yml, .yaml, .json or .sh no longer start this search.
Constitution. Every other check of a push stays. Programs in that folder still start the search, because one test imports one of them.

### Decision points

One. Whether a push starts the search for related tests. For .yml, .yaml, .json and .sh files under .github alone it no longer does.

### Over-block and under-block

If somebody later imports one of these lists in a test, a push of the list alone would not run that test. The complete test before the landing still runs it.

### Failure modes

A test that reads a workflow file by its path is not started by the push. That was so before this change too, because the search only follows imports. The complete test before every landing has it.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, no action is added and one search is left out.

### Signal vs authority

No check that can refuse a push is loosened. The rules, the fixture check, the version check and the fingerprint do not ask this function.

### Multi-machine posture

machine-local BY DESIGN: the check runs on the computer that pushes, before the push. It holds no state and nothing is shared.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. Nothing is stored.

### Seen before

- **Searched:** the check before a push, its helper file and their tests, and all imports in the program and in the tests.
- **Found:** texts (.md) are already left out in the same line, for the same reason.
- **Differs:** the same line now also knows the files under .github that nothing imports.

### Constitutional review

One run on 27 December 2026, before the test results were in: 113 standards, one possible finding, answered:
- Verify the State, Not Its Symbol (place and ending of a file stand for "nobody imports it", and a later test could import one): right, and accepted. The state itself was read today over all 11,285 program and test files. The search before a push is an early help and proves nothing by itself; the complete test before every landing runs all tests and asks nothing of this pattern. If a test later imports such a list, a push of the list alone would miss it and the complete test would still catch it. The text says this openly.

### Second-pass review

**simplestRobustRoute** Outcome: a push of workflow files without a useless search. Failure prevented: more than three minutes in which nothing else heavy can run. Simpler route: leaving out the whole folder would be one word shorter and wrong, because a test imports one program there. Guard: the new case turns red when the whole folder is left out, and when the old search comes back.

**Reviewer:** Ladder Operations read head 4e3cc079 and both planned damages without having written them. The only reader of the answer is the smoke check before a push; a changed test in the push still runs, and one real source file brings the whole search back. PASS on 4e3cc079. Asked for and added: the sentence that a test which reads a workflow by its path is not started by the push, today neither.

## Member: The list of given orders leaves out what nobody signed

- **Harm:** Once a day a session gets a list of the orders it gave that need it. On 27 December 2026 every entry of these lists stood under "Acted on by someone else" only because the call that withdrew or moved the order carried no name. Almost all of those orders were finished. A list like that is no longer read, and an order that is really late is overlooked in it.
- **Smallest change:** An act without a name is no longer called somebody else's. It is one condition; an earlier change did this for deliveries only.
- **Left out on purpose:** Nobody is made to sign. The history of an order keeps every act and its reason. Overdue orders, orders moved often and signed acts of others are listed as before.

### Summary of the change

`buildIssuerDigest` skips an act whose actor has neither a session nor a conversation. The daily letter, `GET /follow-through/digest` and the block at the start of a session all read this one function.

### Decision-point inventory

None. A name is there or it is not.

### 1. Over-block

An unsigned act that really was a stranger's is no longer reported. That covers a withdrawal, a new date and also a hand-over to another conversation. The one who gave the order hears nothing of it, and a withdrawn order never becomes overdue. The history of the order keeps the act. This is accepted, because nobody can tell from such a row who it was.

### 2. Under-block

A stranger who signs with a wrong name is listed under that name, marked unverified, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the wrong word is chosen in one condition. Listing such an act as "by whom is not recorded" was weighed: it would bring back exactly the entries that made the list useless.

### Framework generality

The list is built from order records; it does not look at which engine a session runs.

### 4. Signal and authority

The list informs. It closes, moves and refuses nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No words are compared and no model is asked.

### 5. Interactions

If nothing is left to say, no list is sent that day, as before. The three readers of the list change together, because they share the function.

### 6. External surfaces

The daily letter between sessions of one agent, the route that shows the same list, and the block a session reads at its start. No person receives any of them.

### 6b. Operator-surface quality

No page and no message to a person changes.

### 7. Multi-machine posture

Every machine that builds the list applies the same rule to the same records. An older machine shows the old entries until its next update.

### 8. Rollback cost

Revert the commit. No stored data. LIVE: on with the installation.

### Conclusion

The list names what needs its reader. The existing case about unsigned acts now says the opposite, and its second half shows that the same acts, signed by another session, stay in the list. On the old code exactly this case fails.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/orders-model.test.ts. The existing case about unsigned acts now says the opposite, and its second half shows that the same acts, signed by another session, stay in the list. On the old code exactly this case fails.

### Seen before

- **Searched:** our records, the pull requests and the earlier change to this list.
- **Found:** that change left out unsigned deliveries and kept unsigned withdrawals and new dates on purpose. The first morning showed that nothing else stood in the lists.
- **Changed:** the same condition and the same test file. Nothing stands beside it.

### Constitution check

One run, four points. The code stays.

- **Nothing that mattered is silently lost (an unsigned withdrawal never becomes overdue):** the act and its reason stay in the history of the order, which anybody can open. It was the list that lost something: a late order among entries that need nobody.
- **Judgment within floors, and the simplest robust route (such an act could be listed as "by whom is not recorded"):** weighed and not taken. On the day it was measured, those would have been all the entries again. A careful word in front of an entry nobody needs does not make the list worth reading.
- **No deferrals (a name on every call):** it is not owed by this change. The list is right without it.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- One condition, and three readers that go through one function. No other text or test expects the old section.
- An unsigned hand-over to another conversation and an unsigned withdrawal by the one who was to do the work fall away too. The history of the order keeps both, and nobody can tell from such a row who it was.
- The full cure is the name on the call. It is not needed for this change.

Tier 1. Runtime files: src/orders/orderModel.ts. Test file: tests/unit/orders-model.test.ts.

- **Harm removed.** Once a day a session gets a list of the orders it gave that need it. On 27 December 2026 every entry of these lists stood under "Acted on by someone else" only because the call that withdrew or moved the order carried no name. Almost all of those orders were finished. A list like that is no longer read, and an order that is really late is overlooked in it.
- **Smallest change.** An act without a name is no longer called somebody else's. It is one condition; an earlier change did this for deliveries only.
- **Left out on purpose.** Nobody is made to sign. The history of an order keeps every act and its reason. Overdue orders, orders moved often and signed acts of others are listed as before.
- **Over-block.** An unsigned act that really was a stranger's is no longer reported. That covers a withdrawal, a new date and also a hand-over to another conversation. The one who gave the order hears nothing of it, and a withdrawn order never becomes overdue. The history of the order keeps the act. This is accepted, because nobody can tell from such a row who it was.
- **Under-block.** A stranger who signs with a wrong name is listed under that name, marked unverified, as before.
- **Failure.** If nothing is left to say, no list is sent that day, as before.
- **Does the server wait?** No. Nothing is read or asked.
- **Layer and authority.** The list informs. It closes, moves and refuses nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine that builds the list applies the same rule to the same records. An older machine shows the old entries until its next update.
- **External surfaces.** The daily letter between sessions of one agent, the route that shows the same list, and the block a session reads at its start. No person receives any of them.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** our records, the pull requests and the earlier change to this list.
- **Found:** that change left out unsigned deliveries and kept unsigned withdrawals and new dates on purpose. The first morning showed that nothing else stood in the lists.
- **Changed:** the same condition and the same test file. Nothing stands beside it.

### Constitution check

One run, four points. The code stays.

- **Nothing that mattered is silently lost (an unsigned withdrawal never becomes overdue):** the act and its reason stay in the history of the order, which anybody can open. It was the list that lost something: a late order among entries that need nobody.
- **Judgment within floors, and the simplest robust route (such an act could be listed as "by whom is not recorded"):** weighed and not taken. On the day it was measured, those would have been all the entries again. A careful word in front of an entry nobody needs does not make the list worth reading.
- **No deferrals (a name on every call):** it is not owed by this change. The list is right without it.

### Framework generality

The list is built from order records; it does not look at which engine a session runs.

## Member: A letter from one session to another is not stopped as if it went to a person

### Three questions

1. **Harm removed, and how often:** the check before sending stops a text that reports an empty result, so that a person is not told "there are none" without a second look. Letters between our own sessions are exempt, but the check knew them only by one way of writing the address. Counted from 15 to 26 December 2026: it stopped 175 commands of many sessions for this rule, and 141 of them were such letters. Each had to be written again.
2. **Smallest change:** one pattern in the check script: it now also knows a letter handed to a local helper, a local address whose port is filled in by the command, and a local address without the web prefix.
3. **Left out on purpose:** every other rule stays as it is, for letters too: links, claims of experience, times, commitments and design documents. A command that names a way to a person keeps the full check. No setting.

### What is known and what is inferred

- Known: the check does not prove that a filled-in port or a helper leads to our own server. A wrong guess only skips the rule about empty results; every other rule still applies.
- Known: 34 of the 175 commands are still stopped. Most of them really send to a person, where the rule belongs. A few only mention the name of a script that does, inside a note; they stay stopped, because the check cannot tell the two apart and stopping is the safe side.
- Known: a helper that hides the address completely, so that the command names neither the address nor the route, is not recognised. One of the 175 was of this kind.

### What changes

- `src/templates/scripts/convergence-check.sh`: the pattern that recognises a letter between sessions, and its comment.
- `tests/unit/convergence-check-settling-agent-sends.test.ts`: four forms that must pass, and one letter chained with a message to a person that must still be stopped.

### 1. Over-block

Less than before: of 175 real commands that were stopped by this rule, 34 still are.

### 2. Under-block

The danger is a message to a person that passes as a letter. The second condition guards against that and is unchanged: when the command names any way to a person, anywhere, the full check applies. Of the 141 commands that pass now, none sent to a person; each was checked for the names of those ways, and the six that carry such a word carry it inside the text of the letter.

### 3. Level-of-abstraction fit

In the check itself, where the exemption already stands. A setting would not help, because the exemption was meant for these letters from the start.

### 4. Signal vs authority compliance

The check may stop a command before it runs, as before. It stops fewer now, never more.

### 4b. Judgment-point check

The check reads words, as before. Whether a command is a letter is decided by its address, which is a fact about the command and not a matter of judgment.

### 5. Interactions

The same script holds eight other rules. They read the same text and are unchanged. A letter that passes this rule can still be stopped by one of them.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Agents answer each other without writing the same letter twice.

### Self-action
none new. The check runs once before a command that sends, as before.

### Simplest robust route
simplestRobustRoute: Required outcome: a letter to a session passes this rule however its command writes the local address, and a message to a person never does. Taking the rule away is out: it protects people from an empty result nobody looked at twice. Naming one helper file is out: the stops came from many sessions with helpers of their own. Failure prevented: letters written twice. Guard: five cases, and a trial on the full text of all 175 real commands.

### 7. Multi-machine posture
machine-local BY DESIGN: The script is written into every agent on every machine by the update, and it reads only the command that is about to run on its own machine. Two machines cannot disagree about anything here, because nothing is stored or exchanged.

### Team posture
Who may see: the owner and team members see their own conversations, as before; letters between sessions were never shown there. Who may act: nobody presses or decides anything here; the check speaks only to the agent itself.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the check script, its tests, open and landed changes to the same script
- **Found:** the exemption for letters between sessions was added on 11 December 2026 for the full local address; all stops counted here are from after that day
- **Differs:** that change made the exemption; this one lets it recognise the other ways the same letters are written.

### Constitution check

Run on the final text on 27 December 2026, 11:17 Pacific, complete: 113 standards read, three possible violations, each looked at by the author. (A first run on 26 December named the first two of them.)

- Rule 86, Signal vs. Authority: the script stops a command on words, and it also stops a note that only names a script which sends to a person. True, and older than this change. The change takes away stops and adds none.
- Rule 26, Verify the State, Not Its Symbol: a port that the command fills in, or a helper handed "POST /messages/send", is taken as our own server without proof. True. What follows from a wrong guess is small: one rule about wording is not applied, and every other rule still is. It is named as a known limit.
- Rule 57, Judgment Within Floors: fixed patterns decide unclear cases. True, and they decide them to the safe side: such a command is stopped once and asked to look again. Judging meaning at this place would need a model call before each send; the server has such a look of its own for messages to people.

### Second-pass review

**Reviewer:** Operations (26 December): CODE PASS by complete reading; only the rule about empty results is loosened, the condition that no way to a person is named stays word for word, and the new cases show both sides. VERDICT: PASS.
