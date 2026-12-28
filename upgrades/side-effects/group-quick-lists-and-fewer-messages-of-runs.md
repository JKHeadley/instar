# Side-Effects Review — Group: message lists from the index, a run asks for one thing, helper conversations stay quiet

**Version / slug:** `group-quick-lists-and-fewer-messages-of-runs`

**Change class:** correction — corrects: observed: the lists of messages went through the whole store, a run sent lists of file names and was judged by an old goal, and helper sessions posted progress lines nobody had asked for — surface: the lists of messages between agents and the messages of autonomous runs and of helper sessions

1. **Harm, one per member:** (1) Nobody can answer a list of file names, and many of the files were older than the run. When the person changed the goal, the run went on being judged by the goal it had begun with. (2) The text at the start told every session to post each answer in its conversation. The conversations of helper sessions filled with lines nobody had asked for. (3) One question made the server go through every message ever stored. During an outage of the messages this added to the load, and the questions had to be forbidden to all agents.
2. **Smallest change:** (1) Lists of files go to the log and to the session. A stuck run sends one message with the one thing it needs. The goal can be changed, but only on a message of the person that the server itself received. LIVE: on with the installation. (2) The settings can list the conversations of helper sessions. There a session writes only to answer a person, and reports to a named session what is finished or blocked. LIVE: on with the installation; without an entry nothing changes. (3) The three answers come from the index, which already holds one line for each message. Only the messages of the asked page are opened. LIVE: on with the installation.
3. **Left out:** (1) The time at which a run ends, a stop, a pause, the check for unfinished documents and both ways of approval. (2) Every conversation that is not listed, the notice that a run has stopped, and the stop hook. (3) A new index, and the question without a limit inside the program, which no route asks.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A long run asks one clear thing, sends no lists of files, and follows a goal the person changes | group-quick-lists-and-fewer-messages-of-runs.md | upgrades/side-effects/quick-lists-and-fewer-messages-of-runs.eli16.md |
| Conversations of helper sessions stay quiet and still answer a person | group-quick-lists-and-fewer-messages-of-runs.md | upgrades/side-effects/quick-lists-and-fewer-messages-of-runs.eli16.md |
| The lists of messages between agents no longer go through every stored message | group-quick-lists-and-fewer-messages-of-runs.md | upgrades/side-effects/quick-lists-and-fewer-messages-of-runs.eli16.md |

