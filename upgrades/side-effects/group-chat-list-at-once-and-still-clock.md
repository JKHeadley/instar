# Side-Effects Review — Group: the chat list opens at once, and a reading test does not race the clock

**Version / slug:** `group-chat-list-at-once-and-still-clock`

**Change class:** correction — corrects: observed: on 27 December 2026 the chat list over all machines took 2.02, 2.01 and 2.01 seconds in three reads, 0.015 seconds of it on the machine that was asked, because one silent machine holds up every refresh; on 27 December 2026 a test of reading in older messages was red beside a change that does not touch it, because it ran on the real clock — surface: the first page of the chat list over all machines and one test of the reading in of older messages

1. **Harm, one per member:** (1) The chat list over all machines waits for every machine, each up to two seconds. On 27 December 2026 three reads took 2.02, 2.01 and 2.01 seconds, while the asked machine itself needed about 0.015 seconds. (2) A test of the reading in of older messages was red on 27 December 2026 beside a change that does not touch it. The reader stops after one second, and this test wants everything read at once and ran on the real clock. Seen once.
2. **Smallest change:** (1) The server keeps the last good first page of each other machine in memory. A machine that is not back after a short wait is shown from that page, and its request goes on in the background and renews the page. LIVE: on with the installation. (2) The clock of this one case stands still. One line and its comment, in a test only.
3. **Left out:** (1) A later page, a page of more than 50 rows and opening a chat wait for every machine as before. When all machines answer in time, the answer is the same as today. (2) The limit in the reader. Whether one second is the right length is another question; no other case was changed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The chat list no longer waits for a silent machine | group-chat-list-at-once-and-still-clock.md | upgrades/side-effects/chat-list-at-once-and-still-clock.eli16.md |
| A test of reading in older messages does not depend on the speed of the machine | group-chat-list-at-once-and-still-clock.md | upgrades/side-effects/chat-list-at-once-and-still-clock.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the chat list open without waiting for a silent machine, and one keeps a test of reading in older messages from failing on a busy machine, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the chat list a revert does. For the reading test a revert does.

## Side-effects questions

1. **Over-block:** None for the chat list; nothing is refused. None for the reading test.
2. **Under-block:** A remembered row of the chat list can be up to 24 hours old while its machine is silent; the list then says that it is not complete. If the reading itself became slow, this case would not say so; it never was a test of speed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may see a chat is decided at every read by the same check as before. The reading test touches no permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Who may see a chat, deletion, hidden chats, pins and read marks are applied at every read, also to remembered rows. The apps need no update. The next case, which reaches the limit on purpose, keeps its own clock.
6. **External surfaces:** The first page of the chat list over all machines answers sooner; an app that asks for it also learns which machine is still answering; None for the reading test; no product file changes.
7. **Multi-machine posture:** Each machine keeps its own memory of the others for the chat list, only while it runs; nothing is copied between machines. The reading test stores and shares nothing.
8. **Rollback cost:** revert the commit, or one member's files. The chat list waits for a silent machine again; the remembered pages are only in memory. The reading test runs on the real clock again.

## Framework generality

The chat list is read by the apps from the server and is the same on all frameworks. The reading test is test code only and the same for all frameworks.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The chat list, joined with main, on 27 December 2026: without the repair 15 of 23 cases of the three test files pass and exactly eight fail; the unit file does not load there, because it tests a new source file. With it all 1261 cases of the 77 named files pass, none skipped. The waiting times were tested with a clock of the test and a second small server, not between real machines.
- The reading test, on 27 December 2026: the whole list of 13 test files with 227 cases is green on Linux machines, and the changed file and two more are green on a Mac mini, none skipped.

## 6b. Operator-surface quality

The chat list has no new words on any screen; it opens sooner. The reading test shows nothing on a screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A machine is asked only when somebody reads the chat list, at most once in 30 seconds while it is silent. The reading test starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list asked every machine at every read; now it also remembers the last good page of each. The case beside it already set its own clock; this one now does the same.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the chat list; one run for the reading test), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, nine possible points, all answered in the record of the change, One completed run on 27 December 2026, one possible point, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The chat list opens at once when a machine is silent

