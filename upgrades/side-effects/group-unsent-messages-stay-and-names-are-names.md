# Side-Effects Review — Group: messages not sent yet survive an ended sign-in, and a long heading is no name, and a card shows the answer it was given

**Version / slug:** `group-unsent-messages-stay-and-names-are-names`

**Change class:** correction — corrects: observed: on 26 December 2026, with the real page code and an invented server, a waiting message was deleted without a word when the sign-in ended while the page was open, when one read was refused, and when a late answer of an earlier sign-in arrived; on 26 December 2026 the guide of one agent told every session "I am If this conversation is ...", because a rule stood as the first title in AGENT.md; in December 2026 an owner answered the card about caring for a machine, saw nothing change on it, and could not tell that the answer had been taken — surface: the dashboard console, its unlock page and its saved messages and the guide names the agent, or its project where AGENT.md gives no name and the cards with buttons for machine care, a restart, a quiet conversation and recommended services in Telegram

1. **Harm, one per member:** (1) A message written without a connection waits in the browser until it can be sent. When the server no longer accepted the sign-in of the open page, or refused a single read, the page signed the person out and deleted everything that was waiting. It did not say so. Reproduced on 26 December 2026 with the real page code; how often it happened to somebody was not counted. (2) The guide every session reads names the agent after the first title in AGENT.md. When a person puts a rule on top of that file, the rule became the name. Seen on one agent on 26 December 2026: nothing said who the agent is. (3) An owner tapped a button on a card and nothing changed on it: the text and all buttons stayed as before. The only sign was a short pop-up, and Telegram shows none if the answer comes a little late. Reported once; how often it happened was not counted.
2. **Smallest change:** (1) The reason the server gives decides. An ended sign-in locks the page and deletes nothing; a refused read is only a refused read; an answer to an earlier sign-in is ignored. (2) A first title of more than 40 characters is not taken as a name. The project name stands instead, as it already does when there is no title. The next update puts a wrong guide right by itself. (3) One shared step after a tap: the answer stands under the text of the card, and the buttons that no longer do anything go. It replaces three separate places that only sent the pop-up.
3. **Left out:** (1) Withdrawing a browser still deletes its saved messages. The maturation page has the same rule for refused reads but keeps no messages; it is a change of its own. (2) A short rule on top is still taken as a name. Two other readers of the first title only label the project map and the self-knowledge; no harm was seen there. (3) Cards that close themselves already keep their own way: work cards, pairing a phone, the question about the tunnel and questions of a running session. Cards answered before this change stay as they are until somebody taps them again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| When the sign-in on the dashboard ends, the page locks and keeps the messages that were not sent yet | group-unsent-messages-stay-and-names-are-names.md | upgrades/side-effects/unsent-messages-stay-and-names-are-names.eli16.md |
| A title of more than 40 characters in AGENT.md is not taken as the name of the agent | group-unsent-messages-stay-and-names-are-names.md | upgrades/side-effects/unsent-messages-stay-and-names-are-names.eli16.md |
| After a tap on a card in Telegram the answer stands under it and the used buttons go away | group-unsent-messages-stay-and-names-are-names.md | upgrades/side-effects/unsent-messages-stay-and-names-are-names.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was reproduced or seen in use, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A sign-in that is no longer valid is still locked at the first read that needs it. A name longer than 40 characters is no longer taken from the title; a line "**Name**: ..." in the same file still gives it. No tap on a card is refused that was taken before.
2. **Under-block:** If the server refused an invalid sign-in with a new, unknown reason, the page would stay open with unreadable parts; the server still gives nothing out. A rule of up to 40 characters on top is still taken as the name. A card that this machine does not know keeps its buttons, because its question may still be open on another machine; a tap says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The other tabs of the dashboard lock through the same stored mark as before. The refresh of the guide replaces only its own block; what a person wrote stays. The cards that close themselves keep their own way, and two quick taps on one list keep both answers.
6. **External surfaces:** the unlock page of the console gets one sentence and loses one button, and a refused read shows its own line on its own page; the line that names the agent in its guide, for agents whose first title is longer than 40 characters; three kinds of cards in Telegram show the answer; the internal way for taps carries the text and the buttons of the card as well.
7. **Multi-machine posture:** as in the members' records: saved messages belong to one browser and one machine, as before; each machine reads the name of an agent from its own file. The machine that receives a tap changes the card only when it holds the question itself.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Saved messages keep their format; the older page would delete them again when a sign-in ends.

