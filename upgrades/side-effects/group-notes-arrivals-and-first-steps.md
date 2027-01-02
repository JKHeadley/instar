# Side-Effects Review — Group: Notes stay in sight, messages report their arrival and guides name what you need

**Version / slug:** `group-notes-arrivals-and-first-steps`

**Change class:** correction — corrects: observed: Claude Code loads only the first part of its auto-memory index into a session. Rules at the end of a long index stopped reaching new sessions, and nothing said so.; The receiving computer found an internal message in the destination conversation, while the record of the sending computer still said only that the other computer had received it.; On a fresh Ubuntu computer the first command failed before setup could ask a question because npx was missing. — surface: the regular memory clean-up and two built-in jobs and internal message records on paired computers that run the same agent and public installation guides and homepage

1. **Harm, one per member:** (1) The memory clean-up measured another file, so a rule that stood behind the limit of the index was missing in every new session. Two jobs also told agents to add notes to MEMORY.md without naming a place, and the next export replaces everything above its last footer. (2) A computer could keep showing that its partner had received a message even after the partner found it in the destination conversation. A local message could also expire before its first check. (3) The old guide left the reader to work out what the short error of the first command meant.
2. **Smallest change:** (1) The clean-up gets one step that measures the index and makes room shortly before its end is cut off. Two built-in jobs name the part of MEMORY.md that an export keeps. (2) The existing signed delivery notice also reports a transcript match to the sending computer. A delivered message is checked once more at expiry before it is archived. (3) The guides and the homepage name Node.js with npm and npx before the command, link to the official download, and tell a fresh installation from setup with an existing AI tool.
3. **Left out:** (1) No program cuts a file, and no job, setting or route is added. The agent does the clean-up by following the text. It was tried on ten invented indexes, not yet on the notes of a real installation. (2) An older computer can leave the sender at received. The same can happen if the receiver stops before it saves a notice, or if neither attempt reaches the sender. (3) The website still requires a separate Node.js installation. No automatic launcher is added, and the installer itself does not change.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The memory clean-up also looks after the index that Claude Code loads at the start | group-notes-arrivals-and-first-steps.md | upgrades/side-effects/notes-arrivals-and-first-steps.eli16.md |
| Record when an internal message reaches a conversation | group-notes-arrivals-and-first-steps.md | upgrades/side-effects/notes-arrivals-and-first-steps.eli16.md |
| Show what to install before starting Instar from a terminal | group-notes-arrivals-and-first-steps.md | upgrades/side-effects/notes-arrivals-and-first-steps.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each of them closes a silent gap: a rule behind the end of an index, a message whose arrival was never reported back, and a first command that failed without a hint, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the memory index no setting is added. For the returned arrival no setting is added. For the guides no setting is added.

## Side-effects questions

1. **Over-block:** An agent whose index is nearly full spends a few more steps on its clean-up. Nothing is blocked. A report for another destination or an unknown message cannot update the record. Nothing is blocked. No account is needed to read the guide.
2. **Under-block:** The text guides a model and does not force it. An index can still grow beyond the limit between two clean-ups. A match shows that the message stands in the conversation history. It says nothing about whether anyone read it or acted on it. Someone who copies a command without reading the note may still lack Node.js.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No gate and no permission changes. The agent shortens only its own notes, within the rules of the text. No new right. The notice is signed as before, and its signer must be the destination of the message. No right changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The updater inserts the step only where the shipped words stand around the place. A skill changed there is left alone and reported as skipped. A changed prompt in jobs.json and an own copy in jobs/user stay. The built-in files in jobs/instar are replaced, as on every update. A last check that finds nothing leaves the expiry in charge. It releases no held text and asks for no second delivery. An older version ignores the returned arrival, because it names no failure. Sign-in, approvals and the installer stay as they are. The Mac app keeps its own setup.
6. **External surfaces:** The memory-hygiene skill and the prompts of insight-harvest and reflection-trigger; The signed notice between paired computers of the same agent, and their internal message records; The public homepage and two getting-started guides.
7. **Multi-machine posture:** Each computer measures its own copy of the index during its own clean-up. Only the destination computer can confirm a message, and only for the same agent. The sender leaves a failure as it is and never puts an archived record back into the inbox. The public website serves the guides. Reading them changes no computer.
8. **Rollback cost:** revert the commit, or one member's files. For the memory index: revert. Texts that were already installed keep the new words until an update replaces them. No migration or state repair. For the returned arrival: revert on both computers. Existing records keep their state. For the guides: revert. No migration or state repair.

