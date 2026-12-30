# Side-Effects Review — Group: an agent checks before it sends, and answers a person instead of sending every response

**Version / slug:** `group-check-first-and-answer-the-person`

**Change class:** correction — corrects: observed: on 28 December 2026 an agent told a person something it had not checked, and took it back with one message after another, and on 28 December 2026 the instructions of an agent told it to send every response, and work steps and replies to other sessions reached the person — surface: the messages an agent sends to a person, and what an agent sends into the chat of a person

1. **Harm, one per member:** (1) An agent writes to a person before a fact is checked, and then sends one message after another that takes back the one before. That is tiring and confusing, and the person stops trusting the messages. (2) At the start of a session and after every compaction an agent was told to send every response to the person. So work steps, and answers to other sessions, reached people who had asked nothing.
2. **Smallest change:** (1) One paragraph in the part of the instructions every agent always reads, and five points in the writing guide it already has. New and existing agents get the same words. LIVE: on with the installation. (2) One sentence in every place that tells a session to send something: after a message from a person, send the answer, and the result if it comes later. Work steps and letters from other sessions are not sent. LIVE: on with the installation; existing instructions get the same words.
3. **Left out:** (1) No check in the program, no new setting, page or message, and no delay for an answer to a person. (2) Nothing is held back by the program, and there is no new setting, route or page. The short first word and every net for an unanswered message stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every agent has a short rule: check first, and no row of corrections | group-check-first-and-answer-the-person.md | upgrades/side-effects/check-first-and-answer-the-person.eli16.md |
| The instructions ask for an answer to a person and no longer for every response | group-check-first-and-answer-the-person.md | upgrades/side-effects/check-first-and-answer-the-person.eli16.md |

Both parts add words to the instructions of an agent; the second is built on top of the first, and each keeps its own lines. The joined run tests both together, with all tests of the updater. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one tells every agent to check a fact before it sends it, and one tells it to send its answer to a person instead of every response, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Both parts add words to the instructions of an agent; the second is built on top of the first, and each keeps its own lines.
- **Which setting removes it?** For the rule to check first a revert does. For the sentence on whom to answer a revert does.

## Side-effects questions

1. **Over-block:** None in code. An agent could keep back something the person needs; the paragraph names harm to the person, a direct question and a decision already taken as the cases in which it writes at once. None in code. An agent could take a late result for an update of its own and keep it back; so the sentence says that a later result is sent too.
2. **Under-block:** The words are an instruction and not a check: an agent can still send a fact it did not look up. The words are an instruction and not a check: an agent can still send a work step.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the words are a signal to the agent. None is added; the words are a signal to the agent. See docs/signal-vs-authority.md.
5. **Interactions:** Both parts add words to the instructions of an agent; the second is built on top of the first, and each keeps its own lines. The paragraph stands beside the writing guide and names the same five points. The sentence stands in one file, and all places take it from there; the rule to check first stays beside it.
6. **External surfaces:** The words of the instructions of every agent; The words at the start of a session, after a compaction and beside a new message.
7. **Multi-machine posture:** Each computer writes the words into the instructions of its own agents. Each computer writes the words into the instructions of its own agents.
8. **Rollback cost:** revert the commit, or one member's files. New updates no longer add the paragraph; a paragraph that is there already does no harm. The old sentence comes back with the next update of the hooks; nothing is stored.

## Framework generality

Agents on Claude, Codex and Gemini get the same paragraph. Telegram, Slack, WhatsApp, iMessage and the app carry the same sentence, whatever engine works.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The rule to check first, joined with main, on 28 December 2026: exactly the planned cases fail without the change, and all pass with it. Three cases that need a speech program are skipped on main too.
- The sentence on whom to answer, joined with main, on 28 December 2026: exactly the planned cases fail without the change, and all pass with it. The cases that are skipped are skipped on main too.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; a second update changes nothing. Nothing repeats; a second update changes nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The writing guide existed; it did not say to check before sending. The instructions existed; they asked for every response.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the rule to check first; one run for the sentence on whom to answer), every run completed; every point is answered in the member's record: One completed run for the rule to check first on 28 December 2026 with four points, all are answered in its record, One completed run for the sentence on whom to answer on 28 December 2026 with two points, both are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An agent checks before it sends

