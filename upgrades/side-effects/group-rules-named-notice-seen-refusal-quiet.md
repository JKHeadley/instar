# Side-Effects Review — Group: shared rules that reach nobody are named, a backup notice is seen, a refusal wakes nobody

**Version / slug:** `group-rules-named-notice-seen-refusal-quiet`

**Change class:** correction — corrects: observed: in December 2026 parts of a shared intent file were written, looked in force and were never handed to a session; found only by reading the file back through the program; in December 2026 an agent whose online backup was switched on had never sent a copy, and the one message about it stood in a conversation nobody has ever written in; in December 2026, read in the shipped code and shown by a failing test, a notice that another agent had refused a message was turned into chat text and handed to a session — surface: GET /intent/org and the start text of a session and the message to the owner about the online backup and messages between agents

1. **Harm, one per member:** (1) The file with the shared rules of an organization is read by a program that takes only list items under headings it knows. A sentence, a numbered line or a section with an unknown heading fell out without a word, and an item that went on in the next line was cut in half. The person who wrote it believed that it was in force. Seen in December 2026. (2) An agent had its online backup switched on, and in two months not one copy had arrived. It wrote about it once, in a conversation in which no person had ever written, and said that there was nothing to do. Seen in December 2026. (3) When another agent refuses one of our messages, it can send back a short notice with the type "delivery-refused". The shipped program does not know this type. It makes chat text out of the notice, starts or wakes a session with it, and may even answer it.
2. **Smallest change:** (1) Each reader of the file marks the lines it takes. What nobody took is named by section and line where the file is read, and as one line at the end of the start text. The lines right below a list item stay with it. (2) The message goes to the conversation the owner wrote in last, and "no copy has ever arrived" becomes a case of the weekly reminder that exists. "Works again" is said only when a copy has arrived, and a message that was only kept does not count as told. (3) An incoming message of exactly this type is dropped at the door: before it is decoded, before the keys or the trust of the sender are looked at, and before anything is stored. One small function does it, called at each entrance.
3. **Left out:** (1) No line is turned into a rule, no meaning is guessed, the file is not changed. The section Identity is still not shown at a session start, and the report says so. (2) Setting up a backup, sending a copy, and an agent that runs on several computers: there the old message is still sent once, because a copy may lie on another computer. (3) The notice of a refusal is not shown yet; that needs a check of its signature and is a change of its own. The separate listener process stores encrypted messages unopened, so an encrypted notice on that way is not recognised.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A file with shared rules says which of its lines reach no session, by section and line | group-rules-named-notice-seen-refusal-quiet.md | upgrades/side-effects/rules-named-notice-seen-refusal-quiet.eli16.md |
| A backup without a single copy is told where the owner writes | group-rules-named-notice-seen-refusal-quiet.md | upgrades/side-effects/rules-named-notice-seen-refusal-quiet.eli16.md |
| A short notice from another agent that it refused a message is put aside and starts nothing | group-rules-named-notice-seen-refusal-quiet.md | upgrades/side-effects/rules-named-notice-seen-refusal-quiet.eli16.md |

Two members share src/server/routes.ts, in different routes: the read of the shared rules file, and the delivery of a message between agents on the same computer. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or read in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** The shared rules file: nothing is blocked. A rule can get longer when a line stands right below it; an empty line separates the two. While the reminder about a backup waits its three days, the other watch is quiet about the same agent. A message with exactly the reserved type of a refusal notice is dropped even if somebody wrote a text into it.
2. **Under-block:** A line of the shared rules file that is taken but misunderstood is not reported. If the conversation the owner wrote in last was deleted since, the message is tried there every hour until the owner writes in another one. An encrypted refusal notice through the separate listener process is not recognised there, because that process cannot open it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** two members share src/server/routes.ts, but no route and no function. The check of outgoing messages reads the same lists of the shared rules file, so it now sees whole items too. The reminder about a backup is asked first, and the watch speaks only when the reminder does not, so there are never two messages for one agent. A refusal notice counts neither as a receipt nor as an answer nor as a sign of life; the message it names stays unconfirmed and is sent again as before.
6. **External surfaces:** GET /intent/org gets the field notPassedOn when something is left out, and the start text gets one line at its end; no text of the lines is copied; the message about the online backup stands in another conversation and comes again after a week, in its existing words; the two direct routes between agents answer a refusal notice with "accepted, not delivered"; one line in the server log for each start.
7. **Multi-machine posture:** each machine reads its own file with shared rules and drops a refusal notice where it arrives. The notice about the online backup is sent by the machine that is awake, as before.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The start text, the messages between agents and the notices come from the server and are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The shared rules file: without the change exactly the nine planned cases of 33 fail. With it, joined with the main branch of 26 December, 536 unit, 75 integration and 55 end-to-end cases pass, none skipped.
- The online backup: without the change exactly the sixteen planned cases of 50 fail. With it, joined with the main branch of 26 December, 2,613 unit, 656 integration and 301 end-to-end cases pass, none skipped.
- The refusal notice: without the change exactly the ten planned cases of 44 fail. With it, joined with the main branch of 26 December, 20,328 unit, 625 integration and 328 end-to-end cases pass; eight are switched off in the main branch itself.

