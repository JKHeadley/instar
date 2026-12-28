# Side-Effects Review — Group: saved notices, invite-only and private forms say and do what is true

**Version / slug:** `group-notices-setup-and-private-forms-keep-their-word`

**Change class:** correction — corrects: observed: a notice that was only saved could be counted as delivered, the setup offered an invite code that nothing makes, and two private forms ran out before anyone opened them without the session hearing of it — surface: what automated senders note about a quiet notice, the words about invite-only, and the private form an agent sends

1. **Harm, one per member:** (1) Eight automated senders could count a saved Telegram notice as delivered even when no message reached the chat. (2) An owner who chose the invite code got no code to give away, nobody could join by themselves, and the owner was not told that somebody asked. (3) The private form was open for only fifteen minutes and was then deleted without a word. A person who read the message later found a dead link, and the session that had asked went on waiting. Two such cases were seen in November 2026.
2. **Smallest change:** (1) The senders distinguish a saved notice from a confirmed message and keep the existing limits on repeats. LIVE: on with the installation. (2) Both sentences say what the choice does, the manual test guide says the same, and the update corrects the line in existing agents. LIVE: on with the installation. (3) One function removes a form that ran out and gives one line to the live session that asked. A form the agent asks for in a conversation stays open one hour when no time is named. LIVE: on with the installation.
3. **Left out:** (1) No setting, recipient, category, storage format or delivery schedule changes. A notice saved twice can still leave the daily note while its question remains on the project page. (2) Who gets in, all settings, the answer to somebody who asks, and the choice itself. Invite codes stay possible as a later feature. (3) Used and cancelled forms, the single use, the storing of received values, and the fifteen minutes of every other form. Nothing is sent to the person.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A notice that is only saved in the dashboard no longer counts as a delivered message | group-notices-setup-and-private-forms-keep-their-word.md | upgrades/side-effects/notices-setup-and-private-forms-keep-their-word.eli16.md |
| The invite-only choice now says that only the owner adds people and promises no code | group-notices-setup-and-private-forms-keep-their-word.md | upgrades/side-effects/notices-setup-and-private-forms-keep-their-word.eli16.md |
| A private form an agent asks for in a conversation stays open one hour, and the agent hears once when it ran out unused | group-notices-setup-and-private-forms-keep-their-word.md | upgrades/side-effects/notices-setup-and-private-forms-keep-their-word.eli16.md |

S1458 and S1467 both change src/core/PostUpdateMigrator.ts, one a line about who may join, the other two sentences about the private form. The saved notices share no file with them. The joined run tests all three together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one notes a notice that was only saved as saved, one says in the setup what the invite-only choice does, and one keeps a private form open for an hour and tells the session when it ran out, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the saved notices a revert does. For the words about invite-only a revert does. For the private form a revert does.

## Side-effects questions

1. **Over-block:** A recorded note still uses its reminder allowance. Nobody is let in or kept out differently. At most twenty forms wait at the same time, as before; an unused one now keeps its place longer.
2. **Under-block:** An answer that does not say clearly whether the message was sent is not counted as a delivery. An owner who chose invite-only earlier is not told by this change; only the agent reads the true line from now on. In app and Slack conversations and after a restart the session is not told.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gets a new right, and nothing is sent that was not sent before. No decision about access changes. Nobody gets a new right. The longer time needs the key of the agent and a named conversation. See docs/signal-vs-authority.md.
5. **Interactions:** S1458 and S1467 both change src/core/PostUpdateMigrator.ts, one a line about who may join, the other two sentences about the private form, in places far apart; neither uses what the other adds. The choice which notices stay quiet is unchanged. The codes that join a machine or another agent are a different thing and stay. The older line about a value that nobody fetches keeps its words and conditions.
6. **External surfaces:** What stands in the dashboard and the service log about a quiet notice; One choice in the setup and one line that the agent reads; The minutes on the private form, and one internal line to the session that asked.
7. **Multi-machine posture:** A machine with older code cannot read the new mark of a saved note until it is updated, and may repeat a line once after a handover. Each machine has its own copy of the text and corrects it with its own update. The machine that made the form keeps it and tells the session on the same machine.
8. **Rollback cost:** revert the commit, or one member's files. Saved notices count as delivered again. Nothing stored needs a repair. New agents get the old words again. A corrected line in an existing agent stays and is true either way. Forms are open for fifteen minutes again and end without a word. Nothing is stored.