- **Harm:** An agent writes to a person before a fact is checked, and then sends one message after another that takes back the one before. That is tiring and confusing, and the person stops trusting the messages.
- **Smallest change:** One paragraph in the part of the instructions every agent always reads, and five points in the writing guide it already has. New and existing agents get the same words.
- **Left out on purpose:** No check in the program, no new setting, page or message, and no delay for an answer to a person.

### Summary of the change

The message section of the instructions has one more paragraph, between its opening and the lines on nudges. The update writes it once into the files of existing agents, replaces an older line with the same title, and leaves the rest of the file alone. The writing guide has a part named "Corrections" with five points. The step that renews the guide knows both guides that were written before.

### Decision-point inventory

None is added. The agent reads the words and decides.

### 1. Over-block

None in code. An agent could keep back something the person needs. That is why the paragraph names harm to the person, a direct question and a decision already taken as the cases in which it writes at once.

### 2. Under-block

The words are an instruction, not a check. An agent can still send a fact it did not look up.

### 3. Level-of-abstraction fit

Simplest sound route: one paragraph beside the other rules for messages, and one part in a guide that exists.

### Framework generality

Claude, Codex and Gemini agents get the same paragraph. Codex reads only the first part of its file, so the paragraph goes into the message section, which stands in that part.

### 4. Signal and authority

Words only: a signal to the agent, with no authority over a message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None in the code.

### 5. Interactions

If a file of the agent cannot be read or written, the update reports it and goes on, as today. The paragraph and the line that every ask carries its links stand in the same section and change nothing in each other. The always-loaded part grows by less than one per cent of its limit.

### 6. External surfaces

No route and no setting. The words stand in CLAUDE.md, in AGENTS.md and GEMINI.md where an agent has them, and in the reference file for messages.

### 6b. Operator-surface quality

Nothing new to see or press.

### 7. Multi-machine posture

Each machine writes the words with its own update. Until the last one has it, one machine has the paragraph and another does not; nothing is exchanged about it.

### 8. Rollback cost

Revert the commit. The next update writes the generated instructions without the paragraph; a file an agent keeps itself keeps the words, which do no harm. LIVE: on with the installation.

### Conclusion

The same rule stands in the part of the instructions that every agent loads. One case reads a new agent and three existing ones, without the paragraph, with an older line of it, and with a text of their own that begins alike: each has the paragraph once, its own text stays, and a second update changes nothing. One case does the same for the files of Codex and Gemini agents, also with Windows line ends, and checks that Codex finds the paragraph inside the part of the file it reads. The case for the writing guide now brings both older guides to the new one and keeps the notes after it. After an update of an old agent the five points stand in the messaging reference, once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer, start or message is added; the change is words.

### Evidence pointers

tests/unit/PostUpdateMigrator-askLinks.test.ts, tests/unit/claude-md-reference-layout.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts. One case reads a new agent and three existing ones, without the paragraph, with an older line of it, and with a text of their own that begins alike: each has the paragraph once, its own text stays, and a second update changes nothing. One case does the same for the files of Codex and Gemini agents, also with Windows line ends, and checks that Codex finds the paragraph inside the part of the file it reads. The case for the writing guide now brings both older guides to the new one and keeps the notes after it. After an update of an old agent the five points stand in the messaging reference, once.

### Seen before

- **Searched:** our records, the pull requests, the writing guide and the instructions every agent gets.
- **Found:** the guide says how to write a message and when to group updates. Nothing said what to do when a sent fact turns out different.
- **Changed:** one paragraph and five points, in the places that exist.

### Constitution check

One run, four points. The words were made clearer by the readers after it; the plan stays, for these reasons.

