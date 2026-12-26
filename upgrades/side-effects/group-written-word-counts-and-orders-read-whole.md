# Side-Effects Review — Group: a clear written word decides a project, a list of orders is read to its end, and a message check can be repeated

**Version / slug:** `group-written-word-counts-and-orders-read-whole`

**Change class:** capability — ladder: entry: toneGate.replayInput

1. **Harm, one per member:** (1) The computers of one agent ask each other for their orders, so that late ones are found also after another computer has taken the lead. The asking side took the first 2,000 of a list and left out the rest without a word. On 25 December 2026 a real list was longer than that. (2) An owner is asked again about projects they have already decided in writing. It was seen more than once by 25 December 2026: only a tap on a button counted, and a comment on a document counted for nothing. (3) When an outgoing message is held or let through wrongly, nobody can check why. On 25 December 2026 a message without a needed link was let through, and only its fingerprint was left.
2. **Smallest change:** (1) The list is asked for in pages of 2,000, sorted by the number of the order, until the last page. A computer whose list was not read to its end is named as not fully read. (2) The present route first asks whether the words of the owner are clear and still their last. If so, it writes the decision and sends one line. If not, it sends the button as before. (3) The parts of the question stay in the log that exists already, on the same computer only, with credentials taken out first, at most 40,000 bytes for each check, and only on development agents.
3. **Left out:** (1) What an order is, how long closed ones are kept, the search for one reference, and the signed form of this question, which comes in a change of its own. (2) The checks of who wrote a message, the button and its tap, the phone and the dashboard, what a pause stops, how a project is confirmed as finished, and a linked initiative, which keeps its state. (3) The question, the model, its answer and the time it takes. Nothing is asked again, nothing is sent, and earlier decisions cannot be rebuilt.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The list is asked for in pages until the last one, and a list not read to its end is named | group-written-word-counts-and-orders-read-whole.md | upgrades/side-effects/written-word-counts-and-orders-read-whole.eli16.md |
| A clear message or comment pauses, resumes, closes or reopens at once, and everything else still gets the button | group-written-word-counts-and-orders-read-whole.md | upgrades/side-effects/written-word-counts-and-orders-read-whole.eli16.md |
| On development agents the existing local log keeps what the check saw, without credentials, for about 14 days | group-written-word-counts-and-orders-read-whole.md | upgrades/side-effects/written-word-counts-and-orders-read-whole.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on a running agent, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed for the list of orders; a revert does. The present switch for pause questions of the chief of staff stops pausing and closing by word and by button, while resuming and reopening still work. toneGate.replayInput.enabled set to false stops the keeping of questions.

## Side-effects questions

1. **Over-block:** More than 20,000 orders of one computer are not taken; it is then named as not fully read. A clear order with a word the program does not know gets the button, and so does one after which the owner wrote anything about pausing, stopping, going on or taking it back. A Git backup is refused in one more case: when a decision log is, or ever was, part of what would be sent. Nothing is deleted or rewritten, and the message names the file.
2. **Under-block:** The question still carries the access key of the asking computer, so one with a key of its own refuses it and is named as not read. If the session of the agent misreads a clear word that was meant for something else, it counts for the project. The line to the owner shows it at once, and one word undoes it. Credentials in a form the existing search does not know can stay in the local copy, as they already can in the conversation log on the same computer.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The own clear word of the owner counts where only a tap did, and every doubt goes to the tap. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If a later page fails, the computer is named and what was read before stays in the list. An order added between two pages is not counted twice. An open button for the project is removed when the word decides. A newer decision by tap or phone wins. The switch for pause questions also stops pausing and closing by word. The sister check for ending a turn keeps its question in the same way and is unchanged.
6. **External surfaces:** The route for the orders of one computer takes a starting number and then says whether more follow; without it the answer is as before; The route that asks for a pause takes four acts instead of two and a comment as a source, and its answer says what was decided; four new record names, which an older version keeps and ignores; The local decision log on development agents, its switch toneGate.replayInput, and one more file name in the refusal of a Git backup.
7. **Multi-machine posture:** both sides of the order question may have different versions: an older one that is asked sends its whole list at once, and an older one that asks gets the answer it knows. The decision about a project is a record that goes to every computer; an older version keeps the new record names, ignores them and shows the project as before until its update. The kept question of a message check stays on its computer; views over several computers and the exchange between them leave it out.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Decisions recorded by a written word stay recorded; an older version ignores them. A kept question goes with the log after about 14 days.