## Framework generality

The dashboard and the reading of the name are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The ended sign-in: without the change exactly the fifteen planned cases of 67 fail. With it, joined with the main branch of 26 December, 901 unit, 12 integration and 15 end-to-end cases pass, none skipped; one case that needs a real Chrome failed on a Linux machine without one and passed on the Mac.
- The name of the agent: without the change exactly the two planned cases fail. With it, joined with the main branch of 26 December, 2,184 unit, 15 integration and 17 end-to-end cases pass.
- The answered card: without the change exactly the seven planned cases of 97 fail. With it, joined with the main branch of 26 December and taken over two runs, 2,894 unit, 762 integration and 391 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

The locked page says why it is locked. Two more short sentences appear only when they are true. A refused read leaves the person on the page and says there what could not be read. The button that deleted all waiting messages with one tap is gone. No raw values or ids are added, and at 390 pixels nothing runs off the side. On a card in Telegram the answer is one plain line, and only the buttons that still work stay.

## 6c. Delight the user

Somebody who wrote a message without a connection finds it again after unlocking.

1. Clear visual hierarchy: the PIN box first, the button under it, then the reason.
2. One obvious next action: Unlock.
3. Calm spacing and type: the same card and the same style as before, with one button less.
4. No internal ids or raw formatting: plain sentences.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show both versions with made-up data in Chrome on 26 December 2026, no live dashboard and no physical phone. Before, both cases showed the same lock screen without a word, so those pictures are the same on purpose.

The sign-in ended while the page was open. Phone:

Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-390.png
After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-390.png

The sign-in ended while the page was open. Computer:

Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-1280.png
After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-1280.png

One read was refused. Phone:

Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-390.png
After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-390.png

One read was refused. Computer:

Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-1280.png
After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A refused read is asked less often than before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the ended sign-in, three possible points, all answered in the record, the code stays, one run for the name of the agent, three possible points, all answered in the record, the code stays, one run for the answered card, four possible points, all answered in the record, two sentences of the record were corrected, the code stays.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-390.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-390.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-1280.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-1280.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-390.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-390.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-1280.png, upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-1280.png. The words are as the record says, and nothing is cut at the side.

## Member: A sign-in that ends keeps the messages that were not sent yet

- **Harm:** a message written without a connection waits in the browser until it can be sent. When the server no longer accepted the sign-in of the open page, or refused a single read, the page signed the person out and deleted everything that was waiting. It did not say so. A late answer to an earlier sign-in did the same to the new one. Reproduced on 26 December 2026 with the real page code; how often it happened to somebody was not counted.
- **Smallest change:** the reason the server gives decides. An ended sign-in locks the page and deletes nothing; a refused read is only a refused read; an answer to an earlier sign-in is ignored. The page has fewer lines than before.
- **Left out on purpose:** withdrawing a browser, which still deletes its saved messages; a sign-out in another tab; the review of messages after a recovery of the server; and the maturation page, which has the same rule for refused reads but keeps no messages. That page was handed over as work of its own. The function that clears the whole store stays in the store with its tests, but no page calls it any more.

### Summary of the change

getOnce remembers the sign-in it started with and lets the server's reason decide: a 401, or a 403 with "Invalid auth token", ends the sign-in; any other 403 is a refused read. signInEnded replaces signOut: it locks all tabs through the existing fence and never touches the saved messages. The runner shows saved messages only for the browser identity the server has confirmed. Tier 1.

### Decision-point inventory

One: which refusal ends a sign-in. Before, every 401 and nearly every 403 did; now only the two answers with which the server says that it does not know the sign-in.

### 1. Over-block

None found. A sign-in that is no longer valid is still locked at the first read that needs it.

### 2. Under-block

A server that refused an invalid sign-in with a new, unknown reason and a 403 would leave the page open with unreadable parts. The server itself still gives nothing out.

### 3. Level-of-abstraction fit

Simplest sound route: the one function through which every page reads, because there the reason is known, and the runner that shows the saved messages.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.

### 4. Signal and authority