## Framework generality

The index belongs to Claude Code. An agent without it gets the answer "no index" and goes on. The check uses the conversation history that is available to the agent. No particular model is required. The website names the same smallest Node.js version for Claude Code and for Codex.

## Self-action

unbounded-self-action: one single second attempt is added.

## Tests

- Without the repair exactly three of the 41 cases in its two test files fail. With it all 62173 cases of the 2454 named files pass.
- Without the repair exactly ten of the 88 cases in its four test files fail. With it all 68728 cases of the 3532 named files pass.
- With the change all 165 cases of its 9 named files pass, none skipped. Only website text and links changed, so no test failed before it.

## 6b. Operator-surface quality

No screen changes. No screen changes. Two guides and two places of the homepage name what has to be installed first.

## 6c. Delight the user

You set up your agent on a new computer, and the guide says first what you need.

The pictures come from a real browser with invented content.

The changed parts of the homepage and of both guides, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/node-first/top-390-before.png
- After: upgrades/side-effects/shots/node-first/top-390-after.png

- Before: upgrades/side-effects/shots/node-first/top-1280-before.png
- After: upgrades/side-effects/shots/node-first/top-1280-after.png

- Before: upgrades/side-effects/shots/node-first/bottom-390-before.png
- After: upgrades/side-effects/shots/node-first/bottom-390-after.png

- Before: upgrades/side-effects/shots/node-first/bottom-1280-before.png
- After: upgrades/side-effects/shots/node-first/bottom-1280-after.png

- Before: upgrades/side-effects/shots/node-first/install-390-before.png
- After: upgrades/side-effects/shots/node-first/install-390-after.png

- Before: upgrades/side-effects/shots/node-first/install-1280-before.png
- After: upgrades/side-effects/shots/node-first/install-1280-after.png

- Before: upgrades/side-effects/shots/node-first/quick-390-before.png
- After: upgrades/side-effects/shots/node-first/quick-390-after.png

- Before: upgrades/side-effects/shots/node-first/quick-1280-before.png
- After: upgrades/side-effects/shots/node-first/quick-1280-after.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One single second attempt is added. The step runs once in each clean-up that already exists. No loop, timer or retry is new. Each positive match can produce one notice, and a notice cannot produce another. An unreachable sender gets one more attempt after five minutes. A completed second failure ends it. No job or timer is added. Reading a guide starts nothing.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The memory clean-up also looks after the index that Claude Code loads at the start: 2026-12-24 #5095 "Notes added to the memory file survive the next export".
  - Record when an internal message reaches a conversation: Earlier landed changes: none near. Words searched: partner, destination, saving, putting, happen, received, receiver, sender.
  - Show what to install before starting Instar from a terminal: Earlier landed changes: none near. Words searched: download, website, npx, distinguish, official, ubuntu, starting, guides.
- **Differs:** The clean-up already measured MEMORY.md. The index that a session loads was not measured. The signed notice already carried failures back. A match in the conversation history was not returned. The homepage and the quick start already named the Node.js version. npm, npx and the download link were missing.

## Constitution check