- **Prompt correction of a false progress report.** The five points now name it: a promised date that falls, or a "done" that is not done, is told once, in the next ordinary message, and at once if the person would act on it before.
- **A person who is about to decide.** That case stands in the fourth point, beside a question and a decision already taken. The agent still judges each case itself; the words name what it must never keep back.
- **The tests read files, not running agents.** That is right. They show that the words stand in the part each agent loads, not that every agent follows them. The conclusion says only that.
- **No proof through a real message channel.** Nothing in the way a message is sent changes. On one agent the messages that take back an earlier one are counted each day, before the update and after it.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Code read by a non-author on 28 December 2026, in three readings; the words were read by Constitutional Alignment, PASS.

- The first reading found that the search for an older line could take a paragraph that a person wrote and that only begins alike. It now takes the whole title and that one line, and a case keeps such a paragraph.
- The paragraph stands inside the part of the file that Codex reads, with its own case.
- Both guides written before are known, the newest first, also with Windows line ends; a second update changes nothing.
- The first run of the tests found two faults that both readings had missed: a copy for another framework without the message section got the paragraph twice, and the update filed the five points under a wrong chapter. Both are repaired, and the cases that found them are green.
- No test and no type check was run by the reader; the rows decide that.

Tier 1. Runtime files: src/core/PostUpdateMigrator.ts, src/scaffold/messagingGuide.ts, src/scaffold/templates.ts. Test files: tests/unit/PostUpdateMigrator-askLinks.test.ts, tests/unit/claude-md-reference-layout.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts.

- **Harm removed.** An agent writes to a person before a fact is checked, and then sends one message after another that takes back the one before. That is tiring and confusing, and the person stops trusting the messages.
- **Smallest change.** One paragraph in the part of the instructions every agent always reads, and five points in the writing guide it already has. New and existing agents get the same words.
- **Left out on purpose.** No check in the program, no new setting, page or message, and no delay for an answer to a person.
- **Over-block.** None in code. An agent could keep back something the person needs. That is why the paragraph names harm to the person, a direct question and a decision already taken as the cases in which it writes at once.
- **Under-block.** The words are an instruction, not a check. An agent can still send a fact it did not look up.
- **Failure.** If a file of the agent cannot be read or written, the update reports it and goes on, as today.
- **Does the server wait?** No. The words are written by the update.
- **Layer and authority.** Words only: a signal to the agent, with no authority over a message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the words with its own update. Until the last one has it, one machine has the paragraph and another does not; nothing is exchanged about it.
- **External surfaces.** No route and no setting. The words stand in CLAUDE.md, in AGENTS.md and GEMINI.md where an agent has them, and in the reference file for messages.
- **Rollback.** Revert the commit. The next update writes the generated instructions without the paragraph; in a file an agent keeps itself the words stay until somebody takes them out, and do no harm.

### Seen before

- **Searched:** our records, the pull requests, the writing guide and the instructions every agent gets.
- **Found:** the guide says how to write a message and when to group updates. Nothing said what to do when a sent fact turns out different.
- **Changed:** one paragraph and five points, in the places that exist.

### Constitution check

One run, four points. The words were made clearer by the readers after it; the plan stays, for these reasons.

- **Prompt correction of a false progress report.** The five points now name it: a promised date that falls, or a "done" that is not done, is told once, in the next ordinary message, and at once if the person would act on it before.
- **A person who is about to decide.** That case stands in the fourth point, beside a question and a decision already taken. The agent still judges each case itself; the words name what it must never keep back.
- **The tests read files, not running agents.** That is right. They show that the words stand in the part each agent loads, not that every agent follows them. The conclusion says only that.
- **No proof through a real message channel.** Nothing in the way a message is sent changes. On one agent the messages that take back an earlier one are counted each day, before the update and after it.

### Framework generality

Claude, Codex and Gemini agents get the same paragraph. Codex reads only the first part of its file, so the paragraph goes into the message section, which stands in that part.

## Member: An agent answers a person, not every response

