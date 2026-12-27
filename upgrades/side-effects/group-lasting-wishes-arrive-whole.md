# Side-Effects Review — Group: lasting wishes are judged once, reach a session whole and in order, and can stand in the words of the owner

**Version / slug:** `group-lasting-wishes-arrive-whole`

**Change class:** correction — corrects: observed: in December 2026 lasting wishes that were noted before the first-mention check existed were never judged and stayed open; in December 2026 the list of learned wishes was cut in the middle of a sentence, and after a long conversation was condensed only a few wishes reached the session, without a word about the rest; in December 2026 some lasting wishes lost their sense when they were stored as a short sentence, and with invented texts a quoted end line in a message cut the newest message out of a condensed conversation; in December 2026, in the form of the list, a wish that was said in the very conversation could be left out while newer ones from other conversations were shown — surface: the lasting wishes an agent knows and the text an agent sees at the start of a session and the sentences of the owner above it and the order of the wishes at the start of a session

1. **Harm, one per member:** (1) A wish that a person said once and meant for good counts since the first-mention check. Wishes noted before it were never asked and stay open, so the person has to say them again. Seen in December 2026. (2) An agent sees the wishes of its person at the start of a session. That text has a limit. It was cut in the middle of a sentence, and nothing said that more wishes exist. After a long conversation was condensed only about four of them arrived, while room was free. So the agent broke wishes it had learned. Seen in December 2026. (3) An agent words a wish shorter when it learns it. A few longer wishes lost the part that mattered, and sessions followed only half of them. Seen in December 2026. In the same text a quoted line could end the conversation early; then everything behind it was missing, the newest message too. Shown with invented texts. (4) A session has room for only a part of the wishes. The list was sorted by date alone. A wish that was said in the very conversation could be left out, while newer ones from other conversations were shown. Seen in the form of the list in December 2026.
2. **Smallest change:** (1) The same two questions as for a new wish, asked once for each older note, a few at a time. No new page, no setting, no route. (2) The two places that cut now drop whole entries and count them. No new store, no setting, no route. (3) A private list of places in messages, read when a session starts. No new route, no setting, no model call. (4) Two parts instead of one list, and the time at the end of each entry. No new store, no setting, no route.
3. **Left out:** (1) Wishes that give a permission stay refused, as for new ones. A note whose message cannot be shown stays as it is. The sentence is not reworded and not split. (2) The order of the wishes, the packet of the conversation and the words the person said last stay as they are. How many wishes are stored is not changed. (3) Which wishes are learned, how they are worded and their order stay as they are. Permissions are not part of this change. (4) Which wishes are learned, how they are worded and how many fit stay as they are. A start without a conversation, the learned page and the app get the list as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A wish noted before the first-mention check is asked about once, against the original message | group-lasting-wishes-arrive-whole.md | upgrades/side-effects/lasting-wishes-arrive-whole.eli16.md |
| Each wish arrives whole or is counted, at the start and after a long conversation is condensed | group-lasting-wishes-arrive-whole.md | upgrades/side-effects/lasting-wishes-arrive-whole.eli16.md |
| A sentence of the owner, traced to an unchanged message, stands above the learned wishes | group-lasting-wishes-arrive-whole.md | upgrades/side-effects/lasting-wishes-arrive-whole.eli16.md |
| Wishes of this conversation, general ones and those of the last two weeks stand first, each with its time | group-lasting-wishes-arrive-whole.md | upgrades/side-effects/lasting-wishes-arrive-whole.eli16.md |

The members stand on each other: each was sealed on the one before it. They share docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.eli16.md, docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.md, src/core/PostUpdateMigrator.ts, src/core/PreferencesManager.ts, src/core/PreferencesReplicatedStore.ts, src/core/ownSentences.ts, src/monitoring/olderWishes.ts, src/server/routes.ts, tests/e2e/session-hooks-full-run-injections.test.ts, tests/integration/preferences-routes.test.ts, tests/unit/PreferencesManager.test.ts, tests/unit/PreferencesReplicatedStore.test.ts, tests/unit/recovery-output-fit.test.ts. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all of them mend the way of a lasting wish into a session, and each stands on the one before. One test run serves them; they are undone together, or from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the first adds wishes to the list, the second lets the list arrive whole, the third puts sentences of the owner above it, and the fourth orders the list by the conversation. That is why they go together.
- **Which setting removes it?** An agent without the file of old notes and without the private list of sentences sees only the whole entries in their new order; for that a revert does.

## Side-effects questions