## Framework generality

Orders are read between servers, and the written word is checked in the server behind one route that every session calls. The kept question belongs to the check of outgoing messages, which serves every session; there is no difference between claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list of orders: joined with main all 332 cases pass (320 unit, 9 integration, 3 end to end), none skipped; without the change exactly the seven planned cases fail. After that run only a comment and the length of a made-up list were changed; the joined run of the group covers both.
- The written word: joined with main all 1,779 cases of 77 files pass (1,622 unit, 127 integration, 30 end to end), and six more are switched off on main itself; without the change exactly the fourteen planned ones of 99 cases fail.
- The kept question: joined with main all 2,969 cases of 160 files pass (2,704 unit, 69 integration, 196 end to end), none skipped; without the change exactly the nine planned ones of 30 cases fail.

## 6b. Operator-surface quality

No new button and no new page.

## 6c. Delight the user

An owner who has written what should happen to a project is not asked again, and a late order is found also behind the first pages of a list, and on development agents a wrong decision about a message can be looked at again.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, for the pages of a list of orders. No new timer or retry. The list of another computer is asked for page by page only while each page brings a higher number, and ends at 20,000 orders at the latest, held by cases in tests/unit/orders-wiring.test.ts. A repeated call with the same written word finds the record and changes nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, all six runs completed; every point is answered in the member's record: one run for the list of orders, four points, answered in the record, four runs for the written word, six points, answered in the record, one run for the kept question, four points, one corrected and three answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A computer reads the orders of another one to the end

- **Harm removed.** When several machines work together, each asks the others for their orders, so that late ones are found also after another machine has taken the lead. The asking side took the first 2,000 orders of a list and left out the rest without a word. Read on our leading machine on 25 December 2026: more than 2,000 orders, so the rest was left out, and the list grows every day. The lists built from it say that everything was read.
- **Smallest change.** The list is asked for in pages of 2,000 until the last one, sorted by the number of the order. If a list is not read to its end, the machine is named as not fully read, as other unreadable machines are.
- **Left out on purpose.** What an order is, how long closed ones are kept, the search for one reference, and the signed form of this question, which comes in a change of its own.

### Over-block and under-block

none known. More than 20,000 orders from one machine are not taken; the machine is then named as not fully read. The longest real list stays far below 20,000. The lists still travel with the access key of the asking machine. A machine with a key of its own refuses that, and it is named as not read. The signed form follows in a change of its own.

### Failure modes

If a page fails, the machine is named as not fully read; what was read before stays in the list. A page that leads nowhere ends the reading instead of asking for ever.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. The reading goes on only while each page brings a higher number, and ends at 20,000 orders at the latest; it runs once a minute at most, as before.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several machines. The two sides need not be updated together: an older machine that is asked sends its whole list at once, an older one that asks gets the whole list as before and still takes 2,000 of it until it is updated.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the change that brought orders in, the ones that made reads between machines signed, and open changes that touch the reading of orders.
- **Found:** the change that brought orders in, with the limit of 2,000. It was written when the list was short.
- **Differs:** none of them touches the limit, and none names a list that was cut.

### Constitutional review

One run on this record on 25 December 2026, completed, four possible findings.

- **Judgment Within Floors (20,000 orders).** The number is not a guess about how long a list may be. It only ends the reading of a machine that never stops sending. A list holds 30 days, and the longest real one stays far below 20,000. If the end is reached, the machine is named as not fully read, so nothing is lost without a word.
- **Judgment Within Floors (once a minute).** Unchanged. After a change of the leading machine the first reading comes at once, because nothing is kept yet; the minute only holds back repeats.
- **No Deferrals.** Right: the signed form has its place in an open action, with an owner and a date. It needs this change first, because the whole list would soon be too large for one signed answer.
- **An Instar Agent Always Serves a Team.** Only machines of the same agent ask each other here. Who sees an order, and who may act on it, is decided at the conversation it belongs to, as before; no person gains a view.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (notes 5f46a1c8 and 5d36f975)

Read at a5933e22 and again at 7c372021 on 25 December 2026: pass, by reading. The second head differs from the first only in one end-to-end case, which asks the running server for its first page and for what follows the last order.