- **Harm:** At the start of a session and after every compaction an agent was told to send "every response" to the person. So work steps, and answers to other sessions, reached people who had asked nothing.
- **Smallest change:** One sentence in every place that tells a session to send something: after a message from a person, send the answer, and the result if it comes later. Work steps and letters from other sessions are not sent. Existing instructions get the same words.
- **Left out on purpose:** Nothing is held back by the program, and there is no new setting, route or page. The short first word, the block for helper sessions and every net for an unanswered message stay as they are.

### Summary of the change

A small file holds the sentence. The places that tell a session to send something take it from there; the two hook scripts and the setup skill, which cannot load it, carry the same words, and a case compares them. Both hook scripts still only print text and refuse nothing; their two entries in the register of such scripts are renewed. The update replaces our own old sentences in instructions an agent already has.

### Decision-point inventory

None is added. The agent reads the words and decides.

### 1. Over-block

None in code. An agent could take a late result for an update of its own and keep it back. That is why the sentence names it: if the result comes later, send it too. A person can also have asked for reports at an interval; those count as asked for.

### 2. Under-block

The words are an instruction, not a check. An agent can still send a work step.

### 3. Level-of-abstraction fit

Simplest sound route: one sentence in one file, instead of about twenty wordings in ten files.

### Framework generality

Every engine gets the same sentence. Engines with hooks read it at the start of a session and after a compaction; Codex and Gemini read it in their own file and in the first message of a session.

### 4. Signal and authority

Words only: a signal to the agent, with no authority over a message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None in the code.

### 5. Interactions

If a file of the agent cannot be read or written, the update reports it and goes on, as today. The nets for an unanswered message do not read these words and work as before. The paragraph on checking a fact before sending it stands in another section; both can be true at once.

### 6. External surfaces

No route and no setting. The words stand in what a session reads: its instructions, the start of a session, the return after a compaction, and the note that comes with a message from Telegram, Slack, WhatsApp, iMessage or the app.

### 6b. Operator-surface quality

Nothing new to see or press.

### 7. Multi-machine posture

Each machine writes the words with its own update. Until the last one has it, a session on one machine reads the new sentence and a session on another the old one; nothing is exchanged about it.

### 8. Rollback cost

Revert the commit. The next update writes the generated instructions and hooks with the old words. LIVE: on with the installation; a session that runs already reads the words at its next compaction.

### Conclusion

The instructions ask for an answer to every message as before, and no longer for the steps in between. One case goes over every file that tells a session how to answer, counts the places that carry the sentence, and finds the old order in no file of the program. One builds the first message of a session, with and without a waiting message: the sentence, the command and the short first word are there. The two cases of the start of a session and the return after a compaction run the real scripts. One updates instructions of three kinds that hold the old words, also below our part of the file: the words change once, a text of the person that begins alike stays, and a second update changes nothing. A turn that a work card starts asks what came of the card, and a case holds that.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer, start or message is added; the change is words.

### Evidence pointers

tests/unit/telegramRelayPrompt.test.ts, tests/unit/PostUpdateMigrator-askLinks.test.ts, tests/unit/work-board-wiring.test.ts, tests/e2e/compaction-telegram-context.test.ts, tests/whole-src-scan-tests.json. One case goes over every file that tells a session how to answer, counts the places that carry the sentence, and finds the old order in no file of the program. One builds the first message of a session, with and without a waiting message: the sentence, the command and the short first word are there. The two cases of the start of a session and the return after a compaction run the real scripts. One updates instructions of three kinds that hold the old words, also below our part of the file: the words change once, a text of the person that begins alike stays, and a second update changes nothing. A turn that a work card starts asks what came of the card, and a case holds that.

### Seen before

- **Searched:** our records, the pull requests and every place that tells a session to send something.
- **Found:** the block for helper sessions already says to write only when a person wrote. All other places asked for every response.
- **Changed:** those places, from one sentence in one file.

### Constitution check

One run, two points.