1. **Over-block:** An older note stays as it is when its message has left the log, is not from the owner, or is more than a day older than the note. After a condensed conversation the beginning of the memory file is no longer shown and the identity is shorter; both are in the full text the agent is told to read. A message with a longer quotation or a pasted part is not used at all, although a sentence in it may be fine. With two parts fewer older wishes from other conversations arrive; they are counted.
2. **Under-block:** A real end that stands only in the stored sentence rests on the second model alone; in the measurement it refused all ten. A wish that is stored in two nearly alike sentences is shown twice. A row can say that somebody read the whole message; then only the line of the sentence itself is checked by code for an end. A wish from another conversation that is older than 14 days can be left out behind older general ones.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. A wish is a signal and approves nothing, also in the words of the owner; a sentence that gives a permission is refused. See docs/signal-vs-authority.md.
5. **Interactions:** the members change the same text one after the other, as named under the composition. At most five older notes are judged in one run, the same number the gate stores. A newer entry under the same key is not touched by an older note. The packet of the conversation is kept whole and first. The installed program is written again at each update. A script from before this change says nothing about its session; then only an agent known to have one person shows the sentences. The order uses the conversation that the first member stores with a wish. A request without a conversation gets the same text as before.
6. **External surfaces:** the log of corrections gets one line for each older note with its id and a word, never a text; a stored preference can hold one more field, the number of its conversation; the text at the start of a session can end with a line that says how many wishes are left to look up; the field "block" in the answer of GET /preferences/session-context can begin with the sentences of the owner; the scripts at the start say the kind of their session with one header; two private files in state/; a request can name its conversation in one header, and an entry then ends with its time instead of confidence and count.
7. **Multi-machine posture:** each machine judges its own old notes against its own message log and makes its own start text. A wish that is taken over goes to the other machines of the agent as before, now with the number of its conversation; an older version there drops that number and keeps the rest. The sentences of the owner stay on the machine that holds the messages.
8. **Rollback cost:** revert the commit. No migration. Wishes already taken over stay and can be removed one by one; the added field is ignored by the earlier code. Without the private list no sentence is shown. The order of the list stores nothing.

## Framework generality

The notes, the list of wishes and the sentences of the owner are the same for claude-code, codex-cli and gemini-cli. Only the start text of claude-code has a limit and is shortened; it is shortened there at the start and after a condensed conversation.

## Self-action

unbounded-self-action: one timer looks every five minutes whether old notes are left. It judges at most five in one run, each note once, asks no model without the file that names the original messages, and waits when the usage limit is near.

## Tests

- Older wishes: without the change exactly the 29 planned cases of 99 fail. With it, joined with the main branch of 26 December, 1,339 unit, 85 integration and 139 end-to-end cases pass, none skipped.
- Whole wishes: without the change exactly the fifteen planned cases of 46 fail. With it, joined with the main branch of 26 December, 15,277 unit, 125 integration and 137 end-to-end cases pass, none skipped.
- Own words: without the change exactly the 48 planned cases of 86 fail. With it, joined with the main branch of 26 December and taken over two runs, 15,611 unit, 244 integration and 219 end-to-end cases pass, none skipped. In the first run one new case failed because its invented lists were too short to be shortened; they are longer now, and no source line changed.
- What was said here: without the change exactly the eleven planned cases of 67 fail. With it, joined with the main branch of 26 December and taken over two runs, 15,764 unit, 318 integration and 227 end-to-end cases pass, none skipped. In the first run one new case failed because its invented wish was so short that it still fitted; it is longer now, and no source line changed.

## 6b. Operator-surface quality

No page and no button. The text at the start of a session ends with the number of wishes left to look up, and each wish shows when it was said.

## 6c. Delight the user

A wish said once is kept, arrives whole where it was said, and can keep its words.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One new timer, every five minutes: at most five older notes in one run, each note judged once, and nothing is asked when no note is left.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the older wishes, 113 standards, ten possible points, all answered in the record, one run for the whole wishes, 113 standards, four possible points, all answered in the record, one run for the own words, 113 standards, seven possible points, all answered in the record, one run for the order of the wishes, 113 standards, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Older wishes are judged once

- **Harm:** a wish that a person said once and meant for good counts since the first-mention check. Wishes noted before it were never asked and stay open, so the person has to say them again. Seen in December 2026. Two of them would have been refused for a wrong reason too: a number from an earlier way of weighing, and the word "until" in a condition that comes back each time.
- **Smallest change:** the same two questions as for a new wish, asked once for each older note, a few at a time. No new page, no setting, no route.
- **Left out on purpose:** wishes that give a permission stay refused, as for new ones. A note whose message cannot be shown stays as it is. The sentence is not reworded and not split. How many wishes the start text shows is not changed.

### Summary of the change

olderWishes.ts reads a file of ids, finds the original messages in the log, asks the two existing questions, and stores the judgment through a new method that needs the note open, unchanged and not judged. A shown original stands in for the weight, bound to digests of both texts. An end word only in the stored sentence is left to the second model. A preference keeps the date and the conversation of its wish. Tier 1.

### Decision-point inventory

Three: may this message count as the original (exact number and conversation, the owner, within 24 hours before the note), may a shown original stand in for the weight, and may the second model decide about an end word that stands only in the stored sentence.

### 1. Over-block

Left as they are: notes whose message has left the log or is not the owner's, two different messages under one number, and notes made more than a day after the message. An agent without the file of ids sees no difference.

### 2. Under-block

A real end that the message does not name with one of the known words, and that stands only in the stored sentence, now rests on the second model alone. In the measurement it refused all ten. The number from the way of weighing no longer holds back an older note whose message was shown.

### 3. Level-of-abstraction fit

Simplest sound route: the existing questions, gate and store. A second way to take over a wish would have to repeat every rule of the first.

### Framework generality

The same for claude-code, codex-cli and gemini-cli: the notes and the start text do not depend on the engine.

### 4. Signal and authority

The models decide what they already decide for new wishes. What is stored are preferences, which are signals and never an approval. A sentence that gives a permission is refused. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