Checked for each change by 1 January 2027 (one check for the memory index; one check for the returned arrival; one check for the guides), every run completed; every point is answered in the member's record: One completed check for the memory index against 113 standards with three possible points, all answered in the record, One completed check for the returned arrival against 113 standards with four questions, all answered in the record, One completed check for the guides against 113 standards with one remaining point about manual installation, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/node-first/top-390-before.png, upgrades/side-effects/shots/node-first/top-390-after.png, upgrades/side-effects/shots/node-first/top-1280-before.png, upgrades/side-effects/shots/node-first/top-1280-after.png, upgrades/side-effects/shots/node-first/bottom-390-before.png, upgrades/side-effects/shots/node-first/bottom-390-after.png, upgrades/side-effects/shots/node-first/bottom-1280-before.png, upgrades/side-effects/shots/node-first/bottom-1280-after.png, upgrades/side-effects/shots/node-first/install-390-before.png, upgrades/side-effects/shots/node-first/install-390-after.png, upgrades/side-effects/shots/node-first/install-1280-before.png, upgrades/side-effects/shots/node-first/install-1280-after.png, upgrades/side-effects/shots/node-first/quick-390-before.png, upgrades/side-effects/shots/node-first/quick-390-after.png, upgrades/side-effects/shots/node-first/quick-1280-before.png, upgrades/side-effects/shots/node-first/quick-1280-after.png. Before, the command stands without a word about what has to be installed first, or names the version only. After, Node.js with npm and npx stands beside the command with a link to its download. All changed parts fit at both widths.

## Member: The memory clean-up also looks after the index that Claude Code loads at the start

- **Harm:** Claude Code loads only the first part of its auto-memory index into a session. The memory clean-up measured another file, so rules at the end of a long index stopped reaching new sessions. Two jobs also told agents to add notes to MEMORY.md without saying where, and the next export replaces everything above its last footer.
- **Smallest change:** Add one step to the memory clean-up: measure the second index and make room before its end is cut off. In two built-in jobs, name the part of MEMORY.md that an export keeps.
- **Left out on purpose:** No file is cut by a program and no new job, setting or route is added. The agent does the clean-up by following the text. It was tried on ten invented indexes, not yet on the notes of a real installation. Rules already out of sight come back only when the agent makes room. The built-in files in jobs/instar are replaced on every update, also after a direct edit, as before.

### Summary of the change

One shared text holds the new step. New installations get it with the memory-hygiene skill, and the updater inserts it once into an installed copy whose text around that place is the shipped one.

### Decision-point inventory

The step begins at 190 lines or 24,000 bytes, a little before the limit of 200 lines or 25,000 bytes. The size counts bytes, not letters.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

The text guides a model and does not force it. An index can still grow beyond the limit between two clean-ups.

### 3. Level-of-abstraction fit

Simplest sound route: The check belongs into the clean-up that already judges which notes are worth keeping. A program that cuts by length could drop a rule.

### Framework generality

The index is a part of Claude Code. An agent without it gets the answer "no index" and goes on.

### 4. Signal and authority

The agent decides what to shorten, in its own notes, within the rules of the text. No gate and no permission changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The agent judges which line is finished. The text forbids it to hide a rule that forbids something.

### 5. Interactions

The updater looks for the shipped words around the place. A skill changed there is left alone and reported as skipped. For the two jobs, a changed prompt in jobs.json and an own copy in jobs/user stay. The built-in files in jobs/instar are replaced, as on every update.

### 6. External surfaces

The memory-hygiene skill and the prompts of insight-harvest and reflection-trigger.

### 7. Multi-machine posture

Each computer measures its own copy of the index during its own clean-up.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The clean-up now looks at the part of the index an agent really reads, and two jobs name a place for new notes that an export keeps. Without the change, three planned comparisons fail: the clean-up text holds no measurement of the index, and neither of the two jobs names the part of MEMORY.md that an export keeps.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is new. The step runs once in each clean-up.

### Evidence pointers

tests/unit/approval-where-required-skill-text.test.ts, tests/unit/reflection-trigger-activity-digest.test.ts. Without the change, three planned comparisons fail: the clean-up text holds no measurement of the index, and neither of the two jobs names the part of MEMORY.md that an export keeps.

### Seen before

- **Searched:** The memory clean-up, its updater, the export of MEMORY.md and every shipped text that names one of the two files.
- **Found:** The clean-up measured only MEMORY.md. The export keeps what stands below its last footer.
- **Difference:** The second index gets its own measurement, and the two jobs name the safe place.

### Constitution check

One completed run, 113 standards, three possible points, answered here.

