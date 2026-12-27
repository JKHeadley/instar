# Side-Effects Review — Group: the server takes one-touch answers, a stopped conversation keeps its link, and an honest wait passes

**Version / slug:** `group-one-touch-answers-kept-links-and-honest-waits`

**Change class:** capability — ladder: not applicable: every phone keeps Face ID until its owner confirms that phone once, so there is no rollout to widen

1. **Harm, one per member:** (1) An everyday answer in the Instar app, such as yes to an ordinary card, asks for Face ID every time, exactly like an answer about money. The approved design for the simpler way stands in docs/specs/level1-everyday-answers.md, and the server could not take such an answer yet. (2) A mechanism in practice mode proposed, when a linked session ended without being restarted at once, to delete the link between the conversation and that session. A stopped conversation is found again by exactly this link. Seen on 26 December 2026 in the record of the mechanism. So far it only proposed, and no loss is claimed. (3) The check that catches "I will do it now" followed by silence also sent back endings that were honest waits, such as "When the run ends, I will check it". Counted from 24 to 26 December 2026: 150 endings were sent back, and 122 of them named what they waited for or promised nothing for that turn. Each one cost a needless extra turn.
2. **Smallest change:** (1) When the app asks for a tap, the server says which proof this one tap needs. For an everyday answer a phone that Face ID has confirmed once may sign with the key it was paired with. The rule that says what is everyday is the one that already holds on the dashboard. LIVE: on with the installation; the app uses it with its own next version. (2) The mechanism is taken out whole. Its other half let only the machine with the lease open a session; that was right before a conversation could live on another machine, and would now refuse the machine that owns the conversation. LIVE: on with the installation. (3) The condition of this one check: the "now" must follow the promise, and an ending passes when the agent says that it is waiting or stopping, or when a condition stands in front of the promise. LIVE: on with the installation.
3. **Left out:** (1) The screens of the app, holding, withdrawing, reopening, archiving and closing a card, the choice of engine and model, answers in Telegram and the dashboard. Some further checks are kept as one later change of the design by its owner, looked at again on 10 January 2027. (2) The check by owner and its switch, saving the resume id at the end of a session, forwarding between machines, and the report that nobody is reading messages (GET /mesh-selfheal/g2). (3) The text the check sends, that it asks only once, and the other checks at the end of a turn.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The server names the proof a tap needs, and every doubt keeps Face ID | group-one-touch-answers-kept-links-and-honest-waits.md | upgrades/side-effects/one-touch-answers-kept-links-and-honest-waits.eli16.md |
| An unused mechanism that proposed to delete the link of a stopped conversation is taken out | group-one-touch-answers-kept-links-and-honest-waits.md | upgrades/side-effects/one-touch-answers-kept-links-and-honest-waits.eli16.md |
| A last message that names what the agent waits for ends the turn | group-one-touch-answers-kept-links-and-honest-waits.md | upgrades/side-effects/one-touch-answers-kept-links-and-honest-waits.eli16.md |

S1693 and S1439 both change src/commands/server.ts and src/server/routes.ts, each in functions of its own; the joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets an approved design work on the server, one takes out an unused mechanism that proposed harm, and one narrows a check that was counted as too eager, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the one-touch answer a revert does. The switch of the removed mechanism goes with it, and an old settings file that still holds it loads and starts as before. For the stop check a revert does.

## Side-effects questions