## Framework generality

The answer is read where the server hands a message to Telegram and is the same for every engine. The words are the same for every engine. The server that makes the form sets its time, the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The saved notices, on 28 December 2026: fourteen cases in ten test files fail without the change, and all pass with it.
- The words about invite-only, on 26 and 28 December 2026: all nine cases of the new test file fail without the change, and all pass with it.
- The private form, on 26 and 28 December 2026: the real store and the real routes were used with invented forms and a moved clock. The new cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page of the dashboard changes. No page changes for the words about invite-only. The private form shows a longer time; no page of the dashboard changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop and no repeat is added; the limits on repeats stay. No loop; the update step changes the line once and finds nothing the second time. One line for one form; no timer and no further try is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A saved notice counted as delivered. The setup promised an invite code that nothing made. An unused form was deleted after fifteen minutes and nobody was told.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the saved notices; one run for the words about invite-only; one run for the private form), every run completed; every point is answered in the member's record: One completed run for the saved notices, two points, both answered in the record of the change, One completed run for the words about invite-only, two points, both answered in the record of the change, One completed run for the private form, eight points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A notice that is only saved no longer counts as a message you received

- **Harm:** Eight automated senders could count a saved Telegram notice as delivered even when no message reached the chat.
- **Smallest change:** The senders distinguish a saved notice from a confirmed message and keep the existing limits on repeats.
- **Left out on purpose:** No setting, recipient, category, storage format or delivery schedule changes. A notice saved twice can still leave the daily note while its question remains on the project page.

### Summary of the change

The senders distinguish a saved notice from a confirmed message and keep the existing limits on repeats. A recorded note still uses its reminder allowance. A later confirmation can credit the original reservation without sending the note again.

### Decision-point inventory

- The senders distinguish a saved notice from a confirmed message and keep the existing limits on repeats.
- A recorded note still uses its reminder allowance. A later confirmation can credit the original reservation without sending the note again.

### 1. Over-block

A recorded note still uses its reminder allowance. A later confirmation can credit the original reservation without sending the note again.

### 2. Under-block

The tests exercise all eight senders, a positive message number, a recorded response, a failure and an ambiguous reply. They follow an unanswered question across three days and a measuring line across two days.

### 3. Level-of-abstraction fit

Simplest sound route: The senders distinguish a saved notice from a confirmed message and keep the existing limits on repeats.

### Framework generality

The service reads the delivery result at the Telegram boundary. Other transports keep their own delivery rules. This does not depend on a particular model, account or machine.

### 4. Signal and authority

The existing sender checks and notification choices remain in force. Nothing grants permission to send, change a preference or contact an additional recipient. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing service supplies a structured receipt. Reading its message number and quiet reason needs no model judgment.

### 5. Interactions

A quiet update can stay in the dashboard without adding a message to your chat or triggering a louder alert.

### 6. External surfaces

A quiet update can stay in the dashboard without adding a message to your chat or triggering a louder alert.

### 7. Multi-machine posture

A machine that reads a recorded note honours the reminder limit. A machine running the older code cannot distinguish the new limit marker until it updates.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Quiet notices keep their place without counting as delivered. The tests exercise all eight senders, a positive message number, a recorded response, a failure and an ambiguous reply. They follow an unanswered question across three days and a measuring line across two days.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing sender checks and notification choices remain in force. Nothing grants permission to send, change a preference or contact an additional recipient.

### Evidence pointers

