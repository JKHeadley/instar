# Side-Effects Review — Group: a no only with a reason, and a Slack conversation leads to its session

**Version / slug:** `group-a-no-with-a-reason-and-slack-sessions`

**Change class:** capability — ladder: not applicable: one is a repair and the other shows a line that exists already

1. **Harm, one per member:** (1) In a session whose owner lets it work without prompts, a command that is only hard to read was also stopped when the guard failed, was slow or gave a hint. Such a no says nothing about the command. No such case was seen; the constitution check named it. (2) Whoever opens a Telegram or app conversation in Chats reads whether a session is running for it and can open it with one tap. For a Slack conversation the page said nothing, so the person had to guess the right row in the list of sessions.
2. **Smallest change:** (1) Only a refusal of the guard, its request to check first, and a question without a command lead to a no. Every other case is a yes with its reason in the record. LIVE: on with the installation. (2) The line that exists for the other conversations now also comes for Slack. The session is found by the full name of the conversation on its own computer. LIVE: on with the installation.
3. **Left out:** (1) The guard itself is not changed, and its refusal stays final. A session whose owner has not allowed it to work without prompts still asks. (2) The server, the lists, the other conversations and the older view stay as they are. A session without that name, started by an older version, is not guessed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A no only when the guard has something against the command | group-a-no-with-a-reason-and-slack-sessions.md | upgrades/side-effects/a-no-with-a-reason-and-slack-sessions.eli16.md |
| A Slack conversation leads to its session | group-a-no-with-a-reason-and-slack-sessions.md | upgrades/side-effects/a-no-with-a-reason-and-slack-sessions.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the hook a revert does. For the Slack line a revert does.

## Side-effects questions

1. **Over-block:** A command that is hard to read runs when the guard gives no answer; the record names the reason. A session that an older version started is not found; the line then says that none is running.
2. **Under-block:** What the guard refuses stays refused, also when it did not take the whole command. If the computer does not answer, the line says so and offers no link.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The refusal of the guard stays final; only a missing answer no longer counts as a refusal, and only where the owner allowed work without prompts. The line only reads; who may open the page or a session is decided as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The hook reads the answer of the guard that has already looked at the command. The page takes the name of the conversation from the answer that already brings its messages.
6. **External surfaces:** The answer to one kind of permission question in agent sessions; One line under the title of an open Slack conversation.
7. **Multi-machine posture:** Each computer writes the hook for its own sessions with its update. The session is looked for on the computer of the conversation only, never by a number that two computers can share.
8. **Rollback cost:** revert the commit, or one member's files. A revert brings back the no for a guard without an answer with the next update; only the record stays. After a revert the line disappears for Slack; nothing was stored.

## Framework generality

The hook answers a question that only Claude Code asks; other programs do not ask it. The line shows a session, whichever program works in it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The hook: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 11 of 17 cases of the two test files pass and exactly six fail. With the repair, joined with main, on a Linux machine and the Mac mini on 29 December 2026: all 3721 cases of the 197 named files pass (3152 unit, 243 integration, 326 end to end), 3 more are switched off in main itself, before this change.
- The Slack line: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 126 of 129 cases of the two test files pass and exactly three fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52609953504) and the MacBook Pro on 29 December 2026: all 770 cases of the 22 named files pass (729 unit, 30 integration, 11 end to end), none skipped.

## 6b. Operator-surface quality

No page for the hook. The page Chats.

## 6c. Delight the user

An agent is not stopped by a guard that said nothing, and a Slack conversation is one tap from its session.

The pictures come from a real browser with invented content.

An open Slack conversation, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-390.png
- After: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-390.png
- Before: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-1280.png
- After: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The hook adds no loop and no repeat; it answers one question once. The Slack line adds no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** A missing answer of the guard counted as a no. Only Telegram and app conversations led to their session.

## Constitution check

Checked for each change by 29 December 2026 (one check for the hook; one check for the Slack line), every run completed; every point is answered in the member's record: One completed check for the hook against 113 standards with three points, all answered in its record, One completed check for the Slack line against 113 standards with one possible point, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-390.png, upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-390.png, upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-1280.png, upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-1280.png. Before, the messages follow directly under the title "#garden" and the word "Slack". Now one line stands between them: the button "Watch the session" and the words "Running on Garden Desk, started just now." Everything else on the page stands as before, at both widths.