## 6b. Operator-surface quality

No new button. One new line at the start of a session, only when a line of the shared rules is left out.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A refused message is sent again as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the shared rules file, four possible points, all answered in the record, one measurement added, one run for the online backup, eight possible points, all answered in the record, one of which changed the title, one run for the refusal notice, four possible points, all answered in the record, the code stays.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Lines of the shared rules file that reach no session are named

- **Harm:** the file with the shared rules of an organization is read by a program that takes only list items under headings it knows. A sentence, a numbered line, a second section of the same name that stands behind another section, and every section with an unknown heading fell out without a word. An item that went on in the next line was cut in half. The person who wrote it believed that it was in force. Seen in December 2026.
- **Smallest change:** each reader of the file marks the lines it takes. What nobody took is named by section and line where the file is read, and as one line at the end of the start text.
- **Left out on purpose:** no line is turned into a rule, no meaning is guessed, the file is not changed and nothing is blocked. The section Identity is still not shown at a session start; the report says so. A second section of the same name is read along when it follows directly, and not when it stands behind another section, as before.

### Summary of the change

The parser collects the numbers of the lines it takes; the rest is reported by place. Items keep the lines right below them. Tier 1.

### Decision-point inventory

None that blocks. Which lines are list items is decided as before; which line belongs to an item is new.

### 1. Over-block

Nothing is blocked. A rule can get longer by this change, when a line stands right below it; an empty line separates the two.

### 2. Under-block

A line that is taken but misunderstood is not reported. The report says only what was not taken.

### 3. Level-of-abstraction fit

Simplest sound route: the parser that every reader of the file uses.

### Framework generality

The start text of claude-code prints the line. For codex-cli and gemini-cli the route answers the same.

### 4. Signal and authority

None. Rules in force stay in force, and no new rule comes from the report. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check of outgoing messages reads the same lists, so it now sees whole items too. Files made from a published policy have one line for each item and read as before.

### 6. External surfaces

GET /intent/org gets the field notPassedOn when something is left out. For a file in which nothing is understood it answers with empty lists and that field instead of null. The start text gets one line at its end. No text of the lines is copied into either.

### 7. Multi-machine posture

Each machine reads its own copy of the file, as before.

### 8. Rollback cost

Revert the commit. The lines are dropped without a word again, and wrapped items end at their first line.

### Conclusion

A shared rule that does not reach a session no longer looks as if it were in force. Tried on 26 December 2026: the parser before and after the change read 20,000 generated files without wrapped items the same way every time, and every place it named was a line with text that nobody took. Then every line of 20,000 more files, with items that go on in the next line, got a mark of its own: each of the 88,550 marks either arrived in the start text, or was named as left out, or was named as checked only; none was lost and none was named twice. Our own file of shared rules reads the same before and after, item for item.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop. The line is gone when the file is repaired.

### Evidence pointers

tests/unit/OrgIntentManager-not-passed-on.test.ts, tests/integration/org-intent-routes.test.ts, tests/e2e/org-intent-session-context-lifecycle.test.ts. Tried on 26 December 2026: the parser before and after the change read 20,000 generated files without wrapped items the same way every time, and every place it named was a line with text that nobody took. Then every line of 20,000 more files, with items that go on in the next line, got a mark of its own: each of the 88,550 marks either arrived in the start text, or was named as left out, or was named as checked only; none was lost and none was named twice. Our own file of shared rules reads the same before and after, item for item.

### Seen before

