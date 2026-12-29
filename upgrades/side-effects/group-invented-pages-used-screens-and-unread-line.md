# Side-Effects Review — Group: invented pages may name a purchase, a screen is done once used, and unread lines in Chats

**Version / slug:** `group-invented-pages-used-screens-and-unread-line`

**Change class:** correction — corrects: observed: on 28 December 2026 the sign-in profile guard refused a program that takes pictures of invented rows because one row spoke of a purchase, on the same day several changes to pages and messages counted as done although no use of them was written down, and a chat told how many messages were new but not where they begin — surface: the sign-in profile guard before a shell command, the review that decides when a request of a person is done and the conversation history in web Chats

1. **Harm, one per member:** (1) An agent checks a page by taking pictures of it with invented contents. If one of them speaks of a purchase, the guard takes the program for one that spends money and refuses it. This happened once and held up the pictures for another change. (2) The landing of a change counts as proof that a request is done, also for a page or a message people see. Several requests were closed that way with no word that anybody had used the thing. If it does not work, the person who asked is the first to find out. (3) A count tells a person how many messages are new, but not where they begin, so it can be hard to find where to start reading.
2. **Smallest change:** (1) One function in the one place where the refusal is decided, asked only after a spending word was found. LIVE: on with the installation. (2) For a pull request that changed something people see, the landing is no proof. The changed files decide, by the list of screens that exists already, plus the chat channels. LIVE: on with the installation. (3) Chats keeps the read position when a conversation is opened and draws a divider above the first unread message for that visit. LIVE: on with the installation.
3. **Left out:** (1) The list of spending words, the refusal itself and its sentence, the check for tests of human presence, and the reading of registered profiles. (2) Work inside closes by its landing as before. What is done already stays done. No message or card is new, and nobody asks the person to try anything. (3) The existing requests, notifications and read receipts. New arrivals leave the divider in place.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Your agent may now take pictures of invented pages that mention a purchase; anything with a real address is still stopped | group-invented-pages-used-screens-and-unread-line.md | upgrades/side-effects/invented-pages-used-screens-and-unread-line.eli16.md |
| A landed change to something people see closes a request only when a use of it is named | group-invented-pages-used-screens-and-unread-line.md | upgrades/side-effects/invented-pages-used-screens-and-unread-line.eli16.md |
| A chat in the console now shows a line above the first message you have not read | group-invented-pages-used-screens-and-unread-line.md | upgrades/side-effects/invented-pages-used-screens-and-unread-line.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a program for invented pages speak of a purchase, one keeps a request open until somebody used the result, and one marks the first unread message, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the guard a revert does. For the review a revert does. For the divider a revert does.

## Side-effects questions

1. **Over-block:** A program that keeps the name of a markup language in a constant before it uses it is still refused, and so is one that loads code of its own from a second file. A request stays open although the page works, until an agent has opened it. If a computer replies late and a gap remains in the history, the divider stays hidden until the place can be verified.
2. **Under-block:** The guard reads the visible text of a command and of the one script it starts; it does not see a variable set outside, as before. Whoever names a page without really using it closes the request. When the server has no unread count, the saved position may put the divider above a message of the reader.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A narrow allowance inside an existing refusal. It can keep a request open and cannot close one. The page uses the existing read position of the signed-in reader and no other. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The owner still decides about spending; a real address or anything unclear is refused as before. If GitHub does not show the changed files, an opened proof closes nothing in that round and is tried again in the next one. The existing jump to the first new message uses the same place.
6. **External surfaces:** The record of the guard can hold one more word in its field for the decision; The list of open requests that agents read, and the daily review; The conversation page of the console shows one line more.
7. **Multi-machine posture:** Each machine gets the new guard with its own update. The review runs on one machine at a time, as before. Messages from another machine count for the place of the divider, and a gap in the history hides it.
8. **Rollback cost:** revert the commit, or one member's files. The next update writes the guard as it was; rows with the new word stay in the record and disturb nothing. No stored data changes; requests that stayed open are looked at again in the next review. The divider disappears; no stored data changes.