For each older note whose message was shown, two existing questions go to two models, as for a new wish: was it meant for good, and does the stored sentence say only what the message says? No new question is added. Both must say yes. The original message itself is checked in code before any model is asked.

### 5. Interactions

The gate stores at most five wishes in one run, so at most five notes are judged in a run. In a group of similar wishes only the newest counts, as before. A newer entry under the same key is not touched by an older note.

### 6. External surfaces

The audit log of the corrections gets one line per note with its id and a word, never a text. A stored preference can hold one more field, topicId; absent means general. No route and no page changes.

### 7. Multi-machine posture

Each machine judges its own notes against its own log. A wish that is taken over goes to the other machines of the agent as before, now with the number of its conversation. An older version there drops that number and keeps the rest.

### 8. Rollback cost

Revert the commit. Preferences already taken over stay and can be removed one by one; the extra field is ignored by the older version.

### Conclusion

Older notes get the same two questions once. Taken over does not mean shown at every start: the start text has a limit, and the oldest wishes stand at its end. The end word was measured before it was changed, with 20 invented pairs on the measured model: of ten stored sentences with a real end none got through, of ten with a condition that comes back each time all did. The cases use invented sentences, stand-ins for the two models, and the real store, gate and preferences.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One timer is added: every five minutes, at most five notes, none while the switch is off or no model is free, three tries for each note, and no more work after the last one.

### Evidence pointers

tests/unit/older-wishes.test.ts, tests/unit/correction-first-mention.test.ts, tests/unit/PreferencesReplicatedStore.test.ts, tests/e2e/correction-learning-lifecycle.test.ts. The end word was measured before it was changed, with 20 invented pairs on the measured model: of ten stored sentences with a real end none got through, of ten with a condition that comes back each time all did. The cases use invented sentences, stand-ins for the two models, and the real store, gate and preferences.

### Seen before

- **Searched:** the first-mention check, the gate for repeats, the store of preferences, its copy between machines, the lookup of old messages, and open changes.
- **Found:** both questions, the owner test, the gate and the way to store exist and are used as they are. The existing lookup of a single message reads only the newest part of the log.
- **Differs:** a small part that reads the log once for all wanted messages, and one method that stores a judgment only while the note is open and unchanged.

### Constitution check

One completed run, 113 standards, ten possible points, all answered here. Two changed a sentence of this record, none changed the code.

- **Why only 24 hours between message and note?** A note is made within seconds, or later the same day when no model was free. A longer way back would let an unrelated message count as the source. A wish outside this stays open and counts when it is said again.
- **Does an end word in the message still refuse?** Yes. That is the person's own wording, and it was not measured. This change removes the refusal only where it was measured: in the stored sentence.
- **Why five notes every five minutes?** The gate stores at most five wishes in one run, so more would wait there. The work is done once and is finished within hours, beside the work people wait for.
- **Is the repeat bounded?** Yes: three tries for each note, none while the shared breaker for model calls is open, and no more work after the last note.
- **Are three tries enough?** They count only until the next start of the server; then the note has three more. Nothing is given up.
- **May only the newest of similar wishes count?** That rule exists for new wishes and is not changed. The others stay open and are not lost.
- **Can a dropped conversation number make a wish wider?** No. The number does not limit a wish, now or later; it is for the order of a list. A machine with an older version shows the wish as it does today.
- **Is the source checked again when the wish is used?** The judgment keeps the way back to the message and digests of both texts. A stored preference is a signal, never an approval.
- **Does the record say that no model is called?** It did, from a fixed text, and is corrected: older notes get two model calls each.
- **Is the reader of the new field named?** The record said so less clearly than it should and is corrected: the next change orders the wishes at the start by it; without it by 5 January the field goes again.

### Second-pass review

**Reviewer:** Identity and Security Levels, and Ladder Operations. Neither built the change; both read the code and all cases.

**Verdict:** PASS on the code from both, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The first version kept the found messages for a file only. Identity pointed out that a new owner would still be served the former owner's messages. Corrected: they are kept per owner and file, and the owner is asked again before each judgment and before anything is stored.
2. The first version kept the date of a newer entry but wrote the older sentence over it. Ladder Operations pointed this out. Corrected: a newer entry is not touched at all.
3. A shown original may stand in for the weight only because it is bound to the exact two texts that were judged and is written by one place. Identity asked for both and for a case with a later edit.
4. The end word in the stored sentence was measured before the refusal was removed. An end in the message itself, or one the first model names, is refused as before.
5. The field for the conversation has no reader yet. The record names what will read it, and until when.
6. Accepted and named in this record: an older version on another machine drops that field.

Tier 1. Runtime file: src/monitoring/olderWishes.ts, src/monitoring/correctionFirstMention.ts, src/monitoring/CorrectionAnalyzer.ts, src/monitoring/CorrectionLedger.ts, src/monitoring/CorrectionLoopDriver.ts, src/core/PreferencesManager.ts, src/core/PreferencesReplicatedStore.ts, src/commands/server.ts. Test file: tests/unit/older-wishes.test.ts, tests/unit/correction-first-mention.test.ts, tests/unit/PreferencesReplicatedStore.test.ts, tests/e2e/correction-learning-lifecycle.test.ts.

