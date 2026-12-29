# Side-Effects Review — Group: one named word gets a button, and a repair keeps to its own program folder

**Version / slug:** `group-one-word-buttons-repair-own-program-only`

**Change class:** correction — corrects: observed: on 28 December 2026 questions that named one word came without buttons and had to be typed, and a trial server, started from the private program copy of another agent, repaired that copy for its own Node while the server of its owner ran from it — surface: Telegram answer buttons and server start

1. **Harm, one per member:** (1) An agent named the one word it was waiting for, and the owner still had to type it. (2) A server that is started under another Node from the private program copy of a running agent repaired that copy for its own Node. The owner's server could then no longer load its database part at its next start. Seen once, on 28 December 2026; nothing broke that time.
2. **Smallest change:** (1) One more branch in the one function that reads the section with the question. A single named word now comes with Not now as buttons. LIVE: on with the installation. (2) Before npm starts, the repair looks whose folder it is. In the private copy of another agent, which runs under another Node, it changes nothing and names in one line the Node to start with. LIVE: on with the installation.
3. **Left out:** (1) A step without a named word gets no guessed button, and approvals, choices and texts with a side case or a second request get none from this change. (2) A look for running servers, a lock on the folder and a new setting. A shared or global installation and a source checkout are repaired as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A question that names one word as its answer gets that word and Not now as buttons | group-one-word-buttons-repair-own-program-only.md | upgrades/side-effects/one-word-buttons-repair-own-program-only.eli16.md |
| The automatic repair of the database part no longer changes the private program copy of another agent | group-one-word-buttons-repair-own-program-only.md | upgrades/side-effects/one-word-buttons-repair-own-program-only.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one offers the single word a question asks for as a button, and one keeps the database repair out of the program copy of another agent, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the buttons a revert does. For the repair a revert does.

## Side-effects questions

1. **Over-block:** Clear questions with an if in them still get no buttons; the owner types, as before. None known. The own copy of an agent is always repaired.
2. **Under-block:** The word lists are English, and a second request that uses none of the listed words is not seen. Two servers under different Nodes that share one global installation can still rebuild it for each other in turn; that was not seen.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The function only offers answers; it decides nothing and holds no message back. No permission is touched. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A tap is handled like the typed word, so a later step with a face or a PIN stays. A refused repair counts as the one try of this process, so the line stands in the log once.
6. **External surfaces:** Buttons under an existing Telegram message; no new message; One line in the log of a server that was started from the program copy of another agent.
7. **Multi-machine posture:** The machine that sends the message sets the buttons. Each machine has its own program folders.
8. **Rollback cost:** revert the commit, or one member's files. Such questions come without buttons again; buttons already sent keep working. The repair changes such a copy again.

## Framework generality

The rule sits in the server, for every engine. The server start is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The answer buttons, on 28 December 2026: exactly the three planned cases fail without the change, and all pass with it.
- The repair, on 28 December 2026: exactly the three planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats. One run of npm less.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A single named word was left out on purpose until now. Nothing asked whose folder it is.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the answer buttons; one run for the repair), every run completed; every point is answered in the member's record: One completed run for the answer buttons on 28 December 2026 with two points, all are answered in its record, One completed run for the repair on 28 December 2026 with five remarks, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A question with one named word gets answer buttons

- **Harm:** An agent named the one word it was waiting for, and the owner still had to type it. Observed on 28 December 2026: questions that named one word came without buttons and had to be typed.
- **Smallest change:** One more branch in the one function that reads the section "What I need from you", with two word lists. A single named word now comes with "Not now" as buttons. No setting, no new file, nothing stored.
- **Left out on purpose:** A step without a named word gets no guessed "Done". The agent can name both buttons itself when it sends the message. Approvals, choices and texts with a side case or a second request get no buttons from this change.

### Summary of the change

`answersFromSection` in src/messaging/answerButtons.ts adds "Not now" to a single named word, unless the word itself means waiting or the section holds one of the listed signs of a side case, a choice, a second request or a refusal.

### Decision-point inventory

Does this section get buttons? Yes when it names exactly one word and none of the listed signs is in the text.

### 1. Over-block

The lists leave out every doubtful form, so a clear question with an "if" in it still gets no buttons. The owner types, as before.

### 2. Under-block

The lists are English. A second request after the word that uses none of the listed words is not seen. Two steps with one named word get that word, because it is the answer the agent asked for.

### 3. Level-of-abstraction fit

The one function that reads answers from a message. The routes and the tap handler are unchanged.

### Framework generality

The rule sits in the server, so it holds for every agent framework.

