# Side-Effects Review — Group: Work goes on when a Codex account is used up, and a request in hand has an owner

**Version / slug:** `group-used-up-accounts-and-requests-in-hand`

**Change class:** correction — corrects: observed: Running Codex sessions stayed refused at their usage limit while another Codex account of the same agent had room.; The daily list of requests nobody has named requests that a running session already had, with a day, because the review could see only cards, promises and project sessions. — surface: a conversation that works in Codex and the daily review of what a person asked for

1. **Harm, one per member:** (1) The server moves a session to another account when its account is used up. For Codex that never happened, because the server did not recognise the line that Codex shows. (2) The same wrong list would have come every day, and the only way to correct it was a new promise, which makes one more card on the work page of the person.
2. **Smallest change:** (1) The watching, the choice of an account and the move with the conversation exist already. Only the recognition of the limit line of Codex was missing. (2) The review already reads one file that sessions write, the one of checked proofs. It now reads a second one beside it in the same way, in which a session names the request it has and until when.
3. **Left out:** (1) A menu under the limit line and other wordings, such as the credit limit of a workspace, are not recognised. A session whose conversation has no number yet cannot be moved and stays as it is today. (2) What makes a request done stays as it is. No card, no promise and no message to a person comes from this file, and requests of a confined place or of a team member are never touched by it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A running Codex session at its usage limit moves to an account with room | group-used-up-accounts-and-requests-in-hand.md | upgrades/side-effects/used-up-accounts-and-requests-in-hand.eli16.md |
| A request that a session holds with a day is not called ownerless | group-used-up-accounts-and-requests-in-hand.md | upgrades/side-effects/used-up-accounts-and-requests-in-hand.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let the agent see something that is there already: an account with room, and a session that has a request in hand, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the limit of Codex no setting is added. For the holder of a request no setting is added. The file itself can be switched off.

## Side-effects questions

1. **Over-block:** The line counts only when it starts at the left edge and no work follows it. The same words in a letter or in the output of a command move nothing. An entry counts only for a session that runs on the computer of the review. If a session on another computer has the request, it can stand on the list for one review although somebody has it.
2. **Under-block:** If the wording of Codex changes, the session stays where it is, as today. The trial with the real program used a stand-in for the model, so nobody has yet seen a real model finish an interrupted task this way. A session can name a day that lies far ahead, and the request stays off the list that long, unless the session stops or the person writes again. An entry that names an ended project fills it in, and every full review asks about it once and takes it away again until the day of the entry is over.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. Only an account of the same program that the agent already uses is chosen. No new right. An entry closes nothing and proves nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The move asks the same questions as for Claude. The first look at a limit asks for a new reading of the account, and the move follows at the next look, about ten minutes later. A request whose project was joined to another one follows it as before. While the list of projects cannot be read, a request keeps its project.
6. **External surfaces:** No screen, message or button changes. The notice that promises a restart after the reset is left out for Codex, because it would not be true; No page, button or message to a person is new. The daily letter about requests nobody has gets shorter.
7. **Multi-machine posture:** A running session and the accounts it can move to live on one computer. The file stays on the computer where the sessions wrote it and counts for a review on that computer. What the review concludes goes to the others as before.
8. **Rollback cost:** revert the commit, or one member's files. For the limit of Codex: revert. No stored record has to be changed. For the holder of a request: switch the file off, or revert. The mark left in a record is then ignored.

## Framework generality

The recognition is added for codex-cli. The one for claude-code stays as it is. The review runs in the server and is the same for every program a session runs in.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly seven of the thirteen new cases fail, and the six that hold already today pass. With it all 13 pass.
- Without the change exactly the eight planned cases of 142 fail. With it all 20186 cases of the 148 named files pass.

## 6b. Operator-surface quality

The limit of Codex has no page. The list of requests looks the same.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The existing rescue looks at most every ten minutes, waits longer after each failed move and rests for 24 hours after five failed moves in a row. Every review reads the file anew. An entry ends by itself with its day, with its session or with a new word of the person.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A running Codex session at its usage limit moves to an account with room: 2026-12-26 #5365 "A message after a usage limit starts the conversation again"; 2026-12-31 #5764 "A session stopped by its usage limit goes on when the limit is over"; 2026-12-26 #5365 "Group: a message after a usage limit starts the conversation again".
  - A request that a session holds with a day is not called ownerless: 2026-12-29 #5636 "A request can also end as replaced, or because its moment has passed"; 2026-12-28 #5539 "A request closes by an opened proof"; 2026-12-28 #5612 "A day more than 24 hours ahead asks what the work waits for".