- **Harm removed.** A wish that a person said once and meant for good counts since the first-mention check. Wishes noted before it were never asked and stay open, so the person has to say them again. Seen in December 2026. Two of them would have been refused for a wrong reason too: a number from an earlier way of weighing, and the word "until" in a condition that comes back each time.
- **Smallest change.** The same two questions as for a new wish, asked once for each older note, a few at a time. No new page, no setting, no route.
- **Left out on purpose.** Wishes that give a permission stay refused, as for new ones. A note whose message cannot be shown stays as it is. The sentence is not reworded and not split. How many wishes the start text shows is not changed.
- **Over-block and under-block.** A wish with a missing or very old message stays open, although it was meant for good. It counts when it is said again.
- **Failure.** If a model does not answer, nothing is stored and the note is asked again, at most three times until the next start of the server.
- **Does the server wait?** The next change that orders the wishes at the start reads the number of the conversation; without it by 5 January the field goes again. When the list of older notes is empty, this part can be removed.
- **Layer and authority.** The models decide what they already decide for new wishes. What is stored are preferences, which are signals and never an approval. A sentence that gives a permission is refused. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine judges its own notes against its own log. A wish that is taken over goes to the other machines of the agent as before, now with the number of its conversation. An older version there drops that number and keeps the rest.
- **External surfaces.** The audit log of the corrections gets one line per note with its id and a word, never a text. A stored preference can hold one more field, topicId; absent means general. No route and no page changes.
- **Rollback.** Revert the commit. Preferences already taken over stay and can be removed one by one; the extra field is ignored by the older version.
- LIVE: on with the installation, where the switch for wishes at first mention is on

### Seen before

- **Searched:** the first-mention check, the gate for repeats, the store of preferences, its copy between machines, the lookup of old messages, and open changes.
- **Found:** both questions, the owner test, the gate and the way to store exist and are used as they are. The existing lookup of a single message reads only the newest part of the log.
- **Differs:** a small part that reads the log once for all wanted messages, and one method that stores a judgment only while the note is open and unchanged.

### Constitution check

One completed run, 113 standards, ten possible points, all answered here. Two changed a sentence of this record, none changed the code.

- **Why only 24 hours between message and note?** A note is made within seconds, or later the same day when no model was free. A longer way back would let an unrelated message count as the source. A wish outside this stays open and counts when it is said again.
- **Does an end word in the message still refuse?** Yes. That is the person's own wording, and it was not measured. This change removes the refusal only where it was measured: in the stored sentence.
- **Why five notes every five minutes?** The gate stores at most five wishes in one run, so more would wait there. The work is done once and is finished within hours, beside the work people wait for.
- **Is the repeat bounded?** Yes: three tries for each note, none while the shared breaker for model calls is open, and no more work after the last note.
- **Are three tries enough?** They count only until the next start of the server; then the note has three more. Nothing is given up.
- **May only the newest of similar wishes count?** That rule exists for new wishes and is not changed. The others stay open and are not lost.
- **Can a dropped conversation number make a wish wider?** No. The number does not limit a wish, now or later; it is for the order of a list. A machine with an older version shows the wish as it does today.
- **Is the source checked again when the wish is used?** The judgment keeps the way back to the message and digests of both texts. A stored preference is a signal, never an approval.
- **Does the record say that no model is called?** It did, from a fixed text, and is corrected: older notes get two model calls each.
- **Is the reader of the new field named?** The record said so less clearly than it should and is corrected: the next change orders the wishes at the start by it; without it by 5 January the field goes again.

### Framework generality

The same for claude-code, codex-cli and gemini-cli: the notes and the start text do not depend on the engine.

## Member: Wishes reach a session whole, and more of them after a long conversation is condensed

- **Harm:** an agent sees the wishes of its person at the start of a session. That text has a limit. It was cut in the middle of a sentence, and nothing said that more wishes exist. After a long conversation was condensed only about four of them arrived, while room was free. So the agent broke wishes it had learned. Seen in December 2026.
- **Smallest change:** the two places that cut now drop whole entries and count them. No new store, no setting, no route.
- **Left out on purpose:** the order of the wishes, the packet of the conversation and the words the person said last stay as they are. How many wishes are stored is not changed.

### Summary of the change

formatPreferencesForSessionStart keeps room for a last line, takes whole entries newest first, and shows an equal sentence once. fit-recovery-output.mjs cuts lists by entries, adds what it drops to the number it finds, and gives the wishes the room behind packet, Telegram section, short identity and pointer. Tier 1.

### Decision-point inventory

One: is an entry shown or left out, by its length and the free room.

### 1. Over-block

Nothing is blocked. After a condensed conversation the beginning of the memory file is no longer shown and the identity is shorter; both are in the full text the agent is told to read.

### 2. Under-block

A wish that is stored in two nearly alike sentences is shown twice, and takes room twice. Only exactly equal text counts as the same.

### 3. Level-of-abstraction fit

Simplest sound route: the server for its own limit, and the program that already cuts the start text. A third place would have to know both limits.

### Framework generality

The start text of claude-code has the limit and is cut here. codex-cli and gemini-cli get the list of the server, which now also ends with whole entries and the number.

### 4. Signal and authority

None. Wishes stay signals; the text says so as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The packet is kept whole and first. Without a packet the conversation keeps the share it had. The installed program is written again at each update, so a server and a program of different versions meet only for a moment; both read the other form without an error.

### 6. External surfaces

The text at the start of a session, and the field "block" in the answer of GET /preferences/session-context. Its last line can read "  - (12 more: GET /preferences)". No route is new.

