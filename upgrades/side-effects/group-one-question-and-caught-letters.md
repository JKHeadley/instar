# Side-Effects Review — Group: one question per finished project, caught letters are handed over, and refusals are shown

**Version / slug:** `group-one-question-and-caught-letters`

**Change class:** correction — corrects: observed: between 2 and 23 December 2026 six Telegram messages each asked the owner about four to six finished projects at once, and no answer to any was found; on 27 December 2026 between 20:08 and 20:28 letters between sessions were saved and not handed over, and after the next start of the server they still lay there; shown by failing tests on 27 December 2026: an agent refused a message and said so, and the record of the sender went on showing it as waiting; a message that could not be opened left no trace of its sender — surface: Telegram, Chief of Staff and the letters that the sessions of an agent send each other and what the sender of a message to another agent can read about it

1. **Harm, one per member:** (1) Six messages from 2 to 23 December 2026 asked the owner about four to six projects at once, with "Done" and no "Not yet". No answer to any of them was found. (2) Letters between sessions were saved, but the server stood in another read before it could hand them over. After its next start nobody took them up, and the work behind them stood still. (3) A message to another agent that was refused went on looking as if it waited for an answer. A message that could not be opened was dropped without a trace of its sender, and a send without encryption to an agent that is not paired did not say so.
2. **Smallest change:** (1) One project per message and the two answers its card already has, recorded on that card. LIVE: on with the installation. (2) The start of the server also takes up the letters that were saved in the hour before it and never typed, the oldest first. Of letters with the same words from the same sender only the oldest is typed. LIVE: on with the installation. (3) A refusal the other agent has signed is written beside the message and shown where the sender already looks. Messages that cannot be opened are counted by the sender they name, and an unencrypted send says so in its own answer. LIVE: on with the installation.
3. **Left out:** (1) What the owner types after "Not yet" is not attached to the card. Slack follows as its own change. (2) Letters to another agent or another machine, and the ones out of time. A letter whose typing had begun is still reported as unknown and never typed a second time. (3) A refusal from an agent that is not paired is not shown, because nothing proves it. Nothing is sent back for a message that cannot be opened.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One question per finished project | group-one-question-and-caught-letters.md | upgrades/side-effects/one-question-and-caught-letters.eli16.md |
| The next start of the server hands over letters that were saved and never typed | group-one-question-and-caught-letters.md | upgrades/side-effects/one-question-and-caught-letters.eli16.md |
| The sender of a message to another agent can see that it was refused | group-one-question-and-caught-letters.md | upgrades/side-effects/one-question-and-caught-letters.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one asks the owner about one thing at a time with a clear no, one hands over letters that a restart caught and one shows that another agent refused a message, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the question about finished projects no data is changed back. For the letters between sessions a revert does. For refused messages a revert does.

## Side-effects questions

1. **Over-block:** A finished project with a card, whose open point does not name the owner as its judge, is no longer asked about in Telegram; it stays on its card and on the Projects page. None found; no letter that arrived before waits longer now. None found; no message is refused by this part.
2. **Under-block:** A point that names the owner but could be measured is still asked. A letter older than one hour at the start stays as it is. A refusal by an agent without a finished pairing stays unseen; the answer of the send names the missing pairing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the first answer of the owner to exactly this open question counts. The letters go with the rights they were saved with. Only the key of a finished pairing proves a refusal, and a proven one is only shown. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The limit of two delivered notes without an answer stays, and one question a day is the most. The repeat of letters still leaves a saved letter alone, so no letter is typed by both. A receipt is never refused and a notice is never answered, so two agents cannot answer each other without end.
6. **External surfaces:** Telegram: at most two messages in one note hour, one question and one note; A letter in the window of a session, in the usual form; The answer of a send, the receipts of a conversation and the signed-in health answer, all read by agents.
7. **Multi-machine posture:** The answer is written to the card, which all machines share; the machine that leads closes the project. Every machine takes up only its own letters. The machine that holds the connection to the relay records a refusal.
8. **Rollback cost:** revert the commit, or one member's files. The long list of finished projects comes back. Letters a restart catches stay behind again. The notices are dropped again; the added table stays unread.

## Framework generality

