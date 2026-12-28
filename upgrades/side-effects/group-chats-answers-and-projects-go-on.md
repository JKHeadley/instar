# Side-Effects Review — Group: chats open without waiting, answers reach the conversation that asked, projects go on

**Version / slug:** `group-chats-answers-and-projects-go-on`

**Change class:** correction — corrects: observed: a chat stood still for two seconds at its first opening, a project sat idle because two turns looked the same, the guide for replies left out headings and lists, and an answer appeared in a conversation that had not asked — surface: Telegram chats in the browser, project conversations, replies in Telegram and Slack, and messages between agents

1. **Harm, one per member:** (1) When a chat was opened for the first time and one of the machines did not answer, the chat stood still for two seconds, although the messages of all others were there. (2) A project could sit idle for hours, although repeated checks had found work ready to continue. (3) The guide for messages left out headings and lists. A long reply could arrive as one block of text. (4) Two conversations asked the same other agent shortly after each other. The answer to the second question came back into the first conversation, and the second went on waiting.
2. **Smallest change:** (1) A reader that says it asks again by itself gets the first page after half a second. The web page says so, asks again while a machine is still answering, and adds the late messages. LIVE: on with the installation. (2) When the identifier of a turn is missing, blank or the word unknown, the number of the saved event is used. LIVE: on with the installation. (3) One paragraph in the shared guide, and an update replaces the previous guide in its place. LIVE: on with the installation. (4) Before a message leaves, the server looks to which conversation the answers of its thread go. If they go to another one, or nobody can say any more, a question without a number gets a new one. LIVE: on with the installation.
3. **Left out:** (1) Every reader that does not ask again keeps the full wait, and scrolling back still waits for every machine. (2) A conversation that has stalled already needs a new turn or a waiting event first. A pause and the daily limits still apply. (3) The guide cannot promise how one single reply will look. (4) Pairing, trust, repeats and stored threads stay as they are. Every message still goes out.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A chat opened for the first time shows what is there after half a second and adds the late messages by itself | group-chats-answers-and-projects-go-on.md | upgrades/side-effects/chats-answers-and-projects-go-on.eli16.md |
| A project that is ready for its next step no longer sits idle because two turns look the same | group-chats-answers-and-projects-go-on.md | upgrades/side-effects/chats-answers-and-projects-go-on.eli16.md |
| The guide for replies in Telegram and Slack says when a heading or a list helps | group-chats-answers-and-projects-go-on.md | upgrades/side-effects/chats-answers-and-projects-go-on.eli16.md |
| When two conversations ask the same agent, each gets the answer to its own question | group-chats-answers-and-projects-go-on.md | upgrades/side-effects/chats-answers-and-projects-go-on.eli16.md |

The first opening and the questions to another agent both change the server routes, at different places. The joined run tests all four together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shortens the first opening of a chat, one lets a project continue, one completes the guide for replies, and one gives each conversation its own answer, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the first opening a revert does. For the turns a revert does. For the guide a revert does. For the questions a revert does.

## Side-effects questions

1. **Over-block:** A message that lies only on a machine slower than half a second comes with the second read. A new turn with the same placeholder can open an episode of its own. Notes that somebody wrote before or after the guide stay in their place. No message is refused. A thread whose record has run out gets no link, and its question starts a new one.
2. **Under-block:** Installed apps that do not say that they ask again still wait up to two seconds. Records of the same turn made separately on two computers cannot be proven equal without an identifier. An agent that does not read the guide writes as before. A thread that has a record but no conversation is still continued, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may read a chat is decided before any machine is asked, as before. Only the owner of the project can act, through the way that exists. The guide is advice and gives no permission. No permission is added; the conditions to take over a number became narrower. See docs/signal-vs-authority.md.
5. **Interactions:** Two of the four changes touch the server routes at different places. The lists of chats, the search and the regular reads wait as before; two equal reads at the same moment share one request. The reading of the transcript keeps its own identifier, and the check for current evidence is unchanged. The same text stands in the full instructions. The rule that moves a message of another agent works as before.
6. **External surfaces:** A Telegram chat in the web page, and the answer of the route that serves its messages; The work of projects in the background; no screen changes; The reference file about messages in the home of an agent; The answer appears in the conversation that asked, in the usual form.
7. **Multi-machine posture:** Only the machine that is asked changes how long it waits; the others need no new version. Each computer uses the number in its own queue, and only the owner of the project may act. Each installation refreshes its own guide. The machine that holds the connection decides with its own records, and a message handed over brings its conversation along.
8. **Rollback cost:** revert the commit, or one member's files. The first opening waits two seconds for a late machine again. Turns without an identifier share one episode again. New installations get the previous guide; a refreshed file keeps the paragraph, which does no harm. New questions share a thread again; links that were written stay valid.