### 4. Signal and authority

The function only offers answers and never holds a message back. A tap has no more weight than the typed word. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Words are compared, their meaning is not judged. In doubt there are no buttons. No model call is added.

### 5. Interactions

A tap goes to the handler for typed messages, `telegramForwardHandler` in src/server/routes.ts or `processUpdate` in src/messaging/TelegramAdapter.ts. A step that needs Face ID or a PIN afterwards still needs it. A section that had buttons before gets the same ones.

### 6. External surfaces

Two buttons and the existing hint line under an existing message. No new message.

### 7. Multi-machine posture

The machine that sends the message sets the buttons. A machine on an older version sends the question without them.

### 8. Rollback cost

Revert the commit. No migration or state repair. Buttons already sent keep working.

### Conclusion

A named word can be tapped. To be looked at after the installation: let a test agent name one word and tap each button once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/answer-buttons.test.ts, tests/e2e/answer-buttons-alive.test.ts.

### Seen before

- **Searched:** answer buttons under a question that asks for one step, and questions that can only be answered by typing. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** the earlier work that gives a question its named answers as buttons, and a merged change about questions already answered on cards.
- **Differs:** the first left out a single named word on purpose, to avoid wrong buttons. This change adds it only where nothing else in the text speaks against it. The second concerns cards.

### Constitution check

The one run checked the change and raised two points.

- The word lists and the limit of one listed item also keep buttons from some clear requests, such as "Reply "carried" when it is done", where a judgment could decide better. That is true and accepted. The lists hold back an offer, not a message or an answer: the question still goes out and the owner can type. The reading is done for every message that is sent, and a model call there would cost time and money to save a few typed words. An agent that wants buttons can name them itself.
- The release note announces the buttons although the cases replace the network. That is true and stated in the evidence. The look on a test agent through real Telegram is still owed after the installation, and the change does not count as done before it.

### Second-pass review

**Reviewer:** Claude Builder Two, a session that did not write the change.

**Verdict:** CODE PASS on 28 December 2026 on head 2f5b55d02dacfb95929631a4f01e9842353b3b87. The final head adds only three words to one list and two cases, as the reviewer asked.

Runtime file: src/messaging/answerButtons.ts. Test files: tests/unit/answer-buttons.test.ts and tests/e2e/answer-buttons-alive.test.ts.

- **Harm removed.** The agent named the one word it was waiting for, and the owner still had to type it.
- **Smallest change.** One more branch in the one function that reads the section, with two word lists. No setting, no new file, nothing stored, no model call.
- **Left out on purpose.** A step without a named word gets no guessed "Done". A first form did that, and a second reader found approvals, payments, choices and even a plain "do not" among the sentences that got it. The agent can already name "Done" and "Not now" itself when it sends the message.
- **What was tried.** The function was called on stored messages; each text that newly gets buttons was read, none was wrong. No text that had buttons gets different ones.
- **A tap is a typed word.** Both ways in hand the tap to the handler for typed messages: `telegramForwardHandler` in src/server/routes.ts and `processUpdate` in src/messaging/TelegramAdapter.ts. A word that starts a payment therefore does what the typed word does, and any later Face ID or PIN step stays. The end-to-end case compares the tapped and the typed message.
- **Over-block.** The word lists leave out every doubtful form, so clear questions with an "if" in them still get no buttons. The owner types, as before.
- **Under-block.** The lists are English. If the section asks for two steps and names one word for both, that word gets buttons, because it is the answer the agent asked for. A second request after the word that uses none of the listed words is not seen. The buttons still hold only the named word and "Not now".
- **Existing case that changes.** One unit case expected no buttons and now expects them: carry the box out and reply with its word.
- **Layer and authority.** The function only offers answers. It decides nothing, and it never holds a message back. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that sends the message sets the buttons. A machine on an older version sends the question without them.
- **External surfaces.** Buttons and the existing hint line under an existing message. No new message.
- **Rollback.** Revert the commit. No migration or state repair. Buttons already sent keep working.
- LIVE: after the installation, let a test agent name one word and tap each button once.

### UX Impact

Who sees it: the owner of an agent that names one word as the answer. What the user sees: that word and, beside it, Not now. The condition is described at `Only the word for one step was named` in the changed function.

### Seen before

- **Searched:** answer buttons under a question that asks for one step, and questions that can only be answered by typing. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** the earlier work that gives a question its named answers as buttons, and a merged change about questions already answered on cards.
- **Differs:** the first left out a single named word on purpose, to avoid wrong buttons. This change adds it only where nothing else in the text speaks against it. The second concerns cards.