### 7. Multi-machine posture

Nothing is sent. Each machine makes its own start text, from the wishes it already shares with the others.

### 8. Rollback cost

Revert the commit. The program is written again at the next update. Nothing stored changes.

### Conclusion

A wish arrives whole or is counted. How many arrive depends on the packet: more than before in each size that was tried. Tried with 73 invented wishes: after a condensed conversation 24 arrive whole beside a small packet, 23 beside a middle one and 9 beside the largest. Before it was 4 each time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/PreferencesManager.test.ts, tests/unit/recovery-output-fit.test.ts. Tried with 73 invented wishes: after a condensed conversation 24 arrive whole beside a small packet, 23 beside a middle one and 9 beside the largest. Before it was 4 each time.

### Seen before

- **Searched:** both start texts, the program that cuts them, the server's own limit, the open changes on the same file.
- **Found:** three places cut the list, each by characters. The place for the wishes after a condensed conversation was fixed at 1,200 characters, however much was free.
- **Differs:** one way of leaving out, the same in all places: whole entries, and one last line with the number.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Is the text after a condensed conversation different from the one at the start?** Yes, as before: the room differs. This change makes the difference smaller, and the text says where the rest is.
- **Can a wish that matters for the task be among the missing ones?** Yes. The number says so, and the agent can read the full list. Before, it was missing without a word.
- **Should the choice depend on the task?** At the start of a session the task is often not known yet. Newest first is the order the list has today; it is not decided here.
- **Must the agent remember to read the full text?** The order to do so is printed in the same text, as before, now right before the wishes. The part of the memory file that was shown before was cut off after 600 characters and could not replace the reading either.

### Second-pass review

**Reviewer:** Ladder Operations, Identity and Security Levels, and Context Budget. None of them built the change.

**Verdict:** PASS on the code from all three, on 26 December 2026. Ladder Operations by reading; Identity and Context Budget also ran the finished program on invented texts. The proof are the runs named in this record.

1. The first version had a second envelope, for sentences the operator wrote personally. Identity showed that a quoted copy in a message could pass as the real one. Corrected: that part is not in this change; it comes with the change that writes such sentences, together with a proof of the source.
2. In the first version the whole list was missing without a word when not one wish fitted. Context Budget found it. Corrected: the number stands there alone.
3. A further point about the same text went into the next member.
4. Checked besides: both callers give the same limit, so nothing grows over it although the last hard cut is gone; a wish that looks like the last line is not taken for it.

Tier 1. Runtime file: src/core/PreferencesManager.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/PreferencesManager.test.ts, tests/unit/recovery-output-fit.test.ts.

- **Harm removed.** An agent sees the wishes of its person at the start of a session. That text has a limit. It was cut in the middle of a sentence, and nothing said that more wishes exist. After a long conversation was condensed only about four of them arrived, while room was free. So the agent broke wishes it had learned. Seen in December 2026.
- **Smallest change.** The two places that cut now drop whole entries and count them. No new store, no setting, no route.
- **Left out on purpose.** The order of the wishes, the packet of the conversation and the words the person said last stay as they are. How many wishes are stored is not changed.
- **Over-block and under-block.** A wish that is longer than the free room is left out, although its beginning would fit. It is counted in the last line.
- **Failure.** If the limit leaves no room for one whole wish, only the line with the number is shown. The order to read the full text stands there as before.
- **Does the server wait?** No. The list is made from what the server has already read, as before. The shortening runs in the start script, not in the server.
- **Layer and authority.** None. Wishes stay signals; the text says so as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is sent. Each machine makes its own start text, from the wishes it already shares with the others.
- **External surfaces.** The text at the start of a session, and the field "block" in the answer of GET /preferences/session-context. Its last line can read "  - (12 more: GET /preferences)". No route is new.
- **Rollback.** Revert the commit. The program is written again at the next update. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** both start texts, the program that cuts them, the server's own limit, the open changes on the same file.
- **Found:** three places cut the list, each by characters. The place for the wishes after a condensed conversation was fixed at 1,200 characters, however much was free.
- **Differs:** one way of leaving out, the same in all places: whole entries, and one last line with the number.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Is the text after a condensed conversation different from the one at the start?** Yes, as before: the room differs. This change makes the difference smaller, and the text says where the rest is.
- **Can a wish that matters for the task be among the missing ones?** Yes. The number says so, and the agent can read the full list. Before, it was missing without a word.
- **Should the choice depend on the task?** At the start of a session the task is often not known yet. Newest first is the order the list has today; it is not decided here.
- **Must the agent remember to read the full text?** The order to do so is printed in the same text, as before, now right before the wishes. The part of the memory file that was shown before was cut off after 600 characters and could not replace the reading either.

### Framework generality

The start text of claude-code has the limit and is cut here. codex-cli and gemini-cli get the list of the server, which now also ends with whole entries and the number.

## Member: A session reads a few lasting wishes in your own words

- **Harm:** an agent words a wish shorter when it learns it. A few longer wishes lost the part that mattered, and sessions followed only half of them. Seen in December 2026. In the same text a quoted line could end the conversation early; then everything behind it was missing, the newest message too. Shown with invented texts.
- **Smallest change:** a private list of places in messages, read when a session starts. No new route, no setting, no model call.
- **Left out on purpose:** which wishes are learned, how they are worded and their order stay as they are. Permissions are not part of this change.

