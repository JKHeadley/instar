# Side-Effects Review — Group: a yes during a restart counts, and the Telegram reader takes up an update itself

**Version / slug:** `group-telegram-reader-restarts`

**Change class:** correction — corrects: observed: on 28 December 2026, on a test agent, a yes given while the server started anew changed nothing and got no answer, and a topic made in that time started without the saved model; and on 28 December 2026 the Telegram reader on three of four machines still ran the version from hours before, with an installation in between, so repairs of the reader did nothing — surface: the part that reads the Telegram messages, while the server is away, and the part that reads the Telegram messages, after an update

1. **Harm, one per member:** (1) The file of waiting messages did not hold which question a message answers. Handed over later, a yes was an ordinary message. The notice that somebody made a topic was thrown away while the server was not there. (2) An update replaced the server, but on most machines not the reader. It ran on with the old code until somebody started it by hand or it was twenty versions behind.
2. **Smallest change:** (1) Two fields in the file of waiting messages, and one short step before a message is handed over. No new file, setting, program or timer. LIVE: on with the installation, as soon as the reader has started with the new code. (2) One comparison in a look that exists, and the restart that exists for a reader that lags behind. No new program, file, setting or timer. LIVE: on with the installation; a reader that runs today is started once by those who install.
3. **Left out:** (1) A tap on a button is not kept: the person hears at once that the server is starting anew, and the button stays. A pin and a new name for a topic made in that time are not kept either; the next message brings the name. (2) The older rule with its twenty versions stays for a reader whose installed files are not newer. Where the installation starts the reader itself, nothing is to be done.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A yes and a new topic given during a restart are not lost | group-telegram-reader-restarts.md | upgrades/side-effects/telegram-reader-restarts.eli16.md |
| The Telegram reader takes up an update by itself | group-telegram-reader-restarts.md | upgrades/side-effects/telegram-reader-restarts.eli16.md |

In `src/lifeline/TelegramLifeline.ts` the first keeps the question and the notice of a new topic with a waiting message, and the second starts the reader anew after an update. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both concern the reader of the Telegram messages around a restart, and the second makes repairs like the first take effect on every machine, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The reader does not start anew while a message waits, so a waiting yes is handed over first.
- **Which setting removes it?** For the answer during a restart a revert does. The switch lifeline.driftPromoter.enabled turns both ways off.

## Side-effects questions

1. **Over-block:** The server still checks who wrote, which question is meant and whether it is still open; the same yes a second time changes nothing. The reader starts anew only when the server has been undisturbed for five minutes, no message waits and none was handed on in the last ninety seconds.
2. **Under-block:** A notice of a new topic that the server never takes is dropped after a day; the message itself is kept. An installation that goes on for more than five minutes after its version file is in place is not recognised. Windows and a real login item were not tried.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** It gives no new authority. The server still checks who wrote, which question is meant and whether it is still open. The reader could already end itself for the same purpose. See docs/signal-vs-authority.md.
5. **Interactions:** The reader does not start anew while a message waits, so a waiting yes is handed over first. If the notice of a new topic cannot be handed over, the message goes on without it, and the reader tries the notice again by its own timer. If the installed version cannot be read, or nothing would start the reader again, it stays. A message that comes in after the decision stays at Telegram and is taken once by the next reader.
6. **External surfaces:** The hand-over from the Telegram reader to the own server, and the file in which messages wait; The Telegram reader of the own machine, and one sentence in the guide of the agent.
7. **Multi-machine posture:** The reader and its file belong to one machine. A server that does not know the two fields leaves them out, and an older file without them is read as before. Each machine compares its own reader with its own installed files; it does not matter which machine leads.
8. **Rollback cost:** revert the commit, or one member's files. An older reader that finds a waiting notice in the file hands it over as an empty message, which the server refuses; at worst the person is told once that a message was lost. Nothing is stored, so nothing is left over.

## Framework generality