### Constitution check

The one run checked the change and raised two points.

- The word lists and the limit of one listed item also keep buttons from some clear requests, such as "Reply "carried" when it is done", where a judgment could decide better. That is true and accepted. The lists hold back an offer, not a message or an answer: the question still goes out and the owner can type. The reading is done for every message that is sent, and a model call there would cost time and money to save a few typed words. An agent that wants buttons can name them itself.
- The release note announces the buttons although the cases replace the network. That is true and stated in the evidence. The look on a test agent through real Telegram is still owed after the installation, and the change does not count as done before it.

### Framework generality

The rule sits in the server, so it holds for every agent framework.

## Member: The database repair leaves another agent's program alone

### Three questions

1. **Harm removed, and how often:** a server that is started under another Node from the private program copy of a running agent repairs that copy for its own Node. The owner's server could then no longer load its database part at its next start. Seen once, on 28 December 2026, with two runs of npm in the copy; nothing broke that time.
2. **Smallest change:** before npm starts, the repair looks whose folder it is. In the private copy of another agent, which runs under another Node, it changes nothing and names in one line the Node to start with.
3. **Left out on purpose:** a look for running servers, a lock on the folder and a new setting. A shared or global installation and a source checkout are repaired as before.

### What is known and what is inferred

- Known: two servers under different Nodes that share one global installation can still rebuild it for each other in turn. Not seen; refusing there would take the repair away from owners who have it today.
- Known: the trial server itself then runs without the parts that need the database, and says which Node it needs.
- Known: this is the question of one repair, the healer. Two other repairs in the server start do not ask it; they look for the database part outside the private copies and do not reach another agent's copy.

### What changes

- `src/memory/NativeModuleHealer.ts`: one question before both ways of the repair: does this folder belong to somebody else?
- `src/commands/server.ts`: says which agent is starting before the first database is opened. Until now that was said later.
- `tests/unit/NativeModuleHealer.test.ts`: six kinds of folder and starter, and the order in the server start.

### 1. Over-block

None known. The own copy is always repaired, whatever its Node link names. Another agent's copy is still repaired when that agent has no Node link, or when it names the Node that is running.

### 2. Under-block

A global installation that two agents share, see above.

### 3. Level-of-abstraction fit

In the repair itself, so that every caller has it: the opening of each database and the repair by a runbook.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. Whose folder it is follows from its place on the disk, after links are followed.

### 5. Interactions

The check of the supervisor before a server start works only in the own copy of its agent and is not changed. A refused repair counts as this process's one try, so the line stands in the log once.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A trial beside a running agent can no longer change the program that agent runs.

### Self-action
one less: no npm run in the private copy of another agent.

### Simplest robust route
simplestRobustRoute: Required outcome: a running server keeps a database part it can load. Failure prevented: a rebuild for the wrong Node by somebody else's start. Which kinds of installation exist: the private copy of an agent, `<state folder>/shadow-install` (repaired by its own agent, or by whoever runs the same Node); a shared or global installation, also one that npx or pnpm keeps (as before); a source checkout (as before). Guard: without the repair three cases fail.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine has its own program folders. Reason: machine-local, since a database part is built for the Node on that machine.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the repair, its callers, the check of the supervisor before a start, and the design papers of both
- **Found:** the supervisor looks only into the copy of its own agent; the repair took whatever folder the program was loaded from
- **Differs:** nothing asked whose folder it is

### Constitution check

The check was run once, on 28 December 2026 at 12:57, and it completed, with five remarks. The owner's Node link as proof of the Node that runs: it is the file the supervisor starts the server with; when it is missing or leads nowhere, the supervisor takes the general Node, and there the repair stays as it was. Two different Nodes that could load the same build: the repair begins only after the running Node has failed to load it, so this pair does not reach the question. A refusal counts as the one try of the process: the owner of a folder and the running Node do not change while a process runs, and the server names its agent before the first database is opened. The case for the order in the server start reads the text: kept, and the case with an unknown starter shows that the folder is left alone in that state too. The Node link that a start sets anew: looked at, no fault. The start takes the Node that can load the agent's own database part; the trial agent had no program copy of its own to choose by. That remark is out of this text.

### Second-pass review

**Reviewer:** Operations (non-author): PASS on the code of c6f21c3c, 28 December 2026, read before the seal. An agent's own server is never taken for a stranger, and both ways of the healer ask the question. The paper names the healer, not every repair, as the reader asked. Two lines were moved behind the call recorder afterwards; the reader looked at the move and confirmed the verdict.