1. The reading cannot go on without end: the last number grows with every page or the reading stops, and 20,000 orders bound a machine that never stops sending.
2. One gap was found on the first version and closed: if a later page was refused, the first page was kept and the machine was not named. Now "holds none" counts only for the first page, and a case covers it.
3. A machine of the older version is read whole in one answer; an older asking machine gets the old answer.
4. An order added between two pages is not counted twice, and a malformed row at the end of a page is asked for again and named.

### Framework generality

The change is framework-agnostic: it is about messages between computers and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The clear written word of the owner decides a project

- **Harm:** the owner is asked again about projects they have already decided in writing. It was seen more than once by 25 December 2026. Only a tap on a Telegram button counted, and a comment on a document counted for nothing.
- **Smallest change:** the existing route first asks whether the owner's words are clear and still their last. If so, it writes the decision and sends one line. If not, it sends the button as before. One function, two sources: a message in the project's own conversation, or a comment on a document line.
- **Left out on purpose:** the checks of who wrote a message, the button and its tap, the phone and the dashboard, what a pause stops, how a project is confirmed as finished, and a linked initiative, which keeps its state.

### Summary of the change

cosOwnerWord.ts decides whether the button may be skipped. requestOwnerPause uses it after the unchanged source checks, reads the owner's later messages, and writes the record once. ownerDecisionView lets every reader see the record as the same act by the owner, so the rules for a pause or a close exist once. Tier 2, the middle review level: a design rule changes.

### Decision-point inventory

One, a closed list: every word must be known, the place must be right, nothing later may change it, and it must be the newest decision. The session of the agent reads the message in its context and judges what it means; the server never listens by itself. The list only guards that call: it can start nothing, and every doubt goes to the button. The rule against keyword lists that decide what a person means (keyword-intent-decision-ratchet) stopped the file, and it now stands among the guards which that rule lists, for this reason; the number of allowed offenders stays one.

### 1. Over-block

A clear order with a word the program does not know gets the button. So does a clear order whose very next message is not a yes or thanks, or after which the owner wrote anything about pausing, stopping, going on or taking it back. That is the button they always got.

### 2. Under-block

If the session of the agent misreads a clear word that was meant for something else, for example a lone “pause”, it counts for the project. The line to the owner shows it at once, and one word undoes it.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that already asked the owner. It has the checked source and the project, and it is the only place that writes from words.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the decision is made in the server, and every session calls the same route.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A button that is still open for the project is removed when the word decides. A decision by tap or phone that is newer than the word wins. The card “waiting for you” closes as it does after a tap. The switch for pause questions also stops this way of pausing and closing.

### 6. External surfaces

POST /chief-of-staff/projects/:key/pause-ask takes four acts instead of two, a comment as a source, and the optional fields note and quiet. The answer adds decided, already, line, told and why. Four new record names. In a team only the owner's own words count, whoever's agent session makes the call; a member's message or comment is refused as before.

### 7. Multi-machine posture

The decision is a record that goes to every machine. It has its own names, because an older version refuses a known record from a writer it does not know, and one refused record stops the whole stream of project records from that machine. A name it does not know it keeps and ignores. So an older machine goes on and shows the project as before, and after its update the kept copy decides there too. The answer of the route names such machines. The route works only on the machine that receives Telegram, as before.

### 8. Rollback cost

Turn off chiefOfStaff.ownerPause.asks: pausing and closing by word and by button stop, resuming and reopening still work, and recorded decisions hold.

### Conclusion

A decision the owner has written clearly is carried out once and shown in one line. Everything that is not clear still goes to the owner's tap. The session reads the meaning, the server only guards the shortcut, and nothing is deleted. Before: repeated questions about decided projects, seen more than once by 25 December 2026. After: to be counted once it is installed; the first real use is the set of projects the owner has decided already, and someone other than the author looks at the lists and the line then. The words were tried on 25 December 2026 with 30 messages and 15 comments, and each gave the expected answer. All of them are invented; the real ones were tried on the owner's own machine and gave the expected answers.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no retry. A repeated call finds the record and changes nothing.

### Evidence pointers