The reader is the same for every engine. The reader is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The answer during a restart, joined with main, on 28 December 2026: without the repair but with the new tests exactly the four planned cases of 19 fail. With it all 19977 cases of the 192 named files pass; three more are switched off in main itself.
- The start of the reader, joined with main, on 28 December 2026: without the repair but with the new tests exactly the six planned cases of 23 fail. With it all 21500 cases of the 433 named files pass; three more are switched off in main itself.

## 6b. Operator-surface quality

No page and no button changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new loop, timer or retry; the reader goes through its queue by the timer it has. No new loop: the look that the reader makes every thirty seconds anyway compares two versions. After the new start both are equal, so nothing follows.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The question was known when the message arrived, but the file of waiting messages did not hold it. An installation replaced the files of the reader, but most machines did not start it anew.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the answer during a restart; one run for the start of the reader), every run completed; every point is answered in the member's record: One completed run for the answer during a restart on 28 December 2026 with six points; all are answered in its record, One completed run for the start of the reader on 28 December 2026 with seven points; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A yes and a new topic given during a restart are not lost

- **Harm:** the file of waiting messages did not hold which question a message answers. Handed over later, a yes was an ordinary message. And the notice that somebody made a topic was thrown away while the server was not there. Both seen on 28 December 2026 on a test agent.
- **Smallest change:** two fields in the file of waiting messages, one of them written at the four places where a message goes into it, and one short step before a message is handed over. No new file, setting, program or timer.
- **Left out on purpose:** a tap on a button is not kept: the person hears at once that the server is starting anew, and the button stays. A pin and a new name for a topic made in that time are not kept either; the next message brings the name.

### Summary of the change

QueuedMessage gets replyTo (message number, and the start of the text when it was a message of the agent) and topicCreated (name). TelegramLifeline writes replyTo at all four places that queue a message and rebuilds the reply when it hands the message over. forwardTopicName queues the notice of a new topic when the server does not take it. handOverTopicNotice runs before every message of that topic.

### Decision-point inventory

Which question a yes belongs to: decided by the server as before, from the number of the message. Which settings a new topic gets: decided by the server, which checks the maker as before.

### 1. Over-block

A yes without a reply to the question counts for nothing, as before.

### 2. Under-block

A yes counts only for the exact message it replied to. If that question was answered or ended in the meantime, the server says so and changes nothing.

### 3. Level-of-abstraction fit

Simplest sound route: the loss happens where a message is written into the waiting file, so it is repaired there. The server needs no change.

### Framework generality

On many agents a small program of its own, the Telegram reader, takes in what a person writes and hands it to the server. While the server starts anew, the reader keeps the messages in a file.

### 4. Signal and authority

It gives no new authority. The server still checks who wrote, which question is meant and whether it is still open. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A key in a kept text is masked by the same step that masks the message itself. The notice is not counted among the waiting messages a person is told about. Pairing invites and one-time codes are still never written into the file, also not as part of a quoted message. A waiting notice never counts as a stuck message, so it cannot make the reader restart itself.

### 6. External surfaces

The hand-over from the Telegram reader to the own server, and the file in which messages wait.

### 7. Multi-machine posture

The reader and its file belong to one machine. A server that does not know the two fields leaves them out, and an older file without them is read as before, so the order of the updates does not matter. The reader loads the new code at its next start. Where an installation starts the login item of the agent, the reader is included. Where the update starts only the server, whoever installs starts the reader once; otherwise the reader does it by itself when it is 20 versions behind.

### 8. Rollback cost

Reverting the commit brings back the old behaviour. An older reader that finds a waiting notice in the file hands it over as an empty message, which the server refuses; at worst the person is told once that a message was lost.

### Conclusion

What a person says while the server starts anew now arrives with everything it needs. To be looked at after the installation: Machine Stewardship starts the reader anew where the update does not; then on a test agent a yes and a new topic during one restart of the server.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The two fields live in the existing file and go with their entry. A notice stays for one day at most.

### Evidence pointers

tests/unit/topic-names-through-lifeline.test.ts. To be looked at after the installation: Machine Stewardship starts the reader anew where the update does not; then on a test agent a yes and a new topic during one restart of the server.