tests/e2e/telegram-origin-production-boot.test.ts, tests/integration/automation-receipt.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/automation-receipt.test.ts, tests/unit/cos-measured-loop.test.ts, tests/unit/monitoring/sentinelWiring.test.ts, tests/unit/presence-proxy-ack-and-baseline.test.ts, tests/unit/promise-beacon-conversation-delivery.test.ts, tests/unit/rate-limit-recovery-reachability.test.ts, tests/unit/usage-wall-rescue.test.ts. The tests exercise all eight senders, a positive message number, a recorded response, a failure and an ambiguous reply. They follow an unanswered question across three days and a measuring line across two days.

### Seen before

The earlier callers in src/commands/server.ts accepted a successful request as confirmation. The delivery service can instead return a recorded result without a message number.

### Constitution check

The review checked 113 standards and raised two questions.

- The two reminders are an existing limit in ChiefOfStaffLoop.ts (ASK_REPORTS_MAX). Previously the senders counted both saved notices as deliveries. Removing them from the limit would repeat an unanswered question indefinitely. The change preserves the limit while keeping the question on the project page. Changing when a question retires is a separate decision.
- During a rolling update, an older machine taking over the note can miss the new recorded marker and repeat a line. Keep the note on an updated machine during the rollout and update the other machines before a planned handover. The reservation keeps its identity and time. The new reader counts earlier delivered records too. A later confirmation can still update that reservation. The mismatch ends when all readers are updated.

### Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code

Codex Builder One wrote the repair. The independent review checked all eight senders, including the distinction between a recorded first line and a failed send. The reviewer identified two repeat limits on the daily note. The revised tests follow those limits across days. The review on the final base confirmed that stall records stay separate and the two heads have the same tests.

Tier 1. Runtime file: src/commands/server.ts, src/core/ChiefOfStaffLoop.ts, src/core/UsageWallRescue.ts, src/core/deliverToConversation.ts, src/messaging/telegram-origin/OriginAutomationReply.ts, src/monitoring/PresenceProxy.ts, src/monitoring/PromiseBeacon.ts, src/monitoring/sentinelWiring.ts. Test file: tests/e2e/telegram-origin-production-boot.test.ts, tests/integration/automation-receipt.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/automation-receipt.test.ts, tests/unit/cos-measured-loop.test.ts, tests/unit/monitoring/sentinelWiring.test.ts, tests/unit/presence-proxy-ack-and-baseline.test.ts, tests/unit/promise-beacon-conversation-delivery.test.ts, tests/unit/rate-limit-recovery-reachability.test.ts, tests/unit/usage-wall-rescue.test.ts.

- **Harm removed.** Eight automated senders could count a saved Telegram notice as delivered even when no message reached the chat.
- **Smallest change.** The senders distinguish a saved notice from a confirmed message and keep the existing limits on repeats.
- **Left out on purpose.** No setting, recipient, category, storage format or delivery schedule changes. A notice saved twice can still leave the daily note while its question remains on the project page.
- **Over-block and under-block.** A recorded note still uses its reminder allowance. A later confirmation can credit the original reservation without sending the note again.
- **Failure.** A failed send still follows its existing recovery rules. An ambiguous response is not evidence of delivery.
- **Does the server wait?** The receipt is read from the existing response. No additional request or waiting period is introduced.
- **Layer and authority.** The existing sender checks and notification choices remain in force. Nothing grants permission to send, change a preference or contact an additional recipient. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A machine that reads a recorded note honours the reminder limit. A machine running the older code cannot distinguish the new limit marker until it updates.
- **External surfaces.** A quiet update can stay in the dashboard without adding a message to your chat or triggering a louder alert.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier callers in src/commands/server.ts accepted a successful request as confirmation. The delivery service can instead return a recorded result without a message number.

### Constitution check

The review checked 113 standards and raised two questions.