### Summary of the change

ownSentences.ts reads places from state/own-sentences.json, proves each against the message log (SHA-256, verified owner, not forwarded, whole sentences, no quotation, no end) and keeps the proven text. The route puts them above the learned list for sessions of the operator and the own work. The hooks write the answer of the server into a file of that run, and fit-recovery-output.mjs takes both lists only from there. The conversation ends with its last end line before the next part. Tier 1.

### Decision-point inventory

Three, all by code: is the sentence proven, may this session see it, and where does the conversation end.

### 1. Over-block

Nothing is blocked. A sentence can be left out although it is harmless: an end in another part of the message is enough. A row can say that somebody read the whole message and the end belongs to another matter.

### 2. Under-block

With that mark only the line of the sentence itself is checked by code; an end on the next line rests on the one who read the message. The quotation check knows straight and curly double quotes, no others. A message that quotes an end line and the head of a part behind it still cuts the conversation short. At the start, an end line that is quoted in a part between the conversation and the channel section still draws the conversation out.

### 3. Level-of-abstraction fit

Simplest sound route: the server for proof and for whose session it is; the program that shortens the text for the source. The scripts only pass on what they were given.

### Framework generality

claude-code: at the start and after a compaction. codex-cli and gemini-cli read the same block at the start; nothing is shortened there.

### 4. Signal and authority

None. The sentences are signals. The first line says that they approve nothing, and no code reads them as an approval. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None at run time. Which sentences stand in the list was decided by people and agents who read the messages.

### 5. Interactions

It stands on two changes that go with it: the older wishes judged once, and whole wishes at the start. A script from before this change says nothing about its session; then only an agent known to have one person shows the sentences. The first sentences are placed on the machine after the installation. Permissions in the own words are a separate change with a date of its own.

### 6. External surfaces

The field "block" in the answer of GET /preferences/session-context can begin with "<operator-own-sentences>". The start and compaction scripts say the kind of their session with one header. Two private files in state/. No route is new.

### 7. Multi-machine posture

The list and the messages belong to one machine. The proof needs the message log, and each machine has only its own. Another machine shows the learned wishes, which are shared, and none of these sentences until it has a list and the messages. Nothing is sent.

### 8. Rollback cost

Remove the private list: the sentences are gone at the next start. Or revert the commit.

### Conclusion

A few wishes arrive in the words of the operator, each traced to an unchanged message, in the right sessions only. A list quoted in a message cannot pose as the real one. Tried with invented texts: three starts at the same moment with three different answers, each showed only its own. A start with an empty answer right after them showed none. No temporary file stayed behind.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/own-sentences.test.ts, tests/unit/recovery-output-fit.test.ts, tests/integration/preferences-routes.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts. Tried with invented texts: three starts at the same moment with three different answers, each showed only its own. A start with an empty answer right after them showed none. No temporary file stayed behind.

### Seen before

- **Searched:** the learned wishes and their judgment, the program that finds the message a wish came from, both start texts, the program that shortens them, the rule on whose session may see what.
- **Found:** the program that finds a message by its number and proves its writer exists already. It is used here. The start text had no place for a sentence the operator wrote.
- **Differs:** the learned list holds sentences the agent worded. This list holds the original.

### Constitution check

One completed run, 113 standards, seven possible points, all answered here. Two sentences of this record were made more exact; none changed the code.

- **Does code decide by words where judgment is needed?** Judgment comes first: somebody reads the message and puts its place in the list. The code only guards. When it finds an end, it leaves the sentence out and counts it. The reader can say that the end belongs to another matter.
- **Can a quotation with other marks pass as the operator's own?** Yes, if the one who read the message missed it. The code knows the straight and the curly double marks. It is named as a limit under 2. The sentence still comes from a message the operator sent, and it approves nothing.
- **Is "somebody read it" a proof?** No, and the text does not call it one. It is a judgment by a named reader. Even then no end may stand on the line of the sentence itself.
- **Why only one machine?** The proof needs the message, and each machine keeps its own message log. The learned wishes are shared as before, so another machine is never without the wish, only without its exact words.
- **Can the newest message still be lost?** In one rare form, named under 2: a message that quotes an end line and also the head of the part behind it. Before this change a quoted end line alone was enough.
- **Are invented texts enough for the program that cuts?** The cases run on the real scripts and on the form the server really makes; only the words are invented, because words of a person may not stand in a test. One real start and one real condensed conversation are looked at after the installation.
- **Is the conclusion too strong?** It said that a quotation cannot pose as a wish. It now says what was shown: a quoted list cannot pose as the real list.

### Second-pass review

**Reviewer:** Identity and Security Levels, Ladder Operations, and Context Budget. None of them built the change.

**Verdict:** PASS on the code from all three, on 26 December 2026. Context Budget also ran the shortening program on invented texts. The proof are the runs named in this record.

1. The first version took an end only from the chosen sentence. Identity showed that "Water the herbs every day." could be cut out of a message that goes on with "Until Friday only." Corrected: an end anywhere in the message leaves the sentence out, unless the row says that somebody read the whole message; even then no end may stand on the same line.
2. A cut inside a number and a message that is one long quotation were accepted. Corrected, each with a case.
3. A session of the kind "open" was treated as allowed with several people. Corrected: it is treated as if it had said nothing.
4. A damaged proof file could have taken the learned list with it. Corrected.
5. The first version ended the conversation with the last end line anywhere. Context Budget showed that a line quoted in the memory part then hid the newest message. Corrected: the last one before the next part.
6. The limits that remain are named under 2.