### Seen before

- **A yes counts** for the question it answers, also when it was given while the server started anew. The answer comes when the server is back.
- **Once only.** The same yes a second time changes nothing and says that the question was already answered.
- **A new topic** made in that time starts with the model saved for new topics.
- **Taps stay as they are:** the person is asked to try again in a moment.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named six points; all are answered here.

- **The reader loads a new version only when it is 20 versions behind.** That number was there before and is not touched. It concerns how every change of the reader arrives, not this one. Here nobody relies on it: the reader is started anew at the installation, with a name and a recorded time.
- **A notice is dropped after a day.** The limit is there so that a server that never takes the notice is not asked for ever. After a day the topic has long been in use, and a start setting that arrives then would only surprise. The message itself is kept and handed over as before.
- **Does a notice leave the queue without a later message?** Yes. The text of the record did not say so and does now: the reader goes through its queue by its own timer, and the notice is handed over there too. It is left out of the check for stuck messages because that check restarts the reader, and a restart does not help a notice.
- **A start of the reader by hand.** True where an update starts only the server. It is one start, made by the operator of the installation and not by the owner. That an update should always include the reader is a wish of its own and has been handed on.
- **Proof on the real way.** The trial used the real reader and the real server, both ended in the middle, with a yes and a new topic. Only Telegram itself was invented, so that nothing was sent to a person.
- **The look after the installation.** It stands with its builder's name on the list of looks, three days after the reader was started anew: a yes and a new topic from a restart, and whether a notice waited longer than a few minutes.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 28 December 2026, read on 9a9cfbab8bc830270762463a5b1f77601c12f15b

- Read the whole difference and the way on the server; no test was run by the reader.
- Looked for a way in which a late notice overwrites a setting and found none: the server never changes an existing record, and the name from a creation never replaces a known name.
- Asked for three changes, and all three are in, each with its case: a waiting notice must not make the reader restart itself; a plain message in a topic is no answer to the creation of the topic; and an invite in a quoted message stays off the disk.
- Laid on a newer release as d2761b3401d23ccfd09751e2e84f63745d5fc312: its 192 added and removed lines equal those that were read, compared by program.

Laid on a newer release as 80d2677d92287ce444774e140de1976db3ed65c0: its 191 added and removed lines equal those that were read, compared by program.

Tier 1. Runtime file: src/lifeline/TelegramLifeline.ts, src/lifeline/MessageQueue.ts. Test file: tests/unit/topic-names-through-lifeline.test.ts.

- **Harm removed.** The file of waiting messages did not hold which question a message answers. Handed over later, a yes was an ordinary message. And the notice that somebody made a topic was thrown away while the server was not there. Both seen on 28 December 2026 on a test agent.
- **Smallest change.** Two fields in the file of waiting messages, one of them written at the four places where a message goes into it, and one short step before a message is handed over. No new file, setting, program or timer.
- **Left out on purpose.** A tap on a button is not kept: the person hears at once that the server is starting anew, and the button stays. A pin and a new name for a topic made in that time are not kept either; the next message brings the name.
- **Over-block and under-block.** Over-block and under-block: which answer counts for which question.
- **Failure.** If the notice of a new topic cannot be handed over, the message goes on without it. The reader tries it again by its own timer, without waiting for another message. A server that refuses it is not asked again, and after a day it is dropped.
- **Does the server wait?** A message waits no longer than before. Only when the notice of a new topic is still waiting, it is handed over first, with one call to the own server that ends after 5 seconds at the latest. No model is asked.
- **Layer and authority.** It gives no new authority. The server still checks who wrote, which question is meant and whether it is still open. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The reader and its file belong to one machine. A server that does not know the two fields leaves them out, and an older file without them is read as before, so the order of the updates does not matter. The reader loads the new code at its next start. Where an installation starts the login item of the agent, the reader is included. Where the update starts only the server, whoever installs starts the reader once; otherwise the reader does it by itself when it is 20 versions behind.
- **External surfaces.** The hand-over from the Telegram reader to the own server, and the file in which messages wait.
- **Rollback.** Reverting the commit brings back the old behaviour. An older reader that finds a waiting notice in the file hands it over as an empty message, which the server refuses; at worst the person is told once that a message was lost.
- LIVE: on with the installation

