# Side-Effects Review — Group: The chat list of the app hides folded chats and shows all project chats

**Version / slug:** `group-chat-list-folded-and-complete`

**Change class:** correction — corrects: observed: The answer of the server with the names of all topics still named the chats that the list keeps folded, and the Mac app makes a row from every name it gets.; The first answer of the chat list, the only one that the Mac app reads, left out project chats that only another computer of the agent holds. — surface: the chat list in the Mac and iPhone app and the chat list in the Mac and iPhone app

1. **Harm, one per member:** (1) Old chats that the agent had only with itself could stand loose between the real conversations, although the list keeps them folded. (2) The Mac app reads only the first page of the chat list. The server added the other project chats of its own computer to it, and left those of other computers to later pages. Such chats can be missing there. The answer was counted, the list of the app itself was not looked at.
2. **Smallest change:** (1) One rule in one function for both answers, one remembered reading of the other machines, and a filter at the end of the topics answer. (2) The background reading of the change before goes on to the end of each list, and the part that adds project chats takes the remembered rows from there.
3. **Left out:** (1) The chat list and what it folds, the pages of the list, the activity dates, every stored record and message, and the topics answer for a browser, a member, the agent and another machine stay as they are. (2) The order and the content of the page itself, its later pages, the unread total, the limits for the added rows, every stored record and message, and the answer for a browser, a member, the agent and another machine stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Folded chats stay folded in the topics answer of the app | group-chat-list-folded-and-complete.md | upgrades/side-effects/chat-list-folded-and-complete.eli16.md |
| Project chats of another computer stand beside the first page | group-chat-list-folded-and-complete.md | upgrades/side-effects/chat-list-folded-and-complete.eli16.md |

Both members change `mobileConversationRoutes.ts` and `quietAgentChats.ts`: the first adds the shared rule for folded chats and the background reading of the other computers, the second lets that reading go on to the end of each list and uses the remembered rows beside the first page. Each adds its own cases to three test files. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both correct the same list of chats and use the same background reading of the other computers, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the second member reads the remembered rows that the background reading of the first one brings. Both look at the same answer of another computer, so no second question is asked.
- **Which setting removes it?** `mobilePairing.native.foldedTopics.enabled` is new and on. Off names every chat again. For the project chats of other computers no setting is added.

## Side-effects questions

1. **Over-block:** A folded chat cannot be opened in an app that builds its rows only from the topic names, until that app knows the mark. No chat is taken away by this change.
2. **Under-block:** An open question, a place the owner gave and what another machine alone knows can be ten minutes old. A new message counts at once. A chat is missing until the first answer after a start, and again when its machine has been silent for more than a day. Its last message and its mark can be ten minutes old.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may see a chat is decided before this, as before. The change can only leave a name out, never add one. The access check runs over the remembered rows at every request. See docs/signal-vs-authority.md.
5. **Interactions:** the second member reads the remembered rows that the background reading of the first one brings. Both look at the same answer of another computer, so no second question is asked. The list gives the same rows as before, its conditions only moved into the shared function. An activity date can still come for a chat that is left out, and no row is made from a date alone. The folded chats of the first member are read from the same background reading. The remembered rows also serve the list when a machine is silent, and their checks are the same.
6. **External surfaces:** The names in the topics answer for the paired app of the owner; The rows of project chats beside the first page, for the paired app of the owner.
7. **Multi-machine posture:** The machine that leads the Telegram connection decides and asks each other machine in the background. A machine that refuses makes the answer name every chat. The machine that leads the Telegram connection answers. It reads the list of each other machine in the background, at most eight pages of 200 rows. A silent machine keeps its rows for a day.
8. **Rollback cost:** revert the commit, or one member's files. For the folded chats: turn `mobilePairing.native.foldedTopics.enabled` off, which works at once, or revert. Nothing is stored. For the project chats of other computers: turn `mobilePairing.native.projectRows.enabled` off, which also takes away the added rows of this computer, or revert. Nothing is stored.

## Framework generality