The question about finished projects does not depend on an engine. The letters between sessions are the same for every engine. The notice of a refusal is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The question about finished projects, joined with main, on 27 December 2026: without the change but with the new tests 174 of 201 cases of the five test files pass and exactly the 27 planned ones fail. With it all 892 cases of the 38 named files pass; 10 more are switched off in main itself.
- The letters a restart caught, joined with main, on 27 December 2026: without the repair but with the new tests 69 of 71 cases of the two test files pass and exactly the two planned ones fail. With it all 1810 cases of the 95 named files pass; 1 more is switched off in main itself.
- The refused messages, joined with main, on 27 December 2026: without the repair but with the new tests 127 of 135 cases of the eight test files pass and exactly the eight planned ones fail; one of these files tests a new source file and does not load there. With it all 3282 cases of the 226 named files pass; 4 more are switched off in main itself.

## 6b. Operator-surface quality

Each question names one project, quotes the open point in full and shows two buttons. No page is added for the letters between sessions. No page is added for refused messages.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The question about finished projects comes at most once in 23 hours and at most twice per project without an answer. The letters are taken up once, at the start; nothing repeats. One signed notice for each refused message, never two; a notice is never answered.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The question, its answer and the close stay with the card of the project. The start already looked for letters with an open delivery; it did not see the ones that were only saved. A notice about a refusal already travelled between agents and was dropped at its arrival.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the question about finished projects; one run for the letters between sessions; one run for refused messages), every run completed; every point is answered in the member's record: Checked on 27 December 2026; the points are answered in the record of the change, One completed run on 27 December 2026, three points, all answered in the record of the change, One completed run on 27 December 2026, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: One question per finished project, with Done and Not yet

### Three questions

1. **Harm removed, and how often:** six messages from 2 to 23 December 2026 asked the owner about four to six projects at once, about 1,500 to 1,870 characters each, with "Done" and no "Not yet". No answer to any of them was found.
2. **Smallest change:** one project per message and the two answers its card already has, recorded on that card. No new store, no new list, no new setting.
3. **Left out on purpose:** what the owner types after "Not yet" is not attached to the card, since the card has no field or ready reasons for it. Projects with two or more open points, and points agents can check, are not asked in Telegram when the project has a card. Slack follows as its own change.

### What is known and what is inferred

- Known: the six messages, their size and buttons, from the conversation history.
- Known by reading the code: the project's card already has the question with "Yes, close the project" and "Not yet", its once-only record and its close with a fresh check.
- Inferred: that one project per message and a "Not yet" get more answers. Measure: the share of these questions with an answer within 14 days. Baseline: 0 answers found to 6 messages.
- Measured on 27 December 2026: 27 planned cases fail without the change, and with it all 892 cases of the 38 named files pass.

### What changes

- `src/core/ChiefOfStaffLoop.ts`: the note sends one project question as its own message and the rest as its own note; `telegramTap` answers the two buttons; what the checks could not see goes to the log.
- `src/core/ChiefOfStaffWaitCards.ts`: tells whether the open question of a card may be asked in Telegram, and hands the tap on as that card's answer.
- `src/server/workCardTelegramTap.ts`: writes that answer. It stays the only file that writes the proof of a tap in Telegram.
- `src/core/ChiefOfStaffStore.ts`: finds whether a question went out in the last 23 hours.
- `src/messaging/TelegramAdapter.ts`, `src/commands/server.ts`: the tap may answer with a line for the message.

### 1. Over-block

A finished project with a card, whose open point does not name the owner as its judge, is no longer asked about in Telegram. A project without a card, for example at the limit of open cards, is asked as before, with Done alone. It stays on its card and on the Projects page, so nothing is lost.

### 2. Under-block

A point that names the owner but could be measured is still asked.

### 3. Level-of-abstraction fit

The question, its answer and the close stay with the card. Telegram only shows them.

### 4. Signal vs authority compliance

The owner's Yes given in Telegram now counts for closing on the card. This is no new power: the "Done" button in Telegram already closed projects. The server checks that the tap is the owner's, the proof of it is written in the one file that writes it for work cards, and only the first answer to exactly this open question counts. The project's checks run again before the close.

### 4b. Judgment-point check

