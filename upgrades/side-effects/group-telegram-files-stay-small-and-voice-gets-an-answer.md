# Side-Effects Review — Group: archived messages give their space back, and an unreadable message gets an answer

**Version / slug:** `group-telegram-files-stay-small-and-voice-gets-an-answer`

**Change class:** correction — corrects: observed: 17 of 77 reports of growing files since 2026-11-29 name the store of sent Telegram messages, and on 2026-12-24 138 of the 163 MB of its message table on one machine were empty; and, read in main on 2026-12-24, a voice message, audio file or video sent in Telegram ends without an answer, a notice or a log line, and the new test is red on that code — surface: archiving in the store of sent Telegram messages, and the answer to a Telegram message that cannot be read

1. **Harm, one per member:** (1) The file with an agent's sent Telegram messages grows by about one page of 4 KB for every message, although the text has long been moved to the archive: 17 reports since 29 November 2026, and on one machine 138 of the 163 MB of the message table were empty on 24 December 2026. (2) A voice message, audio file or video sent in Telegram ended without an answer, a notice or a log line; its count is not known, because it left no trace.
2. **Smallest change:** at archiving the row is taken out and put back in its short form, after the archived copy was read back and compared; and one fixed notice in the same topic and one log line, where the message ended silently.
3. **Left out:** making an existing file smaller, turning speech into text on the way through the lifeline, passing on the words under a video, stickers, places and contacts, and a setting. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The archived row goes back in its short form | group-telegram-files-stay-small-and-voice-gets-an-answer.md | upgrades/side-effects/telegram-files-stay-small-and-voice-gets-an-answer.eli16.md |
| One notice and one log line | group-telegram-files-stay-small-and-voice-gets-an-answer.md | upgrades/side-effects/telegram-files-stay-small-and-voice-gets-an-answer.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both concern Telegram messages, and one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** one. A notice is a sent message like any other and is stored and archived in the same way.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** if an archived copy does not match, that round of archiving stops, the messages stay complete, and the next round tries again. The notice refuses nothing.
2. **Under-block:** rows that are already archived stay as they are, so an existing file does not shrink. Words under a video are not passed on, which is why the notice asks for text.
3. **Level of abstraction:** the first change sits in the archiving step itself, the second at the place where the message was dropped.
4. **Signal vs authority:** no new authority. A person who may not write to the agent gets no notice. See docs/signal-vs-authority.md.
5. **Interactions:** the archived copy is read back and compared before a row is taken out. Voice messages that the server can turn into text go the unchanged way.
6. **External surfaces:** four fixed sentences, one for each kind of message. No route, setting or stored format changes.
7. **Multi-machine posture:** each machine archives its own store. The machine that receives a message answers it.
8. **Rollback cost:** revert the commit, or one member's files. No data has to be repaired.

## Framework generality

Framework-agnostic: neither member looks at the program a session runs in; there is no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no loop, timer or retry. One notice for each message a person sent.

## 6b. Operator-surface quality

The notice says what happened and what to do instead, in one plain sentence.

## 6c. Delight the user

Nobody waits any more for an answer to a voice message that never arrived.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** archiving was written to move old texts out of the file; photos and documents already reach the agent.
- **Differs:** no earlier change gave the freed pages back or answered these kinds of message.

## Constitution check

Checked once for each change on 24 December 2026. Archiving: one possible finding about what the evidence proves, answered in its record. Notice: one run, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Archived messages give their space back

Tier 1. Runtime file: src/messaging/telegram-origin/OriginStoreBackend.ts. Test file: tests/unit/telegram-origin/store-retention.test.ts.