Tier 1. Runtime file: src/core/ownSentences.ts, src/core/PostUpdateMigrator.ts, src/server/routes.ts, src/monitoring/olderWishes.ts. Test file: tests/unit/own-sentences.test.ts, tests/unit/recovery-output-fit.test.ts, tests/integration/preferences-routes.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts.

- **Harm removed.** An agent words a wish shorter when it learns it. A few longer wishes lost the part that mattered, and sessions followed only half of them. Seen in December 2026. In the same text a quoted line could end the conversation early; then everything behind it was missing, the newest message too. Shown with invented texts.
- **Smallest change.** A private list of places in messages, read when a session starts. No new route, no setting, no model call.
- **Left out on purpose.** Which wishes are learned, how they are worded and their order stay as they are. Permissions are not part of this change.
- **Over-block and under-block.** A message with a longer quotation or a pasted part is not used at all, although your sentence in it may be fine.
- **Failure.** If a file is missing or damaged, or the message cannot be found, nothing is shown, and the learned wishes stand there as before.
- **Does the server wait?** No. At a start it reads two small files. The message log is read in the background, once for each version of the list; a new sentence therefore stands there from the next start on.
- **Layer and authority.** None. The sentences are signals. The first line says that they approve nothing, and no code reads them as an approval. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list and the messages belong to one machine. The proof needs the message log, and each machine has only its own. Another machine shows the learned wishes, which are shared, and none of these sentences until it has a list and the messages. Nothing is sent.
- **External surfaces.** The field "block" in the answer of GET /preferences/session-context can begin with "<operator-own-sentences>". The start and compaction scripts say the kind of their session with one header. Two private files in state/. No route is new.
- **Rollback.** Remove the private list: the sentences are gone at the next start. Or revert the commit.
- LIVE: on with the installation

### Seen before

- **Searched:** the learned wishes and their judgment, the program that finds the message a wish came from, both start texts, the program that shortens them, the rule on whose session may see what.
- **Found:** the program that finds a message by its number and proves its writer exists already. It is used here. The start text had no place for a sentence the operator wrote.
- **Differs:** the learned list holds sentences the agent worded. This list holds the original.

### Constitution check

One completed run, 113 standards, seven possible points, all answered here. Two sentences of this record were made more exact; none changed the code.

- **Does code decide by words where judgment is needed?** Judgment comes first: somebody reads the message and puts its place in the list. The code only guards. When it finds an end, it leaves the sentence out and counts it. The reader can say that the end belongs to another matter.
- **Can a quotation with other marks pass as the operator's own?** Yes, if the one who read the message missed it. The code knows the straight and the curly double marks. It is named as a limit under 2. The sentence still comes from a message the operator sent, and it approves nothing.
- **Is "somebody read it" a proof?** No, and the text does not call it one. It is a judgment by a named reader. Even then no end may stand on the line of the sentence itself.
- **Why only one machine?** The proof needs the message, and each machine keeps its own message log. The learned wishes are shared as before, so another machine is never without the wish, only without its exact words.
- **Can the newest message still be lost?** In one rare form, named under 2: a message that quotes an end line and also the head of the part behind it. Before this change a quoted end line alone was enough.
- **Are invented texts enough for the program that cuts?** The cases run on the real scripts and on the form the server really makes; only the words are invented, because words of a person may not stand in a test. One real start and one real condensed conversation are looked at after the installation.
- **Is the conclusion too strong?** It said that a quotation cannot pose as a wish. It now says what was shown: a quoted list cannot pose as the real list.

### Framework generality

claude-code: at the start and after a compaction. codex-cli and gemini-cli read the same block at the start; nothing is shortened there.

## Member: What was said in this conversation comes first

- **Harm:** a session has room for only a part of the wishes. The list was sorted by date alone. A wish that was said in the very conversation could be left out, while newer ones from other conversations were shown. Seen in the form of the list in December 2026.
- **Smallest change:** two parts instead of one list, and the time at the end of each entry. No new store, no setting, no route.
- **Left out on purpose:** which wishes are learned, how they are worded and how many fit stay as they are. A start without a conversation, the learned page and the app get the list as before.

### Summary of the change

formatPreferencesForSessionStart takes the conversations that are near. With them it makes two parts, general, near and recent first, and writes the time (UTC) into each entry. The route takes the conversation from a header and adds the one of the Chief of Staff. The scripts send the header. Without it the text is the same to the last character. Tier 1.

### Decision-point inventory

One: in which part a wish stands, by its conversation and its time.

### 1. Over-block

Nothing is blocked. With two parts fewer older wishes from other conversations arrive; they are counted.

### 2. Under-block

A wish from another conversation that is older than 14 days can be left out behind older general ones. Wishes from before the field existed count as general. A wish that needed several mentions has the time it was taken over, at most one run after the last mention.

### 3. Level-of-abstraction fit

Simplest sound route: the function that already sorts and cuts the list. The program that shortens it again keeps the order and needed no change.

### Framework generality

The scripts of claude-code name the conversation. codex-cli and gemini-cli use the same request where the session has one; without it they get the list as before.