The server alone decides whether a sign-in and a browser are valid. The page only follows its answer and never sends a message under another browser key. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other tabs lock through the same stored mark as before. The connection line and its saved reads are not touched. The old dashboard page removes the shared sign-in when its own session ends; the console then locks as before and also keeps the messages.

### 6. External surfaces

The unlock page of the console gets one sentence and loses one button. A refused read shows its own line on its own page. No route and no setting changes.

### 6b. Operator-surface quality

The locked page says why it is locked. Two more short sentences appear only when they are true: messages wait in this browser, or text was typed and is lost. A refused read leaves the person on the page and says on that page what could not be read. The button that deleted all waiting messages with one tap is gone. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Somebody who wrote a message without a connection finds it again after unlocking.

1. Clear visual hierarchy: the PIN box first, the button below it, the reason under both.
2. One obvious next action: Unlock.
3. Calm spacing and type: the same card and the same style as before, with one button less.
4. No internal ids or raw formatting: plain sentences.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show both versions with made-up data in Chrome on 26 December 2026, with the answers the server gives today. The waiting message and the typed text come from the picture script. They do not show a live dashboard or a physical phone.

The sign-in ended while the page was open. Phone

- Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-390.png

![Before: The sign-in ended while the page was open. Phone](shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-390.png)

- After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-390.png

![After: The sign-in ended while the page was open. Phone](shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-390.png)

The sign-in ended while the page was open. Computer

- Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-1280.png

![Before: The sign-in ended while the page was open. Computer](shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-sign-in-ended-1280.png)

- After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-1280.png

![After: The sign-in ended while the page was open. Computer](shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-sign-in-ended-1280.png)

One read was refused. Phone

- Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-390.png

![Before: One read was refused. Phone](shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-390.png)

- After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-390.png

![After: One read was refused. Phone](shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-390.png)

One read was refused. Computer

- Before: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-1280.png

![Before: One read was refused. Computer](shots/an-ended-sign-in-keeps-messages-not-sent-yet/before-one-read-refused-1280.png)

- After: upgrades/side-effects/shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-1280.png

![After: One read was refused. Computer](shots/an-ended-sign-in-keeps-messages-not-sent-yet/after-one-read-refused-1280.png)

### 7. Multi-machine posture

Saved messages belong to one browser and one machine, as before. A confirmation counts only for the machine and the browser key it was given for, so a page that changes to another machine shows nothing of that one before it is confirmed.

### 8. Rollback cost

Revert the commit. Saved messages keep their format; the older page reads them and would delete them again when a sign-in ends.

### Conclusion

A message that was not sent yet is no longer lost because a sign-in ended or a read was refused. Tried on 26 December 2026 with the real page code, an invented server and one invented message: of six cases the old page lost the message in three, the new one in none. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer and no new loop. A refused read is asked less often than before.

### Evidence pointers

tests/unit/console-lifecycle.test.ts, tests/unit/console-outbox-runner.test.ts, tests/e2e/web-chat-durable-outbox-alive.test.ts. Tried on 26 December 2026 with the real page code, an invented server and one invented message: of six cases the old page lost the message in three, the new one in none. No time was measured.

### Seen before

- **Searched:** every place in the console that signs out or clears saved messages, the design of the saved messages, the reasons the server gives with a refusal, the tests, what has landed on these files, and open changes.
- **Found:** the design names four ways in which a saved message ends: sent, removed, signed out, browser withdrawn. An ended sign-in is none of them. The console has no sign-out button, so the path that deletes everything was used by this error alone.
- **Differs:** a page opened after the sign-in had ended already kept the messages. Now both ways do the same.

### Constitution check

One completed run, 113 standards, three possible points, all answered here; the code stays.