The list belongs to the server and is the same for every program a session runs in. The list belongs to the server and is the same for every program a session runs in.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly eighteen of the 102 cases in the three test files fail. With it all 21210 cases of the 219 named files pass, none skipped.
- Without the repair exactly three of the 103 cases in the three test files fail. With it all 21554 cases of the 226 named files pass, none skipped.

## 6b. Operator-surface quality

Fewer loose rows in the chat list of the app. More project chats beside the first page of the list.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The other machines are asked at most once in ten minutes, and only while an app reads. A reading starts only when an app of the owner asks for the list, at most one in ten minutes. A machine that does not answer costs one question in that time.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Folded chats stay folded in the topics answer of the app: 2026-12-29 #5644 "Old chats of the agent can stand in one folded section"; 2026-12-29 #5690 "Group: old chats stay folded while a computer gives no usable answer"; 2026-12-31 #5764 "More chats of a project come with the first page of the app".
  - Project chats of another computer stand beside the first page: 2026-12-31 #5764 "More chats of a project come with the first page of the app"; 2026-12-29 #5644 "Old chats of the agent can stand in one folded section"; 2026-12-29 #5651 "The first page of the app brings more chats of your projects".
- **Differs:** The list already folded these chats. Only the second answer named them without a mark. Project chats already stood beside the first page. Only those of other computers were left out.

## Constitution check

Checked for each change by 1 January 2027 (one check for the folded chats; one check for the project chats of other computers), every run completed; every point is answered in the member's record: One completed check for the folded chats against 113 standards with 5 possible points, all answered, One completed check for the project chats of other computers against 113 standards with 7 possible points, all answered.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Folded chats stay folded in the topics answer of the app

- **Harm:** The chat list keeps old chats of the agent itself folded: chats in which no message of a person was found and nothing has been written since. A second answer of the server, the one with the names of all topics, did not know about that. It named these chats without any mark. The Mac app makes a row from every name it gets, so the folded chats can stand in its list again, loose between the real conversations. The answer was counted on 1 January 2027; the list of the app itself was not looked at.
- **Smallest change:** one rule in one function for both answers, one remembered reading of the other machines, and a filter at the end of the topics answer.
- **Left out on purpose:** the chat list and what it folds, the pages of the list, the activity dates, every stored record and message, and the topics answer for a browser, a member, the agent and another machine.

### Summary of the change

quietAgentChats.ts holds the one rule (mayStandFolded), the reasons that only the topics answer knows (topicsKeptOpen) and the remembered reading of the other machines (PeerChatFacts). mobileConversationRoutes.ts calls the rule for the list and hands the topics route a function that says which chats are folded for this reader. routes.ts filters or marks at the very end. AgentServer.ts supplies the switch, the open questions and the places the owner gave.

### Decision-point inventory

Is this chat folded for this reader? Fixed records decide it: placement, log, dates, pins, unread marks, sessions, projects, open questions. No model is asked. Any doubt keeps the chat in sight.

### 1. Over-block

A folded chat cannot be opened in an app that builds its rows only from the topic names, until that app knows the mark.

### 2. Under-block

An open question, a place the owner gave and what another machine alone knows can be ten minutes old. In that time such a chat can still be left out. A new message counts at once.

### 3. Level-of-abstraction fit

Simplest sound route: the list and the topics answer are both made by the server, so the one rule stands there and no app needs its own.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. Who may see a chat is decided before this, as before. The change can only leave a name out, never add one. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The list gives the same rows as before; its conditions only moved into the shared function. The tag that says nothing has changed stays steady as long as the same chats are folded. An activity date for a chat that is left out can still come in the separate answer with the dates; no row is made from a date alone.

### 6. External surfaces

The chat list in the Mac and iPhone app.

### 7. Multi-machine posture

The machine that leads the Telegram connection decides. It asks each other machine in the background for its own list, at most every ten minutes, while an app reads. Usually one page is enough, never more than eight. No answer waits for this. Until the first round is through, every chat is named. A machine that falls silent keeps what was last known of it, so chats do not come and go with its pauses. A machine that refuses, or cannot read its message log, makes the answer name every chat.

### 8. Rollback cost