1. **Over-block:** An everyday answer asks for Face ID while a registered machine reports no version or an older one than 1.3.2216. None is added by the removal; one check that could refuse a start is gone. An honest wait that begins with "Once the tests finish" is still sent back, once, as before.
2. **Under-block:** Somebody who holds the unlocked phone of the owner can settle an everyday answer; money, credentials, trust, pairing and anything sent outside keep Face ID. An installation that had switched the old lease check on for real, while the check by owner is off or only watching, loses that restriction; it should switch on ownershipGatedSpawn. An ending that says it is waiting and also promises work for now passes; none of the 150 counted endings has this form. The same is true for a sentence whose "now" describes something else, such as "The build is green now, so I will seal it."
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The one-touch proof opens nothing that Face ID did not open before, only the listed everyday acts, and the agent holds none of its keys. The removal gives nobody a new right. The stop check holds a turn less often than before. See docs/signal-vs-authority.md.
5. **Interactions:** S1693 and S1439 both change src/commands/server.ts and src/server/routes.ts, in different functions, and neither uses what the other changes. The one-touch way uses the everyday rule of the dashboard, the one-use requests and the copied records that exist. The guide src/data/awareness/phone-work-cards.md names it. The check by owner stands behind every place that asked the old check, except the inner route for forwarded messages, where the old check only counted. The pages docs/specs/MESH-SELF-HEAL-SPEC.md and docs/specs/MESH-SELF-HEAL-SPEC.eli16.md say that the part is removed; site/src/content/docs/reference/api.md and site/src/content/docs/reference/maintenance-observability-routes.md no longer list its report; docs/standards-backreference-infrastructure-baseline.json and scripts/lint-standard-code-backreference.mjs count one file less. Removed whole: src/core/leaseGatedSpawn.ts, tests/unit/leaseGatedSpawn.test.ts and tests/integration/mesh-selfheal-g3-route.test.ts. The check lies in a file that the update writes for every agent. The design page docs/specs/stop-gate-stated-continuation.md and its overview docs/specs/stop-gate-stated-continuation.eli16.md say what passes now.
6. **External surfaces:** The two answers of the server to the app get new fields, and the record of a card says how its answer was proven; The report GET /mesh-selfheal/g3 is gone and answers 404, and no page and no script read it; An agent says less often a second time that it is waiting.
7. **Multi-machine posture:** The record that confirms a phone goes to every machine, and each one checks it itself; one touch is offered only while every other registered machine reports a version that reads it. Where the check by owner is on, the machine that owns a conversation opens its session, whether or not it holds the lease; on an ordinary agent with several machines neither check is on, before and after this change. Each machine gets the stop check with its own update.
8. **Rollback cost:** revert the commit, or one member's files. Face ID comes back for every tap; cards settled with one touch stay settled, because their proof has been readable since version 1.3.2216. The old record file stays on disk and nothing reads it. The earlier condition of the stop check comes back with the next update.

## Framework generality

The one-touch answer does not depend on the engine that runs an agent. The removal is the same for every engine: it is the server that opens and ends sessions here. The stop check runs at the end of a turn of claude-code, as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The everyday answers: without the change, with the new tests, 124 of 132 cases of the six test files pass and exactly eight fail; with it, joined with main, all 1179 cases of the 55 named files pass (866 unit, 255 integration, 58 end to end), none skipped.
- The removed mechanism: without the repair, with the new tests, 63 of 75 cases of the seven test files pass and exactly twelve fail; with it, joined with main, all 5145 cases of the 273 named files pass (4446 unit, 308 integration, 391 end to end), none skipped.
- The stop check: without the change, with the new tests, exactly six of the 37 cases of its test file fail, the six honest waits; with it, joined with main, all 774 cases of the 33 named files pass (760 unit, 14 end to end), none skipped.

## 6b. Operator-surface quality

No page changes for the one-touch answer; the server can answer "This needs Face ID. Nothing was recorded." Agent proposes, operator approves: the tap of the owner stays the only thing that approves. No page changes for the removed mechanism. No page changes for the stop check.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The question about the proof is answered from what the server already holds. One question less is asked before a session is opened. The stop check still asks once and never twice.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** One module decides which proof a tap needs. The mechanism is removed at every place that called it. The stop check tells a promise for now from a wait that names its reason.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the everyday answers; one run for the removed mechanism; two runs for the stop check, on 26 and 27 December, with the same three points; a further run read a wrong draft and does not count), every run completed; every point is answered in the member's record: five points for the everyday answers, all answered in the record, one point for the removed mechanism, answered in the record, three points for the stop check, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Everyday answers in the app can be settled with one touch