Whether a point is the owner's to judge is read from its first words, by the rule the card already uses for its wording, plus "is happy with", "is satisfied with" and "is pleased with". A miss leaves the question on the card, so nothing is lost. The number of passing checks only orders the queue; it proves nothing about a project.

### 5. Interactions

The limit of two delivered notes without an answer stays, and the line that is counted is unchanged, so earlier notes count. One question a day and two notes at most come from the owner's own complaint about too many messages; the 14 days after "Not yet" are the card's existing rule. Within them the question comes back earlier only when the project's list of done points is changed, not when missing work is finished. What agents measured is shown whole; only a message near Telegram's limit of 4,096 characters is shortened, and then it says so and names where the rest is. The cards are now brought up to date before the note, so that the message names the question that stands on the card. Buttons of older messages keep working. After a machine change the note waits one tick (15 minutes), because the cards may still be on their way; otherwise a note without the question would use up the day. A machine that lacks the card or its question answers "tap again in a minute" and leaves the buttons. The buttons name the project by its card id, because a button holds 64 bytes; an id that is still too long is left out instead of cut.

### 6. External surfaces

Telegram: at most two messages in one note hour, one question and one note.

Existing agents get the changed agent text with the update: the last step of the CLAUDE.md migration in `PostUpdateMigrator.ts` rebuilds the feature notes from `src/data/awareness/` every time (read in the code). An agent whose marker lines in that file are damaged keeps the old notes and reports it.

Slack follows as its own change.

### 6b. Operator-surface quality

One decision per message, the open point in full, both answers named. The look at a real phone follows after the installation, before the feature is called done.

### 6c. Delight the user

The message shows what was decided.

### Self-action
At most one question in 23 hours; at most two per project without an answer.

### Simplest robust route
simplestRobustRoute: Required outcome: the owner can answer yes or no where he reads the question, and once. A new kind of card is out: the project's card already holds this question. Failure prevented: a second store of answers that disagrees with the card. Guard: integration cases run the real loop, card and journal.

### 7. Multi-machine posture
The answer is written to the replicated card. The machine that leads closes the project. A machine on the older version does not carry out a Yes given in Telegram; it stays saved until that machine is updated.

### Team posture
Who may see: unchanged. Who may act: unchanged, the owner only.

### 8. Rollback cost
Revert the commit. No data is changed back.

### Seen before

- **Searched:** the three open pull requests and the seventeen waiting changes on 27 December 2026
- **Found:** none touches these messages; the change for answer buttons on plain questions touches the same adapter and joins without conflict
- **Differs:** that change is for questions in a reply; this one is for the Chief of Staff's own question.

### Constitution check

Checked once on 27 December 2026, 11 points. The corrected text and code were not checked again.
- Corrected in the code: measured evidence was cut at 140 characters; it is shown whole now.
- Corrected in the papers: the release note claimed test results; the measure and its baseline, the update path for existing agents and the follow-up for Slack are named.
- Explained, unchanged: the wording rule that names the owner, one question a day, two notes and 14 days, the count of passing checks as order only, the owner's Yes in Telegram.
- Left as it is: a project with two or more open points stays on its card, because one Yes answers one point.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** CODE PASS on 27 December 2026, on a34164ff, after two readings asked for repairs. The joined run then found that this change wrote the proof of a tap in a second place. That was repaired, and another independent reader and the owner of the security rules both passed the repaired code, 269da6bb, on the same day. The second one traced the way of a tap and ran six checks of the answer path with a stand-in board: only a tap on the open question wrote an answer, once.

An independent reader read test head 078502f0 on 27 December 2026. VERDICT: NOT YET. Four findings, all confirmed in the code and repaired: a project without a card was never asked; a machine without the card took open buttons away; a long conversation key gave a dead button; an empty note after a machine change could use up the day. Each has a test case. The test run then found two more faults, both repaired: the message for the owner carried a second line "no new evidence" beside the question, and a project that the owner closed with Done, whose own check then failed and recovered, was never asked about again in Telegram. A second independent reader, No Security Stalls, read the repaired code and found one more: a request to the Chief of Staff that nobody answered would have ended in the log only. It now goes to the owner under "Needs you", with the link to its conversation, and has a case of its own. VERDICT: CODE PASS on 27 December 2026.