## Framework generality

The same generated guard runs before a shell command in claude-code and codex-cli. The review runs in the server and is the same for every framework. The page shows conversations the same way, whatever engine answers.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The guard, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.
- The review of requests, on 28 December 2026: exactly the six planned cases fail without the change, and all pass with it.
- The divider in Chats, on 28 December 2026: exactly the eight planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes. One line in the history of a chat.

## 6c. Delight the user

You see at once where to read on, and done means that somebody has used it.

The pictures come from a real browser with invented content.

A chat with two unread messages, 1280 points wide:

- Before: upgrades/side-effects/shots/first-unread-message/before-1280-middle.png
- After: upgrades/side-effects/shots/first-unread-message/after-1280-middle.png

The same chat, 390 points wide:

- Before: upgrades/side-effects/shots/first-unread-message/before-390-middle.png
- After: upgrades/side-effects/shots/first-unread-message/after-390-middle.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats. The review runs as often as before and closes less. No request, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The allowance is read from the addresses in the text, not from a list of programs. The list of screens stood in the commit check and is used here too. The jump to the first new message existed; the place itself was not marked.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the guard; one run for the review of requests; one run for the divider in Chats), every run completed; every point is answered in the member's record: One completed run for the guard on 28 December 2026 with three possible points, all are answered in its record, One completed run for the review of requests on 28 December 2026 with four possible points, all are answered in its record, One completed run for the divider on 28 December 2026 with three possible points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/first-unread-message/before-1280-middle.png, upgrades/side-effects/shots/first-unread-message/after-1280-middle.png, upgrades/side-effects/shots/first-unread-message/before-390-middle.png, upgrades/side-effects/shots/first-unread-message/after-390-middle.png. Before, the chat says 2 new since your last visit and shows four messages without a mark. Now one line with the words Unread messages stands between the second and the third message, above the first of the two new ones. Everything else is the same, and nothing is cut off at either width.

## Member: A program that takes pictures of invented pages may contain the word purchase

- **Harm:** An agent checks a page by taking pictures of it with invented contents. If one of these contents speaks of a purchase, the guard takes the program for one that spends money and refuses it. The work stops, and the only way on is a question to the owner about money that nobody wants to spend. This happened once on 28 December 2026 and held up the pictures for another change.
- **Smallest change:** one function in the one place where the refusal is decided, asked only after a spending word was found. The list of words, the check for a human-presence test and every other refusal stay as they are. A longer list of allowed programs or a switch would be more to look after and easier to get wrong.
- **Left out on purpose:** the list of spending words, the refusal itself and its sentence, the check for tests of human presence, the reading of registered profiles, and what the record holds about every other command.

### Summary of the change

SigninProfileGuard.ts: before the refusal for a spending word, one function checks whether all visible addresses are invented and nothing is unclear; if so, the command goes on and is recorded as "allowed:isolated-fixture".

### Decision-point inventory

One, by fixed rules: all visible addresses are invented and nothing is unclear, or the refusal stays.

### 1. Over-block

Less than before. What remains is on purpose: every address that is not written out whole is refused when a spending word stands beside it.

### 2. Under-block

A command can speak of a purchase, show only invented addresses, and get a real one from outside its text, for example through a program it starts. Before this change the word alone would have stopped it. The guard was and is a safety net over visible text; the rule that the owner decides about money holds for the agent in any case.

### 3. Level-of-abstraction fit

Simplest sound route: the generated guard itself, at the place where the refusal is decided.

### Framework generality

No framework difference. The same generated guard runs before a shell command in claude-code and codex-cli; where a framework does not run it today, nothing changes.

### 4. Signal and authority

A narrow allowance inside an existing refusal. The owner’s decision about spending, registered profiles and tests of human presence are untouched. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The check for tests of human presence runs before it and refuses as before. A registered profile found in the text ends the exception.