- **Harm:** An everyday answer in the Instar app, such as yes to an ordinary card, asks for Face ID every time, exactly like an answer about money. The design for the simpler way stands in docs/specs/level1-everyday-answers.md, and the server could not take such an answer yet.
- **Smallest change:** When the app asks for a tap, the server now says which proof this one tap needs. For an everyday answer the phone may sign with the key it was paired with. The rule that says what is everyday is the one that already holds on the dashboard; there is no second list.
- **Left out on purpose:** The screens of the app come with a version of the app. Holding, withdrawing, reopening, archiving and closing a card, the choice of engine and model, answers in Telegram and the dashboard stay as they are. Some further checks of the design are kept as one later change of the design by its owner, looked at again on 10 January 2027.

### Summary of the change

An everyday answer in the app needs one touch, and everything else keeps Face ID.

### Decision-point inventory

One place decides which proof a tap needs, and it is asked twice: when the tap is offered and when it is recorded. What is everyday is read from the stored card, never from the app or the agent. The tap of the owner stays the only thing that approves.

### 1. Over-block

An everyday answer asks for Face ID while a registered machine reports no version. A Face ID tap is always taken.

### 2. Under-block

Somebody who holds the unlocked phone of the owner can settle an everyday answer. The owner accepted that with the design. Money, credentials, trust, pairing and anything sent outside keep Face ID.

### 3. Level-of-abstraction fit

Simplest sound route: The decision stands in the routes of the phone, in front of the card board, where the proof is checked. The board only stores which proof it was.

### Framework generality

None of it depends on the engine that runs an agent.

### 4. Signal and authority

The new proof opens nothing that Face ID did not open before, and only the listed everyday acts. The key counts only on a phone, not on a computer or in a browser, only after Face ID confirmed it, and only while the pairing, the approver mark and the ledger entry still name the same keys. The agent holds none of these keys. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It uses the everyday rule of the dashboard, the one-use requests, the record of phone actions and the copied records that exist. There is no new setting, no new list and no timer.

### 6. External surfaces

The two answers of the server to the app get new fields. No page of the dashboard changes.

### 7. Multi-machine posture

The record that ties the pairing key to Face ID goes to every machine of the agent, and each machine checks it itself. A tap with the new proof is offered and recorded only while every other registered machine reports version 1.3.2216 or later, the first that reads such a tap. A machine that reports nothing counts as too old. A machine with that version, but without this change, reads a one-touch “Yes, close the project” and does not count it yet; after its own update the same answer counts. It is late, not lost.

### 8. Rollback cost

Reverting brings Face ID back for every tap. Cards that were settled with one touch stay settled, because their proof has been readable since version 1.3.2216.

### Conclusion

The server can take an everyday answer with one touch, and every doubt leads to Face ID. The record of a card says how its answer was proven. After the app version, one real everyday answer of the owner must stand there with the proof “device”.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The confirmation of a phone ends when its pairing, its Face ID key or its approver mark changes.

### Evidence pointers

tests/e2e/phone-work-cards-alive.test.ts, tests/integration/mobile-native-permissions.test.ts, tests/integration/cos-measured-restore.test.ts; tests/e2e/level1-reader-release-alive.test.ts names on purpose the places that may now write what only was read before. The record of a card says how its answer was proven. After the app version, one real everyday answer of the owner must stand there with the proof “device”.

### Seen before

- **Searched:** the challenge and the tap routes of the app, the rule for everyday cards on the dashboard, the record that ties a pairing key to Face ID, its reader, the card board and the record of machines.
- **Found:** the stored word for this proof, the record, its check and the words on the card were already there and read; nothing wrote them.
- **Changed:** one new module decides; the routes ask it. The record gets its one writer.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named five points; all are answered here.

- **A new capability without its ladder.** The reason given was wrong and is replaced. There is no stage to widen: every phone keeps Face ID until its owner confirms that phone once with Face ID. The app that uses the new answer also comes with its own version.
- **The version 1.3.2216 proves reading, not every use.** Right, and named in the record. All machines from that version on read the answer and check it. One use, closing a project after a Yes, counts on a machine only after its own update.
- **A project can stay open on another machine for a while.** This is the same limit. The answer itself is the same everywhere and is not lost. The later machine closes the project from the same record. No access, no money and no message outside depends on it.
- **Points left for later without a tracked place.** Right. They are now kept as one later change of the design by its owner, looked at again on 10 January 2027. This change leaves none of them worse than before.
- **A statement about the owner without its source.** The sentence is taken out. The record now points to the design document only.

