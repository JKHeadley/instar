# Side-Effects Review — Group: a slow computer no longer resends a chat, and resumed Codex mail is confirmed

**Version / slug:** `group-no-chat-twice-and-resumed-codex-mail-confirmed`

**Change class:** correction — corrects: observed: On 31 December 2026 an open chat and the list of names were sent whole again each time one computer was slow for a moment, and once more when it was back.; Letters to a Codex conversation that was resumed two days after it began were never confirmed, although they stood in it. — surface: chats and the list of names in the apps and letters between agents to a resumed Codex conversation

1. **Harm, one per member:** (1) An app asks every few seconds whether an open chat has something new. When one computer needed a moment longer, the server sent the whole chat again although no message was new, and on a slow connection that filled most of the line. (2) Five minutes after a letter is handed to a session, the server looks whether it stands in the conversation. For a conversation resumed days after it began it found no file at all. A letter that was really lost there would have been neither repeated nor reported to its sender.
2. **Smallest change:** (1) The function that marks an answer now also asks whether the reader already has the same answer with that computer there or failed. Then the reader hears that nothing is new. LIVE: after the installation it is counted how much less is sent. (2) The number of a Codex conversation holds the day it began, and another part of the program already reads it there. The look now asks the same function and searches that folder too. LIVE: with the first letter to such a conversation after the installation.
3. **Left out:** (1) The list of conversations also says whether it is complete. That changes while a computer is late, so this list is still sent whole then. (2) A conversation whose number holds no date is looked for as before. The time limits, the one repeat and the notice to the sender stay.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A chat is not sent again because one computer was slow | group-no-chat-twice-and-resumed-codex-mail-confirmed.md | upgrades/side-effects/no-chat-twice-and-resumed-codex-mail-confirmed.eli16.md |
| A letter to a resumed Codex conversation is confirmed as arrived | group-no-chat-twice-and-resumed-codex-mail-confirmed.md | upgrades/side-effects/no-chat-twice-and-resumed-codex-mail-confirmed.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both look more closely at what is already there before something is done twice or left undone, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the slow moment no setting is added. For the resumed conversation no setting is added.

## Side-effects questions

1. **Over-block:** None; nothing is refused that was allowed before. None; a file counts only when its name ends with the full number of the conversation.
2. **Under-block:** A reader who already has the rows does not hear that a computer is late for as long as it is only late. A failure or a new row comes with the next answer. While a Codex session is running, a missing letter still gives no answer, because the letter is written down only at the end of a step. The repeat and the notice come once the session has ended.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The mark is made from the own answer of each reader, after rights are applied, so two readers with different rights never share one. The look reads files it may read already, and a letter gives no new permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Each question to a slow computer still ends within ten seconds, as an answer or as a failure. When the session has ended and a letter really is missing, the repeat and the notice that exist for all sessions now happen here too.
6. **External surfaces:** The mark of these answers; each app gets each of them whole once after the update; A sending session can get the existing notice about a lost letter for such a conversation.
7. **Multi-machine posture:** The mark is made on the computer that answers. An app that changes to another computer gets a whole answer once if the content differs. Only conversation files on the computer that handed the letter over are read.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the chat is sent whole again at each slow moment. Nothing is stored. After a revert such letters stay unconfirmed again. Nothing is stored.

## Framework generality

The mark is made by the server and is the same for every engine. The resumed conversation concerns Codex only, because only Codex files a conversation under its first day.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- With the new cases on the old program exactly four cases fail. With it 88 cases of the five test files and 3355 cases of 172 near files pass on Linux, with three voice cases skipped there.
- With the new case on the old program exactly that one case fails. With it 1137 cases of 77 files pass on Linux, with three voice cases skipped there, and 149 cases pass on a Mac.

## 6b. Operator-surface quality