## Framework generality

The server reads Telegram messages in the same way for every engine. A turn counts also when the engine gives it no identifier. The guide is the same for every engine. The answer goes to the conversation, whichever engine its session runs on.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The first opening, on 28 December 2026: a machine that needs 1.1 seconds and one that needs three, real routes, and the real page in a browser with a chat whose messages lie only on the late machine. Pictures at phone and computer width.
- The turns without an identifier, on 28 December 2026: a missing, a blank and an unknown identifier, the same event read twice and after a restart, and a real identifier that keeps its key.
- The guide, on 28 December 2026: a new installation, an update with both kinds of line ends, notes before and after the guide, and a second update that changes nothing.
- The questions to another agent, on 28 December 2026: two conversations one after the other, a conversation that goes on, a stored thread, a damaged record, and a thread that somebody else takes while the message is on its way.

## 6b. Operator-surface quality

The chat says that it is loading as long as nothing has come; no new word or button. No screen changes for the turns. No screen changes for the guide. No screen changes for the questions.

## 6c. Delight the user

A chat opens at once, and an answer appears where the question was asked.

The pictures come from a real browser with invented content.

All messages lie on the late machine, three seconds after the opening. Phone:

- Before: upgrades/side-effects/shots/first-opening/before-only-late-390.png
- After: upgrades/side-effects/shots/first-opening/after-only-late-390.png

All messages lie on the late machine, three seconds after the opening. Computer:

- Before: upgrades/side-effects/shots/first-opening/before-only-late-1280.png
- After: upgrades/side-effects/shots/first-opening/after-only-late-1280.png

The two newest messages lie on the late machine. Phone:

- Before: upgrades/side-effects/shots/first-opening/before-joins-390.png
- After: upgrades/side-effects/shots/first-opening/after-joins-390.png

The two newest messages lie on the late machine. Computer:

- Before: upgrades/side-effects/shots/first-opening/before-joins-1280.png
- After: upgrades/side-effects/shots/first-opening/after-joins-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The page asks again about once a second, at most ten times, and stops when every machine has answered or the chat is closed. The daily limit of attempts stays; the correction adds no attempt of its own. A second update leaves the file as it is. The questions add no repeat; at most two small files are read by name for a message with a number.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The short wait existed only when a page of the late machine was kept. The fallback to the number of the event existed; it did not see the word unknown. A check for the heading alone would have kept the older text on every update. The two ways to send looked at different things before they took a number.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the first opening; one run for the turns without an identifier; one run for the guide; one run for the questions to another agent), every run completed; every point is answered in the member's record: One completed run for the first opening, three points, all answered in the record of the change, One completed run for the turns without an identifier, three points, all answered in the record of the change, One completed run for the guide, one point, answered in the record of the change, One completed run for the questions, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/first-opening/before-only-late-390.png, upgrades/side-effects/shots/first-opening/after-only-late-390.png, upgrades/side-effects/shots/first-opening/before-only-late-1280.png, upgrades/side-effects/shots/first-opening/after-only-late-1280.png, upgrades/side-effects/shots/first-opening/before-joins-390.png, upgrades/side-effects/shots/first-opening/after-joins-390.png, upgrades/side-effects/shots/first-opening/before-joins-1280.png, upgrades/side-effects/shots/first-opening/after-joins-1280.png. 

## Member: The first opening of a chat no longer waits two seconds for a machine that is late

- **Harm:** An agent can run on several machines. When a chat is opened for the first time and one of them does not answer, the chat stood still for two seconds, although the messages of all others were there after a moment.
- **Smallest change:** a reader that says it asks again by itself (waiting=1) gets the first page after half a second. The web page now says so, asks again while a machine is still answering, and adds the late messages.
- **Left out on purpose:** every reader that does not send waiting=1 and so keeps the wait of today; scrolling back, which still waits for every machine; what counts as a silent machine; approvals and every other read.

### Summary of the change

conversationPeerPages.ts: read() takes one more word, that the reader asks again. Only the first wait for a machine without a kept page depends on it; the count of silent machines goes on with the normal wait. routes.ts gives the word when the request says waiting=1. chats.js sends waiting=1 when a Telegram chat is opened, reads again after the time the server names, and adds the answer to the open chat. If the newest page then begins later than at the opening, the part between is read too. The quick read of this one computer, which starts at the same moment and answers first, no longer throws the opening read away.

### Decision-point inventory

None. The request says whether the reader asks again. No model is asked.

### 1. Over-block

Nothing is refused by this change. A message that lies only on a machine slower than half a second comes with the second read.

### 2. Under-block

Installed apps that do not send waiting=1 still wait up to two seconds at the first opening. They get the shorter wait with the version that sends it.

