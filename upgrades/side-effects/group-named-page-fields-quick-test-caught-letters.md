# Side-Effects Review — Group: page answers name their fields, a test stops waiting, and letters caught by a restart go out

**Version / slug:** `group-named-page-fields-quick-test-caught-letters`

**Change class:** correction — corrects: observed: a change to the page record could change the answer that an application receives, and on 27 December 2026 a letter between sessions that a restart had caught waited until every stored letter had been read once — surface: the answers about pages, and the handing over of letters after a start of the server

1. **Harm, one per member:** (1) A change to the page record could change the answer that an application receives. (2) Since a landing on 28 December 2026 one test case really waits 35 seconds in every full test run. (3) Sessions of an agent write letters to each other. After a restart the server opened every stored letter, one after the other, before it handed over the ones the restart had caught.
2. **Smallest change:** (1) The answers of the publishing routes name their fields, and a new field stays inside until it is named. LIVE: on with the installation. (2) The case records both pauses, checks that they are exactly 5 and 30 seconds, and does not wait them out. LIVE: only a test changes. (3) The start reads the short list that the store already keeps, opens only the letters whose life has not run out and hands over the unfinished ones, the oldest first. The full look goes on in the background, as before. LIVE: on with the installation.
3. **Left out:** (1) Stays as it is: the stored pages and the way the agent edits them. (2) Stays as it is: the program, which gets no switch for tests. (3) Stays as it is: what counts as unfinished, how long a letter lives, how it is handed over and how often it is tried. No letter is removed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answers of the publishing routes name their fields, and a new field stays inside until it is named | group-named-page-fields-quick-test-caught-letters.md | upgrades/side-effects/named-page-fields-quick-test-caught-letters.eli16.md |
| One test checks the two pauses of the invitation button without waiting them out | group-named-page-fields-quick-test-caught-letters.md | upgrades/side-effects/named-page-fields-quick-test-caught-letters.eli16.md |
| After a start the server hands over letters that the restart caught at once | group-named-page-fields-quick-test-caught-letters.md | upgrades/side-effects/named-page-fields-quick-test-caught-letters.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one names the fields of the answers about pages, one lets a test check two pauses without waiting, and one hands over letters that a restart caught at once, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the fields a revert does. For the test a revert does. For the letters a revert does.

## Side-effects questions

1. **Over-block:** A future addition to an answer needs an explicit change to the list of fields. None. A pause with another length now turns the test red. None. A letter the list leaves out is found by the full look.
2. **Under-block:** The checks use invented pages to compare the returned fields with the named ones and to edit a page after a reload. The case does not wait the pauses out; it checks the lengths the program asks for. A letter that lives longer than the list reaches is found only by the full look, as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The same permissions apply to every request. No decision is touched. The list only says where to look first; the letter itself still says whether it is open. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Stored pages and the way the agent edits them stay the same. The other cases of the same file are not touched. Three callers at the same moment share one look. Letters written after the start are left to their own sending, so that none goes twice.
6. **External surfaces:** Applications receive the named page fields when they list, publish or edit a page; Nothing outside the tests; One more line in the log of the server.
7. **Multi-machine posture:** Each computer uses the named fields after its own update; stored records need no change. Nothing runs on a computer of an owner. Each machine reads its own list; who may see or send a letter is not touched.
8. **Rollback cost:** revert the commit, or one member's files. The answers carry the whole record again; nothing stored changes. The test waits 35 seconds again. The full read comes back before anything is handed over; no stored thing changes its form.

## Framework generality

The server chooses the fields, whatever engine runs a session. Only a test changes. Letters are handled by the server, not by the session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The fields of the publishing answers, on 28 December 2026: exactly the five planned cases fail without the change, and all pass with it.
- The pauses of the invitation button, on 28 December 2026: the case passes, and it fails when a pause is taken out or has another length.
- The letters caught by a restart, on 28 December 2026: exactly the four planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

The pages look the same. No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats. Nothing repeats. The full look runs once after a start, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The answers carried whatever the record held. The test waited the pauses out. The start read every stored letter first.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the fields of the publishing answers; one run for the quicker test; one run for the letters caught by a restart), every run completed; every point is answered in the member's record: One completed run for the fields of the publishing answers, 113 standards, no concerns, One completed run for the quicker test on 28 December 2026, 113 standards, no findings, One completed run for the letters caught by a restart on 27 December 2026, 113 standards and three points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The answers about pages name their fields