## Member: Letters between sessions that a restart caught are handed over

- **Harm:** on 27 December 2026 between 20:08 and 20:28 letters between sessions were saved, but not handed over, because the server stood in another read. After its next start nobody took them up. The start looks only at letters that carry a mark of an open delivery, and the repeat leaves a letter that is merely saved alone until it has expired. The same happens to every letter that a restart catches between saving and typing.
- **Smallest change:** the start of the server now also takes up the letters that were saved in the hour before it and never typed. They go the same way as a new letter, the oldest first. Of letters with exactly the same words from the same sender only the oldest is typed.
- **Left out on purpose:** the letters for all, for another agent or another machine, the ones out of time, and the ones the running server is just sending. A letter whose typing had begun is still reported as unknown and never typed a second time.

### Summary of the change

MessageStore counts a letter in the state sent as unfinished. recoverPendingRelayed in MessageRouter.ts hands over those that are for a named session of this agent on this machine, were saved in the hour before this start and are still in time, the oldest first, under the same claim as every delivery. Of equal letters (same sender, session, subject and text) the oldest goes; the others are closed with the reason, without a notice.

### Decision-point inventory

One, by fixed rules: who the letter is for, when it was saved and whether it was typed. No text is read and no model is asked.

### 1. Over-block

None. No letter that arrived before waits longer now.

### 2. Under-block

A letter older than one hour at the start stays as it is. That is on purpose: after a long standstill most of them have been settled another way.

### 3. Level-of-abstraction fit

Simplest sound route: the recovery that every start already makes, and the store that already says what is unfinished.

### Framework generality

The letters go to the sessions of claude-code, codex-cli, gemini-cli or another framework in the same way as every new letter.

### 4. Signal and authority

None is added. The letters go with the rights they were saved with, through the same checks as a new one. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The repeat still leaves a saved letter alone, so the two cannot meet; the claim keeps one letter with one hand. A report still wakes nobody. A letter to a closed conversation may start it under the limits that hold for every letter.

### 6. External surfaces

A letter in the window of a session, in the usual form.

### 7. Multi-machine posture

Every machine takes up only its own letters: those saved there for a session of the same machine. Letters to another machine have their own repeat, which is unchanged.

### 8. Rollback cost

Revert the commit. Nothing new is stored; the letters then stay behind again as before.

### Conclusion

With real files and a real restart of the store and the router, letters that were only saved arrive once each, the oldest first, and the four kinds that must stay do stay. The start already reads the saved letters once. It now opens in addition those that are saved and not handed over.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each letter ends as delivered, as closed because an equal one goes instead, in the usual repeat with its end, or as refused with the reason to the sender.

### Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts, tests/unit/message-store-start-pass.test.ts. The start already reads the saved letters once. It now opens in addition those that are saved and not handed over.

### Seen before

- **Searched:** what the store counts as unfinished and who asks for it, the recovery at the start, the repeat, the order of saving and typing, and the open changes at the same files.
- **Found:** four places ask for unfinished letters, and each takes only its own kind, so one more kind changes nothing for the others. The mark that a letter is being typed is saved before the first key. So a letter without it was never typed.
- **Not a repeat:** on main the new test finds both letters still lying there after the start.
- **Honest limits:** if the server stands still for more than an hour, the letters from before that hour stay behind as today. The start finds the letters only when its first read of the saved letters has ended, so they may come minutes late. If a sender wrote the same again only after the start, both arrive; equal letters from before it are typed once.

### Constitution check

One completed run on 27 December 2026 at 21:34 Pacific, 113 standards, three possible points:

- **The limit of one hour (Judgment Within Floors):** on purpose. The limit is a fixed floor and not a judgment about the single letter. After a long standstill many old letters would be typed at once into sessions that have gone on in the meantime, and nothing here can tell from the outside which of them is settled. An hour covers a restart and a short stall, the case in which this fault was seen. A model that judges every old letter would put a question that can fail into the start of the server.
- **A letter older than an hour stays unprocessed (Accepted Intake Must Drain):** true, and named in this record as the open side. It is no worse than before: until now no saved and untyped letter was taken up, whatever its age. The letter is not deleted, and it can still be read by its number.
- **Letters with equal words are typed once (Structure Decides Alone Only on an Exact Match):** the match is exact: same sender, same recipient, same subject and same text, all saved within the hour before the start and none of them typed. Whoever reads the oldest one has read every word of the others. A difference of one character keeps both. The later one is not deleted; its record says why it was not typed. A person or session that means a second, separate request in exactly the same words has to send it again after the start.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. The way is right: one more kind of letter counts as unfinished, it goes under the same claim as a new letter, the mark is saved before typing, and no other letter waits for it.
2. First round, returned: the first start with the change would have handed over every letter still lying there, also those settled another way long ago, and could have started closed conversations again with old tasks. Repaired: only letters of the time shortly before the start are taken up.
3. The time was then set to one hour, because a standstill can last longer than a few minutes. A case holds both sides: 59 minutes old goes, 61 minutes old stays.
4. A start of a closed conversation holds up no other letter: it is only begun, and that letter waits in the usual repeat.
5. Added after that, and read on the final base: the oldest goes first, and of letters with the same words from the same sender only the oldest is typed.

Tier 1. Runtime file: src/messaging/MessageStore.ts, src/messaging/MessageRouter.ts. Test file: tests/integration/message-starts-closed-conversation.test.ts, tests/unit/message-store-start-pass.test.ts.

- **Harm removed.** On 27 December 2026 between 20:08 and 20:28 letters between sessions were saved, but not handed over, because the server stood in another read. After its next start nobody took them up. The start looks only at letters that carry a mark of an open delivery, and the repeat leaves a letter that is merely saved alone until it has expired. The same happens to every letter that a restart catches between saving and typing.
- **Smallest change.** The start of the server now also takes up the letters that were saved in the hour before it and never typed. They go the same way as a new letter, the oldest first. Of letters with exactly the same words from the same sender only the oldest is typed.
- **Left out on purpose.** The letters for all, for another agent or another machine, the ones out of time, and the ones the running server is just sending. A letter whose typing had begun is still reported as unknown and never typed a second time.
- **Over-block and under-block.** Over-block: none, nothing is held back. Under-block: a letter older than an hour is not taken up.
- **Failure.** If the saved letters cannot be read, nothing is handed over, as before. A letter that is not typed because an equal one is gets the end failed in its record, with the reason, and the sender is not told. If a session is no longer there, its letter goes into the usual repeat, and the sender hears how it ended.
- **Does the server wait?** None. The start works in the background, and no new letter waits for it.
- **Layer and authority.** None is added. The letters go with the rights they were saved with, through the same checks as a new one. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine takes up only its own letters: those saved there for a session of the same machine. Letters to another machine have their own repeat, which is unchanged.
- **External surfaces.** A letter in the window of a session, in the usual form.
- **Rollback.** Revert the commit. Nothing new is stored; the letters then stay behind again as before.
- LIVE: on with the installation.

### Seen before

- **Searched:** what the store counts as unfinished and who asks for it, the recovery at the start, the repeat, the order of saving and typing, and the open changes at the same files.
- **Found:** four places ask for unfinished letters, and each takes only its own kind, so one more kind changes nothing for the others. The mark that a letter is being typed is saved before the first key. So a letter without it was never typed.
- **Not a repeat:** on main the new test finds both letters still lying there after the start.
- **Honest limits:** if the server stands still for more than an hour, the letters from before that hour stay behind as today. The start finds the letters only when its first read of the saved letters has ended, so they may come minutes late. If a sender wrote the same again only after the start, both arrive; equal letters from before it are typed once.

### Constitution check

One completed run on 27 December 2026 at 21:34 Pacific, 113 standards, three possible points:

- **The limit of one hour (Judgment Within Floors):** on purpose. The limit is a fixed floor and not a judgment about the single letter. After a long standstill many old letters would be typed at once into sessions that have gone on in the meantime, and nothing here can tell from the outside which of them is settled. An hour covers a restart and a short stall, the case in which this fault was seen. A model that judges every old letter would put a question that can fail into the start of the server.
- **A letter older than an hour stays unprocessed (Accepted Intake Must Drain):** true, and named in this record as the open side. It is no worse than before: until now no saved and untyped letter was taken up, whatever its age. The letter is not deleted, and it can still be read by its number.
- **Letters with equal words are typed once (Structure Decides Alone Only on an Exact Match):** the match is exact: same sender, same recipient, same subject and same text, all saved within the hour before the start and none of them typed. Whoever reads the oldest one has read every word of the others. A difference of one character keeps both. The later one is not deleted; its record says why it was not typed. A person or session that means a second, separate request in exactly the same words has to send it again after the start.