tests/unit/cos-owner-word.test.ts, tests/unit/chief-of-staff-wait-cards.test.ts, tests/unit/attribution/channelReaders.test.ts, tests/integration/chief-of-staff-owner-pause.test.ts, tests/e2e/chief-of-staff-alive.test.ts, tests/unit/keyword-intent-decision-ratchet.test.ts. Before: repeated questions about decided projects, seen more than once by 25 December 2026. After: to be counted once it is installed; the first real use is the set of projects the owner has decided already, and someone other than the author looks at the lists and the line then. The words were tried on 25 December 2026 with 30 messages and 15 comments, and each gave the expected answer. All of them are invented; the real ones were tried on the owner's own machine and gave the expected answers.

### Seen before

- **Searched:** every place that writes or reads a pause, a resume, a close or a reopening, the design paper with its reasons for the tap, how the server reads messages and document comments, what an older version does with an unknown record, the tests, and the waiting change that adds untracked topics to the Work list.
- **Found:** the store already understood a reopening, but nothing could write one. The phone list built from the projects registry would show a closed project again; it now leaves it out.
- **Set aside:** asking all machines for later messages. One machine that does not answer would have meant the button nearly always.
- **Differs:** the waiting change for untracked topics builds rows from the same registry. It needs one line there, closedProjects(), so that a closed project does not come back as untracked. The builder of this change carries it: the line goes into whichever of the two lands second, and it stands in the list of owed work with that owner.

### Constitution check

Four runs on 25 December 2026. The first read the finished record; its point about who judges the meaning was right about the words and led to the paragraph in the design, section 3.2a. The second and the third read that same old record again, because the new text had not reached the file. The fourth read the final text. Its points and the answers:

- **Does a word list decide what the owner means?** No. The session of the agent reads the message in its context, judges it and calls; the server never listens by itself. The list can only turn that call into the button the owner always got. An unusual wording therefore costs one tap and never blocks the decision.
- **Why does every later word about pausing or going on count?** Because the harm to avoid is acting on an old word after a newer one. The very next message must agree or give thanks, because a take-back stands there in words no list can hold; after that, a later message that says the same clearly does not count. A needless button costs one tap.
- **Can a newer message lie on another machine?** Yes, and the design says so. Asking every machine would have meant the button whenever one of them does not answer, which is often. The owner reads the sentence and its date in the line, one word undoes it, and nothing is deleted.
- **Do older machines disagree for a while?** Yes, until their update, and the answer of the route names them. The other form, a new writer on the known record, would have stopped the whole stream of records on such a machine.
- **Were real messages used?** No. The sentences in the tests are invented; the real ones were tried on the owner's own machine and gave the expected answers. The first real use after the installation is looked at by somebody other than the author.
- **Why does the switch for pause questions stop this too?** It is the way back described in the design's section on rollback: one switch for pausing and closing, while resuming and reopening always work.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read whole on 25 December 2026, 23:22 Pacific, then every later difference; PASS on 2e4d3ab9 at 23:28 and on the final head 30c26f81 at 23:44, in which only test sentences, dates and message numbers became invented ones and the related-work part of the design paper was added.
- The write is sound: later words are looked at first, then the state is read anew, and nothing waits between that reading and the write. The once-only key is asked twice.
- Every reader of these records sees the word as the same act by the owner; none is missing.
- One change was asked for and made: a goal the owner confirmed after the word counts as the newer decision. It counts only for a word, never for a tap.
- Accepted: a later word that stands only in the log of another machine is not seen. The owner reads the line and undoes it with one word.
- One more change came from a reading helper and from Increasing Throughput: the very next message must agree, and a reason ends with its sentence.
- The project that keeps the owner's decisions read the texts of the final head and tried the words on 25 December 2026: PASS.
- On 26 December 2026 the rule against keyword lists that decide what a person means (keyword-intent-decision-ratchet) stopped cosOwnerWord.ts in the joined run. The reviewer judged it a guard: the session reads the message and makes the call, this file starts nothing, and every doubt sends the button. The file got its line in the rule's list, and nothing in src changed.

Tier 1. Runtime file: src/core/cosOwnerWord.ts, src/core/cosOwnerPauseSource.ts, src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffStore.ts, src/core/ChiefOfStaffWaitCards.ts, src/core/attribution/channelReaders.ts, src/server/AgentServer.ts, src/server/routes.ts, src/commands/server.ts, src/messaging/TelegramAdapter.ts. Test file: tests/unit/cos-owner-word.test.ts, tests/unit/chief-of-staff-wait-cards.test.ts, tests/unit/attribution/channelReaders.test.ts, tests/integration/chief-of-staff-owner-pause.test.ts, tests/e2e/chief-of-staff-alive.test.ts, tests/unit/keyword-intent-decision-ratchet.test.ts.