- **Harm removed.** The file with an agent's sent Telegram messages grows by about one page of 4 KB for every message, for as long as the message is on record, although the text has long been moved to the archive. 17 reports since 29 November 2026 from several agents, files of 33 to 178 MB. Measured on one machine on 24 December 2026: 138 of the 163 MB of the message table are empty.
- **Smallest change.** When a message is archived, its row is taken out and put back in its short form under the same number, so SQLite can join the half-empty pages and use them for the next messages. Before that the archived copy is read back from the finished file and compared text by text.
- **Left out on purpose.** Making an existing file smaller. The rows that are already archived stay as they are, so the 138 MB on that machine stay empty until those entries reach the end of their time on record, 365 days by default, and a report that measures the size of the file can come again. This change stops the growth. Compacting the file would block sending while it runs and is a separate step.
- **Over-block.** If the archived copy cannot be read back exactly, the messages are not archived in this round and stay complete in the main file. The next round tries again, as after any failed archiving.
- **Under-block.** Rows archived before this change keep their page until their time on record ends, 365 days by default.
- **Data safety.** Removing and putting back happen in one transaction. If the program stops in between, the old rows are there as before. The archived copy is on disk, read back and compared before the transaction begins.
- **Cost.** One extra read of the archive file just written, at most 100 messages or 16 MB in a round, in the store's own worker and not in the server's main thread.
- **Layer and authority.** Storage only; no decision is made. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine archives its own message store, as before. Nothing is sent and no shared record changes.
- **External surfaces.** None. Every message, archived or not, is read as before, with the same number.
- **Rollback.** Revert the commit. No migration or state repair; the form of the stored rows is the same as before.

### Seen before

- **Searched:** the history of the store, open changes that touch it, and the reports about growing files.
- **Found:** the archiving itself, which moves the texts out, and the merging of small archive files. Both work; neither looks at the pages the rows leave behind.
- **Differs:** this change is about the space inside the main file.

### Constitution check

One run on this record, completed, one possible finding.

- **Bug-Fix Evidence Bar.** Right as the record stood: it named the test without saying what it proves. The evidence section now says it: the pages are counted after archiving and again after the next 200 messages, and the case fails without the repair. That the growth stops on real machines is read after the installation and not claimed here.

### Framework generality

The change is framework-agnostic: it concerns a store on disk and has no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** the file with an agent's sent Telegram messages grows by about one page of 4 KB for every message, for as long as the message is on record, although the text has long been moved to the archive. 17 reports since 29 November 2026 from several agents, files of 33 to 178 MB. Measured on one machine on 24 December 2026: 138 of the 163 MB of the message table are empty.
- **Smallest change:** when a message is archived, its row is taken out and put back in its short form under the same number, so SQLite can join the half-empty pages and use them for the next messages. Before that the archived copy is read back from the finished file and compared text by text.
- **Left out on purpose:** making an existing file smaller. The rows that are already archived stay as they are, so the 138 MB on that machine stay empty until those entries reach the end of their time on record, 365 days by default, and a report that measures the size of the file can come again. This change stops the growth. Compacting the file would block sending while it runs and is a separate step.

### Summary of the change

The archiving step of the store of sent Telegram messages takes a row out and puts its short form back, instead of emptying it in place. Tier 1, one runtime file, about fifteen lines.

### Decision-point inventory

One: does the archived copy match. It is a comparison of two texts, no judgment.

### 1. Over-block

A round whose archived copy cannot be read back exactly archives nothing.

### 2. Under-block

Rows archived before this change keep their page until their time on record ends.

### 3. Level-of-abstraction fit

Simplest sound route: no new table and no new job. SQLite joins half-empty pages when a row leaves, never when a row shrinks, so the row has to leave for a moment. A separate table for the long texts would need a migration of every existing store. Compacting the whole file would block sending and would have to be repeated.

### Framework generality

The change is framework-agnostic: it concerns a store on disk and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

Storage only. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No table refers to these rows by a database rule and no trigger watches them. The number of a row, which orders the messages and marks how far archiving has come, is put back unchanged.

### 6. External surfaces

None.

### 7. Multi-machine posture

Machine-local by design: each machine archives its own message store, as before. Nothing is sent and no shared record changes.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Archiving gives the space back it was meant to save.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/telegram-origin/store-retention.test.ts. One case writes 200 messages of real size, archives them, and counts the pages in use: at least 140 of about 200 must be free again. It then writes 200 more, and the file may grow by fewer than 60 pages, so the new messages do use the freed pages. Without the repair this case fails. A second case, a guard and not a proof, fails the writing of the archive and finds the message where it was; it passes without the repair too. The growth on real machines is not proven by a test; it is read after the installation, by the same page count that showed 138 of 163 MB empty.

### Seen before

- **Searched:** the history of the store, open changes that touch it, and the reports about growing files.
- **Found:** the archiving itself, which moves the texts out, and the merging of small archive files. Both work; neither looks at the pages the rows leave behind.
- **Differs:** this change is about the space inside the main file.