- **Differs:** The rescue knew the limit line of Claude. This adds the one of Codex, taken from a screen of the real program. The review already read cards, promises, running sessions and the file of checked proofs. This adds who has a request and until when.

## Constitution check

Checked for each change by 1 January 2027 (one check for the limit line; one check for the holder of a request), every run completed; every point is answered in the member's record: One completed check for the limit line with four findings, all answered in the record, and none of them changed the program, One completed check for the holder of a request with six possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A running Codex session at its usage limit moves to an account with room

- **Harm:** when the account of a running session reaches its usage limit, the server moves the session to another account that has room. For Codex that never happened, because the server did not recognise the line that Codex shows. Seen: running conversations stayed refused at the limit while another Codex account had room.
- **Smallest change:** The server already watches for the limit line and already knows how to move a Codex session with its conversation. Only the recognition of the line was missing. No setting, no store and no second way to move a session is added.
- **Left out on purpose:** A menu under the limit line is not recognised, because nobody has kept such a screen yet. Other wordings, such as the credit limit of a workspace, are not recognised either. A session whose conversation has no number yet cannot be moved and stays as it is today.

### Summary of the change

The server did not recognise the limit line of Codex, so a running session stayed refused while another Codex account had room. The line is now recognised and the existing move carries the session over. Tier 1.

### Decision-point inventory

- recognise the limit line of Codex — invariant; basis: enumerable-domain; evidence: the program writes one fixed line; it is compared with a screen kept from the real program, and a line that differs moves nothing.
- say nothing when no account has room — invariant; basis: enumerable-domain; evidence: the existing notice promises that the work carries on by itself after the reset, and a trial showed that a Codex session does not do that.

### A Codex account runs out during the work

A conversation works in Codex when the account reaches its limit. The program refuses the next step. About ten minutes later the session starts again under another account of the agent, with its conversation and with the message that was refused.

### 1. Over-block

The line counts only when it starts in the first column, as Codex itself writes it, and when nothing but indented rows and the empty input box follows. The same words in a letter, in a test or in the output of a command are indented and move nothing.

### 2. Under-block

If the wording of Codex changes, the session stays where it is, as today. If no other Codex account has room, nothing is moved and nobody is told anything new. An old limit line that still stands on the screen after its reset asks for a new reading at most every ten minutes, and nothing moves.

### 3. Level-of-abstraction fit

In the place that already recognises the limit line of Claude. The choice of the account and the move stay where they are.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The move asks the same questions as for Claude: only an account of the same program, never one that is left out, and a protected session is refused before anything is stopped. The first look at a limit asks for a new reading of the account, so the move follows at the next look, about ten minutes later.

### 6. External surfaces

Nothing new is shown or sent. For Codex the notice that promises a restart after the reset is left out, because it would not be true.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen, message or button changes

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: physical-credential-locality. A running session and the sign-ins it can move to live on one computer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 4 findings. None changed a line of the program.

- Judgment Within Floors, the ten minutes: this pause is not new. It is the pause the existing rescue has for every program. The first look finds an old reading and asks for a new one, the second look decides on it. A shorter pause would change Claude too and is left out of this change.
- Framework-Agnostic, words of Codex in the shared file: true, and it was so before. The same file already recognises the limit lines of both programs. Moving them into the adapters would be a larger change without a gain for the person.
- Live-User-Channel Proof, a stand-in took the place of the model: true. The text says what was seen and what was not. The first real case after the installation is read in the session's own log; that is recorded as an open promise with an owner.
- A Refusal Stays a Refusal, no word when no account has room: as today. This change adds no new notice for that case and names it as a limit. The existing notice about the limit promises a restart that Codex does not do, so it is not sent. Nothing that a person was told before is taken away.

### Conclusion

A Codex session at its limit is treated like a Claude session at its limit.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no repetition of its own. The existing rescue looks at a session at its limit at most every ten minutes, waits longer after each failed move, and rests for 24 hours after five failed moves in a row.

### Evidence pointers

tests/unit/usage-wall-codex.test.ts.

### Seen before

- **Searched:** what happens today to a running session at its limit, for Claude and for Codex, and earlier changes to the limit line.
- **Found:** the watching, the choice of an account and the move with the conversation exist for Codex too. Only the line was not recognised.
- **Reused:** all of these. The curved apostrophe in the line was learned from an earlier fault, where an invented line passed a test and the real one did not.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-31 by a session that did not write it. After that only the set-up of one test case was corrected; the program code is the same. The trial with the real program was read by the same session and accepted.