### Framework generality

The letters go to the sessions of claude-code, codex-cli, gemini-cli or another framework in the same way as every new letter.

## Member: A refused message between agents is shown as refused

- **Harm:** When one agent writes to another, three things could go wrong without anybody seeing it. The other agent refuses the message: the sender goes on waiting. A message arrives that cannot be opened: it is dropped, and at most one number goes up. A message goes out unencrypted to an agent that is not paired: it may be refused, and the sender is not told.
- **Smallest change:** A refusal the other agent has signed is written beside the message and shown where the sender already looks. Messages that cannot be opened are counted by the sender they name; that name is not proved. A send that went out unencrypted to a known but unpaired agent says so in its own answer.
- **Left out on purpose:** A refusal from an agent that is not paired is not shown, because nothing proves it. The numbers of messages that cannot be opened begin again with each start of the server; the lines in the log stay. Nothing is sent back for a message that cannot be opened, because nothing proves who wrote it.

### Summary of the change

Refused and unreadable messages leave a trace.

### Decision-point inventory

A refusal is shown and never acted on. Attempts, waiting, pairing, trust and repeats stay as they are.

### 1. Over-block

None. No message is refused by this change.

### 2. Under-block

A refusal by an agent without a finished pairing stays unseen. The answer of the send names the missing pairing in that case.

### 3. Level-of-abstraction fit

Simplest sound route: The notice is taken out of the stream where it was dropped until now, and checked in one place. The record lies beside the record of the sent message and goes with it after thirty days.

### Framework generality

The servers write, check and show it, the same for every framework an agent runs on.

### 4. Signal and authority

No authority changes. Only the key of a finished pairing proves a refusal, and a proven one is shown and nothing else. The mark that says an agent understands the notice proves nothing and opens nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If another copy of the same message arrived, that stands first, and the refusal is named as one of a copy. A receipt is never refused, and a notice is never answered.

### 6. External surfaces

None for people. The answer of a send and the receipts of a conversation, both read by agents, and the signed-in health answer.

### 7. Multi-machine posture

The machine that holds the connection to the relay records a refusal. Messages between two agents on one machine are never refused this way.

### 8. Rollback cost

Reverting drops the notices again. The added table stays unread.

### Conclusion

The sender can see what happened to its message. To be looked at after the installation: two agents of our own that are paired: one unencrypted message is refused, and its record must show the refusal with the time. The number of messages that cannot be opened is read once after a day, by sender.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A refusal is kept once per attempt and goes with its message.

### Evidence pointers

tests/unit/threadline/refusal-notice.test.ts, tests/unit/threadline/refuse-downgrade-switch.test.ts, tests/unit/ThreadlineClient-pinned-credential.test.ts, tests/e2e/threadline/pairing-invite-production-path.test.ts. To be looked at after the installation: two agents of our own that are paired: one unencrypted message is refused, and its record must show the refusal with the time. The number of messages that cannot be opened is read once after a day, by sender.

### Seen before

- **Searched:** every place where a message is refused, dropped or fails to open, and every place that shows the state of a sent message.
- **Found:** a notice about a refusal already travels between agents and was dropped at its arrival. The place that shows receipts exists.
- **Changed:** the notice is checked and shown, and it is sent only to an agent that says it understands it.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; each is answered here.

- **Thirty days.** This is no new limit. The refusal lies beside the record of the sent message and leaves with it, as every other fact about that message does today. A refusal that outlived its message would name something nobody can look up.
- **Counted by sender.** Right, and the text now says it: a message that cannot be opened is counted under the sender it names, and that name is not proved. The number is a hint where to look and is used for no decision.
- **The look after the installation.** It has an owner and a day in the work record of this change: the builder sends one unencrypted message between two paired test agents and reads the record, and reads the counts one day later. The tests already show the same way with two real agents over a real relay, so nothing in this record rests on that look.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference and the way of a refused message on 27 December 2026. Identity and Security Levels, also not an author, compared it with the patch it had read before and read the repair.