- **Harm:** the chat list over all machines waits for every machine, each up to two seconds. On 27 December 2026 three reads took 2.02, 2.01 and 2.01 seconds, while the asked machine itself needed about 0.015 seconds. One silent machine costs every refresh of every app the full two seconds.
- **Smallest change:** the server keeps the last good first page of each other machine in memory. A machine that is not back after a short wait is shown from that page, and its request goes on in the background and renews the page.
- **Left out on purpose:** a later page, a page of more than 50 rows and opening a chat wait for every machine as before. When all machines answer in time, the answer is the same as today. Nothing is written to disk, and after a restart the memory is empty.

### Summary of the change

The new module conversationPeerPages.ts holds the last good page for each machine and question and decides how long a read waits. mobileConversationRoutes.ts splits the single request out of fetchPeers and uses it both in the old way and with the module. The checks on what comes back are unchanged; what a machine said about unread chats after its page is now a value of the page and counts only while it is fresh. Remembered rows come last in the merge, a chat this machine holds itself is taken from here, and deletion, access, hidden chats, pins and read marks are applied at every read.

### Decision-point inventory

One, by fixed rules: whether a machine was silent or answered. A time limit, no connection or a server error of the 5xx kind is silence. Everything else is an answer. No model is asked.

### 1. Over-block

Nothing is refused by this change. A machine that refuses, or whose address is no longer allowed, loses its remembered page, so its rows are missing as they are today.

### 2. Under-block

A change made on a silent machine is not seen until it answers. A machine that always needs more than half a second is shown from its answer to the read before. A chat that was closed on a silent machine can stand in the list for up to a day.

### 3. Level-of-abstraction fit

Simplest sound route: the server, because the apps already installed get faster without an update. A memory in each app would have to be built three times and would not know about deletions on the server.

### Framework generality

No framework difference. The list is read by the apps from the server; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who may see a chat is decided at every read by the same check as before, also for remembered rows. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The installed Mac app takes an empty list of failed machines as complete. A machine that is only late, and whose remembered rows are in the answer, is therefore not listed there; a machine that was silent, that refused, or whose rows are missing always is. In every one of these cases the answer says that it is not complete. A long page and every later page never use remembered rows, because the browser refuses an incomplete answer there.

### 6. External surfaces

GET /mobile/conversations with scope=pool. Apps of today see their present fields only. An app that adds waiting=1 also gets pool.waiting with the machine, answering or failed, and the time of the rows shown, and pool.readAgainMs while a machine is still answering.

### 7. Multi-machine posture

Each machine keeps its own memory of the others, only while it runs. Nothing is copied between machines, and the owner of a row stays the machine that sent it.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

### Conclusion

A silent machine no longer holds up the first page of the chat list. Its rows stay visible, each of them is checked again at every read, and an answer that came in time is used exactly as before. At most one running request for each machine and question, however often the list is read. A silent machine is asked again after 2, 4, 8, 16 and at most 30 seconds, so there are fewer requests than before. The memory holds at most 64 pages and 8 MB. A dead address of a machine is reported as failed after ten seconds and at growing distance, before after two seconds at every refresh; the change to another address of the same machine can come later, while its remembered rows stand.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The answer of the late machine renews the page by itself, and the first good answer ends every pause. Pages of a machine that left the group are dropped at the next read.

### Evidence pointers

tests/unit/conversation-peer-pages.test.ts, tests/integration/conversation-list-pins.test.ts, tests/e2e/conversation-list-pins-alive.test.ts. At most one running request for each machine and question, however often the list is read. A silent machine is asked again after 2, 4, 8, 16 and at most 30 seconds, so there are fewer requests than before. The memory holds at most 64 pages and 8 MB. A dead address of a machine is reported as failed after ten seconds and at growing distance, before after two seconds at every refresh; the change to another address of the same machine can come later, while its remembered rows stand.

### Seen before

- **Searched:** every caller of the function that asks the other machines, the reads of the three apps, the tests of the list and the open changes at the same file.
- **Found:** the list, opening a chat, and two Telegram reads wait in the same way. Only the first page of the list is changed here; the module takes a path and a question, so the others can use it.
- **Not a repeat:** no part of the program keeps an answer of another machine for the chat list; eight cases fail without this change.
- **Honest limit:** the waiting times are tested with a clock of the test and with a second small server, not between real machines. To be looked at after the installation: ten reads before and after.

### Constitution check

One completed run on 27 December 2026 at 16:03 Pacific, 113 standards, nine possible points:

- **A silent machine is missing from the failed list (Verify the State, Not Its Symbol):** this rested on an unclear sentence, now corrected. A silent machine is always in the failed list, with or without remembered rows. Only a machine that is still answering, and whose remembered rows are shown, is left out there, and the answer says at the same time that it is not complete.
- **The limit of 50 rows (Judgment Within Floors):** 50 is the page size of the browser page in use. For any longer page it refuses an answer that is not complete, so a remembered page would be thrown away there. The number is taken from that code, not chosen.
- **One day (Judgment Within Floors):** a fixed end keeps rows of a machine that is gone for good from standing for ever. After it the machine is named as missing, exactly as today.
- **64 pages (Judgment Within Floors):** a page belongs to one machine and one reader. 64 is far above what the group of machines and its readers need, and a page dropped too early costs one ordinary wait.
- **The waiting times (Judgment Within Floors):** measured on 27 December 2026, healthy machines answered in 0.05 and 0.33 seconds, the second one under full load; half a second lies above both. A machine that needs 450 milliseconds and has a remembered page stays visible. Without a page and after two silences it is missing in one read, is named, and is there in the next. That is tested.
- **Asks a silent machine without end (No Unbounded Loops):** there is no loop. A machine is asked only when somebody reads the list, at most once in 30 seconds while it is silent. Before it was asked at every read.
- **No common limit for running requests (Bounded Blast Radius):** one request for each machine and question, ended after ten seconds. Before, every single read started its own, so there are never more than today.
- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The code runs in the real server with a second server over HTTP. The time on the installed version can only be measured after the installation.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: ten reads before and after, with and without the new field, and a series while a machine is silent.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. Who calls it: the chat list of the browser page, the Mac app and the iPhone app at every refresh, and agents with the token of the server. Only the first page over all machines with at most 50 rows takes the new way.
2. Before the code was written the reader asked for eight points, among them: a healthy slow machine is never named as failed, only the first page is remembered, a refusal drops the page at once, a read mark set since the page counts, and a chat held here is never replaced by a remembered copy. All eight were found in the code.
3. Remembered rows are kept before any check of rights. Access, deleted and hidden chats and pins are asked at every read, and the page of one reader is never used for another.
4. The list of machines comes from the registry and not from who is online, so a sleeping machine keeps its page and a machine that left the group loses it.
5. After the first pass two limits became an argument of the module, and a machine without a page that was silent twice is waited for up to 400 milliseconds at each read. The difference was read again, the pass holds.
6. Two notes, both in the record: a dead address is reported as failed after ten seconds instead of two, so the change to another address of the same machine can come later; and a chat closed on a silent machine can stand in the list for up to a day.
7. A second session compared the code with the agreed form of the answer and found that it matches.

Tier 1. Runtime file: src/server/conversationPeerPages.ts, src/server/mobileConversationRoutes.ts. Test file: tests/unit/conversation-peer-pages.test.ts, tests/integration/conversation-list-pins.test.ts, tests/e2e/conversation-list-pins-alive.test.ts.

- **Harm removed.** The chat list over all machines waits for every machine, each up to two seconds. On 27 December 2026 three reads took 2.02, 2.01 and 2.01 seconds, while the asked machine itself needed about 0.015 seconds. One silent machine costs every refresh of every app the full two seconds.
- **Smallest change.** The server keeps the last good first page of each other machine in memory. A machine that is not back after a short wait is shown from that page, and its request goes on in the background and renews the page.
- **Left out on purpose.** A later page, a page of more than 50 rows and opening a chat wait for every machine as before. When all machines answer in time, the answer is the same as today. Nothing is written to disk, and after a restart the memory is empty.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a remembered row can be up to 24 hours old while its machine is silent; the list then says that it is not complete.
- **Failure.** A request that ends with any error is counted as silence or as a refusal and never stops the list. Without a remembered page the machine is named as missing, exactly as before.
- **Does the server wait?** Yes, and shorter than before: half a second for a machine that answered last time, none for one that was silent and has a remembered page, two seconds only when nothing is remembered yet. The request in the background ends after ten seconds.
- **Layer and authority.** None is added. Who may see a chat is decided at every read by the same check as before, also for remembered rows. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own memory of the others, only while it runs. Nothing is copied between machines, and the owner of a row stays the machine that sent it.
- **External surfaces.** GET /mobile/conversations with scope=pool. Apps of today see their present fields only. An app that adds waiting=1 also gets pool.waiting with the machine, answering or failed, and the time of the rows shown, and pool.readAgainMs while a machine is still answering.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up.
- LIVE: on with the installation.