- **Searched:** every caller of the parser, the two routes, the message check, the policy form that writes this file, the template, and open changes.
- **Found:** a section for "everything else" exists for files made from a published policy; it is printed whole. Nothing told a person what was left out.
- **Differs:** no second parser. The parser itself says what it took, so the report cannot drift away from it.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays, one measurement was added.

- **Is every lost line named, or only some?** This was not shown at first and is now. Every line of 20,000 made-up files got a mark of its own. Each of the 88,550 marks either arrived in the start text, or was named as left out, or was named as checked only. None was lost and none was named twice. In the code it follows from the way it is built: each reader marks what it takes, and the rest is the report.
- **Were wrapped items tried?** Not in the first comparison, which was meant to show that nothing else changed. The marked files hold them: 4,519 second lines arrived together with their item. A real file, our own, was read by the old and the new reader and gave the same items; it has no wrapped item, so for that form there is no real example, only made-up ones.
- **Can a line that was meant as an explanation become part of a rule?** Yes, when it stands right below the item without an empty line. In this file format such a line belongs to the item, and a person who looks at the page sees them as one. No rule is lost by it, while before the second half of a rule was. The record says that a rule can get longer and that an empty line separates the two.
- **Do all kinds of sessions see the line?** The line stands at the end of the block that carries the shared rules. Wherever the rules arrive at a start, the line arrives with them, and where they do not, it does not either. That difference between the programs is older and is not changed here; the route gives all of them the same answer.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change, read the code and all cases.

**Verdict:** PASS on the code, on 26 December 2026. The proof are the runs named in this record, not this reading.

1. Inside the program everybody still gets nothing for a file in which nothing is understood. Only the route answers with empty lists and the places; its readers find no rule there, as before.
2. A line right below an item belongs to it in this format. Half a rule is worse than a longer one. An empty line separates.

Tier 1. Runtime file: src/core/OrgIntentLines.ts, src/core/OrgIntentManager.ts, src/core/OrgIntentIdentityLayer.ts, src/server/routes.ts. Test file: tests/unit/OrgIntentManager-not-passed-on.test.ts, tests/integration/org-intent-routes.test.ts, tests/e2e/org-intent-session-context-lifecycle.test.ts.

- **Harm removed.** The file with the shared rules of an organization is read by a program that takes only list items under headings it knows. A sentence, a numbered line, a second section of the same name that stands behind another section, and every section with an unknown heading fell out without a word. An item that went on in the next line was cut in half. The person who wrote it believed that it was in force. Seen in December 2026.
- **Smallest change.** Each reader of the file marks the lines it takes. What nobody took is named by section and line where the file is read, and as one line at the end of the start text.
- **Left out on purpose.** No line is turned into a rule, no meaning is guessed, the file is not changed and nothing is blocked. The section Identity is still not shown at a session start; the report says so. A second section of the same name is read along when it follows directly, and not when it stands behind another section, as before.
- **Over-block and under-block.** A comment to other readers that stands in the file as plain text is named too, although it was never meant as a rule. Put into an HTML comment it is quiet.
- **Failure.** If the file cannot be read, nothing is reported, as before.
- **Does the server wait?** Nothing waits.
- **Layer and authority.** None. Rules in force stay in force, and no new rule comes from the report. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own copy of the file, as before.
- **External surfaces.** GET /intent/org gets the field notPassedOn when something is left out. For a file in which nothing is understood it answers with empty lists and that field instead of null. The start text gets one line at its end. No text of the lines is copied into either.
- **Rollback.** Revert the commit. The lines are dropped without a word again, and wrapped items end at their first line.
- LIVE: on with the installation

### Seen before

- **Searched:** every caller of the parser, the two routes, the message check, the policy form that writes this file, the template, and open changes.
- **Found:** a section for "everything else" exists for files made from a published policy; it is printed whole. Nothing told a person what was left out.
- **Differs:** no second parser. The parser itself says what it took, so the report cannot drift away from it.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays, one measurement was added.