Turn `mobilePairing.native.foldedTopics.enabled` off, which works at once, or revert the commit. Nothing is stored, so nothing has to be undone.

### Conclusion

The change only leaves names out of one answer for one reader, and says everything when in doubt. To be looked at after the installation: Topic Management counts on 2 January 2027 before 17:30 Pacific which chats the app is still told of, and a look at the Mac app and at a simulated iPhone follows in the same time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored. What is remembered of other machines lives in memory, is renewed every ten minutes while an app reads, and is gone after a restart.

### Evidence pointers

tests/unit/quiet-agent-chats.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: Topic Management counts on 2 January 2027 before 17:30 Pacific which chats the app is still told of, and a look at the Mac app and at a simulated iPhone follows in the same time.

### Seen before

- **Searched:** the place where the list decides what is folded, the route that names the topics, the background reading of other machines for the list, the readers of the topics answer, and the open changes on these files.
- **Found:** the list decides inside its own request, with the answers of the other machines in hand. The topics route does not have them.
- **Used again:** the placement records, the scan of the message log, the signed question to another machine, the unread marks, the pins and the stored decisions of the owner.
- **Differs:** the rule is taken out of the list into one function, and both places call it. There is no second rule.

### Constitution check

One completed run on the record on 1 January 2027 at 13:02 Pacific, 113 standards, 5 possible points, all answered here:

- **Ten minutes between two readings (Judgment Within Floors):** kept. The reading looks only for what this machine does not know by itself. Every Telegram message passes through the machine that leads the connection, which is the one that answers, so a new message counts at once and waits for no reading. What can be ten minutes late is an unread mark or a session on another machine, an open question, and a place the owner gave. An earlier reading after each small event would ask every machine again for each app that is open. The list itself is not held back by this: it asks the other machines as before.
- **Eight pages (Judgment Within Floors):** kept, and it hides nothing. When something unread or newer may still stand behind the eighth page, every chat that this machine did not name so far stays in the answer. The limit ends the reading, not the sight of a chat. A case holds this.
- **A silent machine keeps its last word (Verify the State, Not Its Symbol):** kept. A silence says nothing new in either direction. If it counted as doubt, all folded chats would come back into the list at every pause of one machine and vanish again afterwards. A message written meanwhile does not depend on that machine, because it passes through the answering one. A machine that answers and cannot read its log is different: then every chat is named.
- **The same interval also while a machine is silent (No Unbounded Loops):** kept. There is no loop and no timer. A reading starts only when an app asks for the topics, at most one in ten minutes, each question ends after a fixed time, and no second round starts beside a running one. Ten minutes is already the long pause; a longer one would only delay the first reading after the machine is back.
- **Some app versions cannot open such a chat (The User Experience Is the Product):** true, weighed before building, and named in this paper. These are old chats in which no message of a person was found, nothing is unread and no question is open. The browser and the further pages of the phone's list still have them, and any new message brings a chat back. The other side is a list in which the real conversations stand among many such rows. An app that knows the mark gets every chat without a further change of the server, and a switch brings them all back at once.

### Second-pass review

**Reviewer:** Topic Management, a session that did not write the change, on 1 January 2027. App Performance had set the conditions for the background reading before it was built.

**Verdict:** PASS