**Verdict:** CODE PASS on 28 December 2026 on head 4d81ed895f0cb171a8b2280c8a348cddbba0ba40

1. A refusal is shown and never acted on. It counts only with the key of a finished pairing, all seven signed values and a message that really went to that agent.
2. An older agent would have taken each signed notice for a message and could have started a session for it. Repaired: the notice goes only to an agent whose refused message says that it understands it; others get at most one general text an hour.
3. That mark is read once, after the refusal, and changes no trust, key or pairing.

On the same day the change was moved to a newer base. Ladder Operations compared both versions: the added and removed lines are the same.

Four test files were changed after that, one line each. The reader read these lines against the version before: nothing is loosened, and one stand-in of the end-to-end test gets the listener that was missing in it.

On 28 December one more test file was changed in one line: its stand-in for the relay client gets the listener function that every real client has. The reader compared both versions: only this line differs, and no line of the program.

Tier 1. Runtime file: src/threadline/refusalNotice.ts, src/threadline/unreadableMessages.ts, src/threadline/refuseDowngrade.ts, src/threadline/autoAck.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/ThreadlineBootstrap.ts, src/threadline/A2ADeliveryTracker.ts, src/threadline/ThreadlineMCPServer.ts, src/threadline/mcp-http-client.ts, src/server/AgentServer.ts, src/server/routes.ts. Test file: tests/unit/threadline/refusal-notice.test.ts, tests/unit/threadline/refuse-downgrade-switch.test.ts, tests/unit/ThreadlineClient-pinned-credential.test.ts, tests/e2e/threadline/pairing-invite-production-path.test.ts.

- **Harm removed.** When one agent writes to another, three things could go wrong without anybody seeing it. The other agent refuses the message: the sender goes on waiting. A message arrives that cannot be opened: it is dropped, and at most one number goes up. A message goes out unencrypted to an agent that is not paired: it may be refused, and the sender is not told.
- **Smallest change.** A refusal the other agent has signed is written beside the message and shown where the sender already looks. Messages that cannot be opened are counted by the sender they name; that name is not proved. A send that went out unencrypted to a known but unpaired agent says so in its own answer.
- **Left out on purpose.** A refusal from an agent that is not paired is not shown, because nothing proves it. The numbers of messages that cannot be opened begin again with each start of the server; the lines in the log stay. Nothing is sent back for a message that cannot be opened, because nothing proves who wrote it.
- **Over-block and under-block.** Nothing is blocked.
- **Failure.** If a notice cannot be checked, it is dropped as before. If it cannot be written, one line goes to the log and the connection goes on.
- **Does the server wait?** No. Nothing waits for a notice.
- **Layer and authority.** No authority changes. Only the key of a finished pairing proves a refusal, and a proven one is shown and nothing else. The mark that says an agent understands the notice proves nothing and opens nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the connection to the relay records a refusal. Messages between two agents on one machine are never refused this way.
- **External surfaces.** None for people. The answer of a send and the receipts of a conversation, both read by agents, and the signed-in health answer.
- **Rollback.** Reverting drops the notices again. The added table stays unread.
- LIVE: on with the installation

### Seen before

- **Searched:** every place where a message is refused, dropped or fails to open, and every place that shows the state of a sent message.
- **Found:** a notice about a refusal already travels between agents and was dropped at its arrival. The place that shows receipts exists.
- **Changed:** the notice is checked and shown, and it is sent only to an agent that says it understands it.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; each is answered here.

- **Thirty days.** This is no new limit. The refusal lies beside the record of the sent message and leaves with it, as every other fact about that message does today. A refusal that outlived its message would name something nobody can look up.
- **Counted by sender.** Right, and the text now says it: a message that cannot be opened is counted under the sender it names, and that name is not proved. The number is a hint where to look and is used for no decision.
- **The look after the installation.** It has an owner and a day in the work record of this change: the builder sends one unencrypted message between two paired test agents and reads the record, and reads the counts one day later. The tests already show the same way with two real agents over a real relay, so nothing in this record rests on that look.

### Framework generality

The servers write, check and show it, the same for every framework an agent runs on.