### Seen before

- **A yes counts** for the question it answers, also when it was given while the server started anew. The answer comes when the server is back.
- **Once only.** The same yes a second time changes nothing and says that the question was already answered.
- **A new topic** made in that time starts with the model saved for new topics.
- **Taps stay as they are:** the person is asked to try again in a moment.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named six points; all are answered here.

- **The reader loads a new version only when it is 20 versions behind.** That number was there before and is not touched. It concerns how every change of the reader arrives, not this one. Here nobody relies on it: the reader is started anew at the installation, with a name and a recorded time.
- **A notice is dropped after a day.** The limit is there so that a server that never takes the notice is not asked for ever. After a day the topic has long been in use, and a start setting that arrives then would only surprise. The message itself is kept and handed over as before.
- **Does a notice leave the queue without a later message?** Yes. The text of the record did not say so and does now: the reader goes through its queue by its own timer, and the notice is handed over there too. It is left out of the check for stuck messages because that check restarts the reader, and a restart does not help a notice.
- **A start of the reader by hand.** True where an update starts only the server. It is one start, made by the operator of the installation and not by the owner. That an update should always include the reader is a wish of its own and has been handed on.
- **Proof on the real way.** The trial used the real reader and the real server, both ended in the middle, with a yes and a new topic. Only Telegram itself was invented, so that nothing was sent to a person.
- **The look after the installation.** It stands with its builder's name on the list of looks, three days after the reader was started anew: a yes and a new topic from a restart, and whether a notice waited longer than a few minutes.

### Framework generality

On many agents a small program of its own, the Telegram reader, takes in what a person writes and hands it to the server. While the server starts anew, the reader keeps the messages in a file.

## Member: The Telegram reader takes up an update by itself

- **Harm:** an update of Instar replaced the server but on three of four machines not the Telegram reader. It ran on with the old code until somebody started it by hand or it was twenty versions behind. Measured on 28 December 2026: the readers were between about three and five and a half hours old, with an installation in between.
- **Smallest change:** one comparison in a look that exists, and the restart that exists for a reader that lags behind. No new program, file, setting or timer.
- **Left out on purpose:** the older rule with its twenty versions stays for a reader whose installed files are not newer. Where the installation starts the reader itself, this change sees that nothing is to be done.

### Summary of the change

renewAfterUpdate in TelegramLifeline.ts runs with the look at the state of the server and asks for the planned restart that leaves the server running. poll takes no further message once the restart is decided. RestartOrchestrator files no fault report for this move. The note about a catch-up is a line in the log.

### Decision-point inventory

Whether the reader starts anew: its version differs from the installed one, five undisturbed minutes, no message in hand, something that would start it again.

### 1. Over-block

On an agent with messages coming in all the time, without a pause of 90 seconds, the reader waits longer. The older rule, with its own end after an hour, still works once it is twenty versions behind.

### 2. Under-block

An installation that is still copying files after five quiet minutes is not recognised. If the reader then cannot start, what guards it tries again.

### 3. Level-of-abstraction fit

Simplest sound route: the reader itself is the only part that knows whether it holds a message, so the decision lies there.

### Framework generality

On many agents a small program of its own, the Telegram reader, takes in what a person writes and hands it to the server. An update starts the server anew, but on most machines not the reader.

### 4. Signal and authority

It gives no new authority. The reader could already end itself for the same purpose; the switch lifeline.driftPromoter.enabled turns both ways off. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Where an installation starts the reader itself, the versions are equal and nothing follows. The older rule no longer acts on a reader that already runs the installed version, which else could have started it again and again.

### 6. External surfaces

The Telegram reader of the own machine, and one sentence in the guide of the agent.

### 7. Multi-machine posture

Each machine compares its own reader with its own installed files. It does not matter which machine leads, and nothing is asked of another one.