Tier 1. Runtime files: src/monitoring/rateLimitDetection.ts, src/core/UsageWallRescue.ts. Test file: tests/unit/usage-wall-codex.test.ts.

- **Harm removed.** When the account of a running session reaches its usage limit, the server moves the session to another account that has room. For Codex that never happened, because the server did not recognise the line that Codex shows. Seen: running conversations stayed refused at the limit while another Codex account had room.
- **Smallest change.** The server already watches for the limit line and already knows how to move a Codex session with its conversation. Only the recognition of the line was missing. No setting, no store and no second way to move a session is added.
- **Left out on purpose.** A menu under the limit line is not recognised, because nobody has kept such a screen yet. Other wordings, such as the credit limit of a workspace, are not recognised either. A session whose conversation has no number yet cannot be moved and stays as it is today.
- **In both cases.** A conversation works in Codex when the account reaches its limit. The program refuses the next step. About ten minutes later the session starts again under another account of the agent, with its conversation and with the message that was refused.
- **Over-block.** The line counts only when it starts in the first column, as Codex itself writes it, and when nothing but indented rows and the empty input box follows. The same words in a letter, in a test or in the output of a command are indented and move nothing.
- **Under-block.** If the wording of Codex changes, the session stays where it is, as today. If no other Codex account has room, nothing is moved and nobody is told anything new. An old limit line that still stands on the screen after its reset asks for a new reading at most every ten minutes, and nothing moves.
- **Layer and authority.** In the place that already recognises the limit line of Claude. The choice of the account and the move stay where they are. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The move asks the same questions as for Claude: only an account of the same program, never one that is left out, and a protected session is refused before anything is stopped. The first look at a limit asks for a new reading of the account, so the move follows at the next look, about ten minutes later.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: physical-credential-locality. A running session and the sign-ins it can move to live on one computer.
- **External surfaces.** Nothing new is shown or sent. For Codex the notice that promises a restart after the reset is left out, because it would not be true.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 4 findings. None changed a line of the program.

- Judgment Within Floors, the ten minutes: this pause is not new. It is the pause the existing rescue has for every program. The first look finds an old reading and asks for a new one, the second look decides on it. A shorter pause would change Claude too and is left out of this change.
- Framework-Agnostic, words of Codex in the shared file: true, and it was so before. The same file already recognises the limit lines of both programs. Moving them into the adapters would be a larger change without a gain for the person.
- Live-User-Channel Proof, a stand-in took the place of the model: true. The text says what was seen and what was not. The first real case after the installation is read in the session's own log; that is recorded as an open promise with an owner.
- A Refusal Stays a Refusal, no word when no account has room: as today. This change adds no new notice for that case and names it as a limit. The existing notice about the limit promises a restart that Codex does not do, so it is not sent. Nothing that a person was told before is taken away.

### Seen before

- **Searched:** what happens today to a running session at its limit, for Claude and for Codex, and earlier changes to the limit line.
- **Found:** the watching, the choice of an account and the move with the conversation exist for Codex too. Only the line was not recognised.
- **Reused:** all of these. The curved apostrophe in the line was learned from an earlier fault, where an invented line passed a test and the real one did not.

## Member: A request that a session holds with a day is not called ownerless

- **Harm:** the first list of requests nobody has, on 30 December 2026, named requests that a session already had, each with a day. The review had no way to see that, so the same wrong list would have come every day. The only way to tell it was a new promise, and every promise makes one more card on the person's work page.
- **Smallest change:** the review already reads one file that sessions write, the one of checked proofs. It now reads a second one beside it in the same way.
- **Left out on purpose:** nothing changes in what makes a request done. No card, no promise and no message to a person comes from this file. Requests of a confined place and requests of a team member are never touched by it.

### Summary of the change

holder in IntentReads.ts returns the entry of a request when it counts: a running session, a day that is not over in the owner’s time zone, and a time of writing that is not before the last word of the person. applyHolders in IntentReview.ts brings each open request in line with the file before the checks, without a judge: its owner session, and a project where it has none. ownerSessionFor asks the holder first, carried treats a holder like an open promise, and a held request is not asked for a promise. The record keeps one mark, so the end of an entry gives the request back.

### Decision-point inventory

Whether an entry counts is a comparison of dates, a name among the running sessions and a time. No judgment is made from words.

### 1. Over-block

An entry counts only for a session that runs on the machine of the review. If a session on another machine has the request, or the session is just being restarted while the review looks, the request can stand on the list for one review although somebody has it.

### 2. Under-block