No page changes for the slow moment; the same rows stay on the screen. No page changes for the resumed conversation.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The slow moment adds no request and no timer; one answer is compared once more. The look adds no repeat; at most three more folders are listed for each account.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A chat is not sent again because one computer was slow: 2026-12-30 #5709 "A chat with nothing new is no longer sent whole again"; 2026-12-28 #5528 "The chats of a slow computer stay in the list"; 2026-12-30 #5710 "The list of chats names the newest unread message".
  - A letter to a resumed Codex conversation is confirmed as arrived: 2026-12-29 #5667 "The sender of a letter that was given up is told"; 2026-12-27 #5460 "A conversation is known by the topic list too"; 2026-12-28 #5609 "Group: a letter from a Codex session names the session that sent it".
- **Differs:** The moving clock times were already left out of the mark; the change between there and late still made a new one. The look searched only around the last start of the session.

## Constitution check

Checked for each change by 31 December 2026 (one check for the slow moment; one check for the resumed conversation), every run completed; every point is answered in the member's record: One completed check for the slow moment with one remark, taken into the record, One completed check for the resumed conversation, every point answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A chat is not sent again because one computer was slow

### Three questions

1. **Harm removed, and how often:** an app asks again every few seconds whether an open chat has something new. When one computer needed a moment longer, the server sent the whole chat again, and once more when that computer was back, although no message was new. On a slow connection that uses up most of the line. It was seen many times within ten minutes.
2. **Smallest change:** the function that marks an answer now also asks: is this the same answer the reader has, only with one computer still on its way? Then the reader hears "nothing new". The content of an answer does not change.
3. **Left out on purpose:** the list of conversations keeps one difference while a computer is on its way, because it says whether the list is complete. A reader therefore still gets that list whole when a computer is slow for a moment, as today.

### What is known and what is inferred

- While a computer is only late, a reader who already has its rows does not hear that it is late. This can go on over several answers while the computer stays slow. If it really fails, the next answer says so.
- When a failed computer fails for another reason, a reader who asks with the field for waiting computers does not hear the new reason. The apps read that a computer failed and how old its rows are, and not why.
- After the installation every app gets each of these answers whole once, because the marks are new.
- Two computers can hold the same message in a slightly different form. Then the one that answers in time gives the row, the row really changes, and the answer is sent whole.
- The tests show which answers are sent whole. How much less is sent is counted after the installation, with the same questions as before.

### What changes

- **`src/server/conversationPeerPages.ts`, one function:** `sendWithSteadyTag` makes the mark (the ETag) for the list of names, the newest page of a chat and the list of conversations. It now makes it for every such answer, also when all computers are there, so that both can be compared.
- **A computer that is only late, with its last rows in the answer:** the function makes the mark of the same answer once as if that computer were there and once as if it had failed. If the reader holds one of the two, the reader gets the short answer 304. Several late computers are taken together.
- **What moves by itself is left out of the mark:** the order in which computers answered, and the reason for a computer that is named as waiting.
- **A whole answer never carries the mark of another one.** The borrowed mark is only used when the server really answers 304.

As before, a new message, a new name or a changed right gives a whole answer, also while a computer is late. So does a computer that fails, that comes back after a failure, or whose rows are missing.

### 1. Over-block

None. Nothing is refused that was allowed before.

### 2. Under-block

A reader who already has the rows does not hear that a computer is late, for as long as it is only late, also over several answers. The rows are the ones the reader has. Each question to that computer ends within ten seconds, as an answer or as a failure; a new row or a failure is sent with the next answer.

### 3. Level-of-abstraction fit

In the one function that already makes this mark, and not in the three places that use it.

### 4. Signal vs authority compliance

No permission is touched. The mark is made from the own answer of each reader, after rights are applied, so two readers with different rights never share one.

### 4b. Judgment-point check

None. The function compares; it has no limit of time or number of its own.

### 5. Interactions

- **The short wait for a slow computer and the kept rows** stay as they are; this change only looks at the finished answer.
- **The packing of answers** stays: the mark is a weak one, as before.
- **An app that does not send the field for waiting computers** still hears about each missing computer in the field it knows.
- **The apps** already send the mark back. No new version of an app is needed.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

An open chat no longer uses the line for rows the app already has.