### Second-pass review

**Reviewer:** Ladder Operations for the code; Identity and Security Levels for the proof and the keys. Neither wrote the code. Both read the form of the two messages before the code was written.

**Verdict:** Identity and Security Levels PASS on 27 December 2026 on head 37b068c5, by reading the whole difference and with six checks of the reader that counts a Yes. Ladder Operations read the whole difference on the same day with one finding, repaired; PASS on 27 December 2026 on head 37b068c5. Ladder Operations carried it to head 2c82bcdd the same day after comparing both heads: the source is the same line by line, one line of a test card and one expected text differ. The head sealed here, 6b4c7a00, differs from that one only in the text rule of one more test file.

1. The finding: the reader that closes a project after the owner's Yes named two proofs and not the new one. The card would have said answered and the project would have stayed open. A case now closes a project with a one-touch Yes; it is red without the repair.
2. The other two readers that ask for Face ID by name never meet the new proof: one holds cards that only the phone may decide, the other a card that goes outside.
3. The two forms of signature cannot stand in for each other, and both at once are refused before the request is used up.
4. The proof is asked again when the tap is recorded. A machine that is silent, a computer and a browser keep Face ID.
5. A bad confirmation leaves its reason in the record, and the Face ID tap it came with is done.
6. Limit: a machine that reads the proof but lacks this change counts the Yes to a project only after its own update.
7. Further checks of the same design are kept as one later change of the design by its owner, looked at again on 10 January 2027. Both readers agreed. The design stays as it is.

Tier 1. Runtime file: src/server/everydayPhoneTap.ts (new), src/server/mobilePermissionsRoutes.ts, src/server/routes.ts, src/server/level1EndorsementReader.ts, src/server/mobilePairingRoutes.ts, src/commands/server.ts, src/core/WorkCardStore.ts, src/core/WorkBoardService.ts, src/core/ChiefOfStaffWaitCards.ts (the owner’s Yes that closes a project counts with this proof too), src/core/Level1EndorsementReplicatedStore.ts (a comment), src/data/awareness/phone-work-cards.md. Test file: tests/e2e/phone-work-cards-alive.test.ts, tests/integration/mobile-native-permissions.test.ts, tests/integration/cos-measured-restore.test.ts; tests/e2e/level1-reader-release-alive.test.ts names on purpose the places that may now write what only was read before.

- **Harm removed.** An everyday answer in the Instar app, such as yes to an ordinary card, asks for Face ID every time, exactly like an answer about money. The design for the simpler way stands in docs/specs/level1-everyday-answers.md, and the server could not take such an answer yet.
- **Smallest change.** When the app asks for a tap, the server now says which proof this one tap needs. For an everyday answer the phone may sign with the key it was paired with. The rule that says what is everyday is the one that already holds on the dashboard; there is no second list.
- **Left out on purpose.** The screens of the app come with a version of the app. Holding, withdrawing, reopening, archiving and closing a card, the choice of engine and model, answers in Telegram and the dashboard stay as they are. Some further checks of the design are kept as one later change of the design by its owner, looked at again on 10 January 2027.
- **Over-block and under-block.** Everyday answers keep Face ID while one registered machine is silent. That is on purpose: an old machine could miss that a card was taken back.
- **Failure.** Whatever cannot be read, a version, the card, the record or the key, means Face ID as before. If the server changes its mind between the offer and the tap, it answers “This needs Face ID. Nothing was recorded.”
- **Does the server wait?** No. The question is answered from what the server already holds.
- **Layer and authority.** The new proof opens nothing that Face ID did not open before, and only the listed everyday acts. The key counts only on a phone, not on a computer or in a browser, only after Face ID confirmed it, and only while the pairing, the approver mark and the ledger entry still name the same keys. The agent holds none of these keys. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record that ties the pairing key to Face ID goes to every machine of the agent, and each machine checks it itself. A tap with the new proof is offered and recorded only while every other registered machine reports version 1.3.2216 or later, the first that reads such a tap. A machine that reports nothing counts as too old. A machine with that version, but without this change, reads a one-touch “Yes, close the project” and does not count it yet; after its own update the same answer counts. It is late, not lost.
- **External surfaces.** The two answers of the server to the app get new fields. No page of the dashboard changes.
- **Rollback.** Reverting brings Face ID back for every tap. Cards that were settled with one touch stay settled, because their proof has been readable since version 1.3.2216.
- LIVE: on with the installation; the app uses it with its own next version