1. One rule decides for the list and for the topics answer. The reasons of the list are the same as before.
2. Only the paired app of the owner is concerned. Everything that cannot be read leads to an answer with every chat.
3. No answer waits for the reading of other machines. The switch is read at every request.
4. The reviewer counted the chats that would be left out on the running server, a second time by another way, and looked at a sample of them by name. None had a message of a person, none was a project or belonged to one.
5. The reviewer asked for two truer sentences in the guide for agents: what can be ten minutes old, and that an app without the mark may be unable to open such a chat, also from a search. Both were changed afterwards. No line of code or test changed with them.
6. The builder departed from the conditions for the reading in two places and named them: more than one page is read when something unread or newer stands behind the first, at most eight; and a refusal, unlike a silence, makes the answer name every chat.
7. The reviewer ran no test files. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/server/quietAgentChats.ts, src/server/mobileConversationRoutes.ts, src/server/routes.ts, src/server/AgentServer.ts, src/data/awareness/quiet-agent-chats.md. Test file: tests/unit/quiet-agent-chats.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** The chat list keeps old chats of the agent itself folded: chats in which no message of a person was found and nothing has been written since. A second answer of the server, the one with the names of all topics, did not know about that. It named these chats without any mark. The Mac app makes a row from every name it gets, so the folded chats can stand in its list again, loose between the real conversations. The answer was counted on 1 January 2027; the list of the app itself was not looked at.
- **Smallest change.** One rule in one function for both answers, one remembered reading of the other machines, and a filter at the end of the topics answer.
- **Left out on purpose.** The chat list and what it folds, the pages of the list, the activity dates, every stored record and message, and the topics answer for a browser, a member, the agent and another machine.
- **Over-block and under-block.** An app that does not know the mark may be unable to open a folded chat, also from a search. The browser and the further pages of the phone's list still have it.
- **Failure.** Every source that cannot be read leads to the answer as it was before: all chats, no mark.
- **Does the server wait?** No answer waits for the new reading. It runs in the background, one round at a time for all apps.
- **Layer and authority.** No new authority. Who may see a chat is decided before this, as before. The change can only leave a name out, never add one. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads the Telegram connection decides. It asks each other machine in the background for its own list, at most every ten minutes, while an app reads. Usually one page is enough, never more than eight. No answer waits for this. Until the first round is through, every chat is named. A machine that falls silent keeps what was last known of it, so chats do not come and go with its pauses. A machine that refuses, or cannot read its message log, makes the answer name every chat.
- **External surfaces.** The chat list in the Mac and iPhone app.
- **Rollback.** Turn `mobilePairing.native.foldedTopics.enabled` off, which works at once, or revert the commit. Nothing is stored, so nothing has to be undone.
- LIVE: on with the installation

### Seen before

- **Searched:** the place where the list decides what is folded, the route that names the topics, the background reading of other machines for the list, the readers of the topics answer, and the open changes on these files.
- **Found:** the list decides inside its own request, with the answers of the other machines in hand. The topics route does not have them.
- **Used again:** the placement records, the scan of the message log, the signed question to another machine, the unread marks, the pins and the stored decisions of the owner.
- **Differs:** the rule is taken out of the list into one function, and both places call it. There is no second rule.

### Constitution check

One completed run on the record on 1 January 2027 at 13:02 Pacific, 113 standards, 5 possible points, all answered here:

- **Ten minutes between two readings (Judgment Within Floors):** kept. The reading looks only for what this machine does not know by itself. Every Telegram message passes through the machine that leads the connection, which is the one that answers, so a new message counts at once and waits for no reading. What can be ten minutes late is an unread mark or a session on another machine, an open question, and a place the owner gave. An earlier reading after each small event would ask every machine again for each app that is open. The list itself is not held back by this: it asks the other machines as before.
- **Eight pages (Judgment Within Floors):** kept, and it hides nothing. When something unread or newer may still stand behind the eighth page, every chat that this machine did not name so far stays in the answer. The limit ends the reading, not the sight of a chat. A case holds this.
- **A silent machine keeps its last word (Verify the State, Not Its Symbol):** kept. A silence says nothing new in either direction. If it counted as doubt, all folded chats would come back into the list at every pause of one machine and vanish again afterwards. A message written meanwhile does not depend on that machine, because it passes through the answering one. A machine that answers and cannot read its log is different: then every chat is named.
- **The same interval also while a machine is silent (No Unbounded Loops):** kept. There is no loop and no timer. A reading starts only when an app asks for the topics, at most one in ten minutes, each question ends after a fixed time, and no second round starts beside a running one. Ten minutes is already the long pause; a longer one would only delay the first reading after the machine is back.
- **Some app versions cannot open such a chat (The User Experience Is the Product):** true, weighed before building, and named in this paper. These are old chats in which no message of a person was found, nothing is unread and no question is open. The browser and the further pages of the phone's list still have them, and any new message brings a chat back. The other side is a list in which the real conversations stand among many such rows. An app that knows the mark gets every chat without a further change of the server, and a switch brings them all back at once.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