### 6. External surfaces

No address, no command, no setting. The record of the guard can hold one more word in its field for the decision.

### 7. Multi-machine posture

Each machine gets the new guard with its own update. A machine with an older version refuses as before.

### 8. Rollback cost

Revert the commit. The next update writes the guard as it was. Rows with the new word stay in the record and disturb nothing.

### Conclusion

A word in an invented row no longer stops a program that shows only invented addresses. Everything else that speaks of spending is refused as before. Every use of the exception stands in the record of the guard with its own word, "allowed:isolated-fixture", next to "refused:spending". To be looked at seven days after the installation: every row with one of these two words, by the session that watches over needless refusals.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each command is answered at once. Nothing stays open.

### Evidence pointers

tests/unit/signin-profile-guard.test.ts. Every use of the exception stands in the record of the guard with its own word, "allowed:isolated-fixture", next to "refused:spending". To be looked at seven days after the installation: every row with one of these two words, by the session that watches over needless refusals.

### Seen before

- **Searched:** where the guard decides, every place that installs it, every test that reads it, and who reads its record.
- **Found:** the guard is one generated file. It is written anew with every update, for every agent, so only its generator changes.
- **Also found while trying it:** the first form of this change looked only at the first of two pages that a program opens one right behind the other. It was repaired before any test run, and it has its own case.
- **Honest limit:** the guard reads the visible text of a command and of the one script it starts. It does not see a variable that was set outside, or a program that the script starts. That was so before. The exception does not prove that a program is cut off from the network.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:07 Pacific, 113 standards, three possible points, all answered here.

- **The refusal still rests on a word and an address, not on a judgment (Signal vs. Authority):** right, and not new. Spending money is the owner's decision, and this refusal is the last net under it. The change makes that net narrower in one clear case and widens it nowhere. An agent whose harmless program is still stopped can write its address out in full, or ask the owner as before.
- **The record says "isolated", but only visible addresses were read (Verify the State, Not Its Symbol):** right as a limit, and the record names it twice. The word in the log is the name of the exception, so that its uses can be counted. It is no proof, and the comment in the code says so in plain words. The look seven days after the installation reads every such row.
- **An address put together from variables is refused, although it may be harmless (Judgment Within Floors):** on purpose. From the text alone nobody can tell where such an address leads, and a mistake here would spend the owner's money. A guard at the place where money is really spent would be better, but the program cannot see that place: a payment happens on somebody else's page.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again. Identity and Security read it as well.

**Verdict:** PASS

1. Both sides are right: a program whose visible addresses are all invented goes on, and every refusal that stays has its own case. The list of words and the check for tests of human presence are untouched.
2. The first reading asked for two changes. Ordinary property names such as state.store are no longer taken for a site. The names of three markup languages, which look like addresses, are left out only where they declare a language; anywhere else they count as a real address and are refused.
3. The security reading asked that a missing registry of profiles gives no exception, and that the comment promises no more than a look at visible addresses. Both are in, the first with a case.
4. The builder found a gap in the first form: a page opened right behind an invented one was not looked at. It is repaired and has a case.
5. Limit that stays, and stands in the record: the guard reads visible text and proves no isolation from the network.

Tier 1. Runtime file: src/core/SigninProfileGuard.ts. Test file: tests/unit/signin-profile-guard.test.ts.