- **Is it called done without a live dashboard?** The record says what was shown and what was not. One case runs in real Chrome against the real server, from the message written offline to its single arrival. The pictures use made-up data and say so. Nobody has tried it on a physical phone yet.
- **Does the page ask for a PIN?** Yes, as it did before. This change adds no PIN and does not ask for it more often: a refused read, which used to lock the page, no longer does.
- **Is the maturation page a known fault without an owner?** No. It is an order of its own with a written draft, next in line after this change. That page keeps no messages, so nothing is lost there meanwhile.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change and read the code. Identity and Security Levels read the sign-in part, asked for two corrections in the first version and passed the second. One Decision Card read the words a person sees.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The words with which the server refuses an invalid sign-in are exactly the ones the page looks for. Every other 403 refuses one read and is not repeated.
2. An answer to an earlier sign-in is dropped, and this is checked again after its text has been read.
3. Before anything shared between tabs is changed, both the stored key and the stored mark must still be this tab's own. The first version compared only the key; a tab that had not heard of a newer sign-in with the same key could have ended it. Corrected, with a case for it.
4. Saved messages are hidden as soon as the server denies the check, also at its first question. The first version did this only at the second. Corrected, with cases for both answers.
5. A confirmation counts only for the browser it was given for. After a change to another browser key nothing of that one is shown before it is confirmed.
6. Locking stops the sending part before the page is emptied.
7. Nothing deletes saved messages any more except removing one, sending it, or withdrawing the browser. The function that clears the whole store has no caller in the page; it stays with its tests.
8. The two extra sentences on the unlock page appear only when they are true: something waits, or a text box was changed.
9. Left out: the maturation page still ends the shared sign-in on every refusal. The console then locks and keeps the messages. That page has work of its own.

**Pictures reviewed (Ladder Operations):** before-sign-in-ended-390.png, after-sign-in-ended-390.png, before-sign-in-ended-1280.png, after-sign-in-ended-1280.png, before-one-read-refused-390.png, after-one-read-refused-390.png, before-one-read-refused-1280.png and after-one-read-refused-1280.png. All eight were opened by the reviewer. Before, both cases show only the lock screen without a word. After an ended sign-in the lock screen says what happened, readable and not cut at both sizes. After one refused read the page stays and names the refusal. The waiting message and the typed text come from the picture script.

Tier 1. Runtime file: dashboard/console/console.js, dashboard/console/outbox-runner.js, dashboard/console/promises.js, src/data/awareness/web-chat-durable-outbox.md. Test file: tests/unit/console-lifecycle.test.ts, tests/unit/console-outbox-runner.test.ts, tests/e2e/web-chat-durable-outbox-alive.test.ts.

- **Harm removed.** A message written without a connection waits in the browser until it can be sent. When the server no longer accepted the sign-in of the open page, or refused a single read, the page signed the person out and deleted everything that was waiting. It did not say so. A late answer to an earlier sign-in did the same to the new one. Reproduced on 26 December 2026 with the real page code; how often it happened to somebody was not counted.
- **Smallest change.** The reason the server gives decides. An ended sign-in locks the page and deletes nothing; a refused read is only a refused read; an answer to an earlier sign-in is ignored. The page has fewer lines than before.
- **Left out on purpose.** Withdrawing a browser, which still deletes its saved messages; a sign-out in another tab; the review of messages after a recovery of the server; and the maturation page, which has the same rule for refused reads but keeps no messages. That page was handed over as work of its own. The function that clears the whole store stays in the store with its tests, but no page calls it any more.
- **Over-block and under-block.** After an unlock without a connection, saved messages stay hidden until the server has confirmed the browser. They are not lost, and a message written right then is shown.
- **Failure.** If the browser cannot use its storage, this tab still locks. If the reason of a refusal cannot be read, it counts as a refusal of that one read and nothing is deleted.
- **Does the server wait?** No. The page reads the reason from an answer it already has. A refused read of the promises is asked once instead of twice.
- **Layer and authority.** The server alone decides whether a sign-in and a browser are valid. The page only follows its answer and never sends a message under another browser key. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Saved messages belong to one browser and one machine, as before. A confirmation counts only for the machine and the browser key it was given for, so a page that changes to another machine shows nothing of that one before it is confirmed.
- **External surfaces.** The unlock page of the console gets one sentence and loses one button. A refused read shows its own line on its own page. No route and no setting changes.
- **Rollback.** Revert the commit. Saved messages keep their format; the older page reads them and would delete them again when a sign-in ends.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in the console that signs out or clears saved messages, the design of the saved messages, the reasons the server gives with a refusal, the tests, what has landed on these files, and open changes.
- **Found:** the design names four ways in which a saved message ends: sent, removed, signed out, browser withdrawn. An ended sign-in is none of them. The console has no sign-out button, so the path that deletes everything was used by this error alone.
- **Differs:** a page opened after the sign-in had ended already kept the messages. Now both ways do the same.