## Member: Project chats of another computer stand beside the first page

- **Harm:** The Mac app reads only the first page of the chat list. Beside it the server sends the other project chats, so that each one stands under its project. But it sent only those of the computer that answered. A project chat that only another computer of the same agent holds was left to the later pages, which the Mac app does not read. Such chats can be missing there, also for a person who looks for them under their project. The answer was counted on 1 January 2027; the list of the app itself was not looked at.
- **Smallest change:** the background reading of the change before goes on to the end of each list, and the part that adds project chats takes the remembered rows from there. No new route, no new store, no new timer.
- **Left out on purpose:** the order and the content of the page itself, its later pages, the unread total, the limits for the added rows, every stored record and message, and the answer for a browser, a member, the agent, another machine and a list of one computer alone.

### Summary of the change

quietAgentChats.ts reads each list to its end, at most eight pages, and says for folded chats the same as before. mobileConversationRoutes.ts hands the pages it read to the remembered rows and adds from there the project chats this computer does not have. conversationKnownRows.ts counts when rows of a machine became void, so that the sorted rows are made anew.

### Decision-point inventory

Does this chat belong beside the first page? Fixed records decide it: the project, the access of the reader, whether this computer has the chat itself, the two limits. No model is asked.

### 1. Over-block

None. No chat is taken away by this change.

### 2. Under-block

A chat is missing until the first answer after a start, and again when its machine has been silent for more than a day. A chat behind the eighth page of its machine, or one that finds no room, comes with a later page as before. Its last message and its mark can be ten minutes old, longer while the machine is silent. After a pause of more than a day the first read can show such a row once more. A chat that left its machine can stay until the next round of asking.

### 3. Level-of-abstraction fit

Simplest sound route: the server makes this part of the page already, so the missing rows are added in the same place and no app needs a change.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. Who may see a chat is checked at every request for these rows too, as for every other row of the list. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The folded chats of the change before are read from the same background reading. Their rule is the same, with one exception: of a list longer than eight pages, the unseen rest counts as known when its machine says that nothing unread stands behind what was read, and the list is already older there than the chat was when it was folded. The remembered rows also serve the list when a machine is silent; they are now fuller, and their checks are the same.

### 6. External surfaces

The chat list in the Mac and iPhone app.

### 7. Multi-machine posture

The machine that leads the Telegram connection answers. It asks each other machine in the background for its list, at most every ten minutes, while an app of the owner reads, at most eight pages of 200 rows for each machine, these one after the other. No answer waits for this added reading; a later page and a long one wait for the other machines as before. After a start the rows are missing until the first answer is there. A machine that is silent keeps its rows for a day. They are sorted out anew only after a round of asking, so the first read after a longer pause can still show them once. A machine that refuses loses its own rows at once.

### 8. Rollback cost

Revert the commit. The switch `mobilePairing.native.projectRows.enabled` turns all these rows off at once, also those of this computer. Nothing is stored, so nothing has to be undone.

### Conclusion

The change only adds rows that the owner may see already on a later page, in a place where the app looks. To be looked at after the installation: Claude Builder Four looks at the Mac app within one day whether a project chat that only another computer holds stands under its project, and App Performance reads the request times of the other machines.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored. The remembered rows live in memory, are renewed every ten minutes while an app reads, end after a day, and are gone after a restart.

### Evidence pointers

tests/unit/quiet-agent-chats.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: Claude Builder Four looks at the Mac app within one day whether a project chat that only another computer holds stands under its project, and App Performance reads the request times of the other machines.

### Seen before

- **Searched:** the part that adds project chats beside the first page, the remembered rows for machines that are silent, the background reading for folded chats, and the open changes on these files.
- **Found:** the first page already had room and rules for such rows, but took them only from its own computer. The remembered rows of other machines were kept only for the time in which a machine is silent.
- **Used again:** the remembered rows with their access check, their read marks and their end after a day, the background reading, the two limits of 400 rows and 160,000 bytes, the shortened last message.
- **Differs:** the reading goes to the end of each list instead of stopping after the first page that settles the folded chats, and its pages are remembered.