- **A rule can still fall out of sight between two clean-ups.** True, and written down above. Before this change it stayed out of sight for good. Now the clean-up begins a little before the limit and runs twice a day by default. A program that cuts the index at each write could drop a rule by itself, which is the harm this change is about.
- **The comparisons show texts, not that rules reach a new session.** True for the test cases. After this run the conclusion was made smaller, and the clean-up was tried ten times by a model on invented indexes beyond the limit. In six of them some rules stood behind the limit before; afterwards every rule stood in the part a session loads, and no line was lost. What Claude Code loads was not measured here; the limits are the ones it documents.
- **The repair is called effective without trying a full index.** Answered by the same ten trials, done after this run and before the seal. The notes of a real installation follow at the first clean-up after the installation. That reading has an owner and stands in the work record of this change.

### Second-pass review

**Reviewer:** Simplify, another session than the builder, in three rounds.

**Verdict:** PASS on the code, on 1 January 2027, subject to the planned tests. The reviewer read the source and ran no tests.

1. First round, three findings, all repaired. The order of moving a line was unclear, so a copy could have been lost; now the copy is appended and looked at before the line goes. A rule could have stayed in the index and still stood behind the limit; now it must stay inside both limits with its scope and exceptions. Silence of the command could have meant "no index" or "failed"; now the command says "no index".
2. Second round: PASS on the revised text. A clean-up of a full index was untried at that time; the builder tried it later on ten invented indexes, see the evidence.
3. Third round, only the two job texts: PASS. Both now say to add notes at the end. The export keeps ordinary notes below its last footer, and all ordinary notes if there is none.
4. What is protected on an update? A changed prompt in jobs.json, by comparing it with the shipped text, and an own copy in jobs/user. Not protected, as before: a direct edit of the built-in files in jobs/instar, which every update replaces. The test covers a changed prompt in jobs.json only.
5. Does a second update insert the step again? No, a case updates twice.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, src/scaffold/templates/jobs/instar/insight-harvest.md, src/scaffold/templates/jobs/instar/reflection-trigger.md. Test file: tests/unit/approval-where-required-skill-text.test.ts, tests/unit/reflection-trigger-activity-digest.test.ts.

- **Harm removed.** Claude Code loads only the first part of its auto-memory index into a session. The memory clean-up measured another file, so rules at the end of a long index stopped reaching new sessions. Two jobs also told agents to add notes to MEMORY.md without saying where, and the next export replaces everything above its last footer.
- **Smallest change.** Add one step to the memory clean-up: measure the second index and make room before its end is cut off. In two built-in jobs, name the part of MEMORY.md that an export keeps.
- **Left out on purpose.** No file is cut by a program and no new job, setting or route is added. The agent does the clean-up by following the text. It was tried on ten invented indexes, not yet on the notes of a real installation. Rules already out of sight come back only when the agent makes room. The built-in files in jobs/instar are replaced on every update, also after a direct edit, as before.
- **Over-block and under-block.** An agent whose index is nearly full spends a few more steps on its clean-up.
- **Failure.** If the measuring command fails, neither numbers nor "no index" appear, and the text asks the agent to say so. If writing a copy or the look at it fails, the line stays where it was.
- **Does the server wait?** Nothing waits. The step is part of the clean-up that already runs.
- **Layer and authority.** The agent decides what to shorten, in its own notes, within the rules of the text. No gate and no permission changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer measures its own copy of the index during its own clean-up.
- **External surfaces.** The memory-hygiene skill and the prompts of insight-harvest and reflection-trigger.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after the installation: the new step stands in the installed skill, and the next clean-up names the size of the index

### Seen before

- **Searched:** The memory clean-up, its updater, the export of MEMORY.md and every shipped text that names one of the two files.
- **Found:** The clean-up measured only MEMORY.md. The export keeps what stands below its last footer.
- **Difference:** The second index gets its own measurement, and the two jobs name the safe place.

### Constitution check

One completed run, 113 standards, three possible points, answered here.