### Self-action
none. Nothing runs on its own.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Verify the State, Not Its Symbol: the reader hears "nothing new" only when the rows, the rights and the failed computers of its own answer are the same. Required outcome: a computer that is late for a moment sends no rows again. Failure prevented: a slow line filled with rows the app already has. Guard: the mark of another answer goes out only with a 304, never with rows.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. The mark is made on the computer that answers, from the answer it is about to send. Reason: it means something only for that answer; an app that changes to another computer gets a whole answer once if the content differs.

### Team posture
Who may see: unchanged, decided before the mark is made. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier changes to the mark of these answers, to slow computers and to chats that are sent again
- **Nearest record:** the landed changes #5709 and #5704
- **Found:** #5709 took the moving clock times out of the mark, so a silent computer no longer caused whole answers, and #5704 kept older chats in the list when one computer answers late
- **Differs:** the change between "there" and "late" itself still made a new mark. This change extends the same comparison and adds no second one.

### Constitution check

One run was completed on 31 December 2026, 16:14, with 113 standards checked. One remark:

- **Verify the State, Not Its Symbol:** half taken. Right is that a computer which stays slow can go unmentioned over several answers, not only over one. The paper said one; it now says what happens, here and under the known limits. The behaviour is kept, because nothing the reader sees is out of date by it: the answer is shortened only when the rows, the rights and the failed computers are the same, and each question to a slow computer ends by itself as an answer or as a failure, which is then sent.

Only these sentences of the paper changed after the run. No line of the program changed.

### Second-pass review

**Reviewer:** Reader: App Performance, a session that did not write this change. PASS on the code, 31 December 2026, on head 0ff569a7. Read whole, source and tests. The reader checked the web server own rule for an unchanged answer and found that the function decides exactly as the server does afterwards; that no other place loses a notice (no kept rows, another failed computer, a reader without the field for waiting computers, other rights); and that the order of the waiting computers comes from the list of computers and not from who answered first. The reader ran no tests. The same lines were then carried onto a newer main version; the three files of this change were equal there.

## Member: A letter to a resumed Codex conversation is confirmed as arrived

- **Harm:** five minutes after a letter is handed to a session, the server looks whether it stands in the conversation. If not, it hands the letter over once more, and if that fails too, it tells the sender. For a Codex conversation that was resumed days after it began, the server found no conversation at all. So it could never say that a letter had arrived, and a letter that was really lost there would have been neither repeated nor reported.
- **Smallest change:** The server already knows how to find the day a Codex conversation began: the date is part of its number, and another place in the program reads it there. The check now uses the same function. No setting, no store and no second search is added.
- **Left out on purpose:** A conversation whose number carries no date is looked for as before, around the start of the session. The time limits, the one repeat and the notice to the sender stay as they are.

### Summary of the change

The check whether a letter arrived searched only around the last start of the session. A conversation resumed days later lies in the folder of its first day, so its letters were never confirmed. Tier 1.

### Decision-point inventory

- which day folders are searched for a conversation — invariant; basis: enumerable-domain; evidence: the program files a conversation under the day it began; that day is part of its number, and the days around the start of the session are kept as well.

### A conversation resumed two days later

A Codex conversation begins on Tuesday. On Thursday its session is started again and goes on with the same conversation. A letter comes in on Thursday. The conversation file still lies in the folder of Tuesday. The server used to look only in the folders of Wednesday to Friday and found nothing. Now it looks in the folder of Tuesday too and sees that the letter has arrived.

### 1. Over-block

Nothing is refused or held back. The search looks in at most three more day folders, and a file counts only when its name ends with the full number of the conversation.

### 2. Under-block

If the number carries no date and the session was resumed later, the letter stays unconfirmed, as today. While a Codex session is running, a missing letter still gives no answer, because Codex writes a waiting letter into the file only at the end of its step. The repeat and the notice come once the session has ended, as today.

### 3. Level-of-abstraction fit

In the one function that finds the conversation file for this check. The check itself and what follows from it are not touched.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

When the session has ended and the letter really is missing, the repeat and the notice that exist for all sessions now happen there too. A letter that stands there is marked as arrived and is never repeated.

### 6. External surfaces

Nothing new is shown or sent to a person. A sending session can now get the existing notice about a lost letter for such a conversation as well.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen, message or button changes

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The conversation file lies on the computer that runs the session, and that computer does the check, as before. The result goes back to a sender on another computer the existing way.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 3 findings. One changed the text, none changed a line of the program.