- **Harm removed.** The owner is asked again about projects they have already decided in writing. It was seen more than once by 25 December 2026. Only a tap on a Telegram button counted, and a comment on a document counted for nothing.
- **Smallest change.** The existing route first asks whether the owner's words are clear and still their last. If so, it writes the decision and sends one line. If not, it sends the button as before. One function, two sources: a message in the project's own conversation, or a comment on a document line.
- **Left out on purpose.** The checks of who wrote a message, the button and its tap, the phone and the dashboard, what a pause stops, how a project is confirmed as finished, and a linked initiative, which keeps its state.
- **Over-block and under-block.** Over-block: a longer clear message can still cost one tap, because one unknown word is enough for the button. Under-block: a later word that lies only in the log of another machine is not seen; the owner gets the line with the sentence and its date, and one word undoes it.
- **Failure.** If the log cannot be read or begins later than the message, the button is sent. If the record cannot be saved, nothing is said to be done. Two known limits, both only when the server could not confirm that a record reached the disk: a repeated call answers that the word has counted already, and its note tells the agent to tell the owner itself; and a second tap on the close or reopen button answers that it no longer applies, although it worked. If the line to the owner cannot be sent, the answer says that they have not been told and hands the line back.
- **Does the server wait?** None for the owner. The call reads the message log once more, about one second for a log of 140 MB.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The decision is a record that goes to every machine. It has its own names, because an older version refuses a known record from a writer it does not know, and one refused record stops the whole stream of project records from that machine. A name it does not know it keeps and ignores. So an older machine goes on and shows the project as before, and after its update the kept copy decides there too. The answer of the route names such machines. The route works only on the machine that receives Telegram, as before.
- **External surfaces.** POST /chief-of-staff/projects/:key/pause-ask takes four acts instead of two, a comment as a source, and the optional fields note and quiet. The answer adds decided, already, line, told and why. Four new record names. In a team only the owner's own words count, whoever's agent session makes the call; a member's message or comment is refused as before.
- **Rollback.** Turn off chiefOfStaff.ownerPause.asks: pausing and closing by word and by button stop, resuming and reopening still work, and recorded decisions hold.

### Seen before

- **Searched:** every place that writes or reads a pause, a resume, a close or a reopening, the design paper with its reasons for the tap, how the server reads messages and document comments, what an older version does with an unknown record, the tests, and the waiting change that adds untracked topics to the Work list.
- **Found:** the store already understood a reopening, but nothing could write one. The phone list built from the projects registry would show a closed project again; it now leaves it out.
- **Set aside:** asking all machines for later messages. One machine that does not answer would have meant the button nearly always.
- **Differs:** the waiting change for untracked topics builds rows from the same registry. It needs one line there, closedProjects(), so that a closed project does not come back as untracked. The builder of this change carries it: the line goes into whichever of the two lands second, and it stands in the list of owed work with that owner.

### Constitution check

Four runs on 25 December 2026. The first read the finished record; its point about who judges the meaning was right about the words and led to the paragraph in the design, section 3.2a. The second and the third read that same old record again, because the new text had not reached the file. The fourth read the final text. Its points and the answers:

- **Does a word list decide what the owner means?** No. The session of the agent reads the message in its context, judges it and calls; the server never listens by itself. The list can only turn that call into the button the owner always got. An unusual wording therefore costs one tap and never blocks the decision.
- **Why does every later word about pausing or going on count?** Because the harm to avoid is acting on an old word after a newer one. The very next message must agree or give thanks, because a take-back stands there in words no list can hold; after that, a later message that says the same clearly does not count. A needless button costs one tap.
- **Can a newer message lie on another machine?** Yes, and the design says so. Asking every machine would have meant the button whenever one of them does not answer, which is often. The owner reads the sentence and its date in the line, one word undoes it, and nothing is deleted.
- **Do older machines disagree for a while?** Yes, until their update, and the answer of the route names them. The other form, a new writer on the known record, would have stopped the whole stream of records on such a machine.
- **Were real messages used?** No. The sentences in the tests are invented; the real ones were tried on the owner's own machine and gave the expected answers. The first real use after the installation is looked at by somebody other than the author.
- **Why does the switch for pause questions stop this too?** It is the way back described in the design's section on rollback: one switch for pausing and closing, while resuming and reopening always work.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the decision is made in the server, and every session calls the same route.