- The two reminders are an existing limit in ChiefOfStaffLoop.ts (ASK_REPORTS_MAX). Previously the senders counted both saved notices as deliveries. Removing them from the limit would repeat an unanswered question indefinitely. The change preserves the limit while keeping the question on the project page. Changing when a question retires is a separate decision.
- During a rolling update, an older machine taking over the note can miss the new recorded marker and repeat a line. Keep the note on an updated machine during the rollout and update the other machines before a planned handover. The reservation keeps its identity and time. The new reader counts earlier delivered records too. A later confirmation can still update that reservation. The mismatch ends when all readers are updated.

### Framework generality

The service reads the delivery result at the Telegram boundary. Other transports keep their own delivery rules. This does not depend on a particular model, account or machine.

## Member: The invite-only choice says that only the owner adds people and no longer promises a code

- **Harm:** the setup offers a choice for several people: anyone with an invite code. The agent’s own text says the same. But nothing makes such a code and nothing checks one. An owner who chooses it gets no code to give away, nobody can join by themselves, and the owner is not told that somebody asked. Seen in the code on 26 December 2026.
- **Smallest change:** both sentences now say what the choice does: only people the owner adds; whoever asks is told so, and the owner is not notified. The manual test guide describes the same. Existing agents get the true line with the next update.
- **Left out on purpose:** who gets in, all settings, the answer to somebody who asks, and the choice itself. Invite codes stay possible as a later feature. An old plan that describes codes as an aim is not touched.

### Summary of the change

ContextHierarchy.ts and the setup skill have the true sentence. PostUpdateMigrator.ts replaces the untouched old line in .instar/context/architecture.md when it stands there exactly once.

### Decision-point inventory

One: is this the old line, untouched and only once? Compared byte for byte.

### 1. Over-block

An edited line keeps the wrong promise in that one agent, because an owner’s own words are not written over.

### 2. Under-block

An older agent with a changed line is not corrected and not listed.

### 3. Level-of-abstraction fit

Simplest sound route: the texts themselves, and the updater that already carries such corrections to existing agents.

### Framework generality

It is about two sentences that offered an invite code which nobody makes or checks.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The step runs beside the other step for the context folder and touches only its own line. The setup skill is read from the installed package, so it needs no step.

### 6. External surfaces

One choice in the setup and one line that the agent reads. No page, button or message is added.

### 7. Multi-machine posture

Each machine of an agent has its own copy of the text and corrects it with its own update. The order does not matter.

### 8. Rollback cost

Reverting the commit brings the old sentences back for new agents. A corrected line in an existing agent stays, and it is true either way.

### Conclusion

The texts say what the choice does. Nothing about access changes. To be looked at after the installation: the one line is read once in the context folder of an agent that had the old one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The step finds nothing after its first run.

### Evidence pointers

tests/unit/invite-only-promises-no-code.test.ts. To be looked at after the installation: the one line is read once in the context folder of an agent that had the old one.

### Seen before

- **Searched:** every place in the source, the skills and the documents that speaks of an invite code or of invite-only.
- **Limit:** an owner who chose invite-only earlier is not told by this change. The agent only reads the true line from now on.
- **Limit:** a line that somebody edited, quoted or doubled in an existing agent stays as it is.
- **Limit:** the codes that join a machine or another agent are a different thing and stay.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 2 points; both are answered here.

- **Migration Parity:** the program writes this line once, so a file with two of them was changed by somebody. Which of the two is the owner’s own cannot be told from the text, and an owner’s text is not written over. The record names this limit.
- **Live-User-Channel Proof Before Done:** the setup is a skill that the installed package brings, and its text is what the person is asked. The test reads exactly that file and the file a new agent gets. To be looked at after the installation: the corrected line in an existing agent.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 28 December 2026, read on 8c0c57d044cb297edca02a1b697a81f640022fe0

- The whole difference and the test were read on 26 December 2026 on the first head. No finding. On 28 December 2026 the reviewer compared both heads on the new base letter by letter: the same own lines, and the text on the new base still says what this change describes.
- Nothing in the source sets a check for codes, so the new words are true. The answer to the person who asks and the missing notice to the owner stand in the adapter as the guide now says.
- The update step finds the real old line, changes it once, and a second run changes nothing.
- The wording is by echo-one-decision-card.