- **No proof through a real message channel.** That is right for the claim as it stood; the conclusion now says what the instructions ask for, not what people receive. The way a message is sent does not change. The two cases for the start of a session and for a compaction run the real scripts.
- **Which person gets the answer, where several share an agent.** Nothing changes here. The sentence stands beside the command, and the command already names the conversation the message came from. Who may read what is decided where it was before.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** Code read by a non-author on 28 December 2026, in three readings; the words were read by Constitutional Alignment, PASS.

- The first reading found two gaps: a turn that a work card starts was no longer asked to say what came of it. It is closed, with a case. The other was a step for very old instructions, which has not run for a long time; it stays as it was.
- A short message in the app or in a Slack thread stays one line; the file that line names holds the whole sentence.
- The duty to answer a person stands in every place, also after a compaction and in the block without a message.
- No test and no type check was run by the reader; the rows decide that.
- After this reading one line was added to tests/whole-src-scan-tests.json: a new case lists the files under src, so its test file belongs in that list. No code was changed.

Tier 1. Runtime files: src/messaging/shared/answerPeople.ts, src/messaging/shared/telegramRelayPrompt.ts, src/commands/init.ts, src/commands/server.ts, src/core/IdentityRenderer.ts, src/core/PostUpdateMigrator.ts, src/core/appInboundDispatch.ts, src/scaffold/templates.ts, src/templates/hooks/compaction-recovery.sh, src/templates/hooks/slack-channel-context.sh, .claude/skills/setup-wizard/SKILL.md, scripts/blocking-decision-surfaces-baseline.json. Test files: tests/unit/telegramRelayPrompt.test.ts, tests/unit/PostUpdateMigrator-askLinks.test.ts, tests/unit/work-board-wiring.test.ts, tests/e2e/compaction-telegram-context.test.ts, tests/whole-src-scan-tests.json.

- **Harm removed.** At the start of a session and after every compaction an agent was told to send "every response" to the person. So work steps, and answers to other sessions, reached people who had asked nothing.
- **Smallest change.** One sentence in every place that tells a session to send something: after a message from a person, send the answer, and the result if it comes later. Work steps and letters from other sessions are not sent. Existing instructions get the same words.
- **Left out on purpose.** Nothing is held back by the program, and there is no new setting, route or page. The short first word, the block for helper sessions and every net for an unanswered message stay as they are.
- **Over-block.** None in code. An agent could take a late result for an update of its own and keep it back. That is why the sentence names it: if the result comes later, send it too. A person can also have asked for reports at an interval; those count as asked for.
- **Under-block.** The words are an instruction, not a check. An agent can still send a work step.
- **Failure.** If a file of the agent cannot be read or written, the update reports it and goes on, as today.
- **Does the server wait?** No. The words are written by the update.
- **Layer and authority.** Words only: a signal to the agent, with no authority over a message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the words with its own update. Until the last one has it, a session on one machine reads the new sentence and a session on another the old one; nothing is exchanged about it.
- **External surfaces.** No route and no setting. The words stand in what a session reads: its instructions, the start of a session, the return after a compaction, and the note that comes with a message from Telegram, Slack, WhatsApp, iMessage or the app.
- **Rollback.** Revert the commit. The next update writes the generated instructions and hooks with the old words; in a file an agent keeps itself the new words stay and do no harm.

### Seen before

- **Searched:** our records, the pull requests and every place that tells a session to send something.
- **Found:** the block for helper sessions already says to write only when a person wrote. All other places asked for every response.
- **Changed:** those places, from one sentence in one file.

### Constitution check

One run, two points.

- **No proof through a real message channel.** That is right for the claim as it stood; the conclusion now says what the instructions ask for, not what people receive. The way a message is sent does not change. The two cases for the start of a session and for a compaction run the real scripts.
- **Which person gets the answer, where several share an agent.** Nothing changes here. The sentence stands beside the command, and the command already names the conversation the message came from. Who may read what is decided where it was before.

### Framework generality

Every engine gets the same sentence. Engines with hooks read it at the start of a session and after a compaction; Codex and Gemini read it in their own file and in the first message of a session.