### 3. Level-of-abstraction fit

Simplest sound route: the memory of the last pages, because it alone knows whether a page of the late machine is there.

### Framework generality

No framework difference. The server reads Telegram messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who may read a chat is decided before any machine is asked, and again for every row, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The lists of chats and topics, the search and the other users of the same memory do not give the word and wait as before. The regular reads of the web page run on unchanged beside the new ones; two equal reads at the same moment share one request.

### 6. External surfaces

GET /telegram/topics/N/messages with scope=pool and waiting=1: the same fields, sooner. A machine that has not answered yet stands in pool.failed and in pool.waiting as answering, and pool.readAgainMs says when to ask again.

### 6b. Operator-surface quality

A Telegram chat that is opened for the first time while one machine is late says "Loading messages…" as long as nothing has come, and no longer says that no messages were returned. Messages of the late machine take their place in the open chat without a tap. There is no new word, button or machine name on the screen.

### 6c. Delight the user

1. Clear visual hierarchy: the chat looks as always; only its messages come sooner and completely.
2. One obvious next action: none is needed while the page is still asking. The button "Try again" no longer stands there too early.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: none is shown.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show the real page files with an invented chat in Chrome on 28 December 2026, with the waits of the real server. They do not show a live dashboard or a physical phone. The line about a running session stands in both, because the invented server knows no sessions.

All messages lie on the late machine, three seconds after the opening. Phone

- Before: upgrades/side-effects/shots/first-opening/before-only-late-390.png

![Before: All messages lie on the late machine, three seconds after the opening. Phone](shots/first-opening/before-only-late-390.png)

- After: upgrades/side-effects/shots/first-opening/after-only-late-390.png

![After: All messages lie on the late machine, three seconds after the opening. Phone](shots/first-opening/after-only-late-390.png)

All messages lie on the late machine, three seconds after the opening. Computer

- Before: upgrades/side-effects/shots/first-opening/before-only-late-1280.png

![Before: All messages lie on the late machine, three seconds after the opening. Computer](shots/first-opening/before-only-late-1280.png)

- After: upgrades/side-effects/shots/first-opening/after-only-late-1280.png

![After: All messages lie on the late machine, three seconds after the opening. Computer](shots/first-opening/after-only-late-1280.png)

In the next pair the late machine answers after 1.1 seconds. In the old page the quick read of the own computer had already answered, and the later answer with all messages was thrown away until the next regular read.

The two newest messages lie on the late machine, about two and a half seconds after the opening. Phone

- Before: upgrades/side-effects/shots/first-opening/before-joins-390.png

![Before: The two newest messages lie on the late machine, about two and a half seconds after the opening. Phone](shots/first-opening/before-joins-390.png)

- After: upgrades/side-effects/shots/first-opening/after-joins-390.png

![After: The two newest messages lie on the late machine, about two and a half seconds after the opening. Phone](shots/first-opening/after-joins-390.png)

The two newest messages lie on the late machine, about two and a half seconds after the opening. Computer

- Before: upgrades/side-effects/shots/first-opening/before-joins-1280.png

![Before: The two newest messages lie on the late machine, about two and a half seconds after the opening. Computer](shots/first-opening/before-joins-1280.png)

- After: upgrades/side-effects/shots/first-opening/after-joins-1280.png

![After: The two newest messages lie on the late machine, about two and a half seconds after the opening. Computer](shots/first-opening/after-joins-1280.png)

### 7. Multi-machine posture

Only the machine that is asked for the page changes how long it waits. The other machines need no new version.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

### Conclusion

A chat opened for the first time shows what is there after half a second, names the machine that is missing, and adds its messages when they come. The web page reads an opened chat again about once a second while a machine is still answering, at most ten times. The machine itself gets no second question while the first one runs.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The page stops asking when every machine has answered, when the chat is closed, or after ten tries. The server ends a request to a machine after ten seconds.

### Evidence pointers

tests/unit/conversation-peer-pages.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/telegram-reads-silent-machine.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts. The web page reads an opened chat again about once a second while a machine is still answering, at most ten times. The machine itself gets no second question while the first one runs.

### Seen before

- **Searched:** every place that sets the wait for another machine, every user of the shared memory of last pages, and what the web page and the two apps do after an answer that names a late machine.
- **Found:** half a second was used only when a page of the late machine was kept. The word waiting=1 and the hint when to ask again were there already; the web page did not use them and read the whole chat again only every 30 seconds.
- **Not a repeat:** the change before this one made a chat fast that had been open before. This is the first opening.
- **Honest limit:** tested with small servers that hold their answer back, not with a slow real machine. To be looked at after the installation: chats opened for the first time while one machine is silent, with and without waiting=1.

### Constitution check