### Constitution check

One completed run, 113 standards, three possible points, all answered here; the code stays.

- **Is it called done without a live dashboard?** The record says what was shown and what was not. One case runs in real Chrome against the real server, from the message written offline to its single arrival. The pictures use made-up data and say so. Nobody has tried it on a physical phone yet.
- **Does the page ask for a PIN?** Yes, as it did before. This change adds no PIN and does not ask for it more often: a refused read, which used to lock the page, no longer does.
- **Is the maturation page a known fault without an owner?** No. It is an order of its own with a written draft, next in line after this change. That page keeps no messages, so nothing is lost there meanwhile.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.

## Member: A rule on top of AGENT.md is not taken as the agent's name

- **Harm:** The guide every session reads names the agent after the first title in AGENT.md. When a person puts a rule on top of that file, the rule becomes the name. On 26 December 2026 this was seen on one agent: every session was told twice "I am If this conversation is ...", and nothing said who the agent is.
- **Smallest change:** A first title of more than 40 characters is not taken as a name. The project name stands instead, as it already does when there is no title. The next update puts a wrong guide right by itself.
- **Left out on purpose:** No new setting, and the settings are not asked first: they hold the folder's name and would take away a name an agent has. A short rule on top is still taken as a name. Two other readers of the first title only label the project map and the self-knowledge; no harm was seen there.

### Summary of the change

readAgentDisplayName in the updater takes the first title of AGENT.md only when it has at most 40 characters. Otherwise it answers "no name", and its only caller uses the project name.

### Decision-point inventory

One: is the first title a name? Up to 40 characters yes, above no.

### 1. Over-block

A name longer than 40 characters is no longer taken from the title; the project name stands instead. Such a name can be given as a line "**Name**: ..." in AGENT.md, which counts whatever its length up to 80.

### 2. Under-block

A short rule on top, up to 40 characters, is still taken as the name. Length is the one sign that never takes away an ordinary name; brackets and colons stand in real names too.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that reads the name decides what a name can be.

### Framework generality

AGENT.md is the same file for every agent framework, and the guide is built from it by the same function for all.

### 4. Signal and authority

It is a plain fact about a text, its length, and decides only which of two names is written. Nothing is stopped. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call. If the guess is wrong, the project name stands, as for every agent without a title.

### 5. Interactions

AGENT.md missing or unreadable: the project name, as before. The refresh of the guide replaces only instar's own block; what a person wrote below it stays, as before.

### 6. External surfaces

The "Who I Am" line and the compaction seed in CLAUDE.md, for agents whose first title is longer than 40 characters. For all others the text is the same as before.

### 6b. Operator-surface quality

No operator surface. No page, message or form is touched.

### 7. Multi-machine posture

Every computer builds its own guide from its own AGENT.md at its own update, as before. Nothing is sent.

### 8. Rollback cost

Revert the commit. No migration or state repair; nothing is stored. LIVE: on with the installation.

### Conclusion

Every session reads who it is. Tests with invented names: a long rule on top gives the project name; 40 characters count as a name and 41 do not; a name with a bracket stays; a name line counts whatever the title says; an update puts right a guide that already carries the rule.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/claude-md-reference-layout.test.ts. Tests with invented names: a long rule on top gives the project name; 40 characters count as a name and 41 do not; a name with a bracket stays; a name line counts whatever the title says; an update puts right a guide that already carries the rule.

### Seen before

- **Searched:** every place that reads the first title of AGENT.md.
- **Found:** the updater builds the guide's name line from it. The project map and the self-knowledge read a title too, only as a label; the session start prints the first line of the file.
- **Changed:** the updater's one function. No second reader was built.

### Constitution check

One completed run, three possible points, each answered here; the code stays.

- **Judgment within floors (the limits of 40 and 80):** a name over 40 characters in the title is not lost: the project name stands, and a line "**Name**: ..." gives the long name back. The 80 characters for that line are the old limit and are not changed. The title seen as a wrong name had 62 characters. A model call to tell a name from a sentence would cost more than the fault.
- **Verify the state, not its symbol (a short rule still counts as a name):** right, and written down under "Under-block". A short rule on top has not been seen. Any stricter sign, such as brackets or colons, would take real names away.
- **Fixture realness (invented names in the tests):** the invented rule has the shape of the one that was seen: the first line, one hash, a conditional sentence with a number in brackets, longer than 40 characters. The real text belongs to one agent's private file and is not copied into public code.

