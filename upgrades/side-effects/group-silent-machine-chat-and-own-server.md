# Side-Effects Review — Group: a chat opens while a machine is silent, and a test believes only its own server

**Version / slug:** `group-silent-machine-chat-and-own-server`

**Change class:** correction — corrects: observed: on 27 December 2026 the topic list and the opening of a Telegram chat over all machines waited the full two seconds at every read while one machine gave no answer; on 27 December 2026 a full test run was red because a test talked to the server of another test on the same port — surface: the topic list and the newest page of a Telegram chat over all machines and twelve test files that start a server

1. **Harm, one per member:** (1) The topic list and the opening of a Telegram chat ask every machine and wait for the slowest one, up to two seconds each time. On 27 December 2026, while one machine was silent, every single opening cost the full two seconds. (2) A full test run was red on 27 December 2026 because a test had taken a free port and given it back, and another test had got the same port in between. It was seen once. The more tests run side by side, the more often it can happen.
2. **Smallest change:** (1) Both reads use the part that the chat list already has: the last good page of each machine is kept in memory, stands in for a machine that is late, and is renewed in the background. LIVE: on with the installation. (2) One shared helper gives out ports that the system never hands out by itself, believes only the server that names the project of this test to its own token, and starts once more on a new port if the first is taken.
3. **Left out:** (1) Scrolling back, the rest of a cut message and reads of one machine alone wait as before. When all machines answer in time, the answer is the same as today. (2) Tests that want a port where nobody answers; they start nothing on it. No new checker.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A chat and the topic list no longer wait for a silent machine | group-silent-machine-chat-and-own-server.md | upgrades/side-effects/silent-machine-chat-and-own-server.eli16.md |
| Tests that start a server take a port nobody else is given | group-silent-machine-chat-and-own-server.md | upgrades/side-effects/silent-machine-chat-and-own-server.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a Telegram chat and the topic list open while a machine is silent, and one keeps a test from talking to the server of another test, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For chats and topics a revert does. For the tests that start a server a revert does.

## Side-effects questions

1. **Over-block:** None for the topic list and a chat; nothing is refused. None for the tests that start a server.
2. **Under-block:** A remembered page of a chat or of the topic list can be up to 24 hours old while its machine is silent. The first opening after a machine falls silent still waits up to two seconds. If both the first and the second port are taken, such a test is still red.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The right to a chat is checked at every read by the same check as before. The tests that start a server touch no permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The right to a chat is checked before the memory is asked, and the topic list is cut to the topics of the person at every read. The apps need no update. The twelve test files use one helper instead of their own copies.
6. **External surfaces:** The topic list and the newest page of a Telegram chat over all machines answer sooner; an app that asks for it also learns which machine is still answering; None for the tests that start a server; no product file changes.
7. **Multi-machine posture:** Each machine keeps its own memory of the others for chats and topics, only while it runs; nothing is copied between machines. The tests that start a server store and share nothing.
8. **Rollback cost:** revert the commit, or one member's files. A chat and the topic list wait for a silent machine again; the remembered pages are only in memory. The twelve test files use their own copies again.

## Framework generality

Telegram topics and messages are read by the apps from the server and are the same on all frameworks. The tests that start a server are test code only and the same for all frameworks.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Opening a Telegram chat and the topic list, joined with main, on 27 December 2026: without the repair but with the new tests 60 of 69 cases of the five test files pass and exactly nine fail. With it all 4077 cases of the 247 named files pass, taken over five runs, none skipped. In the first two of these runs sixteen cases failed; all causes lay in test files, which were corrected. It was tested with a second small server, not between real machines.
- The tests that start a server, on 27 December 2026: the planned red head fails in exactly the two cases it was made for. With the change all 108 cases of the 12 changed test files pass on a Mac mini, none skipped.

## 6b. Operator-surface quality

A Telegram chat and the topic list have no new words on any screen; they open sooner. The tests that start a server show nothing on a screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A machine is asked only when somebody opens a chat or the topic list, at growing distance up to 30 seconds while it is silent. A test starts its server at most twice.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Both reads asked every machine at every opening; now they also remember the last good page of each. Each of the twelve files had its own way to a free port; now one helper does it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for chats and topics; one run for the tests that start a server), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, seven possible points, all answered in the record of the change, One completed run on 27 December 2026, five possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A chat and the topic list open while a machine is silent