One completed run on the final record on 28 December 2026 at 08:59 Pacific, 113 standards, three possible points:

- **Up to ten reads without a growing pause (No Unbounded Loops):** the number is fixed, and the page stops sooner when every machine has answered, when access is refused, or when the chat is closed. A read does not put a new question to the late machine while the first one is running. When the machine gives no answer at all, the server ends its question after ten seconds and no longer names a time to ask again; that ends the reads too. A growing pause would only bring the missing messages later.
- **Why half a second, and what about a reader that repeats once (Judgment Within Floors):** half a second is the wait that the same page already uses for a machine with a kept page; no second number is added. An app that repeats once now reaches a machine that needs about three and a half seconds, before it was about five. A machine that needs longer comes with that app's next regular read. This limit is named in the record; an app that does not say that it asks again keeps the full wait. The web page itself reads until the late machine has answered.
- **The look on a real slow machine comes after the installation (Live-User-Channel Proof):** yes. The real page was run in a real browser, and the real routes against a machine that answers late; the late machine itself was a stand-in, because no computer of a person is slowed down for a test. The look has an owner and stands in the order for this change: chats opened for the first time while one machine is silent, with and without waiting=1. The change is not called finished before it.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 28 December 2026.

**Verdict:** PASS

**Pictures reviewed (Ladder Operations, 28 December 2026):** upgrades/side-effects/shots/first-opening/before-only-late-390.png, upgrades/side-effects/shots/first-opening/after-only-late-390.png, upgrades/side-effects/shots/first-opening/before-only-late-1280.png, upgrades/side-effects/shots/first-opening/after-only-late-1280.png, upgrades/side-effects/shots/first-opening/before-joins-390.png, upgrades/side-effects/shots/first-opening/after-joins-390.png, upgrades/side-effects/shots/first-opening/before-joins-1280.png, upgrades/side-effects/shots/first-opening/after-joins-1280.png. All eight were opened by the reviewer. Before, the page said that no messages were returned, or two of four messages were missing; after, it says that it is loading, or shows all four in the right order. Nothing else on the page moves. The line about a running session stands in all eight; it comes from the invented setting, not from this change.

1. The first reading found three points, all repaired before this verdict: a late answer threw the way back to older messages forward again; an app that asks again only once would have lost a machine that needs three seconds; a late message at the end of the chat came in without the button "New messages".
2. A late answer is now merged into the open chat. If the newest page then begins later than at the opening, the part between is read too, so no message is left out.
3. Only the read that starts a question to a machine is short. The next one waits as before. The count of silent machines keeps the normal wait.
4. Without waiting=1 nothing changes. Scrolling back waits for every machine as before.
5. After a refused access, or when the chat is gone, the page does not ask again.
6. Limit: in an app that asks again only once, a machine without a kept page now has about three and a half seconds instead of about five until its messages come with the next regular read.
7. The page tests in a real browser run found a fourth point: the page's quick read of its own computer answers first, and the opening read was then thrown away as overtaken, so the second read never began. Now the opening read counts all the same and its messages are merged; the copy saved in the browser stays with the newer read.
8. To be looked at after the installation: chats opened for the first time while one machine is silent, with and without waiting=1.

Tier 1. Runtime file: src/server/conversationPeerPages.ts, src/server/routes.ts, dashboard/console/chats.js. Test file: tests/unit/conversation-peer-pages.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/telegram-reads-silent-machine.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts.

- **Harm removed.** An agent can run on several machines. When a chat is opened for the first time and one of them does not answer, the chat stood still for two seconds, although the messages of all others were there after a moment.
- **Smallest change.** A reader that says it asks again by itself (waiting=1) gets the first page after half a second. The web page now says so, asks again while a machine is still answering, and adds the late messages.
- **Left out on purpose.** Every reader that does not send waiting=1 and so keeps the wait of today; scrolling back, which still waits for every machine; what counts as a silent machine; approvals and every other read.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: an app that sends waiting=1 but asks again only once gets the messages of a machine that needs longer than about three and a half seconds with its next regular read; until now that limit was about five seconds.
- **Failure.** If the second read fails, the messages already shown stay, and the page asks again. After ten tries, or when access is refused, it goes back to its usual rhythm.
- **Does the server wait?** It gets shorter for a reader that asks again: from two seconds to half a second when nothing of the machine is known yet. Only the read that starts the question is short; the next one waits up to two seconds, as today. For every other reader it is unchanged.
- **Layer and authority.** None is added. Who may read a chat is decided before any machine is asked, and again for every row, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that is asked for the page changes how long it waits. The other machines need no new version.
- **External surfaces.** GET /telegram/topics/N/messages with scope=pool and waiting=1: the same fields, sooner. A machine that has not answered yet stands in pool.failed and in pool.waiting as answering, and pool.readAgainMs says when to ask again.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sets the wait for another machine, every user of the shared memory of last pages, and what the web page and the two apps do after an answer that names a late machine.
- **Found:** half a second was used only when a page of the late machine was kept. The word waiting=1 and the hint when to ask again were there already; the web page did not use them and read the whole chat again only every 30 seconds.
- **Not a repeat:** the change before this one made a chat fast that had been open before. This is the first opening.
- **Honest limit:** tested with small servers that hold their answer back, not with a slow real machine. To be looked at after the installation: chats opened for the first time while one machine is silent, with and without waiting=1.