- Judgment Within Floors, the five minutes and the one repeat: both exist today for all sessions and this change does not touch them. It only makes the look possible where it found nothing before.
- Verify the State, Not Its Symbol, the newest copy of a conversation could be an incomplete one: the rule that the newest copy counts exists today. A copy that was not written to since the letter was handed over gives no answer, and no letter is repeated because of it. The same holds for a Codex session that is still running.
- No Deferrals, the text promised a look at the first real letter: right for this paper. The sentence is out. The look after the installation is recorded as a task of its own.

### Conclusion

The check finds a resumed Codex conversation by the day on which it began.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no repetition of its own. The existing check hands a missing letter over once more at most and then tells the sender.

### Evidence pointers

tests/unit/delivered-means-read.test.ts.

### Seen before

- **Searched:** open and landed changes to the check whether a letter arrived, and other places that look for a Codex conversation file.
- **Found:** the check, the one repeat and the notice to the sender exist. Another place already reads the first day from the number of the conversation.
- **Reused:** that function, and the existing search with its rule that the newest copy counts.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

The code and this package are read together, before the change is issued, by a session that did not write them.

Tier 1. Runtime files: src/messaging/recipientTranscriptRead.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** Five minutes after a letter is handed to a session, the server looks whether it stands in the conversation. If not, it hands the letter over once more, and if that fails too, it tells the sender. For a Codex conversation that was resumed days after it began, the server found no conversation at all. So it could never say that a letter had arrived, and a letter that was really lost there would have been neither repeated nor reported.
- **Smallest change.** The server already knows how to find the day a Codex conversation began: the date is part of its number, and another place in the program reads it there. The check now uses the same function. No setting, no store and no second search is added.
- **Left out on purpose.** A conversation whose number carries no date is looked for as before, around the start of the session. The time limits, the one repeat and the notice to the sender stay as they are.
- **In both cases.** A Codex conversation begins on Tuesday. On Thursday its session is started again and goes on with the same conversation. A letter comes in on Thursday. The conversation file still lies in the folder of Tuesday. The server used to look only in the folders of Wednesday to Friday and found nothing. Now it looks in the folder of Tuesday too and sees that the letter has arrived.
- **Over-block.** Nothing is refused or held back. The search looks in at most three more day folders, and a file counts only when its name ends with the full number of the conversation.
- **Under-block.** If the number carries no date and the session was resumed later, the letter stays unconfirmed, as today. While a Codex session is running, a missing letter still gives no answer, because Codex writes a waiting letter into the file only at the end of its step. The repeat and the notice come once the session has ended, as today.
- **Layer and authority.** In the one function that finds the conversation file for this check. The check itself and what follows from it are not touched. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** When the session has ended and the letter really is missing, the repeat and the notice that exist for all sessions now happen there too. A letter that stands there is marked as arrived and is never repeated.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The conversation file lies on the computer that runs the session, and that computer does the check, as before. The result goes back to a sender on another computer the existing way.
- **External surfaces.** Nothing new is shown or sent to a person. A sending session can now get the existing notice about a lost letter for such a conversation as well.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 3 findings. One changed the text, none changed a line of the program.

- Judgment Within Floors, the five minutes and the one repeat: both exist today for all sessions and this change does not touch them. It only makes the look possible where it found nothing before.
- Verify the State, Not Its Symbol, the newest copy of a conversation could be an incomplete one: the rule that the newest copy counts exists today. A copy that was not written to since the letter was handed over gives no answer, and no letter is repeated because of it. The same holds for a Codex session that is still running.
- No Deferrals, the text promised a look at the first real letter: right for this paper. The sentence is out. The look after the installation is recorded as a task of its own.

### Seen before

- **Searched:** open and landed changes to the check whether a letter arrived, and other places that look for a Codex conversation file.
- **Found:** the check, the one repeat and the notice to the sender exist. Another place already reads the first day from the number of the conversation.
- **Reused:** that function, and the existing search with its rule that the newest copy counts.