- **A rule can still fall out of sight between two clean-ups.** True, and written down above. Before this change it stayed out of sight for good. Now the clean-up begins a little before the limit and runs twice a day by default. A program that cuts the index at each write could drop a rule by itself, which is the harm this change is about.
- **The comparisons show texts, not that rules reach a new session.** True for the test cases. After this run the conclusion was made smaller, and the clean-up was tried ten times by a model on invented indexes beyond the limit. In six of them some rules stood behind the limit before; afterwards every rule stood in the part a session loads, and no line was lost. What Claude Code loads was not measured here; the limits are the ones it documents.
- **The repair is called effective without trying a full index.** Answered by the same ten trials, done after this run and before the seal. The notes of a real installation follow at the first clean-up after the installation. That reading has an owner and stands in the work record of this change.

### Framework generality

The index is a part of Claude Code. An agent without it gets the answer "no index" and goes on.

## Member: Record when an internal message reaches a conversation

- **Harm:** A computer could keep showing that its partner had received a message even after the partner found it in the destination conversation. A local message could also expire before its first check.
- **Smallest change:** Use the existing signed delivery notice to report a transcript match to the sending computer. Check a delivered message once more at expiry before archiving it.
- **Left out on purpose:** An older computer can leave the sender at received. The same can happen if the receiver stops before saving a notice or if neither attempt reaches the sender.

### Summary of the change

The sending computer can now record that an internal message reached its destination conversation. You do not need to change any settings.

### Decision-point inventory

- Only the destination computer can confirm the original message for the same agent. The sender leaves a failure intact and can update an archived record without putting it back in the inbox.
- When the first return attempt cannot reach the sender, the running receiver schedules one more attempt after five minutes. Startup can recover a saved pending attempt. The original message does not wait for a reply.
- An older computer can leave the sender at received. The same can happen if the receiver stops before saving a notice or if neither attempt reaches the sender.

### 1. Over-block

A report for a different destination or an unknown message cannot update the record.

### 2. Under-block

An older computer can leave the sender at received. The same can happen if the receiver stops before saving a notice or if neither attempt reaches the sender.

### 3. Level-of-abstraction fit

Simplest sound route: The existing transcript check already identifies an arrival. The receiving computer can share that result without guessing what the recipient understood.

### Framework generality

The check uses the conversation history available to the agent. No particular model or model response is required.

### 4. Signal and authority

Only the destination computer can confirm the original message for the same agent. The sender leaves a failure intact and can update an archived record without putting it back in the inbox. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Only a positive transcript match counts. A missing result gives no basis for inferring arrival.

### 5. Interactions

A negative or unavailable final check leaves expiry in charge. It does not release held text or request another delivery.

### 6. External surfaces

Internal message records on paired computers that run the same agent.

### 7. Multi-machine posture

Only the destination computer can confirm the original message for the same agent. The sender leaves a failure intact and can update an archived record without putting it back in the inbox.

### 8. Rollback cost

Revert the change on both computers. Existing records keep their recorded state. An older version ignores a returned arrival because it lacks the field that identifies a failure.

### Conclusion

A delivery record can confirm presence in a transcript only. Nine cases fail on their comparisons without the repair. One restart case cannot run to completion because it calls the new method reportTranscriptRead. That missing method provides no evidence of the original fault.

### Class-Closure Declaration

`unbounded-self-action`: Each positive match can produce an arrival notice. A notice cannot produce another notice. An unreachable result at attempt zero saves attempt one before scheduling the timer. Startup can take over the saved attempt without resetting the counter. A completed second failure ends the notice. A crash before a result is saved can replay unfinished work, so this is a limit on completed attempts, not a promise of exactly two network calls across crashes.

### Evidence pointers

tests/unit/delivered-means-read.test.ts, tests/unit/messages-cross-machine-relay.test.ts, tests/integration/messages-relay-machine-route.test.ts and tests/e2e/messages-reach-renamed-sessions-wiring.test.ts. Nine cases fail on their comparisons without the repair. One restart case cannot run to completion because it calls the new method reportTranscriptRead. That missing method provides no evidence of the original fault.

### Seen before