### Seen before

- **Searched:** every caller of the function that asks the other machines, the reads of the three apps, the tests of the list and the open changes at the same file.
- **Found:** the list, opening a chat, and two Telegram reads wait in the same way. Only the first page of the list is changed here; the module takes a path and a question, so the others can use it.
- **Not a repeat:** no part of the program keeps an answer of another machine for the chat list; eight cases fail without this change.
- **Honest limit:** the waiting times are tested with a clock of the test and with a second small server, not between real machines. To be looked at after the installation: ten reads before and after.

### Constitution check

One completed run on 27 December 2026 at 16:03 Pacific, 113 standards, nine possible points:

- **A silent machine is missing from the failed list (Verify the State, Not Its Symbol):** this rested on an unclear sentence, now corrected. A silent machine is always in the failed list, with or without remembered rows. Only a machine that is still answering, and whose remembered rows are shown, is left out there, and the answer says at the same time that it is not complete.
- **The limit of 50 rows (Judgment Within Floors):** 50 is the page size of the browser page in use. For any longer page it refuses an answer that is not complete, so a remembered page would be thrown away there. The number is taken from that code, not chosen.
- **One day (Judgment Within Floors):** a fixed end keeps rows of a machine that is gone for good from standing for ever. After it the machine is named as missing, exactly as today.
- **64 pages (Judgment Within Floors):** a page belongs to one machine and one reader. 64 is far above what the group of machines and its readers need, and a page dropped too early costs one ordinary wait.
- **The waiting times (Judgment Within Floors):** measured on 27 December 2026, healthy machines answered in 0.05 and 0.33 seconds, the second one under full load; half a second lies above both. A machine that needs 450 milliseconds and has a remembered page stays visible. Without a page and after two silences it is missing in one read, is named, and is there in the next. That is tested.
- **Asks a silent machine without end (No Unbounded Loops):** there is no loop. A machine is asked only when somebody reads the list, at most once in 30 seconds while it is silent. Before it was asked at every read.
- **No common limit for running requests (Bounded Blast Radius):** one request for each machine and question, ended after ten seconds. Before, every single read started its own, so there are never more than today.
- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The code runs in the real server with a second server over HTTP. The time on the installed version can only be measured after the installation.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: ten reads before and after, with and without the new field, and a series while a machine is silent.

### Framework generality

No framework difference. The list is read by the apps from the server; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: A reading test does not race the clock

### Three questions

1. **Harm removed, and how often:** a test of the reading in of older messages was red on 27 December 2026 beside a change that does not touch it. The reader stops after one second and goes on at the next packet. This test wants everything read at once and ran on the real clock, so one slow moment on a busy machine was enough. Seen once.
2. **Smallest change:** the clock of this one case stands still. One line and its comment.
3. **Left out on purpose:** the limit in the reader. Whether one second is the right length is another question; this change neither needs nor answers it. No other case was changed.

### What is known and what is inferred

- Known: the reader stops after one second (`READ_IN_MS`) and reads 200 messages a page; the test has 650.
- Known: the red answer (252 missing) is exactly the one the next case makes on purpose with a clock that runs too fast.

### What changes

- `tests/integration/context-layer-standing-packet.test.ts`: the case "the first packet already has all his lasting messages, the newest as well" hands the reader a clock that stands still. What it expects is unchanged.

### 1. Over-block

None.

### 2. Under-block

If the reading itself became slow, this case would not say so; it never was a test of speed.

### 3. Level-of-abstraction fit

In the test, because the reader did what it is built to do: it stopped at its limit and said how much was missing.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The next case, which reaches the limit on purpose, keeps its own clock.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the case fails only when a message is missing for another reason than time. Raising the limit is out: it would change the agent to please a test, and a slower machine would fail again. Failure prevented: a red run on a busy machine. Guard: the next case still proves the limit.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all tests that use the reader, the packet or the layers of the conversation
- **Found:** one case that reads more than one page on the real clock
- **Differs:** the case beside it already sets its own clock; this one now does the same.

### Constitution check

run once on 27 December 2026 against all 113 standards, one point. It said that this paper called the reader’s one-second limit a promise without showing why it must be one second. Taken: the paper no longer judges the limit; this change neither needs nor alters it.

### Second-pass review

**Reviewer:** a non-author (Ladder Operations) read the code. VERDICT: PASS. One line, the clock stands still in this one case; expectation and limit unchanged.