### Constitution check

One completed run on the final record on 28 December 2026 at 08:59 Pacific, 113 standards, three possible points:

- **Up to ten reads without a growing pause (No Unbounded Loops):** the number is fixed, and the page stops sooner when every machine has answered, when access is refused, or when the chat is closed. A read does not put a new question to the late machine while the first one is running. When the machine gives no answer at all, the server ends its question after ten seconds and no longer names a time to ask again; that ends the reads too. A growing pause would only bring the missing messages later.
- **Why half a second, and what about a reader that repeats once (Judgment Within Floors):** half a second is the wait that the same page already uses for a machine with a kept page; no second number is added. An app that repeats once now reaches a machine that needs about three and a half seconds, before it was about five. A machine that needs longer comes with that app's next regular read. This limit is named in the record; an app that does not say that it asks again keeps the full wait. The web page itself reads until the late machine has answered.
- **The look on a real slow machine comes after the installation (Live-User-Channel Proof):** yes. The real page was run in a real browser, and the real routes against a machine that answers late; the late machine itself was a stand-in, because no computer of a person is slowed down for a test. The look has an owner and stands in the order for this change: chats opened for the first time while one machine is silent, with and without waiting=1. The change is not called finished before it.

### Framework generality

No framework difference. The server reads Telegram messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: Let a stalled project continue when a turn has no identifier

- **Harm:** A project could sit idle even after repeated checks found work ready to continue.
- **Smallest change:** Use the saved event identifier for the episode when the turn identifier is missing, blank or the placeholder.
- **Left out on purpose:** A conversation that has already stalled needs a new turn end or a pending event to take this path. Other reasons for waiting still apply.

### Summary of the change

Use the saved event to distinguish separate turns with no usable identifier.

### Decision-point inventory

A real turn identifier keeps its original key, including any surrounding spaces.

### 1. Over-block

A new turn with the same placeholder can open its own episode.

### 2. Under-block

Reading the saved event again uses the same key, including after a restart.

### 3. Level-of-abstraction fit

Simplest sound route: The normal checks for a pause, current evidence and daily limits apply before a wake.

### Framework generality

A new turn can be assessed even when its transcript has no prompt identifier.

### 4. Signal and authority

Only the existing project owner can act through the established wake service. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The transcript scan keeps its original identifier for comparisons with the saved cursor.

### 6. External surfaces

This changes background project continuation. No screen or notification changes.

### 7. Multi-machine posture

Each computer uses the identifier already stored in its local queue. The existing ownership rules determine which computer may act.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Only the episode key changes. The evidence check still requires the episode and the assessment to agree. Compare daily counts of eligible stalled projects that produced no wake request before the update and two days after installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The next captured turn can close the earlier episode in the usual way.

### Evidence pointers

tests/e2e/project-momentum-s10-alive.test.ts, tests/integration/project-momentum-s10-capture.test.ts, tests/unit/momentum-s10-replay-b.test.ts. Compare daily counts of eligible stalled projects that produced no wake request before the update and two days after installation.

### Seen before

- **Searched:** The stop hook, transcript scanner, event queue, capture service and wake decision.
- **Who calls it:** The project capture service assigns an episode to a saved turn end.
- **Reused:** The identifier already saved with the event.
- **Not used:** A new identifier on each read would make a replay look like a new turn.

### Constitution check

The review checked 113 standards.

- Judgment Within Floors. The existing daily budget still limits wake attempts. This repair only separates saved events and does not change the budget or claim the current limit is optimal.
- Rule 31. A real turn keeps its key across computers. Without one, the saved event is the only stable identity available here. Replaying that record preserves its key. Independently recreated records on different machines cannot be proven identical by this change. The existing ownership and stale evidence checks remain necessary.
- Rule 116. simplestRobustRoute reuses the queue identifier at the reader. A new identifier per read would duplicate a replay, while changing just the writer would miss pending events.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer checked that real turn identifiers keep their original keys. A placeholder, a blank value or an absent identifier uses the saved event identifier. Replaying an event after restart produces the same key. Ownership, pause, daily limits and the check for current evidence still apply.