### Constitution check

One completed run on the record on 1 January 2027 at 13:17 Pacific, 113 standards, 7 possible points, all answered here:

- **Eight pages for one list (Judgment Within Floors):** kept, and no chat becomes unreachable by it. The rows beside the first page are an addition; every chat still comes on the later pages of the list, as before. Eight pages are more rows than the whole addition may carry, so a longer reading would bring hardly anything that finds room.
- **The unread rest of a very long list (Verify the State, Not Its Symbol):** my sentence was not exact and is corrected in this paper. The rest is not guessed from the last rows. The answering machine itself says with each page whether something unread stands behind it. Only when it says no, and the list, which runs from new to old, is already older than the chat was when it was folded, does the rest count as known. Otherwise every chat that was not named stays in sight. A case holds both sides.
- **Ten minutes between two readings (Judgment Within Floors):** kept. The interval comes from the change before, where it was weighed for the load on the other machines. Here it only says how old a row can be that was missing entirely until now. A chat that moves to this computer is taken from here at once. The list itself still asks the other machines at every request.
- **The end after one day (Judgment Within Floors):** kept. It is the rule that the remembered rows already have for silent machines, not a new one. A row says what a machine last answered about a chat, and after a day nobody can say whether that machine still holds it. The row comes back with the first answer.
- **The two limits for the added rows (Judgment Within Floors):** not changed here, and now named with their values: 400 rows and 160,000 bytes. What finds no room is counted for each project in the answer and comes with the later pages, so it is neither hidden nor out of reach.
- **Silent machines are asked at a fixed interval (No Unbounded Loops):** there is no loop and no timer. A reading starts only when an app of the owner asks for the list, at most one in ten minutes, the pages of a machine one after the other, and no second round starts beside a running one. Each question ends after a fixed time, and the first question without an answer ends the reading of that machine. So a silent machine costs one question in ten minutes. A longer pause would only delay the return of its chats.
- **Repeated reading as an action of its own (No Unbounded Self-Action):** the same bound holds when a machine fails for long: one question in ten minutes while somebody uses the app, none when nobody does. A failure starts nothing else, sends nothing and writes nothing.

### Second-pass review

**Reviewer:** Topic Management, a session that did not write the change, on 1 January 2027. App Performance had set the limits for the first page.

**Verdict:** PASS

1. Only the paired app of the owner and only the list over all machines are concerned.
2. The access check runs over the remembered rows at every request. A chat that this computer holds is always taken from here, and a chat deleted here does not come back from another machine.
3. A late old answer cannot undo a newer one or a refusal.
4. The unread mark of such a chat is the word of its machine, less what was read here, never a number. Nobody waits for another machine.
5. The reviewer asked for the end of a day to be named in the guide, and read the second version once more as a whole difference: the sorted rows are made anew after each round and after every refusal. One small lag is accepted: a chat that leaves this computer shows from another one only after the next round.
6. App Performance asked that the sorting is done once for each round and that the first page takes hardly longer. The builder measured this with invented rows outside the tests, and it holds.
7. The reviewer ran no test files. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts, src/server/quietAgentChats.ts, src/server/conversationKnownRows.ts, src/data/awareness/project-chats-first-page.md. Test file: tests/unit/quiet-agent-chats.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** The Mac app reads only the first page of the chat list. Beside it the server sends the other project chats, so that each one stands under its project. But it sent only those of the computer that answered. A project chat that only another computer of the same agent holds was left to the later pages, which the Mac app does not read. Such chats can be missing there, also for a person who looks for them under their project. The answer was counted on 1 January 2027; the list of the app itself was not looked at.
- **Smallest change.** The background reading of the change before goes on to the end of each list, and the part that adds project chats takes the remembered rows from there. No new route, no new store, no new timer.
- **Left out on purpose.** The order and the content of the page itself, its later pages, the unread total, the limits for the added rows, every stored record and message, and the answer for a browser, a member, the agent, another machine and a list of one computer alone.
- **Over-block and under-block.** Nothing. The rows that were given before are all still given, in the same order, before the new ones.
- **Failure.** A machine that gives no answer keeps its remembered rows for a day. A machine that refuses loses its own rows, and the rows of the others stay. An answer without a list changes nothing that is remembered, as in the list itself today. When the added rows cannot be put together at all, the page comes as it was before.
- **Does the server wait?** No answer waits for the added reading. It runs in the background, one round at a time for all apps.
- **Layer and authority.** No new authority. Who may see a chat is checked at every request for these rows too, as for every other row of the list. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads the Telegram connection answers. It asks each other machine in the background for its list, at most every ten minutes, while an app of the owner reads, at most eight pages of 200 rows for each machine, these one after the other. No answer waits for this added reading; a later page and a long one wait for the other machines as before. After a start the rows are missing until the first answer is there. A machine that is silent keeps its rows for a day. They are sorted out anew only after a round of asking, so the first read after a longer pause can still show them once. A machine that refuses loses its own rows at once.
- **External surfaces.** The chat list in the Mac and iPhone app.
- **Rollback.** Revert the commit. The switch `mobilePairing.native.projectRows.enabled` turns all these rows off at once, also those of this computer. Nothing is stored, so nothing has to be undone.
- LIVE: on with the installation