- **Harm removed.** An agent checks a page by taking pictures of it with invented contents. If one of these contents speaks of a purchase, the guard takes the program for one that spends money and refuses it. The work stops, and the only way on is a question to the owner about money that nobody wants to spend. This happened once on 28 December 2026 and held up the pictures for another change.
- **Smallest change.** One function in the one place where the refusal is decided, asked only after a spending word was found. The list of words, the check for a human-presence test and every other refusal stay as they are. A longer list of allowed programs or a switch would be more to look after and easier to get wrong.
- **Left out on purpose.** The list of spending words, the refusal itself and its sentence, the check for tests of human presence, the reading of registered profiles, and what the record holds about every other command.
- **Over-block and under-block.** A program that keeps the name of a markup language in a constant before it uses it is still refused, and so is one that loads code of its own from a second file. Both can be written differently, or the owner is asked as before.
- **Failure.** Anything that cannot be read, parsed or placed is refused. A registry of profiles that is missing or broken gives no exception.
- **Does the server wait?** A few comparisons over the text of the command, and only when a spending word was found. Nothing waits for a network.
- **Layer and authority.** A narrow allowance inside an existing refusal. The owner’s decision about spending, registered profiles and tests of human presence are untouched. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the new guard with its own update. A machine with an older version refuses as before.
- **External surfaces.** No address, no command, no setting. The record of the guard can hold one more word in its field for the decision.
- **Rollback.** Revert the commit. The next update writes the guard as it was. Rows with the new word stay in the record and disturb nothing.
- LIVE: on with the installation

### Seen before

- **Searched:** where the guard decides, every place that installs it, every test that reads it, and who reads its record.
- **Found:** the guard is one generated file. It is written anew with every update, for every agent, so only its generator changes.
- **Also found while trying it:** the first form of this change looked only at the first of two pages that a program opens one right behind the other. It was repaired before any test run, and it has its own case.
- **Honest limit:** the guard reads the visible text of a command and of the one script it starts. It does not see a variable that was set outside, or a program that the script starts. That was so before. The exception does not prove that a program is cut off from the network.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:07 Pacific, 113 standards, three possible points, all answered here.

- **The refusal still rests on a word and an address, not on a judgment (Signal vs. Authority):** right, and not new. Spending money is the owner's decision, and this refusal is the last net under it. The change makes that net narrower in one clear case and widens it nowhere. An agent whose harmless program is still stopped can write its address out in full, or ask the owner as before.
- **The record says "isolated", but only visible addresses were read (Verify the State, Not Its Symbol):** right as a limit, and the record names it twice. The word in the log is the name of the exception, so that its uses can be counted. It is no proof, and the comment in the code says so in plain words. The look seven days after the installation reads every such row.
- **An address put together from variables is refused, although it may be harmless (Judgment Within Floors):** on purpose. From the text alone nobody can tell where such an address leads, and a mistake here would spend the owner's money. A guard at the place where money is really spent would be better, but the program cannot see that place: a payment happens on somebody else's page.

### Framework generality

No framework difference. The same generated guard runs before a shell command in claude-code and codex-cli; where a framework does not run it today, nothing changes.

## Member: A landed change to a screen counts as done only after somebody has used it

- **Harm:** a request is done when somebody who did not do the work opened a proof of every part. "The pull request landed" counts as such a proof, also for a page or a message people see. A read of the finished requests on 28 December 2026 found several closed that way, with no word that anybody had used the thing. If it does not work, the person who asked is the first to find out.
- **Smallest change:** for a pull request that changed something people see, "it landed" is no proof. The changed files decide, by the list of screens that exists already, plus the chat channels. A named page or message is a proof as before.
- **Left out on purpose:** work inside closes by its landing as before. What is done already stays done. No question of a model changes, no message or card is new, and nobody asks the person to try anything.

### Summary of the change

The review asks once for each landed pull request which files it changed. If one of them is seen by people, the landing alone closes nothing. The list of screens stands in LiveTestGate.ts and is held equal to the one of the commit check by a test.

### Decision-point inventory

One, by a fixed rule: does a changed file lie on the list of screens or in the chat channels? Whether a request is done is judged by the same model with the same question as before; only "done" is missing among its answers while nobody has used the change.

### 1. Over-block

A request can stay open longer than before, until an agent has used the thing. It is not lost: it stays in the list of open requests and with the session that owns it.

### 2. Under-block

A surface that is on neither list, for example a text for the command line, still closes by its landing. A reader who names a page without using it is not noticed.