The receiving computer recorded a transcript match while the sender still showed receipt by the other computer.

### Constitution check

One run on January 1, 2027 checked 113 standards. It raised four questions.

- **Judgment Within Floors.** A restart can take nearly as long as the 30 seconds first proposed. Five minutes allows a slower restart without holding up the original message. The extra attempt addresses one interruption. A longer outage can still leave the sender without confirmation. There is no measured recovery guarantee.
- **Cross-Store Coherence Is an Invariant.** The two computers record different observations. The destination knows what it found. The sender knows only what reached it. Losing a confirmation can leave the records different indefinitely. The sender must not infer a failed delivery from that gap. This change returns the evidence when possible and adds no recurring comparison of histories.
- **Purpose Rule 2.** Stopping between recording a match and saving the notice can lose the confirmation. Startup can recover only a saved notice. The destination still has the match. There is no automatic detector for an unsaved notice. To investigate, compare the original message identifier on both computers before considering another send.
- **Capacity Safety.** The declaration now describes the retry and recovery path. Neither startup nor the timer grants another retry after the counter advances. An uninterrupted second failure ends the attempt. Repeated crashes before a result is saved can replay pending work. A duplicate confirmation cannot reopen the original message.

### Second-pass review

**Reviewer:** Echo Bugs reviewed the implementation and the restart test.

The independent code reviewer checked the return path, expiry, compatibility with older computers and the retry after a restart. The reviewer requested a five-minute delay and a restart case. Both are present. The later source changes before the carry were comments only. I compared the added and removed lines on the new base against the reviewed change. The tests are identical between the two current heads.

The final check runs before expiry can archive a delivered message. If that check cannot find the message, it returns before the ordinary queue check. It cannot cause a second delivery. The server still checks for held text in the resolved session. A local record already in the archive stays there without a new search.

An arrival names the original message separately from a failure. An older sender looking only for the failure field ignores the arrival. A duplicate match on an already confirmed record has no further effect. A late match can update the sender’s archived copy in place. A failed delivery stays failed.

Nine cases fail on their comparisons without the repair. One restart case cannot complete because it calls a method added by the repair. That case alone does not demonstrate the fault. The two compatibility checks should pass on either version.

Tier 1. Runtime file: src/commands/server.ts, src/messaging/DeliveryRetryManager.ts, src/messaging/MessageRouter.ts and src/messaging/MessageStore.ts. Test file: tests/unit/delivered-means-read.test.ts, tests/unit/messages-cross-machine-relay.test.ts, tests/integration/messages-relay-machine-route.test.ts and tests/e2e/messages-reach-renamed-sessions-wiring.test.ts.

- **Harm removed.** A computer could keep showing that its partner had received a message even after the partner found it in the destination conversation. A local message could also expire before its first check.
- **Smallest change.** Use the existing signed delivery notice to report a transcript match to the sending computer. Check a delivered message once more at expiry before archiving it.
- **Left out on purpose.** An older computer can leave the sender at received. The same can happen if the receiver stops before saving a notice or if neither attempt reaches the sender.
- **Over-block and under-block.** Only the destination computer can confirm the original message for the same agent. The sender leaves a failure intact and can update an archived record without putting it back in the inbox.
- **Failure.** An older computer can leave the sender at received. The same can happen if the receiver stops before saving a notice or if neither attempt reaches the sender.
- **Does the server wait?** When the first return attempt cannot reach the sender, the running receiver schedules one more attempt after five minutes. Startup can recover a saved pending attempt. The original message does not wait for a reply.
- **Layer and authority.** Only the destination computer can confirm the original message for the same agent. The sender leaves a failure intact and can update an archived record without putting it back in the inbox. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the destination computer can confirm the original message for the same agent. The sender leaves a failure intact and can update an archived record without putting it back in the inbox.
- **External surfaces.** Internal message records on paired computers that run the same agent.
- **Rollback.** Revert the change on both computers. Existing records keep their recorded state. An older version ignores a returned arrival because it lacks the field that identifies a failure.
- LIVE: To be looked at after the installation: use a disposable internal message between paired computers and compare both records against the destination transcript. Check that only one copy appears.

