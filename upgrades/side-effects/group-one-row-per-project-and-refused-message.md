# Side-Effects Review — Group: a project that moved is one row, and a refused app message says what is missing

**Version / slug:** `group-one-row-per-project-and-refused-message`

**Change class:** correction — corrects: observed: a paused project that is recorded as part of another one kept its own row in the list of projects, so one piece of work was shown as two; a message sent from the app into a Telegram topic was refused with one sentence for three different causes, and for two of them the sentence was wrong — surface: the list of projects on the Work page and the chat in the app and on the web page

1. **Harm, one per member:** (1) A project was paused and goes on under another one, and that is written in its record. It still stood beside the other project in the list, so one piece of work was shown as two. (2) A message from the app into a Telegram topic can fail for three reasons, and in all three the answer said that the agent had no Telegram owner. For two of them that is wrong, and it sends the person to the wrong place.
2. **Smallest change:** (1) One condition in the place that builds the list: a point to confirm keeps the row only while the project is not paused. LIVE: with the installation; no setting is needed. (2) The answer names the first thing that is really missing and one way that works to put it right. The error code stays the same, with a reason word beside it. LIVE: with the installation; no setting is needed.
3. **Left out:** (1) Every other reason that keeps a row stays: a project or an open card that waits on the person, a project that still moves while only its new home is paused, and a new home that has no row. No project, card or point is changed. (2) Nothing changes in who may pair a phone, in the confirmation, or in Face ID and PIN. Nothing is tried again by itself, and the answer does not say why a connection is missing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A paused project that goes on under another one leaves the list | group-one-row-per-project-and-refused-message.md | upgrades/side-effects/one-row-per-project-and-refused-message.eli16.md |
| A refused app message names what is missing | group-one-row-per-project-and-refused-message.md | upgrades/side-effects/one-row-per-project-and-refused-message.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the paused project a revert does. For the refused message a revert does.

## Side-effects questions

1. **Over-block:** A paused project with an old point to confirm no longer stands in the list by itself; it is named in the row of the project it is part of, and the point shows again when the project is taken up. No message is refused that was not refused before.
2. **Under-block:** A paused project keeps its row when nobody has recorded where it goes on. The answer to a refused message does not say why a connection is missing; the agent finds that when it is asked.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list is only read. The checks for the phone and its owner come first, as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the record of projects cannot be read, no rows are joined and the list says that it is incomplete, as before. If two things are missing at once, the first one is named; when that is put right, the next answer names the other.
6. **External surfaces:** One row less in the list of projects on the Work page, and the same in the answer that agents read; The refusal of a message from a paired phone: the status and the error code are unchanged, and the phone of the owner also gets a reason word and a sentence of its own.
7. **Multi-machine posture:** The machine that answers the page builds the list; nothing new is stored or sent. The answer is about the computer that was asked, and says so.
8. **Rollback cost:** revert the commit, or one member's files. The condition for a paused project stores nothing. The answer to a refused message stores nothing.

## Framework generality

The list of projects is built by the server from stored records, the same for every framework. The answer to a refused message is given before any session is asked, so it is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project list: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 58 of 60 cases of the two test files pass and exactly two fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52625152702) and the MacBook Pro on 29 December 2026: all 1831 cases of the 61 named files pass (1373 unit, 358 integration, 100 end to end), 10 more are switched off in main itself, before this change.
- The refused app message: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 15 of 19 cases of the two test files pass and exactly four fail. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026, taken over two runs: all 2342 cases of the 125 named files pass (1191 unit, 1133 integration, 18 end to end), none skipped.

## 6b. Operator-surface quality

The list of projects on the Work page: one row less for a paused project that goes on elsewhere. The chat in the app and on the web page: the sentence under a message that was not sent.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The condition for a paused project adds no loop or timer. A refused message adds no loop; nothing is tried again by itself.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The joining of two rows existed already; an old point of a resting project kept them apart. One sentence stood for three causes.

## Constitution check

Checked for each change by 29 December 2026 (one check for the paused project; one check for the refused message), every run completed; every point is answered in the member's record: One completed check for the paused project against 113 standards with two points, all answered in its record, One completed check for the refused message against 113 standards with four points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A paused project that goes on elsewhere leaves the list