### Seen before

- **Searched:** the challenge and the tap routes of the app, the rule for everyday cards on the dashboard, the record that ties a pairing key to Face ID, its reader, the card board and the record of machines.
- **Found:** the stored word for this proof, the record, its check and the words on the card were already there and read; nothing wrote them.
- **Changed:** one new module decides; the routes ask it. The record gets its one writer.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named five points; all are answered here.

- **A new capability without its ladder.** The reason given was wrong and is replaced. There is no stage to widen: every phone keeps Face ID until its owner confirms that phone once with Face ID. The app that uses the new answer also comes with its own version.
- **The version 1.3.2216 proves reading, not every use.** Right, and named in the record. All machines from that version on read the answer and check it. One use, closing a project after a Yes, counts on a machine only after its own update.
- **A project can stay open on another machine for a while.** This is the same limit. The answer itself is the same everywhere and is not lost. The later machine closes the project from the same record. No access, no money and no message outside depends on it.
- **Points left for later without a tracked place.** Right. They are now kept as one later change of the design by its owner, looked at again on 10 January 2027. This change leaves none of them worse than before.
- **A statement about the owner without its source.** The sentence is taken out. The record now points to the design document only.

### Framework generality

None of it depends on the engine that runs an agent.

## Member: A stopped conversation keeps its link, and the old lease check goes

- **Harm:** a mechanism in practice mode proposed, when a linked session ended without being restarted at once, to delete the link between the conversation and that session. A stopped conversation is found again by exactly this link. Seen on 26 December 2026 in the record of the mechanism. Switched on for real, a stopped conversation would not have come back by restart; this was tried on the old code with made-up names. So far it only proposed, and no loss is claimed.
- **Smallest change:** the mechanism is taken out whole. Its other half let only the machine with the lease open a session. That was right before a conversation could live on another machine. Now it would refuse the machine that owns the conversation. The question who owns it is asked by a newer check. It is on for development agents and not yet for everyone, and it stays as it is.
- **Left out on purpose:** the check by owner and its switch; saving the resume id at the end of a session; forwarding between machines; the report that nobody is reading messages (GET /mesh-selfheal/g2). Nobody has to change a setting: an old settings file that still holds the removed key loads and starts as before.

### Summary of the change

leaseGatedSpawn.ts goes with its three callers, its listener at the end of a session, its report, its switch and its place on the feature ladder.

### Decision-point inventory

One is removed: does this machine hold the lease? The remaining one is: does this machine own the conversation?

### 1. Over-block

None is added. One check that could refuse a start is removed.

### 2. Under-block

On an installation that had switched the old check on for real while the check by owner is off or only watching, a machine that does not lead can now open a session. The old check was off by default, and with it on a conversation of another machine went to the wrong place.

### 3. Level-of-abstraction fit

Simplest sound route: the whole mechanism, because both halves rest on the same old picture that all conversations live on the leading machine.

### Framework generality

The same for every engine: it is the server that opens and ends sessions here.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The saving of the resume id at the end of a session is another listener and is unchanged. The report about nobody reading messages keeps its own record.

### 6. External surfaces

The report GET /mesh-selfheal/g3 is gone and answers 404. No page and no script read it.

### 7. Multi-machine posture

Where the check by owner is on, the machine that owns a conversation opens its session, whether or not it holds the lease. A machine that does not own it, with the owner alive, does not. Both are tried in the tests with the real check. On an ordinary agent with several machines neither check is on, before and after this change.