- **Harm:** A change to the page record could change the answer that an application receives.
- **Smallest change:** The answers of the publishing routes name their fields, and a new field stays inside until it is named.
- **Left out on purpose:** Stored pages and the way the agent edits them stay the same.

### Summary of the change

The answers of the publishing routes name their fields, and a new field stays inside until it is named.

### Decision-point inventory

- The answers of the publishing routes name their fields, and a new field stays inside until it is named.
- Stored pages and the way the agent edits them stay the same.

### 1. Over-block

A future addition to an answer needs an explicit change to the list of fields.

### 2. Under-block

The checks use invented pages to compare the returned fields with the named fields and to exercise editing after a reload.

### 3. Level-of-abstraction fit

Simplest sound route: The answers of the publishing routes name their fields, and a new field stays inside until it is named.

### Framework generality

The server chooses the fields independently of the session engine.

### 4. Signal and authority

The same caller permissions apply to every operation. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Stored pages and the way the agent edits them stay the same.

### 6. External surfaces

Applications receive the named page fields when they list, publish or edit a page.

### 7. Multi-machine posture

Each computer uses the named fields after its update. Stored records need no migration.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The answers of the publishing routes name their fields, and a new field stays inside until it is named. The checks use invented pages to compare the returned fields with the named fields and to exercise editing after a reload.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Stored pages and the way the agent edits them stay the same.

### Evidence pointers

tests/e2e/publishing-response-fields.test.ts, tests/integration/publishing-routes.test.ts, tests/unit/TelegraphService.test.ts. The checks use invented pages to compare the returned fields with the named fields and to exercise editing after a reload.

### Seen before

A change to the page record could change the answer that an application receives.

### Constitution check

The review checked 113 standards and raised no concerns.

### Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** PASS on the code

Codex Builder One wrote the change. The reviewer checked the named fields for listing, publishing and editing pages. The internal record still supports editing after a reload. The public answers use the named fields even when the underlying record grows.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/e2e/publishing-response-fields.test.ts, tests/integration/publishing-routes.test.ts, tests/unit/TelegraphService.test.ts.

- **Harm removed.** A change to the page record could change the answer that an application receives.
- **Smallest change.** The answers of the publishing routes name their fields, and a new field stays inside until it is named.
- **Left out on purpose.** Stored pages and the way the agent edits them stay the same.
- **Over-block and under-block.** A future addition to an answer needs an explicit change to the list of fields.
- **Failure.** A failed request returns a fixed explanation.
- **Does the server wait?** The server selects fields as it prepares the answer. There is no background step.
- **Layer and authority.** The same caller permissions apply to every operation. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer uses the named fields after its update. Stored records need no migration.
- **External surfaces.** Applications receive the named page fields when they list, publish or edit a page.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

A change to the page record could change the answer that an application receives.

### Constitution check

The review checked 113 standards and raised no concerns.

### Framework generality

The server chooses the fields independently of the session engine.

## Member: A test of the invitation button no longer waits 35 seconds

### What this change holds

Harm. Since a landing on 28 December 2026 one test case really waits 35 seconds in every full test run. Its file took 13.7 to 15.0 seconds in the runs before and 48.5 to 51.7 since.
Smallest change. The case records both pauses, checks that they are exactly 5 and 30 seconds, and does not wait them out.
Left out. The program is not touched and gets no switch for tests.

### Decision points

None. No program code changes.

### Over-block and under-block

Under-reach: the case no longer shows that a real clock ends the pause; the default clock of the class is one line and every other delay of this file still uses it. Over-reach: a pause between 5 and 30 seconds that has nothing to do with the button would be cut short as well; the check of the exact list would show it.

### Failure modes

The helper method in the program gets another name: the case fails at its start and says so.

### Self-action

None added.

### Class-Closure Declaration

`unbounded-self-action`: guard, the case checks the exact pauses (tests/e2e/threadline/pairing-handshake-production-path.test.ts).

### Signal vs authority

No judgement: a fixed list of two numbers.