- **Harm:** A project was paused and goes on under another one, and that is written in its record. It still stood beside the other project in the list, so one piece of work was shown as two. The reason was an old point of its done list that the person was to confirm one day. Seen in the live list.
- **Smallest change:** one condition in the place that builds the list. A point to confirm keeps the row only while the project is not paused.
- **Left out on purpose:** every other reason that keeps a row: a project that waits on the person, an open card that waits on the person, a project that still moves while only its new home is paused, and a new home that has no row. No project, card or point is changed.

### Summary of the change

In composeProjects, workProjectsRoutes.ts skips the joining of two rows for several reasons. One of them was a point of the done list that the person is to confirm. This reason now counts only when the row is not paused.

### Decision-point inventory

Whether a paused project keeps its own row. It follows from its state, which is stored.

### 1. Over-block

A paused project with an old point to confirm no longer stands in the list by itself. It is named in the row of the project it is part of.

### 2. Under-block

A paused project keeps its row when nobody has recorded where it goes on. Names that look alike do not count, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the place that joins the rows is the only one that decides which row stays.

### Framework generality

No framework difference. The list is built by the server from stored records.

### 4. Signal and authority

No new authority. It is a read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The state "waiting on you" is asked before and stays a reason of its own, also an open card. The number of the points to confirm is not changed. The design page of the list says that a row stays while it waits on the person; that is still so, because a paused project waits on nobody.

### 6. External surfaces

One row less in the list of projects on the Work page, and the same in the answer that agents read.

### 7. Multi-machine posture

The machine that answers the page builds the list, as before. Nothing new is stored or sent.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

One piece of work stands once in the list. To be looked at after the installation: the list of projects at 1280x728 and 390x844. The paused project stands only under the project it is part of.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. n/a. No action is started and nothing is repeated.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/e2e/work-projects-alive.test.ts. To be looked at after the installation: the list of projects at 1280x728 and 390x844. The paused project stands only under the project it is part of.

### Seen before

- **Searched:** the place that joins two projects to one row, its cases, and every use of the points a person is to confirm.
- **Found:** the rule for one row instead of two is there and right. Only this one reason did not ask whether the project is paused.
- **Used again:** the state of the row, which already takes a pause from the project itself and from its record.
- **Differs:** nothing is asked while a project is paused, so an old point to confirm is no reason to show it.
- **Honest limit:** the point itself is not shown under the other project. It comes back with the row as soon as the project is taken up again.

### Constitution check

One completed run on the record on 29 December 2026 at 13:33 Pacific, 113 standards, 2 possible points, both answered here:

- **A point to confirm can leave the list (Verify the State, Not Its Symbol):** the pause is not a guess. It is set by the project itself or stands in its record, and while it lasts nobody asks the person for anything. What truly waits today is a state of its own or an open card, and both keep the row; a case holds the card. The old point stays in the project and shows again with the row when the project is taken up. That it is not shown under the other project is named as a limit.
- **The look at two screen sizes comes after the installation (No Deferrals):** what the list shows is proven before, in the composed list and in the answer of the running server. The look needs the real record of the paused project, so it can only follow the installation. The project that owns the list makes it, and its open order ends only with that look.

### Second-pass review

**Reviewer:** Jobs and Projects, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. One condition changed. A state of waiting on the person, an open card that waits on the person, and an earlier project that still moves keep the row as before.
2. The reviewer followed the case that was seen in the live list through the new condition: the row leaves the list.
3. The version without the change and the version with it differ only in the source file.
4. The reviewer ran no tests. The test runs are listed apart.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-read.test.ts, tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** A project was paused and goes on under another one, and that is written in its record. It still stood beside the other project in the list, so one piece of work was shown as two. The reason was an old point of its done list that the person was to confirm one day. Seen in the live list.
- **Smallest change.** One condition in the place that builds the list. A point to confirm keeps the row only while the project is not paused.
- **Left out on purpose.** Every other reason that keeps a row: a project that waits on the person, an open card that waits on the person, a project that still moves while only its new home is paused, and a new home that has no row. No project, card or point is changed.
- **Over-block and under-block.** The condition can only take a row out that is paused and recorded as part of a project with a row of its own.
- **Failure.** If the record of projects cannot be read, no rows are joined and the list says that it is incomplete, as before.
- **Does the server wait?** Nobody waits. No read is added.
- **Layer and authority.** No new authority. It is a read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that answers the page builds the list, as before. Nothing new is stored or sent.
- **External surfaces.** One row less in the list of projects on the Work page, and the same in the answer that agents read.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the place that joins two projects to one row, its cases, and every use of the points a person is to confirm.
- **Found:** the rule for one row instead of two is there and right. Only this one reason did not ask whether the project is paused.
- **Used again:** the state of the row, which already takes a pause from the project itself and from its record.
- **Differs:** nothing is asked while a project is paused, so an old point to confirm is no reason to show it.
- **Honest limit:** the point itself is not shown under the other project. It comes back with the row as soon as the project is taken up again.