### Second-pass review

**Reviewer:** Ladder Operations

Read by a session that did not write it (Ladder Operations), on the code of head c3eab026, the same changed lines as f352eb77 on the later base: PASS. One condition at the one place, both sides of the limit tested, a name line still wins, and an existing wrong guide is put right by the next update. The reader confirmed the harm in its own guide. After the first installation the name line of an agent's own guide is looked at once.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/unit/claude-md-reference-layout.test.ts.

- **Harm removed.** The guide every session reads names the agent after the first title in AGENT.md. When a person puts a rule on top of that file, the rule becomes the name. On 26 December 2026 this was seen on one agent: every session was told twice "I am If this conversation is ...", and nothing said who the agent is.
- **Smallest change.** A first title of more than 40 characters is not taken as a name. The project name stands instead, as it already does when there is no title. The next update puts a wrong guide right by itself.
- **Left out on purpose.** No new setting, and the settings are not asked first: they hold the folder's name and would take away a name an agent has. A short rule on top is still taken as a name. Two other readers of the first title only label the project map and the self-knowledge; no harm was seen there.
- **Over-block.** A name longer than 40 characters is no longer taken from the title; the project name stands instead. Such a name can be given as a line "**Name**: ..." in AGENT.md, which counts whatever its length up to 80.
- **Under-block.** A short rule on top, up to 40 characters, is still taken as the name. Length is the one sign that never takes away an ordinary name; brackets and colons stand in real names too.
- **Failure.** AGENT.md missing or unreadable: the project name, as before.
- **Does the server wait?** No. One comparison more on a text already read.
- **Layer and authority.** It is a plain fact about a text, its length, and decides only which of two names is written. Nothing is stopped. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every computer builds its own guide from its own AGENT.md at its own update, as before. Nothing is sent.
- **External surfaces.** The "Who I Am" line and the compaction seed in CLAUDE.md, for agents whose first title is longer than 40 characters. For all others the text is the same as before.
- **Rollback.** Revert the commit. The next update writes the guide again.

### Seen before

- **Searched:** every place that reads the first title of AGENT.md.
- **Found:** the updater builds the guide's name line from it. The project map and the self-knowledge read a title too, only as a label; the session start prints the first line of the file.
- **Changed:** the updater's one function. No second reader was built.

### Constitution check

One completed run, three possible points, each answered here; the code stays.

- **Judgment within floors (the limits of 40 and 80):** a name over 40 characters in the title is not lost: the project name stands, and a line "**Name**: ..." gives the long name back. The 80 characters for that line are the old limit and are not changed. The title seen as a wrong name had 62 characters. A model call to tell a name from a sentence would cost more than the fault.
- **Verify the state, not its symbol (a short rule still counts as a name):** right, and written down under "Under-block". A short rule on top has not been seen. Any stricter sign, such as brackets or colons, would take real names away.
- **Fixture realness (invented names in the tests):** the invented rule has the shape of the one that was seen: the first line, one hash, a conditional sentence with a number in brackets, longer than 40 characters. The real text belongs to one agent's private file and is not copied into public code.

### Framework generality

AGENT.md is the same file for every agent framework, and the guide is built from it by the same function for all.

## Member: A card shows the answer that was given to it

- **Harm:** an owner tapped a button on a card and nothing changed on it: the text and all buttons stayed as before. The only sign was a short pop-up, and Telegram shows none if the answer comes a little late. Reported once. How often it happened was not counted.
- **Smallest change:** one shared step after a tap. The answer stands under the text of the card, and the buttons that no longer do anything go. It replaces three separate places that only sent the pop-up.
- **Left out on purpose:** cards that close themselves already: work cards, pairing a phone, the question about the tunnel and questions of a running session. Cards answered before this change stay as they are until somebody taps them again.

### Summary of the change

Handlers of a tap return a plain text (nothing decided, card unchanged) or a TapAnswer with a line, the buttons that still work, or a later line. settleCard() builds the new card, answerCardTap() in the Telegram adapter sends one edit to the chat of the tapped message. Tier 1.