### 8. Rollback cost

Revert the commit. The old record file stays on disk and is not read by anything.

### Conclusion

The link of a stopped conversation is no longer in danger from this mechanism, and which machine opens a session is asked in one place less. After the installation the removed report answers 404, the neighbouring one still answers, and one stopped conversation of our own test agent is brought back once with one session.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added; one listener is removed.

### Evidence pointers

tests/unit/stopped-conversation-keeps-its-link.test.ts, tests/unit/threadline/topicRespawnHook.test.ts, tests/e2e/ownership-gated-spawn-alive.test.ts. After the installation the removed report answers 404, the neighbouring one still answers, and one stopped conversation of our own test agent is brought back once with one session.

### Seen before

- **Searched:** every caller of the removed file, every place that asks before a session is opened, every reader of the setting, every page and document that names the report, open pull requests and waiting changes.
- **Found:** three places asked the old check. In two of them, the first message of a conversation and the answer of another agent to a stopped one, the check by owner stands right behind it.
- **Found:** at the third place, the inner route for forwarded messages, the check by owner is missing, and it was missing before this change. The old check could refuse nothing there: it only counted, and every one of its answers opened the session. So nothing is lost there, and nothing is gained.
- **Set aside:** taking out only the deletion. The old check would then have stayed as a switch that does harm when it is turned on.
- **Differs:** the deletion went by the end of a session; a conversation can be stopped and be wanted again.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Ownership-Gated Side Effects.** The removed check never asked who owns a conversation. It asked which machine leads, and with its switch on it would have turned away the owner whenever another machine led. Taking it out therefore removes no proof of ownership. The check that does ask for the owner is unchanged and stands at two of the three places. At the third place, the inner route for forwarded messages, it is missing today already; the old check could refuse nothing there, because each of its answers opened the session. The paper says so openly. Whether any machine reaches this place at all is being read by the owner of that check, and an owner check there would be a change of its own with its own tests.

### Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-simplify-instar and echo-machine-stewardship for the meaning; none of them the author
**Verdict:** CODE PASS on 27 December 2026, read on d32dcae8570d1d7812b410f6441f9bd863c725ad and carried to head 08ca3aff89d9870c6e726005e35bd7d639527163; the tested head b24be102841947d33c97d0bb03b943d7d4a5ec24 leaves out a two-line note in one old test plan and is otherwise the same; PASS on the meaning

- Code: read on 26 December 2026, on the first head, the whole difference and the removed file, and once more on the tested head d32dcae8, which differs by words and one comment only. PASS. No caller, setting, report, ladder entry or text of the program names the removed part any more; the resume id is still saved before a session ends. With the switch at its default the old part only recorded, so nothing changes for a machine that never set it.
- The reader's note without a condition: the new test runs every handler that the server runs before a session ends, with a fixed list of names. A later change that uses another name there turns it red; the repair is one more name in that list.
- Meaning, first reader: read on 26 December 2026, on the first head, from the source alone. PASS. The first message of a conversation and the answer to a stopped one keep their check by owner. Three wishes, all taken in: the missing check at the inner forward route stays named, the case of an installation that had switched the old check on stays visible, and the harm speaks only of sessions that were not restarted at once.
- The restart test uses the real handlers and the real lookup; only the start of the program itself is played. The owner check has its own test.
- Meaning, second reader, the owner of the check by owner: read on 26 December 2026, on the first head and again on the tested head d32dcae8. PASS. One sentence was corrected on the reader's word: the check by owner is on for development agents and not yet for everyone, and the text no longer promises more.
- On the newer base only the count and the checksum of one list in a code rule moved; the reader calculated both again from the list.

Tier 1. Runtime file: src/commands/server.ts, src/server/routes.ts, src/threadline/topicRespawnHook.ts, src/core/leaseGatedSpawn.ts (removed), a comment in src/core/SessionManager.ts, the setting in ConfigDefaults, devGatedFeatures, machineCoherenceManifest and feature-ladders.json. Test file: tests/unit/stopped-conversation-keeps-its-link.test.ts, tests/unit/threadline/topicRespawnHook.test.ts, tests/e2e/ownership-gated-spawn-alive.test.ts.