### 3. Level-of-abstraction fit

Simplest sound route: the review that decides already when a request is done.

### Framework generality

The review runs in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It can keep a request open. It cannot close one, stop a session, or refuse a change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The opened proofs, the releases and the documents are read as before. Another outcome that can close a request, such as an answered question, leaves the judge its choice; the title of a document or a count on a page never does.

### 6. External surfaces

The list of open requests that agents read, and the daily review.

### 7. Multi-machine posture

The review runs on one machine at a time, as before. Which files a pull request changed is kept in memory only. The new sentence for agents reaches installed ones with the update, through the step that already refreshes this note.

### 8. Rollback cost

Revert the commit. No stored data changes; requests that stayed open are looked at again in the next review.

### Conclusion

With invented requests, a landed change to a screen closes nothing until a page or a message is named. It was seen on 28 December 2026 in a read of the finished requests. The review reads the changed files of a landed pull request once and remembers the answer until the server restarts.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The request closes as soon as a page or a message is named as the proof, or when the person confirms it.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/unit/delight-the-user-gate.test.ts. It was seen on 28 December 2026 in a read of the finished requests. The review reads the changed files of a landed pull request once and remembers the answer until the server restarts.

### Seen before

- **Searched:** the review of requests, its reads, the gate for live tests, the commit check that asks for pictures, and open pull requests on the same files.
- **Found:** the gate for live tests is asked only when a long run says its goal is met; requests close somewhere else. The list of screens stood in the commit check.
- **Reused:** that list, the way GitHub is read already, and the file of opened proofs.
- **Not a repeat:** main closes such a request; six cases fail without this change.
- **Honest limit:** shown with invented requests. A reader who opens a page without really using it is not noticed.

### Constitution check

One completed run on 28 December 2026 at 14:09 Pacific, 113 standards, four possible points, all four answered.

- **Is a named page a proof that somebody used it (Verify the State, Not Its Symbol)?** Not a complete one, and the record says so. Before this change nothing at all was asked for. Now a session has to open the page or the message and write down which one it was, and that line can be checked by anybody.
- **May a visible change outside the two lists close by its landing (Live-User-Channel Proof Before Done)?** It still can, as before. The lists are the ones the commit check already uses for pages, plus the chat channels. A text for the command line is named as a limit; the rule that a feature is proven in its real channel stays as it is.
- **Can the fixed list hold back work that changed nothing visible (Judgment Within Floors)?** Yes, when a listed file was only tidied up. Then an agent opens the page once and names it. The other side would be to believe a request done that nobody has looked at.
- **Was the reviewer independent (Iterative Audit to Convergence)?** The reviewer had written an earlier form of the idea, and the review says so. The code, the cases and the record come from somebody else, and a third session reads the finished package.

### Second-pass review

**Reviewer:** Constitutional Alignment, a session that wrote the first form of the change, but not this version of the code, the cases or this record, read it on 28 December 2026.

**Verdict:** PASS

1. The first reading found a false word: a released change nobody had used was called "not live yet". It is live. It is shown as in progress now, also when the judge says otherwise or cannot be asked. A case holds that.
2. The change was then laid on another one that keeps the title of a document from closing a request. A document beside a released screen therefore no longer opens the way to "done"; an answered question still does. That difference was read again. PASS.
3. Requests that are done stay done, until the person says something new.
4. When GitHub does not show which files a change touched, an opened proof closes nothing in that round.
5. Nobody asks the person to try anything, and no message or card is new.
6. Six planned cases fail without the change.

Tier 1. Runtime file: src/core/LiveTestGate.ts, src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentReview.ts, src/data/awareness/user-intent-alignment.md, docs/specs/user-intent-alignment.eli16.md. Test file: tests/unit/intent-alignment-review.test.ts, tests/unit/delight-the-user-gate.test.ts.