### Decision-point inventory

One: whether a tap decided something. The part that owns the question says it; the Telegram part does not guess it from the words.

### 1. Over-block

None. No tap is refused that was taken before.

### 2. Under-block

A card that this machine does not know stays as it is, because its question may still be open on another machine. The same holds when the file with the questions cannot be read, and for an offer answered in the dashboard. So such a card can keep buttons that no longer do anything; a tap says so.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that receives every tap, with the decision left to the part that owns the question.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server changes the card, not a session.

### 4. Signal and authority

None is touched. Who may answer is checked where it was checked before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The cards that close themselves keep their own way. Two quick taps on one list are put together by the lines remembered for the newest 50 cards. A later tap does not need them: Telegram sends the card as it stands then, with the earlier answers in its text.

### 6. External surfaces

Three kinds of cards in Telegram. No page, route or setting is new. The internal way for taps carries the text and the buttons of the card as well.

### 7. Multi-machine posture

The machine that receives the tap changes the card, and only when it holds the question itself. A question it does not know leaves the card as it is, because it may belong to another machine. If the lifeline there is older than the server, it passes on neither text nor buttons; then only a card whose buttons all go is changed.

### 8. Rollback cost

Revert the commit. Cards already changed stay as they are; nothing is stored in a new form.

### Conclusion

After a tap that decided something, the card is changed to show the answer. This is proven by runs with a stand-in for Telegram, not yet in a real chat; the first card answered after the installation is looked at. The step that builds the changed card was tried by itself with eleven made-up cards. No card was sent to a real chat, and no time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The card is changed once per answer. Nothing is repeated and no timer is added.

### Evidence pointers

tests/unit/settled-card.test.ts, tests/unit/machine-enrolment-controller.test.ts, tests/unit/machine-restart-now.test.ts, tests/unit/neverSilent-watcher.test.ts, tests/integration/recommended-services-offers.test.ts, tests/e2e/never-silent-alive.test.ts, tests/e2e/telegram-internal-routes-lifeline-secret-lifecycle.test.ts. The step that builds the changed card was tried by itself with eleven made-up cards. No card was sent to a real chat, and no time was measured.

### Seen before

- **Searched:** every kind of button the Telegram part knows, what each does after a tap, the way a tap takes through the lifeline, the tests, and open changes.
- **Found:** three kinds only sent the pop-up. The others already change their card, each in its own way.
- **Differs:** a list of offers holds buttons for several services in one message. So one answer must not close the whole card.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; two sentences of this record were corrected, the code stays.

- **Can an earlier answer be lost because only the newest 50 cards are remembered?** No. Telegram sends the card with every tap as it stands at that moment, so earlier answers are already in its text and stay. This was tried with an empty memory: both answers stand on the card. The memory is needed only when two taps follow so quickly that the second still carries the old text. For a loss, 50 other cards would have to be answered between those two taps, and then only a line would be missing, never a decision.
- **Is the card of another machine changed?** No. The machine that receives the tap changes a card only when it holds the question itself and it is decided there. A question it does not know leaves text and buttons alone. Cases cover this, also for Cancel under a restart that may be counting down on another machine.
- **Is it proven in a real chat?** No, and the record says so now. The runs use a stand-in for Telegram. The conclusion claimed more and was corrected. The first card answered after the installation is looked at.
- **Was the pop-up seen when the edit is refused?** That is not known, and the earlier sentence was too strong. It is sent first, but Telegram can refuse it too. Then the owner sees nothing, as before this change. The decision is saved, and a second tap says that the button was used.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change and read the code. One Decision Card read the words a person sees.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A card is closed only when this machine knows that it is over. A button it does not know keeps its card: the offer may belong to another machine, or the file could not be read. The first version closed the card in both cases. Corrected in four places, with cases for each, and the first version was run against the new cases.
2. An answer that decided nothing, for example that only the owner may choose, changes nothing on the card.
3. In a list of several offers only the answered button goes; the others stay and still work.
4. Two quick taps on one list keep both answers.
5. A move to another engine is written down when it is done, not when it was asked for. After a failed move the button stays.
6. A card that already shows an answer never gets the sentence for an expired one on top.
7. If Telegram refuses the edit, the pop-up has already been sent and nothing else changes. Telegram may refuse the pop-up too; then nothing is seen, as before, and the decision is saved.
8. Known and accepted: an offer that was answered in the dashboard keeps its buttons in Telegram. A tap on one says that it was used.