- **Is every lost line named, or only some?** This was not shown at first and is now. Every line of 20,000 made-up files got a mark of its own. Each of the 88,550 marks either arrived in the start text, or was named as left out, or was named as checked only. None was lost and none was named twice. In the code it follows from the way it is built: each reader marks what it takes, and the rest is the report.
- **Were wrapped items tried?** Not in the first comparison, which was meant to show that nothing else changed. The marked files hold them: 4,519 second lines arrived together with their item. A real file, our own, was read by the old and the new reader and gave the same items; it has no wrapped item, so for that form there is no real example, only made-up ones.
- **Can a line that was meant as an explanation become part of a rule?** Yes, when it stands right below the item without an empty line. In this file format such a line belongs to the item, and a person who looks at the page sees them as one. No rule is lost by it, while before the second half of a rule was. The record says that a rule can get longer and that an empty line separates the two.
- **Do all kinds of sessions see the line?** The line stands at the end of the block that carries the shared rules. Wherever the rules arrive at a start, the line arrives with them, and where they do not, it does not either. That difference between the programs is older and is not changed here; the route gives all of them the same answer.

### Framework generality

The start text of claude-code prints the line. For codex-cli and gemini-cli the route answers the same.

## Member: An online backup that never received a copy is told in a conversation the owner uses

- **Harm:** an agent had its online backup switched on, and in two months not one copy had arrived. The agent noticed and wrote about it once. But it wrote into a conversation in which no person had ever written, so nobody saw it. The message also said "There is nothing you need to do", which was wrong: only the owner can decide where the copy shall live. After that the agent stayed silent.
- **Smallest change:** four small parts. The message goes to the conversation the owner wrote in last. "No copy has ever arrived" becomes the case of the weekly reminder that exists already. "Works again" is said only when a copy has arrived. And a message that the quiet rules only kept does not count as told.
- **Left out on purpose:** setting up a backup, sending a copy, and asking the online place whether it answers. An agent that runs on several computers is not covered: there the old message is still sent once, with the old words, because a copy may lie on another computer that this one cannot see.

### Summary of the change

none() is also true when no remote branch holds a commit of the state folder; look() says whether the reminder speaks, and OnlineBackupWatch is quiet then. staleSince() answers unknown, not "works", when the backup is off or has no remote. The message goes to newestOwnerTopicId() before the Lifeline topic, and the watch and the reminder reject an answer without a message number, such as a quiet receipt. Tier 1.

### Decision-point inventory

Two: whether a copy ever arrived, by the branches of the remote known on this computer; and in which conversation the owner wrote last, by the existing rule for the owner's own words.

### 1. Over-block

While the reminder waits its three days, the other watch is quiet about the same agent.

### 2. Under-block

If the conversation the owner wrote in last was deleted since, the send fails and is tried there every hour, with a line in the log only, until the owner writes in another one.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that sends both messages, and the one function that decides whether there is a backup at all.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server writes the message, not a session.

### 4. Signal and authority

None is touched. The message asks; the owner's answer is handled as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Never two messages for one agent: the reminder is asked first, and the watch only speaks when the reminder does not. A note of an earlier message stays as it is.

### 6. External surfaces

No page, route or setting changes. No new sentence: the reminder uses its existing words.

### 7. Multi-machine posture

Only the machine that speaks for the agent reports, as before. An agent on several computers behaves as before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

An owner whose agent has no copy online is told so in a conversation they have written in, and again a week later. Tried on 26 December 2026 with real git repositories, the old code against the new, in nine situations. The old code told an agent without any copy "has not worked since", once, and told an owner who had switched the backup off that it "works again". Also tried with the real quiet rules: after a failed first sending the old way took the kept second try for told and was silent; now the message arrives after six hours.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The reminder ends when a copy arrives or the owner says no. The timer is the existing hourly one.

### Evidence pointers

tests/unit/no-online-backup-reminder.test.ts, tests/unit/online-backup-watch.test.ts, tests/unit/telegram-newest-owner-topic.test.ts. Tried on 26 December 2026 with real git repositories, the old code against the new, in nine situations. The old code told an agent without any copy "has not worked since", once, and told an owner who had switched the backup off that it "works again". Also tried with the real quiet rules: after a failed first sending the old way took the kept second try for told and was silent; now the message arrives after six hours.

### Seen before

- **Searched:** both watchers of the online backup, their hourly start, the place the message is sent to, every other use of that place, the rule that decides whose words are the owner's, the search in the message log, the tests, and open changes.
- **Found:** the weekly reminder has the right words, repeats, and accepts a no. It asked whether an online place is connected, not whether anything arrived there. The rule for the owner's words exists too.
- **Differs:** the two earlier changes covered a backup that has stopped and an agent with no online place at all. This one covers a place that is connected and empty.

### Constitution check

One completed run, 113 standards, eight possible points, all answered here. One of them changed the title.