Tier 1. Runtime file: .claude/skills/setup-wizard/SKILL.md, src/core/ContextHierarchy.ts, src/core/PostUpdateMigrator.ts, docs/MANUAL-TESTING-GUIDE.md. Test file: tests/unit/invite-only-promises-no-code.test.ts.

- **Harm removed.** The setup offers a choice for several people: anyone with an invite code. The agent’s own text says the same. But nothing makes such a code and nothing checks one. An owner who chooses it gets no code to give away, nobody can join by themselves, and the owner is not told that somebody asked. Seen in the code on 26 December 2026.
- **Smallest change.** Both sentences now say what the choice does: only people the owner adds; whoever asks is told so, and the owner is not notified. The manual test guide describes the same. Existing agents get the true line with the next update.
- **Left out on purpose.** Who gets in, all settings, the answer to somebody who asks, and the choice itself. Invite codes stay possible as a later feature. An old plan that describes codes as an aim is not touched.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let in differently.
- **Failure.** If the file cannot be read or written, the update names it among its errors and goes on; the old line stays and the next update tries again.
- **Does the server wait?** No wait is added for anybody.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine of an agent has its own copy of the text and corrects it with its own update. The order does not matter.
- **External surfaces.** One choice in the setup and one line that the agent reads. No page, button or message is added.
- **Rollback.** Reverting the commit brings the old sentences back for new agents. A corrected line in an existing agent stays, and it is true either way.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in the source, the skills and the documents that speaks of an invite code or of invite-only.
- **Limit:** an owner who chose invite-only earlier is not told by this change. The agent only reads the true line from now on.
- **Limit:** a line that somebody edited, quoted or doubled in an existing agent stays as it is.
- **Limit:** the codes that join a machine or another agent are a different thing and stay.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 2 points; both are answered here.

- **Migration Parity:** the program writes this line once, so a file with two of them was changed by somebody. Which of the two is the owner’s own cannot be told from the text, and an owner’s text is not written over. The record names this limit.
- **Live-User-Channel Proof Before Done:** the setup is a skill that the installed package brings, and its text is what the person is asked. The test reads exactly that file and the file a new agent gets. To be looked at after the installation: the corrected line in an existing agent.

### Framework generality

It is about two sentences that offered an invite code which nobody makes or checks.

## Member: A private form stays open one hour, and the session hears when it ran out

- **Harm:** an agent that needs a password or a key sends a private form with a link. The form was open for only fifteen minutes, so a person who read the message later found a dead link. The unused form was deleted without a word, and the session that had asked went on waiting. Two such cases were seen in November 2026.
- **Smallest change:** two small parts that stand on each other. One: a single function removes a form that ran out and reports it, one line into the live session that asked. Two: when the agent itself asks in a conversation and names no time, the form stays open one hour, and the answer gives the stored time.
- **Left out on purpose:** used and cancelled forms leave by their own ways and are not reported. Their single use and the storing of received values are not touched. Nothing is sent to the person, and no session is started. The older line about a value that nobody fetches keeps its words and its conditions; only its delivery now stands in a small shared function. A given time always wins, and fifteen minutes stay for every other form. How long a received value is kept is not touched.

### Summary of the change

dropIfExpired in SecretDrop.ts is the one way out for a form that ran out. The handler in routes.ts asks about a stop and hands the line to the live session. create in SecretDrop.ts chooses the time and returns it. Both request routes answer with it. The reference text, the two lines the update writes and the description of the tool say the same.

### Decision-point inventory

Two. May this session be told? Only when it asked with the agent key, not from a browser page, in a conversation, is alive, and the person has not stopped it since. And which time counts when none is given? One hour only for a request with the agent key and a conversation that was kept, without a pinned sender; fifteen minutes otherwise.

### 1. Over-block