Tier 1. Runtime file: src/messaging/settledCard.ts, src/messaging/TelegramAdapter.ts, src/lifeline/TelegramLifeline.ts, src/server/routes.ts, src/server/recommendedServiceRoutes.ts, src/monitoring/machineMaintenance/EnrolmentController.ts, src/monitoring/machineMaintenance/RestartNowController.ts, src/monitoring/neverSilent/NeverSilentWatcher.ts, src/monitoring/neverSilent/neverSilentWiring.ts. Test file: tests/unit/settled-card.test.ts, tests/unit/machine-enrolment-controller.test.ts, tests/unit/machine-restart-now.test.ts, tests/unit/neverSilent-watcher.test.ts, tests/integration/recommended-services-offers.test.ts, tests/e2e/never-silent-alive.test.ts, tests/e2e/telegram-internal-routes-lifeline-secret-lifecycle.test.ts.

- **Harm removed.** An owner tapped a button on a card and nothing changed on it: the text and all buttons stayed as before. The only sign was a short pop-up, and Telegram shows none if the answer comes a little late. Reported once. How often it happened was not counted.
- **Smallest change.** One shared step after a tap. The answer stands under the text of the card, and the buttons that no longer do anything go. It replaces three separate places that only sent the pop-up.
- **Left out on purpose.** Cards that close themselves already: work cards, pairing a phone, the question about the tunnel and questions of a running session. Cards answered before this change stay as they are until somebody taps them again.
- **Over-block and under-block.** A card loses a button that could still have been used. The buttons go only after the part that owns the question has said that it is decided.
- **Failure.** If Telegram refuses the change of the card, for example because the text would be too long, the decision stands, the old buttons stay, and one line is written to the log. Telegram may refuse the pop-up as well; then the owner sees nothing, as before this change. A second tap answers that the button was used.
- **Does the server wait?** No. The pop-up is sent first, then one short message to Telegram changes the card. A long move of a conversation is not waited for.
- **Layer and authority.** None is touched. Who may answer is checked where it was checked before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the tap changes the card, and only when it holds the question itself. A question it does not know leaves the card as it is, because it may belong to another machine. If the lifeline there is older than the server, it passes on neither text nor buttons; then only a card whose buttons all go is changed.
- **External surfaces.** Three kinds of cards in Telegram. No page, route or setting is new. The internal way for taps carries the text and the buttons of the card as well.
- **Rollback.** Revert the commit. Cards already changed stay as they are; nothing is stored in a new form.
- LIVE: on with the installation

### Seen before

- **Searched:** every kind of button the Telegram part knows, what each does after a tap, the way a tap takes through the lifeline, the tests, and open changes.
- **Found:** three kinds only sent the pop-up. The others already change their card, each in its own way.
- **Differs:** a list of offers holds buttons for several services in one message. So one answer must not close the whole card.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; two sentences of this record were corrected, the code stays.

- **Can an earlier answer be lost because only the newest 50 cards are remembered?** No. Telegram sends the card with every tap as it stands at that moment, so earlier answers are already in its text and stay. This was tried with an empty memory: both answers stand on the card. The memory is needed only when two taps follow so quickly that the second still carries the old text. For a loss, 50 other cards would have to be answered between those two taps, and then only a line would be missing, never a decision.
- **Is the card of another machine changed?** No. The machine that receives the tap changes a card only when it holds the question itself and it is decided there. A question it does not know leaves text and buttons alone. Cases cover this, also for Cancel under a restart that may be counting down on another machine.
- **Is it proven in a real chat?** No, and the record says so now. The runs use a stand-in for Telegram. The conclusion claimed more and was corrected. The first card answered after the installation is looked at.
- **Was the pop-up seen when the edit is refused?** That is not known, and the earlier sentence was too strong. It is sent first, but Telegram can refuse it too. Then the owner sees nothing, as before this change. The decision is saved, and a second tap says that the button was used.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server changes the card, not a session.