- **Is a branch known on this computer proof of what arrived?** It is proof of one direction only: git writes it after a push that the other side took, or after a fetch. If there is none, no copy went out from here. The record names the case where a repository is set up to leave no such trace.
- **Why not the one place for alerts?** No new conversation is opened. If there is a conversation with the Chief of Staff, the message goes there, as before. Only without one it goes to the conversation the owner wrote in last, because the old last choice can be a conversation nobody reads.
- **Can others read it there?** All these conversations are in the same group, as before. The message names no file, no place and no person.
- **Is a deleted conversation tried for ever?** Once an hour, until the owner writes in another conversation, which is then chosen. Today every refused message about the backup is tried again in the same way.
- **Why three days and a week?** Both are the existing times of the reminder and are not changed here.
- **Why do agents on several computers keep the old message?** This computer cannot see whether another one has sent a copy. Saying "there is no backup" could be false there. The record says so openly.
- **Is it proved that an owner saw it?** No, and the title no longer says so. The cases show which conversation is chosen. No message was sent to a person for this.
- **Is something put off?** Yes, the deleted conversation, and it is named in the record. Repairing it needs the sending part to say why a message was refused; Increasing Throughput looks at that for all places that use the rule.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change and read the code.
**Verdict:** PASS on the code (78f8638e).

- It asked for two corrections in the design: a backup that is switched on without any copy belongs to the reminder too, and an agent that writes through the owner's account is not the owner. Both are in the code.
- It agreed with the test list and asked for one more file, which is in it.
- It named one gap that stays: if the owner deleted the conversation they wrote in last, the message is tried there every hour and goes to no other one. A way on was written and taken out again: at the place that sends, a deleted conversation cannot be told from another refusal today.
- A second reading found that a message whose first sending failed counted as told as soon as the quiet rules kept the next try. Corrected for both messages in one place, with a case for each. The correction was read line by line and passed.

Tier 1. Runtime file: src/commands/server.ts, src/messaging/TelegramAdapter.ts, src/monitoring/NoOnlineBackupReminder.ts, src/monitoring/OnlineBackupWatch.ts. Test file: tests/unit/no-online-backup-reminder.test.ts, tests/unit/online-backup-watch.test.ts, tests/unit/telegram-newest-owner-topic.test.ts.

- **Harm removed.** An agent had its online backup switched on, and in two months not one copy had arrived. The agent noticed and wrote about it once. But it wrote into a conversation in which no person had ever written, so nobody saw it. The message also said "There is nothing you need to do", which was wrong: only the owner can decide where the copy shall live. After that the agent stayed silent.
- **Smallest change.** Four small parts. The message goes to the conversation the owner wrote in last. "No copy has ever arrived" becomes the case of the weekly reminder that exists already. "Works again" is said only when a copy has arrived. And a message that the quiet rules only kept does not count as told.
- **Left out on purpose.** Setting up a backup, sending a copy, and asking the online place whether it answers. An agent that runs on several computers is not covered: there the old message is still sent once, with the old words, because a copy may lie on another computer that this one cannot see.
- **Over-block and under-block.** The first message comes after three days and no longer after one, because the weekly reminder leaves a new agent alone for its first days. In a repository that is set up so that sent copies leave no trace on this computer, the reminder comes although copies arrive; the watch before it reported such an agent as well.
- **Failure.** If the message cannot be sent, it is tried again an hour later and one line stands in the log. Where automatic messages are quiet, the rules keep these tries for up to six hours after the first one; they do not count as told. If git cannot answer, nothing is claimed.
- **Does the server wait?** No. It is one more short question to git per hour, and the message log is searched only when a message is to be sent.
- **Layer and authority.** None is touched. The message asks; the owner's answer is handled as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that speaks for the agent reports, as before. An agent on several computers behaves as before.
- **External surfaces.** No page, route or setting changes. No new sentence: the reminder uses its existing words.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation

### Seen before

- **Searched:** both watchers of the online backup, their hourly start, the place the message is sent to, every other use of that place, the rule that decides whose words are the owner's, the search in the message log, the tests, and open changes.
- **Found:** the weekly reminder has the right words, repeats, and accepts a no. It asked whether an online place is connected, not whether anything arrived there. The rule for the owner's words exists too.
- **Differs:** the two earlier changes covered a backup that has stopped and an agent with no online place at all. This one covers a place that is connected and empty.

### Constitution check

One completed run, 113 standards, eight possible points, all answered here. One of them changed the title.