- **Harm removed.** A request is done when somebody who did not do the work opened a proof of every part. "The pull request landed" counts as such a proof, also for a page or a message people see. A read of the finished requests on 28 December 2026 found several closed that way, with no word that anybody had used the thing. If it does not work, the person who asked is the first to find out.
- **Smallest change.** For a pull request that changed something people see, "it landed" is no proof. The changed files decide, by the list of screens that exists already, plus the chat channels. A named page or message is a proof as before.
- **Left out on purpose.** Work inside closes by its landing as before. What is done already stays done. No question of a model changes, no message or card is new, and nobody asks the person to try anything.
- **Over-block and under-block.** Over-block: a request stays open although the page works, until an agent has opened it. Under-block: whoever names a page without really using it closes the request.
- **Failure.** If GitHub does not show the changed files, an opened proof closes nothing in that round and is tried again in the next one. The judge then decides as before. An installation without GitHub works as before.
- **Does the server wait?** No.
- **Layer and authority.** It can keep a request open. It cannot close one, stop a session, or refuse a change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review runs on one machine at a time, as before. Which files a pull request changed is kept in memory only. The new sentence for agents reaches installed ones with the update, through the step that already refreshes this note.
- **External surfaces.** The list of open requests that agents read, and the daily review.
- **Rollback.** Revert the commit. No stored data changes; requests that stayed open are looked at again in the next review.
- LIVE: on with the installation.

### Seen before

- **Searched:** the review of requests, its reads, the gate for live tests, the commit check that asks for pictures, and open pull requests on the same files.
- **Found:** the gate for live tests is asked only when a long run says its goal is met; requests close somewhere else. The list of screens stood in the commit check.
- **Reused:** that list, the way GitHub is read already, and the file of opened proofs.
- **Not a repeat:** main closes such a request; six cases fail without this change.
- **Honest limit:** shown with invented requests. A reader who opens a page without really using it is not noticed.

### Constitution check

One completed run on 28 December 2026 at 14:09 Pacific, 113 standards, four possible points, all four answered.

- **Is a named page a proof that somebody used it (Verify the State, Not Its Symbol)?** Not a complete one, and the record says so. Before this change nothing at all was asked for. Now a session has to open the page or the message and write down which one it was, and that line can be checked by anybody.
- **May a visible change outside the two lists close by its landing (Live-User-Channel Proof Before Done)?** It still can, as before. The lists are the ones the commit check already uses for pages, plus the chat channels. A text for the command line is named as a limit; the rule that a feature is proven in its real channel stays as it is.
- **Can the fixed list hold back work that changed nothing visible (Judgment Within Floors)?** Yes, when a listed file was only tidied up. Then an agent opens the page once and names it. The other side would be to believe a request done that nobody has looked at.
- **Was the reviewer independent (Iterative Audit to Convergence)?** The reviewer had written an earlier form of the idea, and the review says so. The code, the cases and the record come from somebody else, and a third session reads the finished package.

### Framework generality

The review runs in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: Find the first unread message in Chats

- **Harm:** A count told you how many messages were new, but it could be hard to find where to start reading.
- **Smallest change:** Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.
- **Left out on purpose:** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### Summary of the change

Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.

### Decision-point inventory

- Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.
- The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### 1. Over-block

If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.

### 2. Under-block

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### 3. Level-of-abstraction fit

Simplest sound route: Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.

### Framework generality

The conversation history in web chats.

### 4. Signal and authority

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### 6. External surfaces

Look for “Unread messages” when you open a chat. If the first new message is farther back, choose Earlier messages to load that part of the conversation.

### 6b. Operator-surface quality

People opening Chats first see "Unread messages" above the first unread message. If the older part has not loaded, choose "Earlier messages" to bring it into view. The marker is text, so its meaning does not depend on color.

### 6c. Delight the user

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place. With four invented messages and three alternating opens per version, the median time until all four appeared was 35 ms in both versions at 390 pixels and went from 39 to 40 ms at 1280 pixels. This small sample measures rendering with simulated replies.