- **Harm removed.** A mechanism in practice mode proposed, when a linked session ended without being restarted at once, to delete the link between the conversation and that session. A stopped conversation is found again by exactly this link. Seen on 26 December 2026 in the record of the mechanism. Switched on for real, a stopped conversation would not have come back by restart; this was tried on the old code with made-up names. So far it only proposed, and no loss is claimed.
- **Smallest change.** The mechanism is taken out whole. Its other half let only the machine with the lease open a session. That was right before a conversation could live on another machine. Now it would refuse the machine that owns the conversation. The question who owns it is asked by a newer check. It is on for development agents and not yet for everyone, and it stays as it is.
- **Left out on purpose.** The check by owner and its switch; saving the resume id at the end of a session; forwarding between machines; the report that nobody is reading messages (GET /mesh-selfheal/g2). Nobody has to change a setting: an old settings file that still holds the removed key loads and starts as before.
- **Over-block and under-block.** Over-block: one refusal less, the old check could turn away the machine that owns a conversation. Under-block: with its switch on for real, the old check also turned away a machine that was not leading; the check by owner now answers alone, and only where its own switch is on.
- **Failure.** The check by owner keeps its own behaviour when it cannot read who owns a conversation. Nothing about it is changed here.
- **Does the server wait?** No new wait. One question less is asked before a session is opened.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Where the check by owner is on, the machine that owns a conversation opens its session, whether or not it holds the lease. A machine that does not own it, with the owner alive, does not. Both are tried in the tests with the real check. On an ordinary agent with several machines neither check is on, before and after this change.
- **External surfaces.** The report GET /mesh-selfheal/g3 is gone and answers 404. No page and no script read it.
- **Rollback.** Revert the commit. The old record file stays on disk and is not read by anything.
- LIVE: on with the installation

### Seen before

- **Searched:** every caller of the removed file, every place that asks before a session is opened, every reader of the setting, every page and document that names the report, open pull requests and waiting changes.
- **Found:** three places asked the old check. In two of them, the first message of a conversation and the answer of another agent to a stopped one, the check by owner stands right behind it.
- **Found:** at the third place, the inner route for forwarded messages, the check by owner is missing, and it was missing before this change. The old check could refuse nothing there: it only counted, and every one of its answers opened the session. So nothing is lost there, and nothing is gained.
- **Set aside:** taking out only the deletion. The old check would then have stayed as a switch that does harm when it is turned on.
- **Differs:** the deletion went by the end of a session; a conversation can be stopped and be wanted again.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Ownership-Gated Side Effects.** The removed check never asked who owns a conversation. It asked which machine leads, and with its switch on it would have turned away the owner whenever another machine led. Taking it out therefore removes no proof of ownership. The check that does ask for the owner is unchanged and stands at two of the three places. At the third place, the inner route for forwarded messages, it is missing today already; the old check could refuse nothing there, because each of its answers opened the session. The paper says so openly. Whether any machine reaches this place at all is being read by the owner of that check, and an owner check there would be a change of its own with its own tests.

### Framework generality

The same for every engine: it is the server that opens and ends sessions here.

## Member: An honest wait is not sent back at the end of a turn

### Three questions

1. **Harm removed, and how often:** the check that catches "I will do it now" followed by silence also sent back endings that were honest waits, such as "When the run ends, I'll check it". Counted in our own sessions from 24 to 26 December 2026: 150 endings were sent back, and 122 of them named what they waited for or promised nothing for that turn. Each one cost a needless extra turn.
2. **Smallest change:** the condition of this one check: the "now" must follow the promise, and an ending passes when the agent says it is waiting or stopping, or when a condition stands in front of the promise.
3. **Left out on purpose:** the text the check sends, that it asks only once, and the other checks at the end of a turn stay as they are. No setting.

### What is known and what is inferred