### Constitution check

One run on this record, completed, one possible finding.

- **Bug-Fix Evidence Bar.** Right as the record stood: it named the test without saying what it proves. The evidence section now says it: the pages are counted after archiving and again after the next 200 messages, and the case fails without the repair. That the growth stops on real machines is read after the installation and not claimed here.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026 at 10:24 Pacific. It ran neither the type check nor a test.

1. It found no way for a row to be gone without its copy: the file is synced, opened again, its checksum, count and every text compared, and only then the transaction starts. Removing, putting back and naming the archive are one transaction.
2. Nothing relies on the place of the row. Its number, id and time stay, and a number is never given out twice.
3. The limits of the page count are firm enough once the focused runs have shown both numbers.
4. It asked for two sentences, both are in the record: rows archived earlier are not repaired by this change, and the case about a failed archiving is a guard and not a proof.

## Member: A message that cannot be read gets an answer

- **Harm:** a voice message, audio file or video sent in Telegram ended without an answer, a notice or a log line. Its count is not known, because it left no trace; the test for each kind is red on today's main.
- **Smallest change:** one fixed notice in the same topic and one log line, where the message ended silently. No existing setting removes the harm, and none is added.
- **Left out on purpose:** turning speech into text on the lifeline's way, passing on the words under a video, and stickers, places and contacts.

### Summary of the change

The sender of a message that cannot be opened is told so. Tier 1, three runtime files, one branch on each of the two ways in which a message arrives.

### Decision-point inventory

One: which kind of message it is. It is a fixed rule, because Telegram names the kind in the message.

### 1. Over-block

Nothing is refused. Only messages that were dropped before are touched.

### 2. Under-block

If Telegram does not take the notice, the sender hears nothing; the log says so. Words under a video are not passed on. Stickers, places and contacts stay silent.

### 3. Level-of-abstraction fit

The branch stands where the message ended. The texts are in the common list of notices, so they never count as the agent's answer.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Photos, documents, animations, pins and topic names are handled earlier. Voice messages the server receives itself are still turned into text.

### 6. External surfaces

One new kind of Telegram message, only to people who are allowed to write to the agent.

### 6b. Operator-surface quality

No operator surface: no dashboard, approval or sign-in page changes.

### 6c. Delight the user

What a person sees changes in one place, the Telegram chat, and no screen file of ours changes. Before: nothing. After, for a video: "I can't open the video you just sent, so I don't know what is in it. Please send it to me as text." It says first what happened, then what it means, then the one thing to do. It has no internal name and no code in it, and it passes the check for plain notices.

- Screenshots: no visible change — on any screen file of this repository; the new text is one sentence in Telegram's own chat window, quoted above in full

### 7. Multi-machine posture

Machine-local by nature: Telegram gives each message to one receiver, and that computer answers it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Nobody is left waiting for an answer that will never come, and from now on the log shows how often it happens. The proof on a live server follows after the install.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One notice per message a person sent; nothing is repeated or started. No registered class names a message kind that is dropped in silence.

### Evidence pointers

tests/unit/unreadable-kind-notice.test.ts.

### Seen before

- **Searched:** the history of both files, open and merged pull requests about voice messages and the lifeline, and the specs on media in conversations.
- **Found:** the spec on media in the app, and the voice handler of the server's own polling, which tells the session why a voice message could not be read.
- **Differs:** neither covers a voice message that comes through the lifeline, nor audio files and videos on either way.

### Constitution check

One run on these records, completed, five possible violations.

- **Bounded Notification Surface, three videos bring three notices.** True. Each notice answers one message the person sent, so their number is bounded by the sender. Joining them would need a wait and a memory of earlier messages, for a case not seen. Left out and stated above.
- **The Operator Channel Is Sacred, the caption is not passed on.** True, and true before this change. The person now learns that the message was not read. Passing the caption on alone would make the agent answer half a message; that is a separate change.
- **The Person Decides, the person has to write it again.** For a voice message on the lifeline's way this is so. The server can turn speech into text only for messages it receives itself. Passing the file from the lifeline to the server needs a new kind of handover between the two, which is not a correction of this size.
- **Ownership-Gated Side Effects, which computer answers.** Telegram gives each message to one receiver only, and the notice goes out from there, as the existing receipt for text, photos and documents does.
- **A Refusal Stays a Refusal, silence when Telegram does not take the notice.** The log line about the unread message is written before the notice is sent, and a failed send is logged as well. A second try would be a new mechanism.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, read on the exact code of this change. The tests had not run when it was read; they have since run green on the same code.