Before: upgrades/side-effects/shots/first-unread-message/before-390-middle.png

After: upgrades/side-effects/shots/first-unread-message/after-390-middle.png

Before: upgrades/side-effects/shots/first-unread-message/before-1280-middle.png

After: upgrades/side-effects/shots/first-unread-message/after-1280-middle.png

### 7. Multi-machine posture

If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Look for “Unread messages” when you open a chat. If the first new message is farther back, choose Earlier messages to load that part of the conversation. With four invented messages and three alternating opens per version, the median time until all four appeared was 35 ms in both versions at 390 pixels and went from 39 to 40 ms at 1280 pixels. This small sample measures rendering with simulated replies.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### Evidence pointers

tests/e2e/dashboard-read-markers-alive.test.ts, tests/integration/mobile-unread-messages.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts. With four invented messages and three alternating opens per version, the median time until all four appeared was 35 ms in both versions at 390 pixels and went from 39 to 40 ms at 1280 pixels. This small sample measures rendering with simulated replies.

### Seen before

A count told you how many messages were new, but it could be hard to find where to start reading.

### Constitution check

The review checked 113 standards and raised three points.

The marker represents the first server position after the recorded read boundary. It does not establish who wrote the next message or whether a person saw it. When a count is unavailable this can include a message sent by the reader. The existing jump action uses the same boundary. A zero count suppresses the divider.

Team posture. The browser uses the existing read position of the signed-in reader. It holds the opening position in memory for this visit only. No new stored position, cross-reader access or record of message text is introduced.

Simplest robust route. Start with the opening position before reporting a read. Require continuous history up to that position and discard incomplete ranges. Finish when the first unread row is found or the start is reached. No additional request, timer or retry is introduced.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code. Dashboard Makeover opened the screenshots and passed the visual and timing checks.

Claude Builder Four reviewed the code and tried late replies with four read positions. Dashboard Makeover opened the pictures at both widths and measured the opening times. The inspected version d93b25ef and 3774173b have identical changed paths and added and removed lines. No affected file changed between their bases.
Four cases cannot run on the old version because firstUnreadId is new. Four other cases fail on their assertions against the existing Chats page. Only those four demonstrate the missing divider.

Dashboard Makeover compared before-390-middle.png with after-390-middle.png and before-1280-middle.png with after-1280-middle.png. At both widths one divider marked the first unread message. When only the final message was loaded there was no divider. Loading earlier history placed it above the correct message.

Tier 1. Runtime file: dashboard/console/chats.js, chats-model.js and console.css. Test file: tests/e2e/dashboard-read-markers-alive.test.ts, tests/integration/mobile-unread-messages.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts.

- **Harm removed.** A count told you how many messages were new, but it could be hard to find where to start reading.
- **Smallest change.** Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.
- **Left out on purpose.** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.
- **Over-block and under-block.** If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.
- **Failure.** If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.
- **Does the server wait?** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.
- **Layer and authority.** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.
- **External surfaces.** Look for “Unread messages” when you open a chat. If the first new message is farther back, choose Earlier messages to load that part of the conversation.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The conversation history in web chats uses this change after the next update.

### Seen before

A count told you how many messages were new, but it could be hard to find where to start reading.

### Constitution check

The review checked 113 standards and raised three points.

The marker represents the first server position after the recorded read boundary. It does not establish who wrote the next message or whether a person saw it. When a count is unavailable this can include a message sent by the reader. The existing jump action uses the same boundary. A zero count suppresses the divider.

Team posture. The browser uses the existing read position of the signed-in reader. It holds the opening position in memory for this visit only. No new stored position, cross-reader access or record of message text is introduced.

Simplest robust route. Start with the opening position before reporting a read. Require continuous history up to that position and discard incomplete ranges. Finish when the first unread row is found or the start is reached. No additional request, timer or retry is introduced.

### Framework generality

The conversation history in web chats.