- **Harm:** The topic list and the opening of a Telegram chat ask every machine of the agent and wait for the slowest one, up to two seconds each time. While one machine is silent, every single opening costs the full two seconds.
- **Smallest change:** both reads use the part that the chat list already has: the last good page of each machine is kept in memory, stands in for a machine that is late, and is renewed in the background.
- **Left out on purpose:** scrolling back, the rest of a cut message, reads of one machine alone, and the checks of access, origin and signatures. When all machines answer in time, the answer is the same as today.

### Summary of the change

routes.ts holds one ConversationPeerPages for the topic lists and one for the chat pages. The topic read puts what a machine says now before what one said last; the machine that serves Telegram keeps the last word on names, and a page from the time when a machine served counts for that only while no machine is known to serve now. The chat read splits the single request out of the loop and uses it in the old way for older messages and with the memory for the newest page. Both build the answer on copies of the rows. conversationPeerPages.ts now also holds the two small fields for the apps, which the chat list used until now from its own file.

### Decision-point inventory

One, by fixed rules, the same as for the chat list: was a machine silent or did it answer? A time limit, no connection and a server error of the 5xx kind are silence. No model is asked.

### 1. Over-block

Nothing is refused by this change. A machine that refuses a read loses its remembered pages, so its rows are missing as they are today.

### 2. Under-block

A message deleted or a topic renamed on a silent machine is seen only when it answers. A chat that was never opened since the start still waits, twice at most two seconds, then less than half a second.

### 3. Level-of-abstraction fit

Simplest sound route: the server, because the apps already installed get faster without an update.

### Framework generality

No framework difference. The server reads Telegram topics and messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The right to a chat is checked at the start of every read, before the memory is asked, and the topic list is cut to the topics of the person at the end of every read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The installed Mac and iPhone apps replace the messages on the screen by an answer that names no missing machine. For a chat every machine that is not fresh is therefore named, also when its remembered rows are shown. In the topic list a machine that is only late, with its remembered names in the answer, is not named, as in the chat list. One difference from the agreed form for the apps: it waits half a second for a machine with a remembered page, and a chat waits up to two seconds, because an app of today reads an open chat only every 30 seconds and would show the newest message that much later. The memory of the chat list and of these two reads are separate; each counts for itself how long a machine has been silent.

### 6. External surfaces

GET /telegram/topics and GET /telegram/topics/N/messages, both with scope=pool. Apps of today see their present fields only. An app that adds waiting=1 also gets pool.waiting and, while a machine is still answering, pool.readAgainMs.

### 7. Multi-machine posture

Each machine keeps its own memory of the others, only while it runs. Nothing is copied between machines, and a row still names the machine that sent it.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

### Conclusion

A silent machine no longer holds up the opening of a chat or the topic list. Every check of access runs as before, and older messages still come from the machines themselves. At most one running request for each machine and question. The memory holds at most 16 topic lists and 32 chat pages, each kind up to 4 MB; the page used longest ago goes first. A request in the background ends after ten seconds, also when the signed way never finishes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The late answer renews the page by itself. A request that never ends is ended after ten seconds. Pages of a machine that left the group are dropped at the next read.

### Evidence pointers

tests/integration/telegram-reads-silent-machine.test.ts, tests/integration/team-access-guards.test.ts, tests/integration/telegram-issue-topics-route.test.ts, tests/unit/conversation-peer-deadline.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts. At most one running request for each machine and question. The memory holds at most 16 topic lists and 32 chat pages, each kind up to 4 MB; the page used longest ago goes first. A request in the background ends after ten seconds, also when the signed way never finishes.

### Seen before

- **Searched:** every read of these two addresses in the server, the browser page and the apps, all tests that call them, and the shared part for the chat list.
- **Found:** the shared part keeps one page for each machine and question and knows nothing about lists. It fits both reads, so nothing is built a second time. The time limit for reading a chat was a fixed number; it now takes a limit, because the request in the background may run longer.
- **Not a repeat:** no part of the program keeps topic names or messages of another machine for these reads.
- **Honest limit:** tested with a second small server over HTTP, not between real machines. To be looked at after the installation: ten reads before and after.

### Constitution check

One completed run on 27 December 2026 at 16:08 Pacific, 113 standards, seven possible points:

- **16 lists, 32 pages, 4 MB (Judgment Within Floors):** the limits hold the memory small and never decide what may be seen. 32 pages are eight chats over four other machines. A page dropped too early costs one ordinary wait, as today.
- **Ten seconds (Judgment Within Floors):** the number comes from the shared part of the chat list. It is five times today's limit, so answers that were thrown away until now are kept. A machine that needs longer is named as missing, as today.
- **Several requests at a time (Bounded Blast Radius):** one for each machine and opened chat, ended after ten seconds. After two requests without an answer the machine itself is asked at growing distance, whatever chat is opened. Requests start only when somebody opens a chat.
- **Asks a silent machine again and again (Capacity Safety):** the distance grows from two to thirty seconds and ends with the first answer. Before, every single read asked. There are never more requests than reads.
- **Remembered names look current (Verify the State, Not Its Symbol):** an app that knows the new field is told every machine that is late, and the time of its names. Apps of today take an empty list of failed machines as complete, so a machine is named there whenever its names are missing or it was silent. The rule is the same as for the chat list. For messages the stricter form holds: every late machine is named, and a machine that answered last time is waited for up to two seconds, as today, so that a busy one is not shown as late.
- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The real routes run with a second server over HTTP. The time on the installed version can only be measured after the installation.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: ten reads before and after, with one machine silent.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. Rights are asked before the memory, and the topic list is cut to the topics of the person at the end of every read.
2. Rows are copied at every read; nothing writes into a remembered page. The key of a page holds the chat, the limit and the form of the answer.
3. Scrolling back never uses the memory. A request in the background ends after ten seconds.
4. The reader asked how often a machine that is only busy would be shown as late. It was measured, and the first draft was changed because of it: for a chat, a machine that answered last time is waited for up to two seconds, as before. Only a machine that was silent is not waited for.
5. The topic list keeps the shorter wait of half a second. The first list after a long pause can come from an older page; that is written down under the limits. To be looked at after the installation: how often the topic list comes from a remembered page.
6. The difference after the first pass was read again, and the pass holds.

Tier 1. Runtime file: src/server/routes.ts, src/server/conversationPeerPages.ts, src/server/conversationPeerDeadline.ts, src/server/mobileConversationRoutes.ts. Test file: tests/integration/telegram-reads-silent-machine.test.ts, tests/integration/team-access-guards.test.ts, tests/integration/telegram-issue-topics-route.test.ts, tests/unit/conversation-peer-deadline.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts.

- **Harm removed.** The topic list and the opening of a Telegram chat ask every machine of the agent and wait for the slowest one, up to two seconds each time. While one machine is silent, every single opening costs the full two seconds.
- **Smallest change.** Both reads use the part that the chat list already has: the last good page of each machine is kept in memory, stands in for a machine that is late, and is renewed in the background.
- **Left out on purpose.** Scrolling back, the rest of a cut message, reads of one machine alone, and the checks of access, origin and signatures. When all machines answer in time, the answer is the same as today.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a remembered page can be up to 24 hours old while its machine is silent. The first topic list after a long pause can come from such a page without naming a machine that is only late to an app that does not send waiting=1; a topic made meanwhile is missing in that one read.
- **Failure.** Any error of a request counts as silence or as a refusal and never stops the answer. Without a remembered page the machine is named as missing, exactly as before.
- **Does the server wait?** Yes, and never longer than before. For a chat, a machine that answered last time is waited for as long as before, up to two seconds, so that its newest message is there at once. For the topic list it is half a second. A machine that was silent and has a remembered page is not waited for at all.
- **Layer and authority.** None is added. The right to a chat is checked at the start of every read, before the memory is asked, and the topic list is cut to the topics of the person at the end of every read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own memory of the others, only while it runs. Nothing is copied between machines, and a row still names the machine that sent it.
- **External surfaces.** GET /telegram/topics and GET /telegram/topics/N/messages, both with scope=pool. Apps of today see their present fields only. An app that adds waiting=1 also gets pool.waiting and, while a machine is still answering, pool.readAgainMs.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up.
- LIVE: on with the installation

### Seen before

- **Searched:** every read of these two addresses in the server, the browser page and the apps, all tests that call them, and the shared part for the chat list.
- **Found:** the shared part keeps one page for each machine and question and knows nothing about lists. It fits both reads, so nothing is built a second time. The time limit for reading a chat was a fixed number; it now takes a limit, because the request in the background may run longer.
- **Not a repeat:** no part of the program keeps topic names or messages of another machine for these reads.
- **Honest limit:** tested with a second small server over HTTP, not between real machines. To be looked at after the installation: ten reads before and after.

### Constitution check

One completed run on 27 December 2026 at 16:08 Pacific, 113 standards, seven possible points:

- **16 lists, 32 pages, 4 MB (Judgment Within Floors):** the limits hold the memory small and never decide what may be seen. 32 pages are eight chats over four other machines. A page dropped too early costs one ordinary wait, as today.
- **Ten seconds (Judgment Within Floors):** the number comes from the shared part of the chat list. It is five times today's limit, so answers that were thrown away until now are kept. A machine that needs longer is named as missing, as today.
- **Several requests at a time (Bounded Blast Radius):** one for each machine and opened chat, ended after ten seconds. After two requests without an answer the machine itself is asked at growing distance, whatever chat is opened. Requests start only when somebody opens a chat.
- **Asks a silent machine again and again (Capacity Safety):** the distance grows from two to thirty seconds and ends with the first answer. Before, every single read asked. There are never more requests than reads.
- **Remembered names look current (Verify the State, Not Its Symbol):** an app that knows the new field is told every machine that is late, and the time of its names. Apps of today take an empty list of failed machines as complete, so a machine is named there whenever its names are missing or it was silent. The rule is the same as for the chat list. For messages the stricter form holds: every late machine is named, and a machine that answered last time is waited for up to two seconds, as today, so that a busy one is not shown as late.
- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The real routes run with a second server over HTTP. The time on the installed version can only be measured after the installation.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: ten reads before and after, with one machine silent.

### Framework generality

No framework difference. The server reads Telegram topics and messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: Tests that start a server believe only their own server

### Three questions

1. **Harm removed, and how often:** a full test run was red on 27 December 2026 because a test talked to a stranger. It had taken a free port, given it back and started the real server on it. Another test had got the same port in between, answered with 200 and was gone at the next request ("fetch failed" after 0.6 s). It was seen once, on a rented test server, and not on our own test machines since 18 December. The more tests run side by side, the more often it can happen.
2. **Smallest change:** one shared helper gives out ports that the system never hands out by itself, believes only the server that names the project of this test to its own token, and starts once more on a new port if the first is taken. Twelve test files use it instead of their own copies.
3. **Left out on purpose:** tests that want a port where nobody answers: they start nothing on it. No new checker.

### What is known and what is inferred

- Known: Linux hands out ports from 32768 and macOS from 49152 when a program asks for any free one.
- Known: the health answer names the project only to a caller with the right token.
- Known: between giving a port back and the start of the real server lie several seconds, because the server first starts up.

### What changes

- `tests/helpers/freePort.ts` (new): `freePort()` picks a free number between 26000 and 31999 and never the same one twice; `startOwnServer()` starts a server and waits for its own answer.
- `tests/e2e/conversation-graph-normal-cli-owned-boot.test.ts` and `tests/e2e/job-launch-lifecycle.test.ts` start the real command with it. The first of them also gets two new cases: a stranger that answers first and goes away, and one that stays.
- Ten more test files use `freePort()` in place of their own copy of the same lines. What their cases check is unchanged.

### 1. Over-block

None.

### 2. Under-block

Two test programs can still draw the same number between 26000 and 31999, because each remembers only its own. The two tests with the real command notice that and take another number. The other ten have no second start: for them it is rarer, not impossible, and they fail. The wait for the real server in the conversation test is now 50 seconds by the clock and no longer grows with the load of the machine; both starts together take about 34 seconds on our test machine.

### 3. Level-of-abstraction fit

In one test helper, because the same lines stood in twelve files.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The second start in the conversation test keeps the port of the first, as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a test talks only to the server it started. Keeping the port open until the start is out: the real command must open it itself. Letting the real command choose the port is out: its settings turn 0 into the standard port. Failure prevented: a red run because of another test. Guard: the two new cases.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all tests that take a free port, and the test helpers
- **Found:** twelve that start something on the port, each with its own copy; one that already lets the server choose the port
- **Differs:** the copies are replaced by one helper. The home network address of the product already uses a number below the same range for the same reason.

### Constitution check

The constitution check was run once on 27 December 2026, at 12:58. It named five points. Two were taken: the helper also wants a success status, and its message now says what was tried. Two stay as they are: the wait has a fixed end, so a short pause between two questions is enough; and the range and the single second start are explained above. The fifth concerned a wrong note in the draft of this paper, which was removed.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) read the code on 27 December 2026. VERDICT: PASS. It checked that the health answer names the project only behind the server's own token, that the range lies below what Linux and macOS hand out, that no program file changes, and that the second start in the conversation test keeps its port and changes only the port in the settings file. Its two limits are named above.