None. If twenty unused forms are open at once, a further one is refused, as before; with the longer time that can happen sooner. Some sessions that wait are not told: in app and Slack conversations, and after a restart.

### 2. Under-block

An unused form stays open longer, one hour instead of fifteen minutes. It is still reached only with its link and used only once. A line can go only to the live session of the conversation the form was made for.

### 3. Level-of-abstraction fit

Simplest sound route: the store that makes and removes the form, so every route and the page read the same.

### Framework generality

The same for every engine: the server that makes the form sets its time, and the line is put into the live session the way other internal lines are.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The title is shown inside the frame for text from others, as in the older line, but without the token. A title that holds a link is replaced by the time the form was made. The line now comes after the hour. Both parts were tested alone and together.

### 6. External surfaces

The person sees one hour on the form instead of fifteen minutes. The session gets one internal line.

### 7. Multi-machine posture

The machine that made the form keeps it, sets its time and gives the line to a live session on the same machine.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A person has an hour to open a form asked for in a conversation. Where the conditions above hold, the session that asked hears that an unused form is gone. To be looked at after the installation: the next form an agent asks for in a conversation is looked at once: its answer says one hour. The first form that really runs out unused is looked at once: one line in the session that asked. No form is made for either.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added. One line for one form.

### Evidence pointers

tests/unit/secret-drop-ran-out-unused.test.ts, tests/unit/secret-drop-open-time.test.ts, tests/unit/PostUpdateMigrator-secretDropHardenedRetrieve.test.ts, tests/integration/secret-drop-self-mint-hardening.test.ts, tests/e2e/secret-drop-self-mint-hardening-alive.test.ts. To be looked at after the installation: the next form an agent asks for in a conversation is looked at once: its answer says one hour. The first form that really runs out unused is looked at once: one line in the session that asked. No form is made for either.

### Seen before

**Part one, told when it ran out.** 
- **Searched:** every way a form leaves the store, every place that makes one, the existing line about a value nobody fetches, how a stop of the person is remembered, open pull requests and waiting changes.
- **Found:** two ways out deleted an unused form in silence. Forms the server makes by itself, forms made without the agent key and forms from the phone or the console have no session that waits. They give no line.
- **Found:** a line into a conversation the person has stopped would wake it. The check for that exists and is asked with the time the form was made.
- **Found:** the page of the owner may hold the same key as the agent. A request that carries the signs of a browser page is therefore the owner's, not a session's, and gives no line. The route without a key already asked for the same signs; both now use one function.
- **Limit:** in an app or Slack conversation that check cannot be asked here. Nothing is said there, as before.
- **Limit:** a form lost at a restart is not reported. Forms are kept in memory only, so afterwards nothing is known about them.
- **Differs:** the older line about a value nobody fetches does not ask about a stop. That is unchanged here.

**Part two, one hour.** 
- **Searched:** every place that makes a form or names its time, the page and the form itself, the tool for agents, the tests, open pull requests and waiting changes.
- **Found:** both request routes answered with a time they worked out themselves. They now give the stored one.
- **Limit:** at most twenty forms wait at the same time. An unused one now keeps its place four times as long.
- **Found:** the update also wrote the sentence about fifteen minutes into older instructions, at two places. Both now carry the new sentence.
- **Limit:** an agent whose instructions are not yet split into reference files, and that already has the line with fifteen minutes, keeps it, because the update looks only for a still older line. The time in the answer is right there too.
- **Limit:** a restart still discards forms that are open, because they are kept in memory only.
- **Differs:** whether a person really receives the link is not known when the form is made. The rule looks only at who asked and whether a conversation was named.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Live-User-Channel Proof Before Done.** Right about the conclusion: it promised that no session waits any more. It now names the conditions. The real store and the real routes were used with invented forms; the first real form is looked at after the installation, as the record says. No form is made for it.
- **Judgment Within Floors, twenty open forms.** The limit is older and not changed here. The record says that the longer time can reach it sooner.
- **Judgment Within Floors, one minute.** The shortest time is older and not changed here. A given time still wins.
- **Channel Parity.** Right as a limit, and named. In app and Slack conversations a stop of the person cannot be asked at this place. A line there could wake a conversation the person has stopped, so nothing is said, as before.
- **Nothing that mattered is silently lost.** Right as a limit, and named. Open forms are kept in memory only, so after a restart nothing is known about them. Writing them to the disk would store a link that opens a place for passwords; that is a decision of its own and not part of this change.
- **Migration Parity.** Right as a limit, and named. Some older instructions keep the line with fifteen minutes. The answer to the request gives the real time there too, so no agent works with a wrong one.
- **Always a Multi-Machine Entity.** The form belongs to the machine that made it, because only that one holds it in memory. The session that asked is on the same machine. This is unchanged.
- **Verify the State, Not Its Symbol.** The signs of a browser page are used only to say less. A request that carries them gives no line and keeps fifteen minutes. They never give a right, and a wrong sign costs one missing line.