### 8. Rollback cost

Reverting the commit brings back the readers that stay old. Nothing is stored, so nothing is left over.

### Conclusion

An update now reaches both parts of the agent. To be looked at after the installation: for one day, on two machines, one new reader for each installation, no message taken twice, and the server process the same before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The comparison ends with the new start. The time of the last disturbance is kept in memory only.

### Evidence pointers

tests/unit/lifeline/drift-restart-keeps-server.test.ts. To be looked at after the installation: for one day, on two machines, one new reader for each installation, no message taken twice, and the server process the same before and after.

### Seen before

- **When:** after an update the reader waits until the server has been up and undisturbed for five minutes, no message waits and none was handed on in the last 90 seconds. Then it ends, and what guards it today starts it again with the new code.
- **Once per version.** Afterwards it runs the installed version, so there is nothing to compare any more.
- **The server keeps running.** Work that is going on in a session is not touched.
- **No message is lost or taken twice.** Once the restart is decided, the reader takes nothing more; a message that comes in then stays at Telegram and is taken by the next reader. This gap existed at the older restarts too and is closed for all of them.
- **Quiet:** one line in the log, no message to a person and no fault report. The older note about a catch-up is now a line in the log as well.
- **A side fault is repaired:** the end of the reader could mark an earlier attempt that never took place, and so use up one of the few restarts a day that are kept for real failures.
- **The first time needs a hand:** a reader that runs today does not know this rule. It must be started once after the installation that brings it.
- **Limit:** an installation that goes on for more than five minutes after its version file is in place is not recognised. The five minutes begin anew when the version changes again, or when the server restarts or is asked to.
- **Limit:** this kind of restart goes past the daily limit of the guard, on purpose; it can happen only once for each installed version.
- **Not tried:** Windows, and a real login item. In the trial a small stand-in started the reader again.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Five minutes instead of asking whether the installation is finished.** There is no mark today that says so. The time begins anew when the version changes again or the server restarts, and the restart of the server is what ends an installation. The limit is named above.
- **Ninety seconds without a message.** This number is the one the reader already uses for the older restart, and it stays. On an agent that never has such a pause the reader stays old for longer, as it did before; the older rule with its own end still works.
- **Twenty versions and one hour.** Both belong to the older rule and are not changed here. A reader nineteen versions behind with an important repair is exactly the case this change helps.
- **Can it restart again and again?** The reader compares the version it was started with against the one in the installed files. After the new start both are read from the same files, so they are equal and nothing follows. If the files change again, five undisturbed minutes begin anew, so even versions that alternate give at most one restart in more than five minutes, and none while messages come in. If a new start does not succeed, the reader is not running and so cannot restart itself; then its guard decides, as today.
- **The first time needs a hand.** A program that is running cannot learn a rule it does not contain. The start is done by those who install, once per machine, and it is entered as part of that installation.
- **Evidence.** The harm was measured on the running installations. The new behaviour was tried with the real reader and the real server on a throwaway agent, with a stand-in only for the login item. What was not tried is said above.
- **The look on two machines.** It has an owner and stands in the list of looks that is worked through after an installation.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on edaa01f95eee53ffea2efb782b25d6eefda648ae

- The first reading asked for three things: a message that comes in between the decision and the end must be taken exactly once, a planned restart must file no fault report, and it must not use up a brake that a real failure needs. All three are solved.
- The mark on an attempt that never took place was a real fault and is repaired here.
- The limit of the five minutes is right as the record names it.

Laid on the sealed head of the change it stands on as 7c632b3911094b4144c0c2f35c1ab674159fc68a: its 227 added and removed lines equal those that were read, compared by program.

Tier 1. Runtime file: src/lifeline/TelegramLifeline.ts, src/lifeline/RestartOrchestrator.ts, src/lifeline/LifelineDriftPromoter.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts. Test file: tests/unit/lifeline/drift-restart-keeps-server.test.ts.