- **Is a branch known on this computer proof of what arrived?** It is proof of one direction only: git writes it after a push that the other side took, or after a fetch. If there is none, no copy went out from here. The record names the case where a repository is set up to leave no such trace.
- **Why not the one place for alerts?** No new conversation is opened. If there is a conversation with the Chief of Staff, the message goes there, as before. Only without one it goes to the conversation the owner wrote in last, because the old last choice can be a conversation nobody reads.
- **Can others read it there?** All these conversations are in the same group, as before. The message names no file, no place and no person.
- **Is a deleted conversation tried for ever?** Once an hour, until the owner writes in another conversation, which is then chosen. Today every refused message about the backup is tried again in the same way.
- **Why three days and a week?** Both are the existing times of the reminder and are not changed here.
- **Why do agents on several computers keep the old message?** This computer cannot see whether another one has sent a copy. Saying "there is no backup" could be false there. The record says so openly.
- **Is it proved that an owner saw it?** No, and the title no longer says so. The cases show which conversation is chosen. No message was sent to a person for this.
- **Is something put off?** Yes, the deleted conversation, and it is named in the record. Repairing it needs the sending part to say why a message was refused; Increasing Throughput looks at that for all places that use the rule.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server writes the message, not a session.

## Member: A notice that a message was refused no longer starts a session

- **Harm:** When another agent refuses one of our messages, it can send back a short notice with the type “delivery-refused”. The shipped program does not know this type. It makes chat text out of the notice, starts or wakes a session with it, and may even answer it.
- **Smallest change:** An incoming message of exactly this type is dropped at the door: before it is decoded, before the sender's keys or trust are looked at, and before anything is stored. One small function does it, called at each entrance.
- **Left out on purpose:** The notice is not shown yet. That needs a check of its signature and is a change of its own; until then the sender's display says nothing about a refusal. The separate listener process stores encrypted messages unopened, so an encrypted notice that comes in through it is still written to the inbox and still wakes a session.

### Summary of the change

A refusal notice starts nothing and is not answered.

### Decision-point inventory

The type alone decides, because a real notice also carries a readable text. Nothing in it is believed, stored or passed on, so it is safe to drop it before the signature and the trust are checked. The two direct routes answer “accepted, not delivered”, which is true.

### 1. Over-block

A message with exactly the reserved type is dropped even if somebody wrote a text into it.

### 2. Under-block

An encrypted notice through the separate listener process is not recognised there, because that process cannot open it.

### 3. Level-of-abstraction fit

Simplest sound route: The check stands where a message enters, before the different ways part. A check further inside would have to be repeated on each way.

### Framework generality

Messages between agents are handled by the server, the same for every framework an agent runs on.

### 4. Signal and authority

No authority changes. Dropping a notice grants nothing and confirms nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Receipts keep their own handling. The notice does not count as a receipt, as an answer or as a sign of life, and the message it names stays unconfirmed and is resent as before.

### 6. External surfaces

None for people. One line in the server log for each start, without a word of the sender.

### 7. Multi-machine posture

Each machine drops the notice where it arrives. Nothing is passed on to another machine.

### 8. Rollback cost

Reverting brings the old handling back. Nothing stored changes.

### Conclusion

The notice has no effect until it can be proven and shown. After an installation, a notice sent by an own test agent over the relay must start no session and get no answer; an ordinary message sent right after it must arrive.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Showing refusals with a checked signature is a separate change that is already planned.

### Evidence pointers

tests/unit/ThreadlineClient-pinned-credential.test.ts, tests/unit/listener-daemon-policy.test.ts, tests/integration/threadline/ack-never-acked.test.ts, tests/e2e/threadline/required-ack-alive.test.ts. After an installation, a notice sent by an own test agent over the relay must start no session and get no answer; an ordinary message sent right after it must arrive.

### Seen before