A session can write down a day that lies far ahead, and the request stays off the list that long, unless the session stops or the person writes again. An entry that names an ended project fills it in, the review asks about it once and takes it away again, in every full review until the day of the entry is over. That costs at most one more judgment a day for such a request.

### 3. Level-of-abstraction fit

Simplest sound route: who has a request is decided in the one place that already decides it for cards, projects and chats. The file is read beside the file of checked proofs, by the same code.

### Framework generality

Every request a person makes stands in a record. A daily review looks for requests that nobody has: no running session for the project or the chat, and no open card or promise. It sends that list to the Chief of Staff.

### 4. Signal and authority

It gives no new authority. An entry closes nothing, proves nothing and sends nothing to a person. It can only name the session that has an open request and fill in a missing project from the list. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A request whose project was joined to another one follows it as before, also when the project came from an entry. While a list of projects cannot be read, a request keeps its project.

### 6. External surfaces

The daily review and its light pass, the list of requests nobody has, and the letter to a session about its stuck requests.

### 7. Multi-machine posture

The file stays on the machine where the sessions wrote it, like the file of checked proofs, and no address serves it. It counts on the machine that runs the review, for sessions that run there. What the review concludes goes to the other machines as before. After another machine led for a while, its newer conclusion stays and only the holder is put back.

### 8. Rollback cost

"on": false in the file ends it at the next review. Reverting the commit does the same; the mark left in a record is then ignored.

### Conclusion

A request that somebody has, with a day, is no longer reported as one that nobody has. To be looked at two days after the installation: how many requests stand on the list of those nobody has, and how many of them a session holds with a day. The second number must be zero. Counts only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every review reads the file anew, so a restart changes nothing. An entry ends by itself with its day, with its session or with a new word of the person.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts. To be looked at two days after the installation: how many requests stand on the list of those nobody has, and how many of them a session holds with a day. The second number must be zero. Counts only.

### Seen before

- **A session that runs on this machine writes down that it has a request, with a day:** the request leaves the list of those nobody has, and the record names that session.
- **The day is over, the session has stopped, or the person writes about it again:** the request is judged as if nothing had been written. If nobody else has it, it comes back to the list.
- **The entry names a project:** the request gets it only when it has none yet, and only when that project is on the list of projects.
- **The request is stuck:** the session gets the usual letter, and its line says until which day it holds the request. It is not asked for a promise as well.
- **The file is missing, broken or switched off:** everything is as before.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 1 January 2027 at 07:19 Pacific, 113 standards, 6 possible points, all answered here:

- **The file of holders stays on one machine (Always a Multi-Machine Entity):** right as a limit, and it stands under over-block. An entry counts only while its session runs, and the review can see that only for sessions of its own machine. A name from another machine could not be checked, so it would hold a request for a session that may be gone. What the review concludes reaches the other machines as before. The error that remains is a request listed once too often.
- **A running session may have forgotten the request (Verify the State, Not Its Symbol):** right, and that is why an entry never makes anything done. The request stays open, is checked in every review, and can still be called stuck. Then its session gets the letter, which says until which day it holds the request. Only the sentence “nobody has it” goes away.
- **A new word of the person ends the entry (Judgment Within Floors):** on purpose. The session wrote its day before it knew the new words. It can write the entry again as soon as it has read them, and nothing is stopped until then: the request only is judged as if nothing had been written.
- **An entry that names an ended project (Capacity Safety — No Unbounded Self-Action):** right, and it stands under under-block. It costs at most one judgment for that request in a full review, inside the daily limit for such judgments, and it ends with the day of the entry or when the entry is corrected.
- **A missing or broken file (Nothing that mattered is silently lost):** the request then stands on the list of those nobody has, which goes to the Chief of Staff every day. So the loss shows itself in the place where somebody looks. The request and its words are not in this file and cannot be lost with it.
- **Requests of team members (An Instar Agent Always Serves a Team):** the list of requests nobody has holds only requests of the owner, before this change and after it, so a member's request was never listed wrongly there. A member's request always belongs to the session of the member's own chat, and that rule stays.

### Second-pass review

**Reviewer:** Claude Builder Three, not the author.

**Verdict:** CODE PASS on January 1, 2027, on 3c13eff1db037aa1ed068571646c1afbfebef78e.

**First reading.** The reviewer returned the first version with one point. After another machine had led the review, the holder was put back on top of this machine's own old record, and the newer conclusion of the other machine was lost. The newest record of any machine is used now, and a case covers it.