- **Harm removed.** An update of Instar replaced the server but on three of four machines not the Telegram reader. It ran on with the old code until somebody started it by hand or it was twenty versions behind. Measured on 28 December 2026: the readers were between about three and five and a half hours old, with an installation in between.
- **Smallest change.** One comparison in a look that exists, and the restart that exists for a reader that lags behind. No new program, file, setting or timer.
- **Left out on purpose.** The older rule with its twenty versions stays for a reader whose installed files are not newer. Where the installation starts the reader itself, this change sees that nothing is to be done.
- **Over-block and under-block.** Over-block and under-block: when the reader may start anew.
- **Failure.** If the installed version cannot be read, nothing happens. If nothing would start the reader again, it stays. A reader that does not come back is started by what guards it today.
- **Does the server wait?** Nobody waits longer. The check runs with the look the reader makes every 30 seconds anyway and reads one small file. While the reader starts anew, for a few seconds, a new message lies at Telegram and is taken in afterwards. No model is asked.
- **Layer and authority.** It gives no new authority. The reader could already end itself for the same purpose; the switch lifeline.driftPromoter.enabled turns both ways off. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine compares its own reader with its own installed files. It does not matter which machine leads, and nothing is asked of another one.
- **External surfaces.** The Telegram reader of the own machine, and one sentence in the guide of the agent.
- **Rollback.** Reverting the commit brings back the readers that stay old. Nothing is stored, so nothing is left over.
- LIVE: on with the installation

### Seen before

- **When:** after an update the reader waits until the server has been up and undisturbed for five minutes, no message waits and none was handed on in the last 90 seconds. Then it ends, and what guards it today starts it again with the new code.
- **Once per version.** Afterwards it runs the installed version, so there is nothing to compare any more.
- **The server keeps running.** Work that is going on in a session is not touched.
- **No message is lost or taken twice.** Once the restart is decided, the reader takes nothing more; a message that comes in then stays at Telegram and is taken by the next reader. This gap existed at the older restarts too and is closed for all of them.
- **Quiet:** one line in the log, no message to a person and no fault report. The older note about a catch-up is now a line in the log as well.
- **A side fault is repaired:** the end of the reader could mark an earlier attempt that never took place, and so use up one of the few restarts a day that are kept for real failures.
- **The first time needs a hand:** a reader that runs today does not know this rule. It must be started once after the installation that brings it.
- **Limit:** an installation that goes on for more than five minutes after its version file is in place is not recognised. The five minutes begin anew when the version changes again, or when the server restarts or is asked to.
- **Limit:** this kind of restart goes past the daily limit of the guard, on purpose; it can happen only once for each installed version.
- **Not tried:** Windows, and a real login item. In the trial a small stand-in started the reader again.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Five minutes instead of asking whether the installation is finished.** There is no mark today that says so. The time begins anew when the version changes again or the server restarts, and the restart of the server is what ends an installation. The limit is named above.
- **Ninety seconds without a message.** This number is the one the reader already uses for the older restart, and it stays. On an agent that never has such a pause the reader stays old for longer, as it did before; the older rule with its own end still works.
- **Twenty versions and one hour.** Both belong to the older rule and are not changed here. A reader nineteen versions behind with an important repair is exactly the case this change helps.
- **Can it restart again and again?** The reader compares the version it was started with against the one in the installed files. After the new start both are read from the same files, so they are equal and nothing follows. If the files change again, five undisturbed minutes begin anew, so even versions that alternate give at most one restart in more than five minutes, and none while messages come in. If a new start does not succeed, the reader is not running and so cannot restart itself; then its guard decides, as today.
- **The first time needs a hand.** A program that is running cannot learn a rule it does not contain. The start is done by those who install, once per machine, and it is entered as part of that installation.
- **Evidence.** The harm was measured on the running installations. The new behaviour was tried with the real reader and the real server on a throwaway agent, with a stand-in only for the login item. What was not tried is said above.
- **The look on two machines.** It has an owner and stands in the list of looks that is worked through after an installation.

### Framework generality

On many agents a small program of its own, the Telegram reader, takes in what a person writes and hands it to the server. An update starts the server anew, but on most machines not the reader.