### 4. Signal and authority

None. Wishes stay signals; the text says so as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on three changes: the conversation stored with a wish, whole wishes, and the sentences in the own words. Those stand above the list and show their day. If a wish of a later day says something else, the later one counts.

### 6. External surfaces

The field "block" in the answer of GET /preferences/session-context. The request can name a conversation in one header. With it an entry ends with "(2026-03-04 18:05)" instead of confidence and count. No route is new.

### 7. Multi-machine posture

The conversation of a wish already goes to the other machines with the wish. The merged list follows the same order.

### 8. Rollback cost

Revert the commit. Nothing stored changes.

### Conclusion

What was said here arrives before what was said elsewhere long ago, and a new word wins over an old one wherever it was said. Tried with invented wishes: 60 general ones and one of the last two weeks from another conversation. The new one stands on top. Without this rule it would not be shown at all.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/PreferencesManager.test.ts, tests/unit/PreferencesReplicatedStore.test.ts, tests/integration/preferences-routes.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts. Tried with invented wishes: 60 general ones and one of the last two weeks from another conversation. The new one stands on top. Without this rule it would not be shown at all.

### Seen before

- **Searched:** everything that reads the list: the start text, the text after a condensed conversation, the learned page, the app, the merged list of several machines.
- **Found:** a wish keeps the conversation it was said in since the change that judges older notes. Nothing used it.
- **Differs:** that field decides the part, the date decides inside the part.

### Constitution check

One completed run, 113 standards, two possible points, all answered here. None changed the code.

- **Why exactly 14 days?** It is a choice, not a measurement. It has to be long enough that a wish which takes back an old one is seen by every conversation. A judgment by a model at each start would cost time and quota for a list that mostly fits. Nothing is lost at 15 days: the wish stands in the second part, is shown while there is room, and is counted if not.
- **Does the later one always win?** Only "where two disagree". Whether two wishes disagree is judged by the agent that reads them. A wish for one conversation and a general one can both hold. The rule replaces the old one, "follow the one higher up", which said the same by position.

### Second-pass review

**Reviewer:** Context Budget and Ladder Operations. Neither built the change. Identity read the header and found no new access.

**Verdict:** PASS on the code from both, on 26 December 2026. Context Budget ran the program of the new head on invented wishes. The proof are the runs named in this record.

1. In the first version an entry showed only the day. Two wishes of the same day in two parts could not be told apart, and the older one stood higher. Corrected: the time stands there, with a case.
2. In the first version the newest wish of all was left out when it came from another conversation and there were many old general ones. Corrected: what was said in the last 14 days stands in the first part, with a case for the last day and the day after it.
3. Checked besides: the learned page and the app ask without a conversation and get the list as before.
4. The limits that remain are named under 2.

Tier 1. Runtime file: src/core/PreferencesManager.ts, src/core/PreferencesReplicatedStore.ts, src/core/PostUpdateMigrator.ts, src/server/routes.ts. Test file: tests/unit/PreferencesManager.test.ts, tests/unit/PreferencesReplicatedStore.test.ts, tests/integration/preferences-routes.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts.

- **Harm removed.** A session has room for only a part of the wishes. The list was sorted by date alone. A wish that was said in the very conversation could be left out, while newer ones from other conversations were shown. Seen in the form of the list in December 2026.
- **Smallest change.** Two parts instead of one list, and the time at the end of each entry. No new store, no setting, no route.
- **Left out on purpose.** Which wishes are learned, how they are worded and how many fit stay as they are. A start without a conversation, the learned page and the app get the list as before.
- **Over-block and under-block.** A wish of the last two weeks from another conversation takes room, although it may have nothing to do with this one.
- **Failure.** If the conversation is missing or is no number, the list is sorted by date alone, as before. If the conversation of the Chief of Staff is not known, only that part is missing.
- **Does the server wait?** No. It sorts a list it has already read. It asks for one stored number more.
- **Layer and authority.** None. Wishes stay signals; the text says so as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The conversation of a wish already goes to the other machines with the wish. The merged list follows the same order.
- **External surfaces.** The field "block" in the answer of GET /preferences/session-context. The request can name a conversation in one header. With it an entry ends with "(2026-03-04 18:05)" instead of confidence and count. No route is new.
- **Rollback.** Revert the commit. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** everything that reads the list: the start text, the text after a condensed conversation, the learned page, the app, the merged list of several machines.
- **Found:** a wish keeps the conversation it was said in since the change that judges older notes. Nothing used it.
- **Differs:** that field decides the part, the date decides inside the part.

### Constitution check

One completed run, 113 standards, two possible points, all answered here. None changed the code.

- **Why exactly 14 days?** It is a choice, not a measurement. It has to be long enough that a wish which takes back an old one is seen by every conversation. A judgment by a model at each start would cost time and quota for a list that mostly fits. Nothing is lost at 15 days: the wish stands in the second part, is shown while there is room, and is counted if not.
- **Does the later one always win?** Only "where two disagree". Whether two wishes disagree is judged by the agent that reads them. A wish for one conversation and a general one can both hold. The rule replaces the old one, "follow the one higher up", which said the same by position.

### Framework generality

The scripts of claude-code name the conversation. codex-cli and gemini-cli use the same request where the session has one; without it they get the list as before.