## Member: A no only when the guard has something against the command

- **Harm:** In a session whose owner lets it work without prompts, a command that is hard to read runs when the guard against destructive commands passes it. When the guard failed, was slow, or only gave a hint, the answer was still no. Such a no says nothing about the command. A command that Claude Code can read goes on in the same moment. No such case was seen; the constitution check named it.
- **Smallest change:** Only a refusal of the guard, a request of the guard to check first, and a question without a command lead to a no. In every other case the answer is yes, with the reason in the record.
- **Left out on purpose:** A refusal of the guard stays final, also when it is written in words, and also when the guard did not take the whole command. The guard itself is not changed. A session whose owner has not allowed it to work without prompts still asks. Every other kind of question is left to Claude Code. A proof that the guard had already looked once is not built: the question carries no number of the call, and the second look takes a fifth of a second.

### Summary of the change

auto-approve-permissions.js now holds the three reasons for a no in one table; every other reason is allow. A block counts first: exit code 2, or a structured answer that says block, deny, ask or continue false, read as JSON at any depth and by a pattern when it is broken off. Then a request for self-verification. Then how the guard ended. The record gains removalWord, true or false. The updater replaces one sentence in the guide of agents that already have the section.

### Decision-point inventory

Can a removal now run although nobody looked at it? Only if the guard fails twice in a row, before the command and at the question. The record marks it, and one such case is enough to decide anew. Can the guard learn a new request that the hook takes for a hint? A case reads the guard's own texts and fails then. Does a request for a check become a yes? No, the session runs the command again through the guard after the check. Does the record hold words of the command? No, only true or false.

### 1. Over-block

A request for a check still stops the command once. That is what the request is for.

### 2. Under-block

When the guard gives no answer, a harmful command that is hard to read runs in such a session, just as one that is easy to read does today. The hook sees only its own second look; whether the first one failed too stays unknown in the record.

### 3. Level-of-abstraction fit

Simplest sound route: In the hook that already answers this question, with the judgment of the guard that already exists.

### Framework generality

Only Claude Code asks this question. Sessions of other agent programs never reach this hook, and nothing changes for them.

### 4. Signal and authority

The hook takes no judgment of its own. The guard's refusal is passed on, and the right to work without prompts comes from the owner's own setting for the session. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The guard still runs before each command, on its own. The helper for open menus is not touched. The updater writes this hook anew on each update, so agents that exist get it the same way as new ones.

### 6. External surfaces

The answer to one kind of permission question, and one sentence in the guide of the agents. No page, no setting and no message to a person is new.

### 7. Multi-machine posture

Each computer answers for its own sessions, with the guard that lies beside the hook. A computer gets the new hook with its own update; until then it answers as before.

### 8. Rollback cost

Reverting brings back the no for a guard without an answer with the next update. Nothing is stored except the record.

### Conclusion

A no needs a reason somebody read. To be looked at on 5 January 2027, reading only and entered as an owed look with its day: every yes without an answer of the guard, with the reason, and whether the command held a word for removing. Three in a week, or one with such a word, and the rule is decided anew.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One answer for each question. Nothing repeats, and a refused command is not tried again by the hook.

### Evidence pointers

tests/unit/permission-question-hook.test.ts, tests/integration/permission-prompt-resolver-wiring.test.ts. To be looked at on 5 January 2027, reading only and entered as an owed look with its day: every yes without an answer of the guard, with the reason, and whether the command held a word for removing. Three in a week, or one with such a word, and the rule is decided anew.

### Seen before

- **Searched:** the hook, every text that the guard can give a session without refusing, the documentation of Claude Code on this kind of question, and the guide of the agents.
- **Reused:** the second look, the record and its place, and the fixed sentence for a refusal.
- **Not reused:** the guard's own request for a check, because it holds text of the agent's identity file. The hook asks the same questions in fixed words.

### Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named three points; all are answered here.