### Seen before

The receiving computer recorded a transcript match while the sender still showed receipt by the other computer.

### Constitution check

One run on January 1, 2027 checked 113 standards. It raised four questions.

- **Judgment Within Floors.** A restart can take nearly as long as the 30 seconds first proposed. Five minutes allows a slower restart without holding up the original message. The extra attempt addresses one interruption. A longer outage can still leave the sender without confirmation. There is no measured recovery guarantee.
- **Cross-Store Coherence Is an Invariant.** The two computers record different observations. The destination knows what it found. The sender knows only what reached it. Losing a confirmation can leave the records different indefinitely. The sender must not infer a failed delivery from that gap. This change returns the evidence when possible and adds no recurring comparison of histories.
- **Purpose Rule 2.** Stopping between recording a match and saving the notice can lose the confirmation. Startup can recover only a saved notice. The destination still has the match. There is no automatic detector for an unsaved notice. To investigate, compare the original message identifier on both computers before considering another send.
- **Capacity Safety.** The declaration now describes the retry and recovery path. Neither startup nor the timer grants another retry after the counter advances. An uninterrupted second failure ends the attempt. Repeated crashes before a result is saved can replay pending work. A duplicate confirmation cannot reopen the original message.

### Framework generality

The check uses the conversation history available to the agent. No particular model or model response is required.

## Member: Show what to install before starting Instar from a terminal

- **Harm:** On a fresh Ubuntu computer the first command failed before setup could ask a question because npx was missing.
- **Smallest change:** Explain the Node.js requirement before setup, link to the official download and distinguish a fresh installation from setup with an existing AI tool.
- **Left out on purpose:** The website still requires a separate Node.js installation. This change supplies no automatic launcher.

### Summary of the change

On a fresh Ubuntu computer the first command failed before setup could ask a question because npx was missing. Explain the Node.js requirement before setup, link to the official download and distinguish a fresh installation from setup with an existing AI tool.

### Decision-point inventory

The instructions cover missing npx and distinguish the two starting commands.

### 1. Over-block

No account or permission is required to read the guide.

### 2. Under-block

Someone copying a command without reading the note may still lack Node.js.

### 3. Level-of-abstraction fit

Simplest sound route: Public documentation with unchanged access rights.

### Framework generality

The website text uses the same Node minimum for both supported terminal choices.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No change to provider login, approval or installation logic.

### 6. External surfaces

Public homepage and two getting-started guides.

### 6b. Operator-surface quality

The two guides distinguish an empty computer from one with Claude Code or Codex. The final homepage note applies only to the terminal command.

### 6c. Delight the user

The Node.js download is beside the step that needs it. The Mac download button remains separate. All four changed sections fit at 390 and 1280 pixels.

Before: upgrades/side-effects/shots/node-first/top-390-before.png
After: upgrades/side-effects/shots/node-first/top-390-after.png

Before: upgrades/side-effects/shots/node-first/top-1280-before.png
After: upgrades/side-effects/shots/node-first/top-1280-after.png

Before: upgrades/side-effects/shots/node-first/bottom-390-before.png
After: upgrades/side-effects/shots/node-first/bottom-390-after.png

Before: upgrades/side-effects/shots/node-first/bottom-1280-before.png
After: upgrades/side-effects/shots/node-first/bottom-1280-after.png

Before: upgrades/side-effects/shots/node-first/install-390-before.png
After: upgrades/side-effects/shots/node-first/install-390-after.png

Before: upgrades/side-effects/shots/node-first/install-1280-before.png
After: upgrades/side-effects/shots/node-first/install-1280-after.png

Before: upgrades/side-effects/shots/node-first/quick-390-before.png
After: upgrades/side-effects/shots/node-first/quick-390-after.png

Before: upgrades/side-effects/shots/node-first/quick-1280-before.png
After: upgrades/side-effects/shots/node-first/quick-1280-after.png

### 7. Multi-machine posture