**Reading on the newest release.** The reviewer compared its own lines by program with the version it had passed. They are equal except for two lines of the letter to a session, where the words of both changes stand. The reviewer also tried entries that name a joined, an ended and an active project against the new project rules, with invented data. The one thing found, one more judgment a day for an entry that names an ended project, stands in this record under under-block.

**Meaning.** The owner of the request record read the difference and the tests and confirmed the four rules: an entry holds like an open promise, its session comes first, a project is only filled in, and the hold ends by itself. This is a reading of the code and its meaning. The test runs are separate.

Tier 1. Runtime file: src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentRecords.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/intentAlignment/types.ts, src/data/awareness/user-intent-alignment.md. Test file: tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** The first list of requests nobody has, on 30 December 2026, named requests that a session already had, each with a day. The review had no way to see that, so the same wrong list would have come every day. The only way to tell it was a new promise, and every promise makes one more card on the person's work page.
- **Smallest change.** The review already reads one file that sessions write, the one of checked proofs. It now reads a second one beside it in the same way.
- **Left out on purpose.** Nothing changes in what makes a request done. No card, no promise and no message to a person comes from this file. Requests of a confined place and requests of a team member are never touched by it.
- **Over-block and under-block.** Over-block and under-block: when an entry counts.
- **Failure.** If the file cannot be read, no request is held. The review goes on as before this change, so a request can be listed once too often, never once too little.
- **Does the server wait?** Nobody waits. The review reads one more small file on this machine. No model is asked, no program is started and no other machine is called for it.
- **Layer and authority.** It gives no new authority. An entry closes nothing, proves nothing and sends nothing to a person. It can only name the session that has an open request and fill in a missing project from the list. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The file stays on the machine where the sessions wrote it, like the file of checked proofs, and no address serves it. It counts on the machine that runs the review, for sessions that run there. What the review concludes goes to the other machines as before. After another machine led for a while, its newer conclusion stays and only the holder is put back.
- **External surfaces.** The daily review and its light pass, the list of requests nobody has, and the letter to a session about its stuck requests.
- **Rollback.** "on": false in the file ends it at the next review. Reverting the commit does the same; the mark left in a record is then ignored.
- LIVE: on with the installation; it does something as soon as the file exists

### Seen before

- **A session that runs on this machine writes down that it has a request, with a day:** the request leaves the list of those nobody has, and the record names that session.
- **The day is over, the session has stopped, or the person writes about it again:** the request is judged as if nothing had been written. If nobody else has it, it comes back to the list.
- **The entry names a project:** the request gets it only when it has none yet, and only when that project is on the list of projects.
- **The request is stuck:** the session gets the usual letter, and its line says until which day it holds the request. It is not asked for a promise as well.
- **The file is missing, broken or switched off:** everything is as before.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 1 January 2027 at 07:19 Pacific, 113 standards, 6 possible points, all answered here:

- **The file of holders stays on one machine (Always a Multi-Machine Entity):** right as a limit, and it stands under over-block. An entry counts only while its session runs, and the review can see that only for sessions of its own machine. A name from another machine could not be checked, so it would hold a request for a session that may be gone. What the review concludes reaches the other machines as before. The error that remains is a request listed once too often.
- **A running session may have forgotten the request (Verify the State, Not Its Symbol):** right, and that is why an entry never makes anything done. The request stays open, is checked in every review, and can still be called stuck. Then its session gets the letter, which says until which day it holds the request. Only the sentence “nobody has it” goes away.
- **A new word of the person ends the entry (Judgment Within Floors):** on purpose. The session wrote its day before it knew the new words. It can write the entry again as soon as it has read them, and nothing is stopped until then: the request only is judged as if nothing had been written.
- **An entry that names an ended project (Capacity Safety — No Unbounded Self-Action):** right, and it stands under under-block. It costs at most one judgment for that request in a full review, inside the daily limit for such judgments, and it ends with the day of the entry or when the entry is corrected.
- **A missing or broken file (Nothing that mattered is silently lost):** the request then stands on the list of those nobody has, which goes to the Chief of Staff every day. So the loss shows itself in the place where somebody looks. The request and its words are not in this file and cannot be lost with it.
- **Requests of team members (An Instar Agent Always Serves a Team):** the list of requests nobody has holds only requests of the owner, before this change and after it, so a member's request was never listed wrongly there. A member's request always belongs to the session of the member's own chat, and that rule stays.

### Framework generality

Every request a person makes stands in a record. A daily review looks for requests that nobody has: no running session for the project or the chat, and no open card or promise. It sends that list to the Chief of Staff.