A separate receipt counter can classify an uncertain delivery as lost when two turns have the same placeholder. The next attempt uses the same pacing in either case. This correction leaves that counter unchanged.

Tier 1. Runtime file: src/core/MomentumS10.ts. Test file: tests/e2e/project-momentum-s10-alive.test.ts, tests/integration/project-momentum-s10-capture.test.ts, tests/unit/momentum-s10-replay-b.test.ts.

- **Harm removed.** A project could sit idle even after repeated checks found work ready to continue.
- **Smallest change.** Use the saved event identifier for the episode when the turn identifier is missing, blank or the placeholder.
- **Left out on purpose.** A conversation that has already stalled needs a new turn end or a pending event to take this path. Other reasons for waiting still apply.
- **Over-block and under-block.** Reading the same event again after a restart must keep its original episode.
- **Failure.** If the evidence is stale, the existing check still prevents a wake.
- **Does the server wait?** The change adds no timer and keeps the usual pacing.
- **Layer and authority.** Only the existing project owner can act through the established wake service. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer uses the identifier already stored in its local queue. The existing ownership rules determine which computer may act.
- **External surfaces.** This changes background project continuation. No screen or notification changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** The stop hook, transcript scanner, event queue, capture service and wake decision.
- **Who calls it:** The project capture service assigns an episode to a saved turn end.
- **Reused:** The identifier already saved with the event.
- **Not used:** A new identifier on each read would make a replay look like a new turn.

### Constitution check

The review checked 113 standards.

- Judgment Within Floors. The existing daily budget still limits wake attempts. This repair only separates saved events and does not change the budget or claim the current limit is optimal.
- Rule 31. A real turn keeps its key across computers. Without one, the saved event is the only stable identity available here. Replaying that record preserves its key. Independently recreated records on different machines cannot be proven identical by this change. The existing ownership and stale evidence checks remain necessary.
- Rule 116. simplestRobustRoute reuses the queue identifier at the reader. A new identifier per read would duplicate a replay, while changing just the writer would miss pending events.

### Framework generality

A new turn can be assessed even when its transcript has no prompt identifier.

## Member: Keep heading and list guidance in the installed messaging guide

- **Harm:** The phone messaging guide omitted advice on headings and lists. A long reply could arrive as a single block.
- **Smallest change:** Add one paragraph to the shared guide and replace the previous guide in place on update.
- **Left out on purpose:** The guidance cannot guarantee how a particular reply will look.

### Summary of the change

Add one paragraph to the shared guide and replace the previous guide in place on update.

### Decision-point inventory

Both line ending styles and a second update are covered.

### 1. Over-block

Personal notes before and after the previous guide must stay in place.

### 2. Under-block

A fresh installation also gets the complete guide.

### 3. Level-of-abstraction fit

Simplest sound route: The change concerns writing guidance only.

### Framework generality

Agents get guidance on using headings and lists in Telegram and Slack.

### 4. Signal and authority

The existing installer writes the reference. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The same text appears in the full instructions.

### 6. External surfaces

Agents writing Telegram and Slack replies.

### 7. Multi-machine posture

Each installation refreshes its own guide.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The wording is shared across installation paths. Check that the installed reference has one guide and keeps surrounding notes after two updates.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Repeating the update leaves the file unchanged.

### Evidence pointers

tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts, tests/unit/claude-md-reference-layout.test.ts. Check that the installed reference has one guide and keeps surrounding notes after two updates.

### Seen before

- **Searched:** The messaging reference, full instructions and update path.
- **Who calls it:** New installations and updates share the guide.
- **Reused:** The existing reference writer.
- **Not used:** Appending another copy would repeat the guide.

### Constitution check

The review checked 113 standards.

- Rule 116. simplestRobustRoute uses the existing reference writer because it already installs and updates this guide. Matching the previous shipped text with either line ending preserves surrounding notes. Repeating the update leaves one guide and does not duplicate the paragraph. A second writer would need the same guards.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

The reviewer compared the previous guide with the shipped text and the new paragraph with the approved wording. Updating either line ending style preserved notes on both sides. A second update left a single guide unchanged. The full instructions still include the reference. This is writing guidance and cannot guarantee the layout of an individual message.

Tier 1. Runtime file: src/scaffold/messagingGuide.ts. Test file: tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts, tests/unit/claude-md-reference-layout.test.ts.

- **Harm removed.** The phone messaging guide omitted advice on headings and lists. A long reply could arrive as a single block.
- **Smallest change.** Add one paragraph to the shared guide and replace the previous guide in place on update.
- **Left out on purpose.** The guidance cannot guarantee how a particular reply will look.
- **Over-block and under-block.** Personal notes before and after the previous guide must stay in place.
- **Failure.** An update must preserve surrounding text even with Windows line endings.
- **Does the server wait?** The guide is refreshed during the existing update.
- **Layer and authority.** The existing installer writes the reference. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation refreshes its own guide.
- **External surfaces.** Agents writing Telegram and Slack replies.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** The messaging reference, full instructions and update path.
- **Who calls it:** New installations and updates share the guide.
- **Reused:** The existing reference writer.
- **Not used:** Appending another copy would repeat the guide.