The lists change other lines of the routes than the runs; the change for helper sessions is built on the one for runs and tested with it (`src/commands/server.ts`, `src/core/PostUpdateMigrator.ts`, `src/monitoring/AutonomousProgressHeartbeat.ts`, `src/server/routes.ts`, `tests/unit/AutonomousProgressHeartbeat.test.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the lists of messages between agents answer from the index, one lets a long run ask for one clear thing and follow a goal the person changes, and one keeps the conversations of helper sessions quiet, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the run a revert does. Taking a conversation off the list ends it at the next start. For the lists a revert does.

## Side-effects questions

1. **Over-block:** A changed goal without a message of the person is refused, with the reason. No message is refused or held back; only the instruction is different. A page that asks for a message older than the index comes back shorter, with the time since when the list reaches.
2. **Under-block:** On a machine that does not receive the messages of the conversation the goal is not changed; the refusals are counted for fourteen days. A machine without the list gives the usual text, so a line too many can be posted there. A filter for unread messages or for one conversation can still open up to 1000 messages for one page.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only a message of the person opens the way to a new goal; a report of the agent is not enough. No right is widened; the list only chooses between two texts. The same readers may ask the same questions. See docs/signal-vs-authority.md.
5. **Interactions:** The lists change other lines of the routes than the runs; the change for helper sessions is built on the one for runs and tested with it (`src/commands/server.ts`, `src/core/PostUpdateMigrator.ts`, `src/monitoring/AutonomousProgressHeartbeat.ts`, `src/server/routes.ts`, `tests/unit/AutonomousProgressHeartbeat.test.ts`). The approved text of the check for unfinished documents is changed separately. It stands on the first change and uses its reminder for a quiet run. The index gets its line when a message is stored, so a new message is in the list at once.
6. **External surfaces:** The messages of an autonomous run in its conversation; The conversations on the list get fewer lines; The answer of the two lists and the numbers says since when they reach.
7. **Multi-machine posture:** The goal is changed on the machine that runs the work and has received the message itself. Elsewhere the change is refused with the reason. Each machine reads its own settings; the list belongs into the settings of every machine that runs helper sessions. Each machine answers from its own index of its own messages.
8. **Rollback cost:** revert the commit, or one member's files. The lists and the two messages come back and the route is gone. A changed goal stays in its record. The usual text is back at the next start of each session. An entry that stays in the settings is ignored. The questions go through the whole store again. Nothing stored changes.

## Framework generality

The stop hook runs where an engine has one; for an engine with its own goal loop the new goal is sent into that loop too. The instruction reaches every engine, through the two hooks or through the first prompt. The store of messages is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The run and its goal, on 28 December 2026: 297 files pass, and the 26 planned cases fail without the change.
- The quiet conversations, on 28 December 2026: the start text, the text after a compaction and the first prompt are tried with a list, another list, no list and broken settings.
- The lists, on 28 December 2026: 240 files with 3960 cases and 11 files with 352 cases pass; without the change exactly the eight planned cases fail.

## 6b. Operator-surface quality

No page changes. No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new loop; the reminder of a quiet run goes to the session and not to the person. No loop and no timer. No loop; one page ends after 1000 opened messages that do not fit.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The run was judged by the goal it had begun with. The same instruction stood in every conversation. The index was written and nothing read it.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the run and its goal; one run for the quiet conversations; three runs for the lists), every run completed; every point is answered in the member's record: One completed run for the run and its goal, nine points, all answered in the record of the change, One completed run for the quiet conversations, seven points, all answered in the record of the change, Three completed runs for the lists, seven notes, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A run asks for one clear thing and follows a changed goal

- **Harm:** Before an autonomous run may end, the server looks for documents the run made and did not finish. When it found some, the person got a list of file names and was asked to approve them. Nobody can answer that without knowing the work, and many of the files were older than the run. When a run was stuck, the person got two messages for it, full of words from inside the work. And when the person changed the goal in the conversation, the run went on being judged by the goal it had begun with, so it could not end.
- **Smallest change:** Lists of files go to the log and to the session itself, never to the person. A file counts only when it changed since the run began. A run that is stuck sends one message, and that message names the one decision or the one missing thing, with a link if there is something to open. A run that ends with work of its own still open says so once: how many pieces, no names, and that the person can ask or have it go on. The goal of a running run can be changed, but only on a message of the person that the server itself has received. A run that works by day and has written nothing for three hours is asked, in its own session, to write a sentence or two itself.
- **Left out on purpose:** The time at which a run ends, a stop, a pause and the check for unfinished documents stay. A run still cannot make its own goal easier. The approval with the PIN and the approval in the person's own words stay as they are. The question that the approval in words asks still names its documents; that is not part of this change.

### Summary of the change

A person hears one clear need instead of lists, and a goal changed by the person is the goal that counts.

### Decision-point inventory

Is this message a change of the goal? Only a message that this server received itself, live, from the confirmed operator of the conversation, after the run began and after the last change. Whether the new goal fits the words is left to the judge, who sees every step. Did this run make this file? Yes when it changed since the run began. May a stuck run stop? Only when it names one need that somebody outside the work can answer.

### 1. Over-block

A goal that the person changed on another machine than the one that runs the work cannot be registered yet. The run then ends at its time as before.

### 2. Under-block

If the stop hook is cut off between reporting the end of a finished run and removing the run's file, the sentence about open work can come a second time. The server checks who wrote and when, not whether the new goal says the same as the words. The judge looks at that before the run may end.

### 3. Level-of-abstraction fit

Simplest sound route: The words of the message are taken where the server receives it, and the goal is changed in the one record that the judge reads.

### Framework generality

The stop hook runs where a framework has one. For a run that is driven by the framework's own goal loop, the new goal is sent into that loop too, and the answer says so if that failed.

### 4. Signal and authority

Only the person's own message opens the way to a new goal. An agent's report that the person said so is not enough. The change never makes a run longer and never gives it more rights. The message with the list of files, which the approved design of this check asked for, becomes one sentence with a number; the session and the log have the list, and the text of that design is changed separately. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Stands on the change that lets a run say only once that it stopped. The check of what a run may leave open, the approval with the PIN and the approval in words read the same record.

### 6. External surfaces

No page is changed. Two messages for a stuck run become one, the list of files is gone from the conversation, and a run that leaves work open ends with one sentence about it.

### 7. Multi-machine posture

The goal can be changed on the machine that runs the work and has itself received the person's message. Where another machine receives the messages of the conversation, the change is refused with that reason and the refusal is written into the log.

### 8. Rollback cost

Reverting brings the lists and the two messages back and removes the route. A goal changed until then stays in its record; nothing has to be repaired.

### Conclusion

A run asks one thing that can be answered, and it follows the person when the person changes the goal. To be looked at after the installation: no message of a run to a person holds a list of files. For fourteen days the refusals of a changed goal on a machine that does not receive the messages of the conversation are counted in the log; if there is one, that case gets its own change.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Earlier goals and the words they were changed on stay in the record of the run and go with it. At most the last twenty messages are kept for this.

### Evidence pointers

tests/unit/scope-accretion-sweep.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/autonomous-stop-hook-completion-discipline.test.ts, tests/unit/autonomous-stop-hook-scope-accretion.test.ts, tests/unit/autonomous-skill-checkbox-task-list.test.ts, tests/unit/CompletionEvaluator-completion-discipline.test.ts, tests/unit/write-domain-registry.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/e2e/scope-accretion-lifecycle.test.ts, tests/e2e/autonomous-completion-discipline-lifecycle.test.ts. To be looked at after the installation: no message of a run to a person holds a list of files. For fourteen days the refusals of a changed goal on a machine that does not receive the messages of the conversation are counted in the log; if there is one, that case gets its own change.

### Seen before

- **Searched:** every message that the stop of a run, the check for unfinished documents and the judge of a finished run send to a person, and every place that reads the registered goal.
- **Who calls it:** the stop hook of a session, the route that judges a finished run, the route for the approval in words and the check every minute.
- **Reused:** the record of the run, the way the server already takes the person's own messages for an approval, the existing judge, and the notice into a session. One route is new, no store and no timer.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named nine points; all are answered here.

- **The state, not its symbol.** Kept as a limit. The age of a file proves only that it did not change before the run began. A file that somebody else changed meanwhile is still counted, as before this change. It costs the session a look and no longer reaches a person.
- **Coherence between machines.** Right as a limit, and written here. On a machine that has not itself received the person's message the goal is not changed, and the reason is said. Taking another machine's word for it would open the way this check closes. Each refusal is in the log and is counted for fourteen days; one is enough to build the missing part.
- **Intelligence infers.** Kept. The server decides nothing about the meaning. It asks only who wrote, where and when, and the judge reads every step of the goal with the words before the run may end.
- **Work stops on its exit test.** Kept. The end time of a run is not touched by this change, with or without a changed goal.
- **One need for a stuck run.** Kept. Two decisions that belong together are one question. If there are really two, the first answer starts the work again and the second question follows. A list of needs is what nobody could answer before.
- **A report on a cadence.** Kept. The agent's own rhythm of reports stays. The reminder is only for a run by day that has written nothing for three hours, and it goes to the session, not to the person.
- **One or two sentences.** Kept. The reminder asks for little so that it is written at once. A session that has more to say writes more.
- **Never cut data silently.** Kept. The last twenty messages of the person since the run began are kept so that a goal can be changed on them. An older one is refused with a reason, and saying it again is enough. The words of every change that was made stay in full.
- **No deferrals.** Kept. What the approved design wanted, that no run leaves work open in silence, stays: the person hears it in one sentence. Only the list and the second entry go. The text of the design is changed as one separate change with its own owner and a day, because a stamped design is not edited inside a change of code.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the differences after the repairs on 27 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head f68908c8f04c6f09c47edfcf248ce14b50d67dee, read on 27efd583, which holds the same lines. The code was read on 27 December; since then one report of the update step got its earlier name back, and the change stands on a main that holds the change before it; two invented numbers were changed.

1. A short yes of the person would have replaced a clear goal by the agent's own words. The judge now sees every step of the goal, and a message that does not itself change the goal leaves the earlier one in force.
2. A run driven by the framework's own goal loop would have kept the old goal there. The new one is sent into that loop, and the answer says so when that failed.
3. On a machine that does not receive the messages of the conversation the change cannot be made. The refusal says so and is written into the log.
4. A difference without a word about it would have confused the session. The answer now says which goal counts.
5. The end time, a stop and a pause cannot be changed this way. Checked.
6. A run that ends with work left open now says so in one sentence, in place of its usual last line. No answer of the server, or a wrong one, gives the usual line. Checked at every end. It can come twice only if the hook is cut off between two lines; the record says so.

Tier 1. Runtime file: .claude/skills/autonomous/SKILL.md, .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, src/commands/server.ts, src/core/AutonomousRunStore.ts, src/core/AutonomousSessions.ts, src/core/CompletionEvaluator.ts, src/core/PostUpdateMigrator.ts, src/core/ScopeAccretionRatifier.ts, src/core/ScopeAccretionSweep.ts, src/core/WriteDomainRegistry.ts, src/data/awareness/autonomous-goal-change.md, src/messaging/TelegramAdapter.ts, src/messaging/userNotices.ts, src/monitoring/AutonomousProgressHeartbeat.ts, src/scaffold/templates.ts, src/server/routes.ts. Test file: tests/unit/scope-accretion-sweep.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/autonomous-stop-hook-completion-discipline.test.ts, tests/unit/autonomous-stop-hook-scope-accretion.test.ts, tests/unit/autonomous-skill-checkbox-task-list.test.ts, tests/unit/CompletionEvaluator-completion-discipline.test.ts, tests/unit/write-domain-registry.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/e2e/scope-accretion-lifecycle.test.ts, tests/e2e/autonomous-completion-discipline-lifecycle.test.ts.

- **Harm removed.** Before an autonomous run may end, the server looks for documents the run made and did not finish. When it found some, the person got a list of file names and was asked to approve them. Nobody can answer that without knowing the work, and many of the files were older than the run. When a run was stuck, the person got two messages for it, full of words from inside the work. And when the person changed the goal in the conversation, the run went on being judged by the goal it had begun with, so it could not end.
- **Smallest change.** Lists of files go to the log and to the session itself, never to the person. A file counts only when it changed since the run began. A run that is stuck sends one message, and that message names the one decision or the one missing thing, with a link if there is something to open. A run that ends with work of its own still open says so once: how many pieces, no names, and that the person can ask or have it go on. The goal of a running run can be changed, but only on a message of the person that the server itself has received. A run that works by day and has written nothing for three hours is asked, in its own session, to write a sentence or two itself.
- **Left out on purpose.** The time at which a run ends, a stop, a pause and the check for unfinished documents stay. A run still cannot make its own goal easier. The approval with the PIN and the approval in the person's own words stay as they are. The question that the approval in words asks still names its documents; that is not part of this change.
- **Over-block and under-block.** A list of files is still written into the log and given to the session, so nothing is lost for whoever repairs the work. An owner who wants to approve a list with the PIN still can.
- **Failure.** If the server does not answer within eight seconds at the end of a run, the usual last line is sent and the open work stands only in the log. If the age of a file cannot be read, it is counted as before. If the run's file cannot be written, the new goal still counts on the server and the answer says that the file holds the old one. If the framework's own goal loop does not take the new goal, the answer says so and how to send it again.
- **Does the server wait?** No. The new route reads and writes one small record. Looking at the age of a file is one short read for each changed file.
- **Layer and authority.** Only the person's own message opens the way to a new goal. An agent's report that the person said so is not enough. The change never makes a run longer and never gives it more rights. The message with the list of files, which the approved design of this check asked for, becomes one sentence with a number; the session and the log have the list, and the text of that design is changed separately. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The goal can be changed on the machine that runs the work and has itself received the person's message. Where another machine receives the messages of the conversation, the change is refused with that reason and the refusal is written into the log.
- **External surfaces.** No page is changed. Two messages for a stuck run become one, the list of files is gone from the conversation, and a run that leaves work open ends with one sentence about it.
- **Rollback.** Reverting brings the lists and the two messages back and removes the route. A goal changed until then stays in its record; nothing has to be repaired.
- LIVE: on with the installation

### Seen before

- **Searched:** every message that the stop of a run, the check for unfinished documents and the judge of a finished run send to a person, and every place that reads the registered goal.
- **Who calls it:** the stop hook of a session, the route that judges a finished run, the route for the approval in words and the check every minute.
- **Reused:** the record of the run, the way the server already takes the person's own messages for an approval, the existing judge, and the notice into a session. One route is new, no store and no timer.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named nine points; all are answered here.

- **The state, not its symbol.** Kept as a limit. The age of a file proves only that it did not change before the run began. A file that somebody else changed meanwhile is still counted, as before this change. It costs the session a look and no longer reaches a person.
- **Coherence between machines.** Right as a limit, and written here. On a machine that has not itself received the person's message the goal is not changed, and the reason is said. Taking another machine's word for it would open the way this check closes. Each refusal is in the log and is counted for fourteen days; one is enough to build the missing part.
- **Intelligence infers.** Kept. The server decides nothing about the meaning. It asks only who wrote, where and when, and the judge reads every step of the goal with the words before the run may end.
- **Work stops on its exit test.** Kept. The end time of a run is not touched by this change, with or without a changed goal.
- **One need for a stuck run.** Kept. Two decisions that belong together are one question. If there are really two, the first answer starts the work again and the second question follows. A list of needs is what nobody could answer before.
- **A report on a cadence.** Kept. The agent's own rhythm of reports stays. The reminder is only for a run by day that has written nothing for three hours, and it goes to the session, not to the person.
- **One or two sentences.** Kept. The reminder asks for little so that it is written at once. A session that has more to say writes more.
- **Never cut data silently.** Kept. The last twenty messages of the person since the run began are kept so that a goal can be changed on them. An older one is refused with a reason, and saying it again is enough. The words of every change that was made stay in full.
- **No deferrals.** Kept. What the approved design wanted, that no run leaves work open in silence, stays: the person hears it in one sentence. Only the list and the second entry go. The text of the design is changed as one separate change with its own owner and a day, because a stamped design is not edited inside a change of code.

### Framework generality

The stop hook runs where a framework has one. For a run that is driven by the framework's own goal loop, the new goal is sent into that loop too, and the answer says so if that failed.

## Member: A helper session writes in its conversation only to answer a person

- **Harm:** Some sessions only build or check something for another project. Each may have a conversation of its own, and the text a session gets at its start said there, as everywhere: after every answer, post it in the conversation. So these conversations filled with progress lines that nobody had asked for, and the person who owned them could not tell what they were for. All of the lines counted there came from this instruction, none from an automatic notice.
- **Smallest change:** The settings can list the conversations of helper sessions, each with the session that is to hear what is finished. In a listed conversation the text at the start, the text after a compaction and the first prompt of a new session say: write here only to answer a person; what is finished, and at once anything that blocks you or needs a person, goes to the named session. A run that works there is not asked after three quiet hours to write to the person.
- **Left out on purpose:** A conversation that is not listed keeps its text word for word. A person who writes in a listed conversation gets an acknowledgment and an answer there. A run that has really stopped is still told there. No message is held back or blocked; only the instruction is different. The hook that runs when a session wants to stop is not touched.

### Summary of the change

Where nobody reads along, a session writes only to answer a person, and its results go to the project that ordered them.

### Decision-point inventory

Is this the conversation of a helper? Only the list in the settings says so; no name and no pattern is judged. Which session hears the result? The one named in the list. Everything else is left to the session, which reads the instruction.

### 1. Over-block

A session could keep something to itself that a person should hear at once. The text therefore says that anything that blocks it or needs a person goes to the named session at once.

### 2. Under-block

It is an instruction and no barrier: a session that does not follow it can still post a line. After a compaction the part of the text about the conversation may be 700 characters long; with a session name of 26 letters it has 627. A name of up to 99 letters fits; only the longest one allowed, 100, would cut off the last character.

### 3. Level-of-abstraction fit

Simplest sound route: The cause was the instruction, so the instruction is changed, at each place where a session gets it.

### Framework generality

The same instruction reaches every framework: through the two hooks where a framework runs them, and through the first prompt of a new session where it does not.

### 4. Signal and authority

No right is widened. The list only chooses between two texts. The name from the settings is used only when it consists of letters, digits, dots, hyphens and underscores. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Stands on the change that asks a quiet run after three hours to write to the person. That request is left out for listed conversations.

### 6. External surfaces

No page is changed. The conversations on the list get fewer lines.

### 7. Multi-machine posture

The list is read from the settings of the machine on which the session runs. A machine without the list gives the usual text, so the list belongs into the settings of every machine that runs helper sessions.

### 8. Rollback cost

Reverting brings the usual text back everywhere at the next start of each session. An entry that stays in the settings is then ignored.

### Conclusion

A conversation of a helper is quiet until a person writes there, and nothing that matters is lost, because it goes to the project's session. To be looked at after the installation: the lines a day in the listed conversations, before and after, over two days. Right is: only answers to a person, and no message of a person without an answer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No leftover and no later step in the code. The entries are written into the settings after the installation.

### Evidence pointers

tests/unit/telegramRelayPrompt.test.ts, tests/unit/idle-start-asks-for-no-ack.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/e2e/compaction-telegram-context.test.ts. To be looked at after the installation: the lines a day in the listed conversations, before and after, over two days. Right is: only answers to a person, and no message of a person without an answer.

### Seen before

- **Searched:** every text that tells a session to post its answers in a conversation, and every automatic notice that reaches one.
- **Who calls it:** the hook at the start of a session, the hook after a compaction, the three places that start a session for a conversation, and the check of running runs every minute.
- **Reused:** the settings block of the run notices, the existing texts and the existing internal messages between sessions. No route, no store, no timer and no command is new.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Always more than one machine.** Kept as a limit, and written above. The settings of each machine already say what holds for sessions there, and this list stands among them. A machine without the list gives the usual text, which may post a line too many and loses nothing.
- **No manual work.** Right as a limit. Which conversation belongs to a helper, and who hears its results, is a choice nobody can derive. It is written once for each conversation, by an agent and not by a person, into the settings of every machine that runs such sessions.
- **The same text after a compaction.** Checked. The name stands once in the text. With a name of 26 letters it has 627 of 700 characters, so a name of up to 99 letters fits together with the whole command. The next letter would cut off the last character.
- **Never cut data silently.** The same point. The limit of 700 characters is older than this change and is not touched. The short text for listed conversations was written so that it fits.
- **Which session names are accepted.** Kept. The name goes into a text and through a shell, so only letters, digits, dot, underscore and hyphen are taken. The names that the server gives to sessions are made of these. Any other entry gives the usual text.
- **No deferrals.** Kept. The change is complete without an entry, and the cases cover a listed and an unlisted conversation. Writing the entries and the look over two days have an owner and a day outside this record.
- **Observability.** Taken over. The look counts not only the lines a day. It also reads whether each line that is left answers a person, and whether a message of a person stayed without an answer; that would be a fault.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the difference after the repair on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 1dc63cf6446befee35e408f05d945f089e56a7d1, read on f2314fcd, which holds the same lines. The code was read on 269cb4c5; since then only the throwaway project of one test got a send script, as a real agent has, and the change below it got two other invented numbers.

1. The first version named a place only for what is finished. A helper that is stuck would have read that it must not write here and would have heard of no other place. All three texts now say that anything that blocks it or needs a person goes to the named session at once, and a test expects it.
2. The name from the settings goes into a text and through a shell. Both checks accept the same names; anything else, also a line break at the end, gives the usual text. Checked.
3. Of the three places that build the first prompt one is run by a test. The two others are the same call. Enough.
4. The list is read anew at every start and at every check of the running runs, so an entry needs no restart of the server.
5. The general rule that a person's message is always answered in its conversation stays and does not contradict the new text.
6. Measured by the builder: after a compaction the part about the conversation has 627 of 700 characters with a session name of 26 letters. A much longer name could push out the end of the command; the record says so.

Tier 1. Runtime file: src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/core/types.ts, src/data/awareness/helper-topics.md, src/messaging/shared/telegramRelayPrompt.ts, src/monitoring/AutonomousProgressHeartbeat.ts, src/server/routes.ts. Test file: tests/unit/telegramRelayPrompt.test.ts, tests/unit/idle-start-asks-for-no-ack.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/e2e/compaction-telegram-context.test.ts.

- **Harm removed.** Some sessions only build or check something for another project. Each may have a conversation of its own, and the text a session gets at its start said there, as everywhere: after every answer, post it in the conversation. So these conversations filled with progress lines that nobody had asked for, and the person who owned them could not tell what they were for. All of the lines counted there came from this instruction, none from an automatic notice.
- **Smallest change.** The settings can list the conversations of helper sessions, each with the session that is to hear what is finished. In a listed conversation the text at the start, the text after a compaction and the first prompt of a new session say: write here only to answer a person; what is finished, and at once anything that blocks you or needs a person, goes to the named session. A run that works there is not asked after three quiet hours to write to the person.
- **Left out on purpose.** A conversation that is not listed keeps its text word for word. A person who writes in a listed conversation gets an acknowledgment and an answer there. A run that has really stopped is still told there. No message is held back or blocked; only the instruction is different. The hook that runs when a session wants to stop is not touched.
- **Over-block and under-block.** The agent can take a conversation off the list at any time; the usual text is back at the next start or compaction of its session.
- **Failure.** If the settings cannot be read, or the entry is not a plain session name, the session gets the usual text. Then a line too many may be posted, but no message to a person is lost. If the named session is not running, the internal message waits for it as every other one does.
- **Does the server wait?** No. One small file is read when a session starts or is compacted. The check of running runs reads its settings anyway.
- **Layer and authority.** No right is widened. The list only chooses between two texts. The name from the settings is used only when it consists of letters, digits, dots, hyphens and underscores. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list is read from the settings of the machine on which the session runs. A machine without the list gives the usual text, so the list belongs into the settings of every machine that runs helper sessions.
- **External surfaces.** No page is changed. The conversations on the list get fewer lines.
- **Rollback.** Reverting brings the usual text back everywhere at the next start of each session. An entry that stays in the settings is then ignored.
- LIVE: on with the installation; without an entry in the list nothing changes

### Seen before

- **Searched:** every text that tells a session to post its answers in a conversation, and every automatic notice that reaches one.
- **Who calls it:** the hook at the start of a session, the hook after a compaction, the three places that start a session for a conversation, and the check of running runs every minute.
- **Reused:** the settings block of the run notices, the existing texts and the existing internal messages between sessions. No route, no store, no timer and no command is new.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Always more than one machine.** Kept as a limit, and written above. The settings of each machine already say what holds for sessions there, and this list stands among them. A machine without the list gives the usual text, which may post a line too many and loses nothing.
- **No manual work.** Right as a limit. Which conversation belongs to a helper, and who hears its results, is a choice nobody can derive. It is written once for each conversation, by an agent and not by a person, into the settings of every machine that runs such sessions.
- **The same text after a compaction.** Checked. The name stands once in the text. With a name of 26 letters it has 627 of 700 characters, so a name of up to 99 letters fits together with the whole command. The next letter would cut off the last character.
- **Never cut data silently.** The same point. The limit of 700 characters is older than this change and is not touched. The short text for listed conversations was written so that it fits.
- **Which session names are accepted.** Kept. The name goes into a text and through a shell, so only letters, digits, dot, underscore and hyphen are taken. The names that the server gives to sessions are made of these. Any other entry gives the usual text.
- **No deferrals.** Kept. The change is complete without an entry, and the cases cover a listed and an unlisted conversation. Writing the entries and the look over two days have an owner and a day outside this record.
- **Observability.** Taken over. The look counts not only the lines a day. It also reads whether each line that is left answers a person, and whether a message of a person stayed without an answer; that would be a fault.

### Framework generality

The same instruction reaches every framework: through the two hooks where a framework runs them, and through the first prompt of a new session where it does not.

## Member: The lists of messages between agents come from the index

### Three questions

1. **Harm removed, and how often:** one question for the inbox, the outbox or the numbers no longer makes the server go through every message ever stored. On 27 December 2026, during an outage of the messages from 20:08 to 20:29, such questions added to the load, and the three questions had to be forbidden to all agents until a repair.
2. **Smallest change:** the three answers come from the index, a file that already holds one line for each stored message. Only the messages of the asked page are opened. The numbers also read the conversations and list the ended messages; they do that without blocking now. The old way through the folder for limited pages is removed.
3. **Left out on purpose:** a new index, or one that is built again at a start. Also the question without a limit inside the program, which still reads everything and which no route asks.

### What is known and what is inferred

- Known: the index keeps the newer messages only; at 5 MB its older half goes. So a list reaches back as far as the index does, and the totals count the same span. The answer says since when: `since`. A message older than that is still read by its number.
- Known: without an index file `since` is `null`, and the lists are empty too: `null` says that the list knows no message; it does not mean that none is stored. An index file that cannot be read is an error and not an empty list. One broken line in it is passed over; the message is still read by its number.
- Known: the numbers count a message as received when it came in from elsewhere, and as sent otherwise. Before, a message counted as sent when its history held the step to sent.
- Known: the way of asking without a limit, which the program itself uses, still reads the messages and not the index.
- Known from one measurement on a busy machine: the first time, listing the ended messages stopped everything else for 1.8 seconds, and reading the conversations for 6.7 seconds; the third time 0.05 and 0.07. Both now run beside the other work.
- Known from a trial with an invented index of 30,000 lines: a page of 200 took about 0.2 to 0.4 seconds, the numbers about 0.1. The longest time in which nothing else could run was about 0.13 seconds.
- Known: a filter for unread messages or for one conversation can not be answered from the index alone. Then messages are opened from the newest on until the page is full. After 1,000 opened messages that do not fit the page ends, says `truncated: true`, and `since` names the date it reached.
- Not measured: the three questions on the running server. Each is measured once after the installation, before they are allowed again.

### What changes

- `src/messaging/MessageStore.ts`: `readIndex` reads the index, each message once; `readNewestFromIndex` picks the newest that fit and opens only these; `getStats` counts lines, and `jsonFilesIn` lists a folder without blocking. The scan of the folder by file time is removed.
- `src/messaging/MessageRouter.ts`: `listPage` makes one page of either list, for both routes; a page that is not full says `since` when the list reaches.
- `src/server/routes.ts`: both routes use it. An offset below zero counts as none, so no question leads to a full read.
- `src/messaging/types.ts`: the numbers carry `since` as well.

### 1. Over-block

A page that asks for an older message than the index knows comes back shorter than before, with the time since when the list reaches.

### 2. Under-block

A filter for unread messages or for one conversation can still open up to 1,000 messages for one page.

### 3. Level-of-abstraction fit

In the store itself, which writes the index and answers all three questions.

### 4. Signal vs authority compliance

No permission is touched. The same people may ask the same questions.

### 4b. Judgment-point check

The 1,000 is a fixed number that only ends the work for one page. It decides nothing about a message, and the answer says how far it looked, so nobody has to weigh it.

### 5. Interactions

The index gets a line in the moment in which a message is stored, so a new message is in the list at once. The state of a message, such as read or delivered, is taken from the message itself and never from the index, where it can be old. A message with two lines counts once.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

Whoever looks into the inbox no longer slows the server down for everybody else.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a question costs as much as its page and not as much as the whole history. A limit on how often one may ask is out: a single question was too much already. Failure prevented: a server that is busy with its own old messages. Guard: a test counts the opened files, checks that the folder of all messages is never listed, and that no read blocks.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine answers from its own index of its own messages. Reason: machine-local by nature, since it is the record of what this machine sent and received.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every caller of the two lists and of the numbers, in the program, the pages and the shipped texts
- **Found:** the index, written for each stored message and read by nothing in the program so far; the limited pages are asked by the two routes only
- **Differs:** the limited pages listed the folder and asked the time of every file; the numbers opened every file.

### Constitution check

run three times on 27 December 2026 on versions of this text, the last time on the final code: seven notes. Taken up from the earlier runs: a question with an offset below zero led to a full read, now it counts as none; the text says what an answer without an index means, how sent and received are counted, and promises no time for every question. Not taken up: one filter for unread messages ends after 1,000 opened messages that do not fit, and a second question starts from the newest again, so an unread message far behind read ones is not found this way; its delivery does not depend on this list, and the answer says how far it looked. Also not taken up: a comparison of the index with the messages and a longer index. A broken line is passed over without a count; the message itself stays and is read by its number.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code read before the seal: PASS on 27 December 2026. Its one point is in: a filter that hardly anything fits opened every message in the index; now the page ends after 1,000 opened messages that do not fit. The difference was read again and passed.