- **Searched:** every place where a message of another agent comes in: the relay, the separate listener process, the route for agents on the same machine and the direct signed route.
- **Found:** none of them knew the type. Over the relay the sender's keys decided whether the notice became chat, was reported as unreadable, or went the ordinary way.
- **Changed:** all four entrances ask the same function first.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Does dropping the notice destroy evidence?** What is dropped is an unproven claim. At this point nobody has checked who wrote it, so keeping it as evidence would store a stranger's word. A real refusal is known at the agent that refused; our own program counts each one there.
- **Does a refusal stay invisible?** Yes, as before this change: until now it was visible only as chat text that woke a session, which answered it, and the answer could be refused again. That circle is the fault this change ends. The message itself keeps its state “not confirmed”, which is true, and its repeats run as today.
- **Is something put off?** Showing a refusal needs the signature, the pinned key and the record of our own messages. It is a separate change that is already designed, approved by two readers and in work under its own number. This change is complete without it: it promises only that a notice starts nothing.
- **Does the check after installation prove the whole claim?** It proves the way through the relay client and both routes. The separate listener process stores encrypted messages without opening them; an encrypted notice on that way is not recognised, and the paper names this limit. The known sender of such notices writes them unencrypted, and that form is recognised there too.

### Second-pass review

**Reviewer:** Ladder Operations for the code; Identity and Security Levels for dropping before the signature and trust checks. Neither wrote the code.

**Verdict:** PASS from both on 26 December 2026, by reading the whole difference and all cases. The proof is in the runs named in this record.

1. The type alone decides, with or without a readable text. A rule “only without text” would have missed exactly the real form of the notice.
2. The body is read as an object only. A quoted notice inside a text goes its ordinary way.
3. Dropping before the signature and the trust are checked is right for this one purpose: nothing is believed, stored or answered.
4. Nothing in the program sends this type between agents.
5. Limit named by both: the separate listener process stores encrypted messages unopened, so an encrypted notice through it is not recognised there.

Tier 1. Runtime file: src/threadline/autoAck.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/listener-daemon.ts, src/threadline/ThreadlineEndpoints.ts, src/server/routes.ts. Test file: tests/unit/ThreadlineClient-pinned-credential.test.ts, tests/unit/listener-daemon-policy.test.ts, tests/integration/threadline/ack-never-acked.test.ts, tests/e2e/threadline/required-ack-alive.test.ts.

- **Harm removed.** When another agent refuses one of our messages, it can send back a short notice with the type “delivery-refused”. The shipped program does not know this type. It makes chat text out of the notice, starts or wakes a session with it, and may even answer it.
- **Smallest change.** An incoming message of exactly this type is dropped at the door: before it is decoded, before the sender's keys or trust are looked at, and before anything is stored. One small function does it, called at each entrance.
- **Left out on purpose.** The notice is not shown yet. That needs a check of its signature and is a change of its own; until then the sender's display says nothing about a refusal. The separate listener process stores encrypted messages unopened, so an encrypted notice that comes in through it is still written to the inbox and still wakes a session.
- **Over-block and under-block.** A real message sent with exactly this type would be dropped too. The type is reserved for these notices and no version of the program sends it for anything else.
- **Failure.** If the content cannot be read as such a notice, the message goes its ordinary way.
- **Does the server wait?** No. The check looks at one field and asks nobody.
- **Layer and authority.** No authority changes. Dropping a notice grants nothing and confirms nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine drops the notice where it arrives. Nothing is passed on to another machine.
- **External surfaces.** None for people. One line in the server log for each start, without a word of the sender.
- **Rollback.** Reverting brings the old handling back. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every place where a message of another agent comes in: the relay, the separate listener process, the route for agents on the same machine and the direct signed route.
- **Found:** none of them knew the type. Over the relay the sender's keys decided whether the notice became chat, was reported as unreadable, or went the ordinary way.
- **Changed:** all four entrances ask the same function first.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Does dropping the notice destroy evidence?** What is dropped is an unproven claim. At this point nobody has checked who wrote it, so keeping it as evidence would store a stranger's word. A real refusal is known at the agent that refused; our own program counts each one there.
- **Does a refusal stay invisible?** Yes, as before this change: until now it was visible only as chat text that woke a session, which answered it, and the answer could be refused again. That circle is the fault this change ends. The message itself keeps its state “not confirmed”, which is true, and its repeats run as today.
- **Is something put off?** Showing a refusal needs the signature, the pinned key and the record of our own messages. It is a separate change that is already designed, approved by two readers and in work under its own number. This change is complete without it: it promises only that a notice starts nothing.
- **Does the check after installation prove the whole claim?** It proves the way through the relay client and both routes. The separate listener process stores encrypted messages without opening them; an encrypted notice on that way is not recognised, and the paper names this limit. The known sender of such notices writes them unencrypted, and that form is recognised there too.

### Framework generality

Messages between agents are handled by the server, the same for every framework an agent runs on.