### Multi-machine posture

machine-local BY DESIGN: a test file.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back; nothing else depends on it.

### Seen before

- **Searched:** the places that use the two pauses, and the unit cases of the same class, which already hand in a clock of their own.
- **Found:** the server builds the class itself, so this case cannot hand one in.
- **Differs:** the case watches the one method through which every pause of the class goes, for this case only.

### Constitutional review

One run of the conformance check on 28 December 2026 against all 113 standards: no finding.

### Second-pass review

**simplestRobustRoute** Outcome: the case keeps its checks without 35 seconds of waiting. Failure prevented: that time in every full run. Simpler route: shorter pauses in the program; it fails because the product would then ask again too soon. Guard: the case compares both lengths exactly.

**Reviewer:** Small Failures, who found the wait and did not write this change, read it on 28 December 2026 against the program: CODE PASS on bb0dc01f. The watched method is the only way to a timer in that class. Only pauses of 5 to 30 seconds are cut short; its two other callers, 0 and 60 seconds, run as they are. The watch is set before the server is built and put back at the end. If somebody renames the method, the case fails at once with its name and does not quietly wait again.

## Member: Letters a restart caught go out at once

- **Harm:** Sessions of an agent write letters to each other. A restart of the server can catch a letter on its way. After the start the server looked for such letters by opening every stored letter, one after the other. In a store that has grown for months this takes many seconds, and only then the caught letters were handed over, while new ones waited too.
- **Smallest change:** The store already keeps a short list with one line for each letter. The start now reads that list, picks the letters whose life has not run out, opens only those and hands over the unfinished ones, the oldest first. Afterwards the full look goes on in the background, as before, and finds what the list does not reach.
- **Left out on purpose:** What counts as unfinished, how long a letter lives, how it is handed over and how often it is tried stay as they are. The list itself is not changed, and no letter is removed.

### Summary of the change

Caught letters that the list names are handed over first after a start; the few it no longer reaches follow with the full look, as today. A letter that was read and moved into a subfolder, or is gone, is skipped.

### Decision-point inventory

Which letters are opened first? Those the list names and whose life has not run out. In which order? The oldest first within each look; a letter that only the full look finds comes after those of the first look. Is the first look enough? No, the full look always follows.

### 1. Over-block

None. A letter the list leaves out is found by the full look.

### 2. Under-block

The list keeps a largest size and lets its older half go. A letter that lives longer than the list reaches is found only by the full look, as today.

### 3. Level-of-abstraction fit

Simplest sound route: The question is asked in the store, which owns the list, and used in the router, which hands the letters over.

### Framework generality

The same for every framework: letters are handled by the server, not by the session.

### 4. Signal and authority

No decision about a letter is new. The list only says where to look first; the letter itself still says whether it is open. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Three callers at the same moment share one look. Letters written after the start are left to their own sending, so that none goes twice. Stands on the changes that keep a start from waiting for the store and that mark a letter as sent.

### 6. External surfaces

No page and no message to a person is changed.

### 7. Multi-machine posture

Each machine reads its own list. Who may see or send a letter is not touched. The relay to other machines uses the same look and sends what it has always sent.

### 8. Rollback cost

Reverting brings the full read back before anything is handed over. No stored thing changes its form.

### Conclusion

The start asks the list first and the shelves afterwards. To be looked at after the installation: the time from the start of the server to the last caught letter handed over, as the new line in the log says it, and the number of letters opened by then; reading only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored. What the first look read is given back when the start is over.

### Evidence pointers

tests/unit/message-store-start-pass.test.ts, tests/unit/messages-cross-machine-relay.test.ts, tests/integration/message-starts-closed-conversation.test.ts. To be looked at after the installation: the time from the start of the server to the last caught letter handed over, as the new line in the log says it, and the number of letters opened by then; reading only.

### Seen before