### Constitution check

One completed run on the record on 29 December 2026 at 13:33 Pacific, 113 standards, 2 possible points, both answered here:

- **A point to confirm can leave the list (Verify the State, Not Its Symbol):** the pause is not a guess. It is set by the project itself or stands in its record, and while it lasts nobody asks the person for anything. What truly waits today is a state of its own or an open card, and both keep the row; a case holds the card. The old point stays in the project and shows again with the row when the project is taken up. That it is not shown under the other project is named as a limit.
- **The look at two screen sizes comes after the installation (No Deferrals):** what the list shows is proven before, in the composed list and in the answer of the running server. The look needs the real record of the paused project, so it can only follow the installation. The project that owns the list makes it, and its open order ends only with that look.

### Framework generality

No framework difference. The list is built by the server from stored records.

## Member: A refused app message names what is missing

- **Harm:** A message from the app into a Telegram topic can fail for three reasons: this computer has no connection to Telegram, it cannot process incoming messages, or the agent does not know yet which Telegram account belongs to the person who runs it. In all three cases the answer said that the agent had no Telegram owner. For the first two that is wrong, and it sends the person to the wrong place.
- **Smallest change:** The answer names the first thing that is really missing and one way that works to put it right. The error code stays the same, with a reason word beside it.
- **Left out on purpose:** Nothing changes in who may pair a phone, in the confirmation, or in Face ID and PIN. Nothing is tried again by itself. The answer does not guess why a connection is missing. Why a connection is missing is still found by the agent, when it is asked.

### Summary of the change

POST /mobile/chat/:topicId tells three causes apart: telegram-unavailable, inbound-unavailable and operator-unknown. The owner on a phone without limits gets the reason and one way that works: a new conversation in the app where that is open, else the computer that runs the agent. Everybody else gets one general sentence.

### Decision-point inventory

Who may read the reason? Only a sender whom the server has already recognised as the owner, on a phone that is known and has no limits. Everybody else learns less than before: not even that the cause has to do with Telegram. Does the way it names work? A new conversation in the app does not need Telegram, and it is only named where such conversations are open. Is a known owner without a setting still recognised? Yes, the earlier rule for that is unchanged.

### 1. Over-block

None. No message is refused that was not refused before.

### 2. Under-block

The answer does not say why a connection is missing.

### 3. Level-of-abstraction fit

Simplest sound route: In the one place that gives this refusal.

### Framework generality

It holds for every agent program alike: the answer is given before any session is asked.

### 4. Signal and authority

None is added. The checks for the phone and its owner come first, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The app and the web page already show the sentence of a refusal under the message. They need no change. A program that reads the error code finds the same code.

### 6. External surfaces

The refusal of a message from a paired phone. The status and the error code are unchanged; the owner's phone also gets a reason word and a sentence of its own.

### 7. Multi-machine posture

The answer is about the computer that was asked, and says so. Another computer of the same agent may have the connection that this one lacks.

### 8. Rollback cost

Reverting brings the one old sentence back. Nothing is stored.

### Conclusion

The person reads the true cause and one way that helps. To be looked at after the installation, reading only: each of the three answers is read once on a throwaway agent, and the way it names is followed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats and nothing is started by it.

### Evidence pointers

tests/integration/mobile-native-conversations.test.ts, tests/e2e/mobile-pairing-alive.test.ts. To be looked at after the installation, reading only: each of the three answers is read once on a throwaway agent, and the way it names is followed.

### Seen before

- **Searched:** the route that takes a message from a paired phone, its other refusals, the way the app and the web page show a refusal, and their tests.
- **Reused:** the existing test for who is the owner, the existing error code, and the existing sentence shown under a message that was not sent.
- **Not reused:** the text of the old refusal, because it named one cause for all three.

### Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named four points; all are answered here.

- **Mobile-complete actions.** Where the app can open a new conversation, everything is done on the phone. Where it cannot, no way over the phone is known to this answer, and it says so honestly instead of naming one that does not work. Making the app's own conversations available everywhere is a different piece of work.
- **The person decides, the agent does the rest.** The person only asks the agent, in one sentence. Finding out why the connection is missing and repairing it is the agent's part. It is not started from inside the refusal, because a refused message must have no further effect.
- **Every warning has a path.** The owner gets one, in words that name the place in the app. There is no button, because the screens that show this sentence show plain text; they stay unchanged here. Everybody else gets no reason on purpose: what is wrong inside the agent is for its owner only.
- **No deferrals.** All three answers and the ways they name are proved before the change lands, on the real route with a signed phone. The look afterwards only confirms them on a running computer, and stands on the builder's list of looks.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the change and its tests on 29 December 2026.

**Verdict:** CODE PASS on 29 December 2026 on head 9eef9f9a7be9afc81d845edd5ace17e81a1f622d.

1. The sender must be recognised as the owner, and the phone must be known and without limits, before a reason is given. Everybody else gets the general sentence only. Checked.
2. Every earlier refusal stays as it was. Checked.
3. The reader asked for two more cases: a signed phone of somebody who does not own the agent, and a limited phone of the owner. Both are in and compare the whole answer. Checked.
4. The reader read the code and the tests, and did not run them.

Tier 1. Runtime file: src/server/mobilePairingRoutes.ts. Test file: tests/integration/mobile-native-conversations.test.ts, tests/e2e/mobile-pairing-alive.test.ts.

- **Harm removed.** A message from the app into a Telegram topic can fail for three reasons: this computer has no connection to Telegram, it cannot process incoming messages, or the agent does not know yet which Telegram account belongs to the person who runs it. In all three cases the answer said that the agent had no Telegram owner. For the first two that is wrong, and it sends the person to the wrong place.
- **Smallest change.** The answer names the first thing that is really missing and one way that works to put it right. The error code stays the same, with a reason word beside it.
- **Left out on purpose.** Nothing changes in who may pair a phone, in the confirmation, or in Face ID and PIN. Nothing is tried again by itself. The answer does not guess why a connection is missing. Why a connection is missing is still found by the agent, when it is asked.
- **Over-block and under-block.** Which sentence a refused message gets. What is refused stays exactly as it was.
- **Failure.** If two things are missing at once, the first one is named. When that is put right, the next answer names the other.
- **Does the server wait?** No. It reads what is already known at that moment.
- **Layer and authority.** None is added. The checks for the phone and its owner come first, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The answer is about the computer that was asked, and says so. Another computer of the same agent may have the connection that this one lacks.
- **External surfaces.** The refusal of a message from a paired phone. The status and the error code are unchanged; the owner's phone also gets a reason word and a sentence of its own.
- **Rollback.** Reverting brings the one old sentence back. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the route that takes a message from a paired phone, its other refusals, the way the app and the web page show a refusal, and their tests.
- **Reused:** the existing test for who is the owner, the existing error code, and the existing sentence shown under a message that was not sent.
- **Not reused:** the text of the old refusal, because it named one cause for all three.

### Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named four points; all are answered here.

- **Mobile-complete actions.** Where the app can open a new conversation, everything is done on the phone. Where it cannot, no way over the phone is known to this answer, and it says so honestly instead of naming one that does not work. Making the app's own conversations available everywhere is a different piece of work.
- **The person decides, the agent does the rest.** The person only asks the agent, in one sentence. Finding out why the connection is missing and repairing it is the agent's part. It is not started from inside the refusal, because a refused message must have no further effect.
- **Every warning has a path.** The owner gets one, in words that name the place in the app. There is no button, because the screens that show this sentence show plain text; they stay unchanged here. Everybody else gets no reason on purpose: what is wrong inside the agent is for its owner only.
- **No deferrals.** All three answers and the ways they name are proved before the change lands, on the real route with a signed phone. The look afterwards only confirms them on a running computer, and stands on the builder's list of looks.

### Framework generality

It holds for every agent program alike: the answer is given before any session is asked.