1. "Who gets the notice on the Lifeline's way: only people on the allowed list, compared as text; an empty list means everybody, as everywhere in the Lifeline."
2. "Can something handled today reach the new branch? No. Topic names, pins, photos and documents (animations carry a document too) return earlier on both ways, on the server's way voice also; the branch begins only where the message ended silently before."
3. "A notice Telegram refuses is caught on both ways, so it cannot hold up the message queue; the four texts do not count as an answer."

The reviewer named five more checks that touch the same notices or the same way in. The check for plain notices ran and passed; the four test files are in the list of this change.

Tier 1. The texts are in src/messaging/userNotices.ts. One branch each is in src/lifeline/TelegramLifeline.ts and src/messaging/TelegramAdapter.ts. Test file: tests/unit/unreadable-kind-notice.test.ts.

- **Harm removed.** A person sends a voice message or a video and hears nothing. They cannot know that nobody received it. How often this happened cannot be counted, because it left no trace. The test for each kind is red on today's main.
- **Smallest change.** One fixed notice in the same topic and one log line, where the message ended silently before.
- **Which setting removes it.** None.
- **Left out on purpose.** Reading these messages: turning speech into text on the lifeline's way would need a change of the route between lifeline and server. Also stickers, places and contacts, which stay silent as before.
- **Two ways in.** A message comes in through the lifeline or through the server's own polling, depending on the computer. The lifeline could open none of the four kinds. The server already turns voice messages into text, so there the notice is only for audio files, videos and video messages.
- **Who gets the notice.** Only people who are allowed to write to the agent. Anyone else gets nothing, as before. An empty list of allowed people means everybody, as in the rest of the lifeline.
- **Caption.** Words written under a video are not passed on either. The notice asks for text, so the sender repeats them.
- **Several at once.** Three videos sent together bring three notices.
- **Over-block.** Nothing is refused. Only messages that were dropped before are touched.
- **Under-block.** If Telegram does not accept the notice, a log line says so and the sender hears nothing, as before.
- **Not an answer.** The four texts are on the list of notices that never count as the agent's own answer, so an open question stays open.
- **Layer and authority.** Fixed texts at the place where the message ended. No judgment and no new authority. See docs/signal-vs-authority.md.
- **Interactions.** Photos, documents, animations, pins and topic names are handled earlier and do not reach the new branch.
- **Multi-machine posture.** Machine-local by nature: the computer that receives the message answers it, and only one receives it.
- **External surfaces.** One new kind of Telegram message to the sender.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of both files, open and merged pull requests about voice messages and the lifeline, and the specs on media in conversations.
- **Found:** the spec on media in the app, and the voice handler of the server's own polling, which tells the session why a voice message could not be read.
- **Differs:** neither covers a voice message that comes through the lifeline, nor audio files and videos on either way.

### Constitution check

One run on these records, completed, five possible violations.

- **Bounded Notification Surface, three videos bring three notices.** True. Each notice answers one message the person sent, so their number is bounded by the sender. Joining them would need a wait and a memory of earlier messages, for a case not seen. Left out and stated above.
- **The Operator Channel Is Sacred, the caption is not passed on.** True, and true before this change. The person now learns that the message was not read. Passing the caption on alone would make the agent answer half a message; that is a separate change.
- **The Person Decides, the person has to write it again.** For a voice message on the lifeline's way this is so. The server can turn speech into text only for messages it receives itself. Passing the file from the lifeline to the server needs a new kind of handover between the two, which is not a correction of this size.
- **Ownership-Gated Side Effects, which computer answers.** Telegram gives each message to one receiver only, and the notice goes out from there, as the existing receipt for text, photos and documents does.
- **A Refusal Stays a Refusal, silence when Telegram does not take the notice.** The log line about the unread message is written before the notice is sent, and a failed send is logged as well. A second try would be a new mechanism.