## Member: A check of an outgoing message can be repeated on the same computer

- **Harm:** When an outgoing message is held or let through wrongly, nobody can check why. The log keeps a fingerprint of the message, but not the recent messages, waiting requests and other notes the check saw beside it. On 25 December 2026 a message without a needed link was let through, and the question put to the check could no longer be rebuilt.
- **Smallest change:** Keep the parts of the question as the check saw them, in the log that exists already, on this computer only, with credentials taken out first. Only on development agents.
- **Left out on purpose:** The question, the model, the answer and the time it takes stay as they are. Nothing is asked again and nothing is sent. No second log is made, and the clean-up after 14 days stays. Earlier decisions cannot be rebuilt.

### Summary of the change

buildPromptParts and renderToneGatePrompt separate the parts from the prompt; the prompt is the same byte for byte. buildToneGateReplayCapture stores the scrubbed parts under _contentFull.replayParts with two fingerprints, a version and a size limit. assessToneGateReplayEligibility decides exact, changed or not usable. state/judgment-provenance/ is added to the local-only paths of GitStateManager and to the skipped paths of FileClassifier. resolveToneGateOperatorConfig allows it only with developmentAgent true.

### Decision-point inventory

The copy has its own time limit and does not disappear when a message is deleted. The paper for users says so.

### 1. Over-block

A folder whose Git history holds a decision log can no longer be sent as it is. Nothing is deleted or rewritten; the owner decides about the history.

### 2. Under-block

Credentials in a form the existing search does not know can stay in the local copy, as they already can in the conversation log on the same computer.

### 3. Level-of-abstraction fit

Simplest sound route: The copy is made where the question is put together, so it holds what the check saw and not a later reading of the sources.

### Framework generality

The message check decides what a person gets to read. Without its question, a wrong answer can be neither explained nor used to improve the check.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The sister check for ending a turn keeps its question in the same way. The copy of the message itself has its own switch and is unchanged.

### 6. External surfaces

The local decision log on development agents, one switch, and the refusal message of a Git backup. No page and no route changes.

### 7. Multi-machine posture

The copy stays on the computer that made the decision. The view over several computers and the exchange between them leave it out. A test sends a made-up mark through both and finds it only in the local log.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

On development agents a wrong decision about a message can now be looked at again, and the private log stays on its computer. Seen on 25 December 2026: a message without its link was let through, and only its fingerprint was left. One kept copy may take up to 40,000 bytes; a larger one is not kept and is named as too large.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The November draft was closed because of an open question about whose words may be kept. The owner has since answered it: the full input of each decision may be kept, on this machine only.

### Evidence pointers

tests/unit/tone-gate-replay-input-capture.test.ts, tests/unit/tone-gate-replay-boundaries.test.ts, tests/unit/tone-gate-operator-config.test.ts, tests/unit/git-state-own-rules.test.ts, tests/unit/earlier-backup-notice.test.ts, tests/integration/messaging-tone-gate-provenance.test.ts, tests/e2e/tone-gate-advisory-migration-alive.test.ts. Seen on 25 December 2026: a message without its link was let through, and only its fingerprint was left. One kept copy may take up to 40,000 bytes; a larger one is not kept and is named as too large.

### Seen before