- **A yes in code when the guard gives no answer.** The permission itself does not come from the code. The owner gave it when the session was allowed to work without prompts, and a command that is easy to read runs in the same state today. The code only stops asking a second time. A block of the guard always wins.
- **An open door when the guard is missing.** It is not silent: each such yes stands in the record with its reason, and with a mark if the command holds a word for removing. Another provider does not exist here, since the guard is a program on the same computer and asks no model. A closed door would again refuse without anybody having read the command.
- **Three in a week, or one with a removing word.** These are not limits in the code, and nothing in the product acts on them. They are the numbers at which people here look at the rule again. They are chosen, not measured, because no such case has been seen so far.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the change and its tests on 29 December 2026.

**Verdict:** CODE PASS on 29 December 2026 on head ccf052bacbedc0623c557477404824cf3aba816a, carried on 29 December 2026 to head 162bba0a9393c99893a9b98e324567edfed894c1: all 168 added and removed lines are the same, compared by program after the move to the newer release.

1. A block of the guard and its request for a check stay a no. Every other end is a yes with its reason in the record, without the text of the command.
2. A command that did not arrive whole is handled: a refusal still counts, anything else is recorded as not taken.
3. The reviewer asked for one hardening: a refusal in a structured answer must be read explicitly and win over any other text. It was built with a test of seven forms, and the reviewer read the new head.
4. The guide of existing agents is brought up to date by the update.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/unit/permission-question-hook.test.ts, tests/integration/permission-prompt-resolver-wiring.test.ts.

- **Harm removed.** In a session whose owner lets it work without prompts, a command that is hard to read runs when the guard against destructive commands passes it. When the guard failed, was slow, or only gave a hint, the answer was still no. Such a no says nothing about the command. A command that Claude Code can read goes on in the same moment. No such case was seen; the constitution check named it.
- **Smallest change.** Only a refusal of the guard, a request of the guard to check first, and a question without a command lead to a no. In every other case the answer is yes, with the reason in the record.
- **Left out on purpose.** A refusal of the guard stays final, also when it is written in words, and also when the guard did not take the whole command. The guard itself is not changed. A session whose owner has not allowed it to work without prompts still asks. Every other kind of question is left to Claude Code. A proof that the guard had already looked once is not built: the question carries no number of the call, and the second look takes a fifth of a second.
- **Over-block and under-block.** What happens to a command that is hard to read when the guard refuses nothing.
- **Failure.** If the guard is missing, breaks off, does not take the whole command, or needs longer than twenty seconds, the command runs, and the record says which of these it was.
- **Does the server wait?** Yes, for the guard, which looks at the command once more. In a trial that took less than a fifth of a second. The limit is twenty seconds.
- **Layer and authority.** The hook takes no judgment of its own. The guard's refusal is passed on, and the right to work without prompts comes from the owner's own setting for the session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers for its own sessions, with the guard that lies beside the hook. A computer gets the new hook with its own update; until then it answers as before.
- **External surfaces.** The answer to one kind of permission question, and one sentence in the guide of the agents. No page, no setting and no message to a person is new.
- **Rollback.** Reverting brings back the no for a guard without an answer with the next update. Nothing is stored except the record.
- LIVE: on with the installation

### Seen before

- **Searched:** the hook, every text that the guard can give a session without refusing, the documentation of Claude Code on this kind of question, and the guide of the agents.
- **Reused:** the second look, the record and its place, and the fixed sentence for a refusal.
- **Not reused:** the guard's own request for a check, because it holds text of the agent's identity file. The hook asks the same questions in fixed words.

### Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named three points; all are answered here.

- **A yes in code when the guard gives no answer.** The permission itself does not come from the code. The owner gave it when the session was allowed to work without prompts, and a command that is easy to read runs in the same state today. The code only stops asking a second time. A block of the guard always wins.
- **An open door when the guard is missing.** It is not silent: each such yes stands in the record with its reason, and with a mark if the command holds a word for removing. Another provider does not exist here, since the guard is a program on the same computer and asks no model. A closed door would again refuse without anybody having read the command.
- **Three in a week, or one with a removing word.** These are not limits in the code, and nothing in the product acts on them. They are the numbers at which people here look at the rule again. They are chosen, not measured, because no such case has been seen so far.

### Framework generality

Only Claude Code asks this question. Sessions of other agent programs never reach this hook, and nothing changes for them.

## Member: A Slack conversation leads to its session