### Constitution check

The review checked 113 standards.

- Rule 116. simplestRobustRoute uses the existing reference writer because it already installs and updates this guide. Matching the previous shipped text with either line ending preserves surrounding notes. Repeating the update leaves one guide and does not duplicate the paragraph. A second writer would need the same guards.

### Framework generality

Agents get guidance on using headings and lists in Telegram and Slack.

## Member: Two conversations that ask the same agent each get their own answer

- **Harm:** on 27 December 2026 a reading of the code, and then a test, showed this: two conversations of an agent ask the same other agent, one shortly after the other, and neither names a thread. Both questions went out on one thread. The answer to the second question came back into the first conversation, and the second went on waiting.
- **Smallest change:** a conversation number is only taken over when that is justified. Before a message leaves, the server looks whether something is stored under its number and to which conversation its answers go. When they go to another conversation, or nobody can say any more where they go, a question without a number gets a new one.
- **Left out on purpose:** pairing, trust, repeats and the rule that moves the messages of others are unchanged. Nothing is repaired backwards in stored threads. Every message still goes out.

### Summary of the change

MessageStore.threadPresence says for one number none, present or unreadable. ThreadResumeMap.place gives the owner, the peer and the conversation of its record. Both sending routes in routes.ts ask before the message is stored; settleThread asks the record once more after the send and writes owner and conversation only where that is justified. ThreadlineClient.continuedThread tells which thread a send without a number would continue; routes.ts uses a new one when the answers there go elsewhere. ThreadlineRouter is unchanged.

### Decision-point inventory

Fixed rules only: what is stored under the number, whose it is, and which conversation gets its answers. No text is read and no model is asked.

### 1. Over-block

No message is refused or held. A thread whose record has run out gets no link, also when it once belonged to the asking conversation; a question without a number then goes on a new thread and gets its answer.

### 2. Under-block

A thread that has a record but no conversation is still continued. For an agent known only by a name its answer opens a conversation of its own, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the two routes that send, because only they know the asking conversation, with one shared look at the store.

### Framework generality

The answer goes to the conversation, whichever framework its session runs on: claude-code, codex-cli, gemini-cli or another one.

### 4. Signal and authority

None is added; the conditions for taking a number over became narrower. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule that moves a message of another agent works as before. A wanted new thread and a repeated send keep the number they had.

### 6. External surfaces

The answer in the conversation that asked, in the usual form.

### 7. Multi-machine posture

The machine that holds the connection to the relay decides, with its own records. A message handed over from another machine brings its conversation along and is decided there.

### 8. Rollback cost

Revert the commit. Links that were written stay valid; new questions share a thread again.

### Conclusion

With real routes, stores and router, each conversation gets the answers to its own questions, and a stored thread stays as it was where taking it over is not justified. At most two small files are read by their exact names per message with a number. No folder is listed, no message is opened, no model is asked.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each message goes out. Its thread is linked to the asking conversation, or stays as it was; the silent entry for an awaited answer is only opened where the link is made, and ends with the answer or by its time.

### Evidence pointers

tests/integration/threadline-relay-send-paired-name.test.ts, tests/integration/threadline/relay-send-exact-name.test.ts. At most two small files are read by their exact names per message with a number. No folder is listed, no message is opened, no model is asked.

### Seen before

- **Searched:** both ways to write to another agent, who writes the owner and the conversation of a thread, how the relay client continues its last thread, and the open changes at the same files.
- **Found:** the two ways looked at different things before they took a number. Now they share one look at the store.
- **Not a repeat:** on main the new tests find the answer in the other conversation.
- **Honest limits:** when two conversations write to the same agent in turn and name no thread, each change starts a new thread, so the other agent sees more than one conversation. A thread whose record has run out after a week is linked to no conversation; an answer there opens a conversation of its own. A second conversation that names a thread of the first gets no answers on it and needs a thread of its own.

### Constitution check