- **Searched:** earlier drafts, every place that serves, copies, exports or backs up this log, and the sister check that already keeps its question.
- **Found:** a draft of November (#4026) that was closed. Its way of keeping the parts is used again. The ordinary backup could still have carried a log that Git already followed.
- **Changed:** the draft was brought to today, and both backup paths now leave the log out.

### Constitution check

One completed run, 112 standards, 4 possible points, answered here; the code stays.

- **Rule 121, a statement traces to its source:** right. The record says what the owner answered; the two messages stand in our own log and not in public.
- **Rule 57, the size limit:** the limit comes from the log. One line may have 64 KB, the rest of a line takes up to about 19 KB, and a longer line would be cut together with fields that other readers need. The numbers now stand in the record.
- **Rule 72, no way to ordinary agents:** meant so. The copy can hold the words of other people. It serves the people who improve the check and stays on development agents. The register entry says development agents only.
- **Rule 123, whose words are kept:** the copy holds only what the check on the same computer had already read, is shown in no view and sent to nobody. The conversation log on the same computer holds the same words. The longer stay after a deleted message is said openly to users.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Identity and Security Levels read the change as well and passed the code at 3e08d9b1. The package reader reads it independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The prompt is put together from the same parts in the same order as before; a test compares it byte for byte.
2. The parts are stored as the check saw them. Nothing reads the conversation, links or clock again when a copy is rebuilt.
3. Credentials are searched in the decoded text, because quoting can hide them. A failed or shortened search means no copy.
4. Inputs over 40,000 bytes are not searched and not kept. The rest of a log line stays small enough that the log does not cut the line.
5. The switch cannot turn this on for an ordinary agent; only the mark of a development agent can, and an explicit no is respected.
6. Identity found one way out that the first version missed: the ordinary Git backup would have carried a log that Git already follows. Both the commit and the sending now refuse it, also for the past of the folder.
7. Limits, written openly: a copy can outlast a deleted message by up to 14 days, and it can hold the words of other people in the conversation.

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/core/GitStateManager.ts, src/core/FileClassifier.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/data/awareness/tone-gate-replay-input.md, scripts/evaluation/tone_gate_replay_counts.mjs. Test file: tests/unit/tone-gate-replay-input-capture.test.ts, tests/unit/tone-gate-replay-boundaries.test.ts, tests/unit/tone-gate-operator-config.test.ts, tests/unit/git-state-own-rules.test.ts, tests/unit/earlier-backup-notice.test.ts, tests/integration/messaging-tone-gate-provenance.test.ts, tests/e2e/tone-gate-advisory-migration-alive.test.ts.

- **Harm removed.** When an outgoing message is held or let through wrongly, nobody can check why. The log keeps a fingerprint of the message, but not the recent messages, waiting requests and other notes the check saw beside it. On 25 December 2026 a message without a needed link was let through, and the question put to the check could no longer be rebuilt.
- **Smallest change.** Keep the parts of the question as the check saw them, in the log that exists already, on this computer only, with credentials taken out first. Only on development agents.
- **Left out on purpose.** The question, the model, the answer and the time it takes stay as they are. Nothing is asked again and nothing is sent. No second log is made, and the clean-up after 14 days stays. Earlier decisions cannot be rebuilt.
- **Over-block and under-block.** The check itself holds and lets through the same messages as before. A Git backup of an agent folder is refused in one more case: when a decision log is, or ever was, part of what would be sent. That is meant, and the message names the file.
- **Failure.** If the copy cannot be made, cleaned or rebuilt, only the copy is missing. The decision, the message and the log line stay. An incomplete copy is never counted as exact.
- **Does the server wait?** A little: cleaning and two fingerprints for at most 40,000 bytes for each check on a development agent. The check asks a model at the same time, which takes seconds. Larger inputs are not searched at all. A decision log line may have 64 KB; the rest of the line takes up to about 19 KB, so 40,000 bytes is what safely fits.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The copy stays on the computer that made the decision. The view over several computers and the exchange between them leave it out. A test sends a made-up mark through both and finds it only in the local log.
- **External surfaces.** The local decision log on development agents, one switch, and the refusal message of a Git backup. No page and no route changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** earlier drafts, every place that serves, copies, exports or backs up this log, and the sister check that already keeps its question.
- **Found:** a draft of November (#4026) that was closed. Its way of keeping the parts is used again. The ordinary backup could still have carried a log that Git already followed.
- **Changed:** the draft was brought to today, and both backup paths now leave the log out.

### Constitution check

One completed run, 112 standards, 4 possible points, answered here; the code stays.

- **Rule 121, a statement traces to its source:** right. The record says what the owner answered; the two messages stand in our own log and not in public.
- **Rule 57, the size limit:** the limit comes from the log. One line may have 64 KB, the rest of a line takes up to about 19 KB, and a longer line would be cut together with fields that other readers need. The numbers now stand in the record.
- **Rule 72, no way to ordinary agents:** meant so. The copy can hold the words of other people. It serves the people who improve the check and stays on development agents. The register entry says development agents only.
- **Rule 123, whose words are kept:** the copy holds only what the check on the same computer had already read, is shown in no view and sent to nobody. The conversation log on the same computer holds the same words. The longer stay after a deleted message is said openly to users.

### Framework generality

The message check decides what a person gets to read. Without its question, a wrong answer can be neither explained nor used to improve the check.