The public website serves these instructions. No local files or settings are changed by reading them.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The site explains prerequisites without changing the installer. Both website builds completed. The homepage contains two Node download links and each guide contains one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The reader chooses when to run setup. Reading the guide starts nothing.

### Evidence pointers

Astro builds before and after, rendered link and command checks, and independent browser screenshot review. No test source changed.. Both website builds completed. The homepage contains two Node download links and each guide contains one.

### Seen before

On December 31 a stock Ubuntu 24.04 host returned exit 127. After installing Node.js the installer reached sign-in. The first reply is still unverified. The bare command uses src/commands/setup.ts while the install command uses src/install/doorSteps.ts.

### Constitution check

The January 1 review checked 113 standards. It flagged the separate Node.js installation as work left to the person. On December 31 a clean Ubuntu 24.04 terminal exited with status 127 before the first setup question. The website already required npx, and the proposed bootstrap address still returned 404 on January 1. Removing the explanation would leave that concrete failure without a remedy. The correction keeps the Mac app route separate and explains the existing terminal prerequisite only to readers choosing that route. S2794 covers automatic installation separately. This website correction cannot close the clean Ubuntu first-reply request.

### Second-pass review

**Reviewer:** Dashboard Makeover checked the pages and Project Alignment reviewed the wording.

On January 1, 2027, echo-instar-dashboard-makeover reported opening all 16 views for 9144493b in a295925b. Both homepage commands and both guides fit at 390 and 1280 pixels. These are scrolled views of the changed instructions only. No approved drawing was available.
shots/node-first/bottom-1280-after.png
shots/node-first/bottom-1280-before.png
shots/node-first/bottom-390-after.png
shots/node-first/bottom-390-before.png
shots/node-first/install-1280-after.png
shots/node-first/install-1280-before.png
shots/node-first/install-390-after.png
shots/node-first/install-390-before.png
shots/node-first/quick-1280-after.png
shots/node-first/quick-1280-before.png
shots/node-first/quick-390-after.png
shots/node-first/quick-390-before.png
shots/node-first/top-1280-after.png
shots/node-first/top-1280-before.png
shots/node-first/top-390-after.png
shots/node-first/top-390-before.png
On January 1, Makeover rechecked the same 16 views and their hashes against bfdee716 in ae2f253a. Easy Setup compared all three page files to 9144493b and found identical content.

Tier 1. Runtime file: site/src/content/docs/installation.md, site/src/content/docs/quickstart.md and site/src/pages/index.astro. Test file: Astro builds before and after, rendered link and command checks, and independent browser screenshot review. No test source changed..

- **Harm removed.** On a fresh Ubuntu computer the first command failed before setup could ask a question because npx was missing.
- **Smallest change.** Explain the Node.js requirement before setup, link to the official download and distinguish a fresh installation from setup with an existing AI tool.
- **Left out on purpose.** The website still requires a separate Node.js installation. This change supplies no automatic launcher.
- **Over-block and under-block.** There is no new gate on the Mac download or terminal commands.
- **Failure.** The instructions may drift if setup changes or the official download moves.
- **Does the server wait?** The website change creates no timers or background activity.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The public website serves these instructions. No local files or settings are changed by reading them.
- **External surfaces.** Public homepage and two getting-started guides.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After publication, verify all four download links and both commands on the live pages.

### Seen before

On December 31 a stock Ubuntu 24.04 host returned exit 127. After installing Node.js the installer reached sign-in. The first reply is still unverified. The bare command uses src/commands/setup.ts while the install command uses src/install/doorSteps.ts.

### Constitution check

The January 1 review checked 113 standards. It flagged the separate Node.js installation as work left to the person. On December 31 a clean Ubuntu 24.04 terminal exited with status 127 before the first setup question. The website already required npx, and the proposed bootstrap address still returned 404 on January 1. Removing the explanation would leave that concrete failure without a remedy. The correction keeps the Mac app route separate and explains the existing terminal prerequisite only to readers choosing that route. S2794 covers automatic installation separately. This website correction cannot close the clean Ubuntu first-reply request.

### Framework generality

The website text uses the same Node minimum for both supported terminal choices.