- **Searched:** every place that looks for unfinished letters after a start: the handing over of caught letters, the relay to other machines and the held reports.
- **Who calls it:** the start of the server, once each.
- **Reused:** the list the store writes with every letter, the reader that opens a letter, and the small steps in which the full look already gives way to other work.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **The state, not its symbol.** Right, and the sentence is corrected. The summary promised every caught letter within a second. True is: every one that the list names. A letter older than the list reaches follows with the full look, as today, and the record says so.
- **No deferrals.** Kept. The time and the number of opened letters are measured before the landing, on an invented store of 50,000 letters. The look after the installation repeats it on a running server, reading only; it has an owner and a day outside this record.
- **A team.** Kept. These are letters between the sessions of one agent. Who may see, send or answer a letter is decided where it always was; this change only finds unfinished ones sooner. No person's message is involved, and members of a team notice nothing.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 27 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 39cb5c40727245d78d24530980a2f435dbd72f33, carried to ebb5d402f3cb2f9f6f9b4faecb43ffbcf68a12ba with one more condition, which was read and passed on the same day, also joined with the main of that day; an earlier head was read whole, and this one differs from it only by one removed line of tidying up in a test; the repair was first read on 27 December on c60cf927 and holds the same lines.

1. When the list cannot be read, the log says so and the full look does everything, as today. Accepted.
2. The oldest letter goes first within each look, not across both. Accepted.
3. The full look opens a letter again only when it has changed, and a letter that the first look named is left out of the second. Checked.
4. A letter written after the start stays with its own sending, so that none goes twice. Checked.
5. How long does reading the list hold the server? About 10 to 40 thousandths of a second at the largest size the list can have; callers at the same moment share one look. Written into the record.
6. A letter that was read and moved into a subfolder, or is gone, is still named by the list. The first look skips it. Checked on the main of 28 December 2026, where read letters move.

Tier 1. Runtime file: src/messaging/MessageStore.ts, src/messaging/MessageRouter.ts, src/messaging/types.ts. Test file: tests/unit/message-store-start-pass.test.ts, tests/unit/messages-cross-machine-relay.test.ts, tests/integration/message-starts-closed-conversation.test.ts.

- **Harm removed.** Sessions of an agent write letters to each other. A restart of the server can catch a letter on its way. After the start the server looked for such letters by opening every stored letter, one after the other. In a store that has grown for months this takes many seconds, and only then the caught letters were handed over, while new ones waited too.
- **Smallest change.** The store already keeps a short list with one line for each letter. The start now reads that list, picks the letters whose life has not run out, opens only those and hands over the unfinished ones, the oldest first. Afterwards the full look goes on in the background, as before, and finds what the list does not reach.
- **Left out on purpose.** What counts as unfinished, how long a letter lives, how it is handed over and how often it is tried stay as they are. The list itself is not changed, and no letter is removed.
- **Over-block and under-block.** Letters inside their lifetime that were delivered long ago are opened once more, because the list does not say whether a letter is done. These are few beside the whole store.
- **Failure.** If the list cannot be read, a line in the log says so and the full look does everything, as today. A line of the list that is broken is passed over; the full look finds its letter.
- **Does the server wait?** Less than before. Reading and splitting the list holds the server for about 10 to 40 thousandths of a second once; the list has a fixed largest size. Opening the letters goes in small steps with pauses.
- **Layer and authority.** No decision about a letter is new. The list only says where to look first; the letter itself still says whether it is open. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own list. Who may see or send a letter is not touched. The relay to other machines uses the same look and sends what it has always sent.
- **External surfaces.** No page and no message to a person is changed.
- **Rollback.** Reverting brings the full read back before anything is handed over. No stored thing changes its form.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that looks for unfinished letters after a start: the handing over of caught letters, the relay to other machines and the held reports.
- **Who calls it:** the start of the server, once each.
- **Reused:** the list the store writes with every letter, the reader that opens a letter, and the small steps in which the full look already gives way to other work.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **The state, not its symbol.** Right, and the sentence is corrected. The summary promised every caught letter within a second. True is: every one that the list names. A letter older than the list reaches follows with the full look, as today, and the record says so.
- **No deferrals.** Kept. The time and the number of opened letters are measured before the landing, on an invented store of 50,000 letters. The look after the installation repeats it on a running server, reading only; it has an owner and a day outside this record.
- **A team.** Kept. These are letters between the sessions of one agent. Who may see, send or answer a letter is decided where it always was; this change only finds unfinished ones sooner. No person's message is involved, and members of a team notice nothing.

### Framework generality

The same for every framework: letters are handled by the server, not by the session.