- Known: 28 of the 150 real endings are still sent back; most of them wait for something they do not name in the sentence with the promise. A rule on words cannot be exact, and the cost of a wrong hit is one short extra answer.
- Known: "The build is green now, so I'll seal it." passes, because the "now" describes the build. No ending of this kind was among the 150.

### What changes

- `src/core/PostUpdateMigrator.ts`: the condition of the check for a promise at the end, in the stop script that every agent gets.
- `tests/unit/stop-gate-stated-continuation.test.ts`: six endings that must pass and eleven that must still be sent back.
- `docs/specs/stop-gate-stated-continuation.md` and its plain companion: one paragraph on what counts as an honest wait.

### 1. Over-block

Less than before: of 150 real endings that were sent back, 28 still are. Of the endings tried that had passed, none is sent back now.

### 2. Under-block

A stall passes if it names a condition in front of its promise ("After that I'll fix it now"). Two readers looked for real stalls that the first version let through; every kind they found that a person would call a stall is a case now.

### 3. Level-of-abstraction fit

In the check itself. The part of the server that judges endings by meaning is a second, separate look and is not touched.

### 4. Signal vs authority compliance

The check can only ask once for a plain sentence; it can hold nothing back for good. It asks less often now, never more often.

### 4b. Judgment-point check

The check reads words, as before, and not meaning. It is a cheap first look with one harmless consequence. The words that count as a condition were cut to those that changed the result on real endings.

### 5. Interactions

The same script holds other checks for the end of a turn. They run after this one, on the same text, and are unchanged. An ending that passes here still goes through them.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Fewer messages in which the agent repeats that it is waiting.

### Self-action
none new. The check runs once when a turn ends, as before.

### Simplest robust route
simplestRobustRoute: Required outcome: an ending that names its wait passes, and a promise for this turn without work is sent back. Asking a model at every end of a turn is out: it costs time and money each time, and the server part already does it where it is switched on. Removing the check is out: it was asked for after a silent stall. Failure prevented: needless extra turns. Guard: seventeen sentences as cases, and a trial on the real endings of three days.

### 7. Multi-machine posture
machine-local BY DESIGN: The script is written into every agent on every machine by the update, and it reads only the last message of its own session. Two machines cannot disagree about anything here, because nothing is stored or exchanged.

### Team posture
Who may see: the owner and team members see only the conversation, as before. Who may act: nobody presses or decides anything here; the check speaks only to the agent itself.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the check, its tests, its design document, open and landed changes to the same script
- **Found:** the check was added after a silent stall in May 2026; a repair of 24 December 2026 (#5057) made the promise and its "now" stand in one sentence, and the needless hits counted here are from after that repair
- **Differs:** that repair looked at finished turns; this one looks at turns that wait and say so.

### Constitution check

Run on 27 December 2026 at 05:53 on this text, complete (113 standards, the whole text read), three possible violations, the same three as in the run of 26 December at 21:16. An earlier run of the same evening read a draft that still carried another change's review text by mistake; it does not count. Assessed:

- **Rule 86, a check on words holds a turn.** True of the check as it has been since May 2026; this change does not add it. It holds a turn once and for one answer, and it now does so less often: 28 instead of 150 of the counted endings.
- **Rule 57, two sentences and a short list of words are fixed limits.** Both were there before. The list was cut to the words that changed the result on real endings. An honest wait that begins with "Once the tests finish" is still sent back, once, as it was before this change. What it misses, such as "On it!", is left to the look by meaning that the server takes separately.
- **Rule 26, "I'm waiting for the review. I'll fix the parser now." passes.** True, and known to both readers. None of the 150 real endings has this form. The stricter reading was tried and would send five more honest endings back, so it stays out until one real case is seen.

### Second-pass review

**Reviewer:** Operations (26 December): CODE PASS by reading. Jev (26 December, meaning of a stop): PASS, no fault found; 34 of 34 cases right in a trial of the guard text. An earlier version was refused by an independent reader and by Jev, because an ordinary condition word in the sentence before let a real stall pass; their examples are cases now. After that one name was changed for a lint and the design document got its header line; Operations read both on 27 December: PASS. VERDICT: PASS.