One completed run on 28 December 2026 at 05:05 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **A record that runs out after a week takes the link to its conversation with it (Judgment Within Floors)?** The week is the lifetime these records already had; this change does not touch it. The answer is not lost: it opens a conversation of its own. Linking such a thread anew on a judgement would be a guess about where it belonged, because no record says it any more, and a wrong guess puts an answer into a conversation that did not ask.
- **A question that names a thread of another conversation goes out on that thread, although its answer goes there (Least revelation)?** The conversation named that number itself, and both belong to the same owner and speak to the same other agent, as today. Putting its message on another thread than the one it named would change what the sender asked for. The questions that name no thread, where nobody could know it, are the ones repaired here.
- **The machine that holds the connection decides with its own records (Ownership-Gated Side Effects)?** It decides only which number the message leaves with and which conversation its answer is linked to. A message handed over from another machine brings its conversation along, so that machine's conversation is the one that is linked. Who holds the connection, and the way of a message between machines, are as before.

### Second-pass review

**Reviewer:** Claude Builder Three and the session that looks after identity, two sessions that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. First round, returned: a damaged file has to count as unreadable, before anything is written, and the record has to be read again after the send, because another conversation can take the thread while the message is on its way. Both are repaired and have cases.
2. Second round, returned: a question that names no thread was put on the thread of another conversation, and the asking one could not know that. Repaired: it starts a new thread then, and a case shows two conversations with their own answers.
3. A proposal of that round was tried and taken back: a stored thread whose record has run out is linked to nobody, because the letter proves who wrote it, not which conversation may get the next reply. A case holds that.
4. Named and left: a thread with a record but without a conversation is still continued.

Tier 1. Runtime file: src/server/routes.ts, src/messaging/MessageStore.ts, src/messaging/MessageRouter.ts, src/messaging/types.ts, src/threadline/ThreadResumeMap.ts, src/threadline/client/ThreadlineClient.ts. Test file: tests/integration/threadline-relay-send-paired-name.test.ts, tests/integration/threadline/relay-send-exact-name.test.ts.

- **Harm removed.** On 27 December 2026 a reading of the code, and then a test, showed this: two conversations of an agent ask the same other agent, one shortly after the other, and neither names a thread. Both questions went out on one thread. The answer to the second question came back into the first conversation, and the second went on waiting.
- **Smallest change.** A conversation number is only taken over when that is justified. Before a message leaves, the server looks whether something is stored under its number and to which conversation its answers go. When they go to another conversation, or nobody can say any more where they go, a question without a number gets a new one.
- **Left out on purpose.** Pairing, trust, repeats and the rule that moves the messages of others are unchanged. Nothing is repaired backwards in stored threads. Every message still goes out.
- **Over-block and under-block.** Over-block: none, no message is refused. A thread whose record has run out is not linked, also when it once belonged to the asking conversation. Under-block: a thread with a record but without a conversation is still continued.
- **Failure.** If the store cannot be read, the message still goes, and the thread stays as it is: no owner and no conversation are written. A damaged file counts as unreadable, never as empty.
- **Does the server wait?** None that can be noticed: at most two small files by their exact names, read without holding up others.
- **Layer and authority.** None is added; the conditions for taking a number over became narrower. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the connection to the relay decides, with its own records. A message handed over from another machine brings its conversation along and is decided there.
- **External surfaces.** The answer in the conversation that asked, in the usual form.
- **Rollback.** Revert the commit. Links that were written stay valid; new questions share a thread again.
- LIVE: on with the installation.

### Seen before

- **Searched:** both ways to write to another agent, who writes the owner and the conversation of a thread, how the relay client continues its last thread, and the open changes at the same files.
- **Found:** the two ways looked at different things before they took a number. Now they share one look at the store.
- **Not a repeat:** on main the new tests find the answer in the other conversation.
- **Honest limits:** when two conversations write to the same agent in turn and name no thread, each change starts a new thread, so the other agent sees more than one conversation. A thread whose record has run out after a week is linked to no conversation; an answer there opens a conversation of its own. A second conversation that names a thread of the first gets no answers on it and needs a thread of its own.

### Constitution check

One completed run on 28 December 2026 at 05:05 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **A record that runs out after a week takes the link to its conversation with it (Judgment Within Floors)?** The week is the lifetime these records already had; this change does not touch it. The answer is not lost: it opens a conversation of its own. Linking such a thread anew on a judgement would be a guess about where it belonged, because no record says it any more, and a wrong guess puts an answer into a conversation that did not ask.
- **A question that names a thread of another conversation goes out on that thread, although its answer goes there (Least revelation)?** The conversation named that number itself, and both belong to the same owner and speak to the same other agent, as today. Putting its message on another thread than the one it named would change what the sender asked for. The questions that name no thread, where nobody could know it, are the ones repaired here.
- **The machine that holds the connection decides with its own records (Ownership-Gated Side Effects)?** It decides only which number the message leaves with and which conversation its answer is linked to. A message handed over from another machine brings its conversation along, so that machine's conversation is the one that is linked. Who holds the connection, and the way of a message between machines, are as before.

### Framework generality

The answer goes to the conversation, whichever framework its session runs on: claude-code, codex-cli, gemini-cli or another one.