- **Harm:** Whoever opens a Telegram or app conversation in Chats reads whether a session is running for it and can open that session with one tap. For a Slack conversation the page said nothing. The person had to go to the list of sessions and guess the right row.
- **Smallest change:** the line that exists for the other conversations now also comes for Slack. The page takes the name of the conversation from the answer that already brings its messages, and looks for a session with exactly that name on exactly that computer.
- **Left out on purpose:** the server, the lists, the other conversations and the older Conversations view. A session without that name, started by an older version, is not guessed.

### Summary of the change

chats.js asks for the sessions of a Slack conversation only after its messages have arrived, with the name from that answer and the computer that sent it, and drops an answer that belongs to an older question. conversation-session.js compares name and computer for Slack and keeps "none is running" and "could not check" apart. The plain explanation says the same.

### Decision-point inventory

Which session belongs to the conversation. The full name and the computer decide; there is no guess by number or by title.

### 1. Over-block

Nothing is refused. A session without the full name gets no link.

### 2. Under-block

An older session without the name is not shown.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because both answers it needs are already there.

### Framework generality

No framework difference. The line shows a session, whichever program runs in it.

### 4. Signal and authority

No new authority. The page reads the list of sessions that its reader may already read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. Two names are compared.

### 5. Interactions

When the conversation moves to another computer while it stands open, the old link is taken away.

### 6. External surfaces

One line under the title of an open Slack conversation in Chats.

### 6b. Operator-surface quality

One quiet line stands under the title of the open conversation, at the place where the other conversations have it. Nothing is decided there.

### 6c. Delight the user

A person who reads a Slack conversation gets to the work behind it with one tap.

1. Clear visual hierarchy: the title, then this line, then the messages.
2. One obvious next action: "Watch the session", only when there is one.
3. Calm spacing and type: the same style as for the other conversations.
4. No internal ids or raw formatting: the name used for matching is never shown.
5. On a phone the line wraps like the other text.

The pictures show an invented conversation.

An open Slack conversation in Chats. Phone

- Before: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-390.png

![Before: An open Slack conversation in Chats. Phone](shots/a-slack-conversation-leads-to-its-session/before-390.png)

- After: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-390.png

![After: An open Slack conversation in Chats. Phone](shots/a-slack-conversation-leads-to-its-session/after-390.png)

An open Slack conversation in Chats. Computer

- Before: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-1280.png

![Before: An open Slack conversation in Chats. Computer](shots/a-slack-conversation-leads-to-its-session/before-1280.png)

- After: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-1280.png

![After: An open Slack conversation in Chats. Computer](shots/a-slack-conversation-leads-to-its-session/after-1280.png)

### 7. Multi-machine posture

The link leads only to a session on the computer that holds the conversation. A session with the same name on another computer is passed over. When that computer did not answer the question for its sessions, the page says that it could not check.

### 8. Rollback cost

Revert the commit. The line disappears for Slack; nothing was stored.

### Conclusion

A Slack conversation leads to its session as the others do. To be looked at after the installation: with a throwaway agent and an invented Slack conversation, the line with a running session and without one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question per opened conversation. Nothing repeats and nothing is stored.

### Evidence pointers

tests/unit/console-chats-page.test.ts, tests/unit/console-conversation-session.test.ts. To be looked at after the installation: with a throwaway agent and an invented Slack conversation, the line with a running session and without one.

### Seen before

- **Searched:** the Chats page, the function that finds the session of a conversation, the server route for Slack messages, and the names sessions carry.
- **Found:** the number of a Slack conversation in the list is only known on its own computer, so two computers can use the same number. The answer with the messages carries the name that the session has too.
- **Used again:** the line, its link and the reading of all sessions, as for Telegram.
- **Limit:** like the line of the other conversations it is a view from the moment of opening. A session that starts later shows when the conversation is opened again.
- **Limit:** a session that an older version started without this name cannot be found safely. The page then says that no session is running for this conversation, although one may be.

### Constitution check

One completed run on the record on 29 December 2026 at 16:26 Pacific, 113 standards, 1 possible point, answered here:

- **"No session is running" may be wrong for a session that carries no name (Rule 26: Verify the State, Not Its Symbol):** the point is right about a small rest, and the record names it as a limit. A session that an older version started has no name of its conversation, so nothing safe connects the two. The line reads the sessions that are really there, compares name and computer, and says that it could not check when the computer did not answer. For a session without a name it cannot know that one belongs to this conversation. The rest ends by itself: every session started since then carries the name. The sentence starts nothing and stops nothing, and the session can still be opened on the Sessions page, as today. Guessing by channel would lead a reader to another thread, which is worse.

### Second-pass review

**Reviewer:** Dashboard Makeover, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. Read were the four files of the change, the server route that brings the Slack messages, and the route for the sessions. No blocking finding.
2. Ten small local checks of the changed functions passed, among them two sessions with the same name on two computers, another thread, and a computer that is missing.
3. The link uses the computer that holds the conversation and the full name of the conversation. When the conversation moves to another computer, the old link is cleared.
4. A session that an older version started without the full name cannot be found. This limit is named in the record.
5. This is a reading of the code. The test runs are listed apart.
6. After the pass one paragraph of the plain explanation changed: it still said that Slack conversations have no such line. No source line and no test changed.
7. All four pictures were **opened by the reviewer**. They show an invented Slack conversation. Before, nothing leads from it to its session. After, "Watch the session" stands under its name, beside it the computer and the start. At 390 pixels that text runs on under the button; nothing is cut off at either width. The line about open questions could not load in the test page, before and after alike.
- Before: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-390.png
- After: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-390.png
- Before: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/before-1280.png
- After: upgrades/side-effects/shots/a-slack-conversation-leads-to-its-session/after-1280.png

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/conversation-session.js, docs/specs/conversation-watch-session.eli16.md. Test file: tests/unit/console-chats-page.test.ts, tests/unit/console-conversation-session.test.ts.

- **Harm removed.** Whoever opens a Telegram or app conversation in Chats reads whether a session is running for it and can open that session with one tap. For a Slack conversation the page said nothing. The person had to go to the list of sessions and guess the right row.
- **Smallest change.** The line that exists for the other conversations now also comes for Slack. The page takes the name of the conversation from the answer that already brings its messages, and looks for a session with exactly that name on exactly that computer.
- **Left out on purpose.** The server, the lists, the other conversations and the older Conversations view. A session without that name, started by an older version, is not guessed.
- **Over-block and under-block.** The line appears on every Slack conversation that is opened in Chats, also when no session is running. That is the same as for the other conversations.
- **Failure.** If the messages do not load, there is no line. If the list of sessions does not load, the line says that it could not check. The messages are never held back by it.
- **Does the server wait?** The messages come first, as before. The question for the sessions follows and nobody waits for it.
- **Layer and authority.** No new authority. The page reads the list of sessions that its reader may already read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The link leads only to a session on the computer that holds the conversation. A session with the same name on another computer is passed over. When that computer did not answer the question for its sessions, the page says that it could not check.
- **External surfaces.** One line under the title of an open Slack conversation in Chats.
- **Rollback.** Revert the commit. The line disappears for Slack; nothing was stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the Chats page, the function that finds the session of a conversation, the server route for Slack messages, and the names sessions carry.
- **Found:** the number of a Slack conversation in the list is only known on its own computer, so two computers can use the same number. The answer with the messages carries the name that the session has too.
- **Used again:** the line, its link and the reading of all sessions, as for Telegram.
- **Limit:** like the line of the other conversations it is a view from the moment of opening. A session that starts later shows when the conversation is opened again.
- **Limit:** a session that an older version started without this name cannot be found safely. The page then says that no session is running for this conversation, although one may be.

### Constitution check

One completed run on the record on 29 December 2026 at 16:26 Pacific, 113 standards, 1 possible point, answered here:

- **"No session is running" may be wrong for a session that carries no name (Rule 26: Verify the State, Not Its Symbol):** the point is right about a small rest, and the record names it as a limit. A session that an older version started has no name of its conversation, so nothing safe connects the two. The line reads the sessions that are really there, compares name and computer, and says that it could not check when the computer did not answer. For a session without a name it cannot know that one belongs to this conversation. The rest ends by itself: every session started since then carries the name. The sentence starts nothing and stops nothing, and the session can still be opened on the Sessions page, as today. Guessing by channel would lead a reader to another thread, which is worse.

### Framework generality

No framework difference. The line shows a session, whichever program runs in it.