### Second-pass review

**Reviewer:** echo-ladder-operations and echo-no-security-stalls for the code, echo-identity-and-security-levels for the rule, echo-one-decision-card for the words; none of them the author
**Verdict:** PASS on the code, on the rule and on the words, each part by itself

**Part one, told when it ran out**

- Both read head 99902528 on 26 December 2026, and on the same day the small differences to fe628ed6 and, for the rule and with a further reader for the code, to a005ce79 (a form the owner makes on the page is not a session's).
- Code: one way out for a form that ran out, and only the call that really removes it reports. Used and cancelled forms leave by another way. The moved delivery of the older line is the same text and condition as before.
- Rule: the route itself decides who asked. The title is framed as text from others, without token, link or field name. Leaving out app and Slack conversations is right as long as a stop cannot be asked there; that limit is named in this record.

**Part two, one hour**

- All read head 93021c67 on 26 December 2026, the two corrected sentences in head 840625f4, and the small difference to 92c3876d on the same day.
- Code: one rule, on the conversation that was kept and not on the one that was asked for. The answer, the list, the form and the tool all read the stored time. A given time wins, and zero cannot reach the rule, because the check asks for at least one minute.
- Rule: the longer time needs the agent key and a conversation, and never applies to a sealed handoff. The first wording promised too much in two places; both sentences were corrected.
- Limits named by the reader: the twenty places for open forms, and the line with fifteen minutes that some older instructions keep.
- On 28 December 2026 both parts were laid on a newer base, head 31f96a621680bfbe44515959823dc774ef6d8c41. A reader, echo-no-security-stalls, compared the own lines letter by letter, the same, and looked for new callers and new texts on that base: none.
- On the same day the other code reader, echo-ladder-operations, compared the own lines and the paths of the new pair with the two old changes taken together: equal.

Tier 1. Runtime file: src/server/SecretDrop.ts, src/server/routes.ts, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts, src/threadline/ThreadlineMCPServer.ts, src/server/secretDropMintPolicy.ts. Test file: tests/unit/secret-drop-ran-out-unused.test.ts, tests/unit/secret-drop-open-time.test.ts, tests/unit/PostUpdateMigrator-secretDropHardenedRetrieve.test.ts, tests/integration/secret-drop-self-mint-hardening.test.ts, tests/e2e/secret-drop-self-mint-hardening-alive.test.ts.

- **Harm removed.** An agent that needs a password or a key sends a private form with a link. The form was open for only fifteen minutes, so a person who read the message later found a dead link. The unused form was deleted without a word, and the session that had asked went on waiting. Two such cases were seen in November 2026.
- **Smallest change.** Two small parts that stand on each other. One: a single function removes a form that ran out and reports it, one line into the live session that asked. Two: when the agent itself asks in a conversation and names no time, the form stays open one hour, and the answer gives the stored time.
- **Left out on purpose.** Used and cancelled forms leave by their own ways and are not reported. Their single use and the storing of received values are not touched. Nothing is sent to the person, and no session is started. The older line about a value that nobody fetches keeps its words and its conditions; only its delivery now stands in a small shared function. A given time always wins, and fifteen minutes stay for every other form. How long a received value is kept is not touched.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked.
- **Failure.** If the line cannot be delivered, that is written to the log and the form is removed all the same. A form without a named conversation gets fifteen minutes.
- **Does the server wait?** No wait is added. An unused form is removed after one hour instead of fifteen minutes when an agent asked for it in a conversation; the line comes when somebody opens it too late, otherwise with the regular cleanup within about a minute.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that made the form keeps it, sets its time and gives the line to a live session on the same machine.
- **External surfaces.** The person sees one hour on the form instead of fifteen minutes. The session gets one internal line.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

**Part one, told when it ran out.** 
- **Searched:** every way a form leaves the store, every place that makes one, the existing line about a value nobody fetches, how a stop of the person is remembered, open pull requests and waiting changes.
- **Found:** two ways out deleted an unused form in silence. Forms the server makes by itself, forms made without the agent key and forms from the phone or the console have no session that waits. They give no line.
- **Found:** a line into a conversation the person has stopped would wake it. The check for that exists and is asked with the time the form was made.
- **Found:** the page of the owner may hold the same key as the agent. A request that carries the signs of a browser page is therefore the owner's, not a session's, and gives no line. The route without a key already asked for the same signs; both now use one function.
- **Limit:** in an app or Slack conversation that check cannot be asked here. Nothing is said there, as before.
- **Limit:** a form lost at a restart is not reported. Forms are kept in memory only, so afterwards nothing is known about them.
- **Differs:** the older line about a value nobody fetches does not ask about a stop. That is unchanged here.

**Part two, one hour.** 
- **Searched:** every place that makes a form or names its time, the page and the form itself, the tool for agents, the tests, open pull requests and waiting changes.
- **Found:** both request routes answered with a time they worked out themselves. They now give the stored one.
- **Limit:** at most twenty forms wait at the same time. An unused one now keeps its place four times as long.
- **Found:** the update also wrote the sentence about fifteen minutes into older instructions, at two places. Both now carry the new sentence.
- **Limit:** an agent whose instructions are not yet split into reference files, and that already has the line with fifteen minutes, keeps it, because the update looks only for a still older line. The time in the answer is right there too.
- **Limit:** a restart still discards forms that are open, because they are kept in memory only.
- **Differs:** whether a person really receives the link is not known when the form is made. The rule looks only at who asked and whether a conversation was named.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Live-User-Channel Proof Before Done.** Right about the conclusion: it promised that no session waits any more. It now names the conditions. The real store and the real routes were used with invented forms; the first real form is looked at after the installation, as the record says. No form is made for it.
- **Judgment Within Floors, twenty open forms.** The limit is older and not changed here. The record says that the longer time can reach it sooner.
- **Judgment Within Floors, one minute.** The shortest time is older and not changed here. A given time still wins.
- **Channel Parity.** Right as a limit, and named. In app and Slack conversations a stop of the person cannot be asked at this place. A line there could wake a conversation the person has stopped, so nothing is said, as before.
- **Nothing that mattered is silently lost.** Right as a limit, and named. Open forms are kept in memory only, so after a restart nothing is known about them. Writing them to the disk would store a link that opens a place for passwords; that is a decision of its own and not part of this change.
- **Migration Parity.** Right as a limit, and named. Some older instructions keep the line with fifteen minutes. The answer to the request gives the real time there too, so no agent works with a wrong one.
- **Always a Multi-Machine Entity.** The form belongs to the machine that made it, because only that one holds it in memory. The session that asked is on the same machine. This is unchanged.
- **Verify the State, Not Its Symbol.** The signs of a browser page are used only to say less. A request that carries them gives no line and keeps fifteen minutes. They never give a right, and a wrong sign costs one missing line.

### Framework generality

The same for every engine: the server that makes the form sets its time, and the line is put into the live session the way other internal lines are.