### Seen before

- **Searched:** the part that adds project chats beside the first page, the remembered rows for machines that are silent, the background reading for folded chats, and the open changes on these files.
- **Found:** the first page already had room and rules for such rows, but took them only from its own computer. The remembered rows of other machines were kept only for the time in which a machine is silent.
- **Used again:** the remembered rows with their access check, their read marks and their end after a day, the background reading, the two limits of 400 rows and 160,000 bytes, the shortened last message.
- **Differs:** the reading goes to the end of each list instead of stopping after the first page that settles the folded chats, and its pages are remembered.

### Constitution check

One completed run on the record on 1 January 2027 at 13:17 Pacific, 113 standards, 7 possible points, all answered here:

- **Eight pages for one list (Judgment Within Floors):** kept, and no chat becomes unreachable by it. The rows beside the first page are an addition; every chat still comes on the later pages of the list, as before. Eight pages are more rows than the whole addition may carry, so a longer reading would bring hardly anything that finds room.
- **The unread rest of a very long list (Verify the State, Not Its Symbol):** my sentence was not exact and is corrected in this paper. The rest is not guessed from the last rows. The answering machine itself says with each page whether something unread stands behind it. Only when it says no, and the list, which runs from new to old, is already older than the chat was when it was folded, does the rest count as known. Otherwise every chat that was not named stays in sight. A case holds both sides.
- **Ten minutes between two readings (Judgment Within Floors):** kept. The interval comes from the change before, where it was weighed for the load on the other machines. Here it only says how old a row can be that was missing entirely until now. A chat that moves to this computer is taken from here at once. The list itself still asks the other machines at every request.
- **The end after one day (Judgment Within Floors):** kept. It is the rule that the remembered rows already have for silent machines, not a new one. A row says what a machine last answered about a chat, and after a day nobody can say whether that machine still holds it. The row comes back with the first answer.
- **The two limits for the added rows (Judgment Within Floors):** not changed here, and now named with their values: 400 rows and 160,000 bytes. What finds no room is counted for each project in the answer and comes with the later pages, so it is neither hidden nor out of reach.
- **Silent machines are asked at a fixed interval (No Unbounded Loops):** there is no loop and no timer. A reading starts only when an app of the owner asks for the list, at most one in ten minutes, the pages of a machine one after the other, and no second round starts beside a running one. Each question ends after a fixed time, and the first question without an answer ends the reading of that machine. So a silent machine costs one question in ten minutes. A longer pause would only delay the return of its chats.
- **Repeated reading as an action of its own (No Unbounded Self-Action):** the same bound holds when a machine fails for long: one question in ten minutes while somebody uses the app, none when nobody does. A failure starts nothing else, sends nothing and writes nothing.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.
