# Side-Effects Review — Group: restarts are judged wherever they are set, and design documents are up to date

**Version / slug:** `group-restart-setting-everywhere-documents-up-to-date`

**Change class:** correction — corrects: observed: on 28 December 2026 the setting for restarts by itself did nothing on a machine whose agent is not a development agent, and five design documents still described behaviour that had been repaired — surface: machine care, the restart that a machine starts by itself, and design documents

1. **Harm, one per member:** (1) The setting for restarts by itself promises that a machine practises or carries out its own restarts. The parts that read it were started only on a development agent, so a machine with an ordinary agent judged no restart and nothing said so. Seen on 28 December 2026. (2) The document still promised a list of file names and an extra notice at the end of a run. Both are gone, and whoever builds from the document would bring them back. (3) The document still said that a message which only sounds like a stop ends the session. That behaviour ended running work by mistake and is repaired; whoever builds from the document would bring it back. (4) Three design documents described older behaviour. One still said that a restart forgets a tap that was made, and whoever builds from it would build the old behaviour again.
2. **Smallest change:** (1) One more word in the condition that already decides which parts start. LIVE: on with the installation. (2) One dated section says what the person hears now, and four older sentences point to it. LIVE: documents only. (3) One dated section says what ends a session and what only interrupts it. LIVE: documents only. (4) The sentences that no longer hold are replaced, and the rules that landed are added with their date. LIVE: documents only.
3. **Left out:** (1) Whether a machine may restart: that still needs the recorded yes of the owner for that very machine. (2) What holds a run back. (3) The article of the constitution on this point. (4) No older amendment is rewritten, and no open point is decided.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Restarts by itself are judged on every machine where the owner has set it | group-restart-setting-everywhere-documents-up-to-date.md | upgrades/side-effects/restart-setting-everywhere-documents-up-to-date.eli16.md |
| The design document says what a person hears when a run ends with open work | group-restart-setting-everywhere-documents-up-to-date.md | upgrades/side-effects/restart-setting-everywhere-documents-up-to-date.eli16.md |
| The design document says that a guessed stop interrupts the work and no longer ends it | group-restart-setting-everywhere-documents-up-to-date.md | upgrades/side-effects/restart-setting-everywhere-documents-up-to-date.eli16.md |
| The design documents say what a restart keeps when two agents pair, and record two rules that landed | group-restart-setting-everywhere-documents-up-to-date.md | upgrades/side-effects/restart-setting-everywhere-documents-up-to-date.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the setting for restarts count on every machine, and three bring design documents up to what landed, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For machine care a revert does, or removing the setting on one machine. For the document design-run-end a revert does. For the document design-stop a revert does. For the document design-r8 a revert does.

## Side-effects questions

1. **Over-block:** None known. Without the setting an ordinary agent only watches, as before. None. Nothing is blocked by a document. None. Nothing is blocked by a document. None. Nothing is blocked by a document.
2. **Under-block:** The practice record of such a machine begins only with this version. The document names one open limit and does not repair it: the goal loop of the coding tool says nothing about open work. If the conversation runs on another machine, the running step is not broken off; the document names this gap. Two sentences rest on the code and its tests and were not seen in a real run.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The change lets a part look and write down; the yes of the owner decides about a restart as before. A document gets no power. A document gets no power. A document gets no power. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A restart is still asked of the other machines first, so that never two go at once. The older rounds of the document stay readable and point to the new section. The older rounds of the document stay readable and point to the new section. The older rounds of the document stay readable and point to the new section.
6. **External surfaces:** The status of machine care on a machine with the setting; no address is added; None, documents only; None, documents only; None, documents only.
7. **Multi-machine posture:** Each machine reads its own setting when its server starts. No machine is affected by a document. No machine is affected by a document. No machine is affected by a document.
8. **Rollback cost:** revert the commit, or one member's files. These parts stop on ordinary agents with the next start. The old text of the document design-run-end comes back. The old text of the document design-stop comes back. The old text of the document design-r8 comes back.

## Framework generality

Machine care does not depend on which program runs a session. The document design-run-end concerns no engine. The document design-stop concerns no engine. The document design-r8 concerns no engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The judging of restarts, on 28 December 2026: exactly the three planned cases fail without the change, and all pass with it.
- No test, since only documents change; every sentence that can be checked was compared with main on 28 December 2026.
- No test, since only documents change; every sentence that can be checked was compared with main on 28 December 2026.
- No test, since only documents change; every sentence that can be checked was compared with main on 28 December 2026.

## 6b. Operator-surface quality

No page changes. No page changes. No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The check for a stuck machine runs there as on a development agent. Nothing repeats. Nothing repeats. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The setting existed, and the parts that read it did not start. The code landed without its document. The code landed without its document. The code landed without its document.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the judging of restarts; one run for the document design-run-end; one run for the document design-stop; one run for the document design-r8), every run completed; every point is answered in the member's record: One completed run for the judging of restarts on 28 December 2026, all points are answered in its record, One completed run for the document design-run-end on 28 December 2026, answered in its record, One completed run for the document design-stop on 28 December 2026, answered in its record, One completed run for the document design-r8 on 28 December 2026, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Restarts are judged wherever the owner has set it

- **Harm:** the setting machineMaintenance.byItself promises that a machine practises or carries out its own restarts. The parts that read it were started only on a development agent. Seen on 28 December 2026: a machine with an ordinary agent judged no restart and wrote nothing into its practice record, and nothing said so.
- **Smallest change:** one more word in the condition that already decides which parts start. No new program, setting, service or kind of message.
- **Left out on purpose:** whether a machine may restart is decided as before, twice, from facts read fresh, and never without the recorded yes of the owner for that very machine. Practice stays practice. The hours and the shared buttons of a machine stay as they are.

### Summary of the change

machineCarePlan in fleetScope.ts takes the setting as one more input. The judging parts start for a development agent, or when the setting is on or dry-run. server.ts hands the setting over. The rest is comments, the documentation and one line of the feature list.

### Decision-point inventory

Whether the judging parts start on this machine: development agent as before, or the setting with one of two words. The main switch and the throwaway check go first.

### 1. Over-block

A misspelled word in the setting starts nothing. That is on purpose: only the two words that ask for it count.

### 2. Under-block

A machine whose owner never set anything still gets no judging. The default word dry-run applies to parts that are running; it does not start them.

### 3. Level-of-abstraction fit

Simplest sound route: the one plan that already decides which parts of machine care start, so the server and the tests use the same rule.

### Framework generality

Instar can restart a machine that has run for a long time, if its owner has said yes for that machine. Before that it practises: it only writes down what it would have done. This does not depend on which program runs a session.

### 4. Signal and authority

None is added. The change lets a part look and write down. Whether a machine may restart stays with the recorded yes of the owner and the checks before the command. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment is written. On a machine with the setting the existing check for a stuck machine runs, with its existing question to a model for each new finding.

### 5. Interactions

The status answer, the sign-up card and Restart now use the same parts, so they appear on such a machine too. The shared buttons for the hours stay with development agents, because every agent on a machine shares those hours (docs/specs/machine-self-maintenance-fleet.eli16.md).

### 6. External surfaces

The start of machine care in the server, and with it its status answer on a machine with the setting. No address is added.

### 7. Multi-machine posture

Each machine reads its own setting when its server starts. One machine with the setting changes nothing on the others. A restart is still asked of the other machines first, so that never two go at once.

### 8. Rollback cost

Reverting the commit stops these parts on ordinary agents with the next start. On one machine, removing the setting does the same. The record that was written stays readable.

### Conclusion

A setting that nothing reads is a promise nobody keeps. Now the part that keeps it starts where it is set. To be looked at after the installation: on a machine with the setting and no development agent, the stuck-machine check must have written a fresh reading, and the record of machine care must hold a judgment of that machine from the first restart hours in which a restart was due; while none is due, none is written. The status word alone does not count. On a machine without the setting neither may appear. Machine Stewardship owns this look and keeps it on its list of owed looks.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The limits that exist hold here too, and no setting loosens them: one planned restart in five days, for a stuck machine two in a day and three in a week, none within six hours of a start, and a stop after three broken-off tries in a week. After a restart whose outcome is unknown or whose check failed, none follows by itself.

### Evidence pointers

tests/unit/machine-maintenance-fleet.test.ts, tests/e2e/machine-maintenance-lifecycle.test.ts. To be looked at after the installation: on a machine with the setting and no development agent, the stuck-machine check must have written a fresh reading, and the record of machine care must hold a judgment of that machine from the first restart hours in which a restart was due; while none is due, none is written. The status word alone does not count. On a machine without the setting neither may appear. Machine Stewardship owns this look and keeps it on its list of owed looks.

### Seen before

- **With the setting on “on” or “dry-run”:** after the next server start the machine judges its own restarts and looks for a stuck machine, also without a development agent.
- **What comes with it there:** the card to sign the machine up and the Restart now card can be asked for, because they are built in the same place. In practice neither is sent by itself. With “on”, one Restart now card can come by day when a restart is due and the words of the owner leave it open whether it may restart, as on a development agent.
- **One more message,** only from the machine that leads: if another machine restarted by itself and is not back after 20 minutes, it says so. That needs another machine that is set to “on”; the leading one may itself only practise.
- **Without the setting, or with “off”:** nothing changes. An ordinary agent still only watches.
- **Any other word** in the setting adds nothing.
- **The practice record of such a machine begins only with this version.** Earlier nights are missing in it and cannot be added.
- **No machine is set to “on” by this change,** Windows included. Practice needs no yes; a real restart needs “on” and the yes.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named four points; all are answered here.

- **Restarts that repeat themselves.** The limits exist and hold on every machine where the parts run. They are fixed in the code, and no setting loosens them: one planned restart in five days, for a stuck machine two in a day and three in a week, none within six hours of a start, and a stop after three broken-off tries in a week. A restart with an unknown outcome or a failed check afterwards lets none follow by itself. The first text did not say this; it does now.
- **A status word is not a proof.** Right. The look after the installation no longer asks for the word. It asks for a fresh reading of the stuck-machine check and, once a restart was due in the restart hours, for a judgment in the record of that machine.
- **The look comes after the installation.** The rule itself is tried before: the cases run the real plan for each setting. What only a real machine can show, the first restart hours in which one is due, needs the installed version. Machine Stewardship owns that look.
- **The shared buttons stay with development agents.** That line is older than this change and stands in docs/specs/machine-self-maintenance-fleet.eli16.md, with its reason: every agent on a machine shares those hours. An owner changes them from a development agent as before. The text no longer singles out Windows; it follows the same rule as every other machine.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading; read on f1e8a81a8429fe673cf52e0d32e30c88b1bd43d2

- Only the exact words "on" and "dry-run" start the judging parts. The main switch and a throwaway agent still go first.
- The yes of the owner is asked where a restart is decided, as before.
- The two messages that can come with "on" are named in this paper.
- The instructions of the agents stay as they are: no agent has the setting without the word of its owner.

Tier 1. Runtime file: src/monitoring/machineMaintenance/fleetScope.ts, src/commands/server.ts, src/core/types.ts, src/data/feature-ladders.json, site/src/content/docs/features/machine-care.md, docs/specs/machine-self-maintenance-fleet.eli16.md. Test file: tests/unit/machine-maintenance-fleet.test.ts, tests/e2e/machine-maintenance-lifecycle.test.ts.

- **Harm removed.** The setting machineMaintenance.byItself promises that a machine practises or carries out its own restarts. The parts that read it were started only on a development agent. Seen on 28 December 2026: a machine with an ordinary agent judged no restart and wrote nothing into its practice record, and nothing said so.
- **Smallest change.** One more word in the condition that already decides which parts start. No new program, setting, service or kind of message.
- **Left out on purpose.** Whether a machine may restart is decided as before, twice, from facts read fresh, and never without the recorded yes of the owner for that very machine. Practice stays practice. The hours and the shared buttons of a machine stay as they are.
- **Over-block and under-block.** Over-block and under-block: on which machines the judging parts start.
- **Failure.** If the setting cannot be read, it counts as not set and the machine only watches, as before. If one of the parts fails while starting, the server goes on without it, as before.
- **Does the server wait?** Nobody waits. The setting is read once more while the server starts. On a machine with the setting, the check for a stuck machine then runs as it does on a development agent: one short question to a model for each new finding.
- **Layer and authority.** None is added. The change lets a part look and write down. Whether a machine may restart stays with the recorded yes of the owner and the checks before the command. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own setting when its server starts. One machine with the setting changes nothing on the others. A restart is still asked of the other machines first, so that never two go at once.
- **External surfaces.** The start of machine care in the server, and with it its status answer on a machine with the setting. No address is added.
- **Rollback.** Reverting the commit stops these parts on ordinary agents with the next start. On one machine, removing the setting does the same. The record that was written stays readable.
- LIVE: on with the installation

### Seen before

- **With the setting on “on” or “dry-run”:** after the next server start the machine judges its own restarts and looks for a stuck machine, also without a development agent.
- **What comes with it there:** the card to sign the machine up and the Restart now card can be asked for, because they are built in the same place. In practice neither is sent by itself. With “on”, one Restart now card can come by day when a restart is due and the words of the owner leave it open whether it may restart, as on a development agent.
- **One more message,** only from the machine that leads: if another machine restarted by itself and is not back after 20 minutes, it says so. That needs another machine that is set to “on”; the leading one may itself only practise.
- **Without the setting, or with “off”:** nothing changes. An ordinary agent still only watches.
- **Any other word** in the setting adds nothing.
- **The practice record of such a machine begins only with this version.** Earlier nights are missing in it and cannot be added.
- **No machine is set to “on” by this change,** Windows included. Practice needs no yes; a real restart needs “on” and the yes.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named four points; all are answered here.

- **Restarts that repeat themselves.** The limits exist and hold on every machine where the parts run. They are fixed in the code, and no setting loosens them: one planned restart in five days, for a stuck machine two in a day and three in a week, none within six hours of a start, and a stop after three broken-off tries in a week. A restart with an unknown outcome or a failed check afterwards lets none follow by itself. The first text did not say this; it does now.
- **A status word is not a proof.** Right. The look after the installation no longer asks for the word. It asks for a fresh reading of the stuck-machine check and, once a restart was due in the restart hours, for a judgment in the record of that machine.
- **The look comes after the installation.** The rule itself is tried before: the cases run the real plan for each setting. What only a real machine can show, the first restart hours in which one is due, needs the installed version. Machine Stewardship owns that look.
- **The shared buttons stay with development agents.** That line is older than this change and stands in docs/specs/machine-self-maintenance-fleet.eli16.md, with its reason: every agent on a machine shares those hours. An owner changes them from a development agent as before. The text no longer singles out Windows; it follows the same rule as every other machine.

### Framework generality

Instar can restart a machine that has run for a long time, if its owner has said yes for that machine. Before that it practises: it only writes down what it would have done. This does not depend on which program runs a session.

## Member: The document says what a person hears when a run ends with open work

- **Harm:** the document still promised a list of file names and an extra notice at the end of a run. Both are gone, because they told the person nothing. Whoever builds from the document would bring them back.
- **Smallest change:** one dated section says what the person hears now, and the four older sentences that said otherwise point to it.
- **Left out on purpose:** What holds a run back is not touched. The document names one open limit and does not repair it: the end of a run in the coding tool's own goal loop says nothing about open work.

### Summary of the change

The design document promised a list of file names and an extra notice at the end of a run. Both are gone. It now says what the person hears, when the sentence does not come, and how the goal of a running run is changed. Tier 1.

### Decision-point inventory

*(none)*: no decision point is added or changed; the document records what landed.

### What a reader finds now

A run that ends at its goal or its time limit with open work says so in one sentence, and the person may ask which pieces. The document also lists every case in which this sentence does not come, and how a person changes the goal of a running run.

### 1. Over-block

Nothing is blocked; documents only.

### 2. Under-block

The document describes the present behaviour from the code and its tests, also where it is weak.

### 3. Level-of-abstraction fit

The rule lives in the hook at the end of a run and in the server. The document only records it.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The older rounds of the document stay readable; where they no longer hold, they name the new section.

### 6. External surfaces

None. Documents only.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — documents only

### 7. Multi-machine posture

Not affected: documents only. The record of a run stays on the machine of the run, as the document says.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole document: 20 findings, the fit to the parent article is "weak". The text was not changed by them, because it records what the code does.

- Sixteen findings are about parts of the document that this change does not touch: how open work is found, counted and approved.
- Nothing that mattered is silently lost, and channel parity: the goal loop of the coding tool, a server that does not answer, and other channels than Telegram bring no sentence. The document names these limits openly; before this change it promised a notice for every end.
- The agent carries the loop: the breaker lets a run end after repeated holds. That is older behaviour, and the sentence at the end is what tells the person of it.
- A directive holds until superseded: a new message of the person is needed for each change of the goal; whether it asks for the change is judged beside it. In the goal loop of the coding tool nothing compares the two, and the document says so.
- An approval that stands beside later amendments: the amendment says in its first line that it is not yet approved.

### Conclusion

The document and the code say the same again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing. No registered class names this fault.

### Evidence pointers

none; documents only.

### Seen before

- **Searched:** the document on the present main, the code of the hook and the server, and open pull requests on the same file.
- **Found:** the code landed without its document, because an approved document is not changed inside a code change.
- **Differs:** no new document; one dated amendment in the existing one.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS on 2026-12-28 by a session that did not write the text, after two rounds of corrections: the cases in which no sentence comes are listed, and the limit of the native goal loop is named.

Tier 1. Runtime files: none; documents only. Test file: none; documents only.

- **Harm removed.** The document still promised a list of file names and an extra notice at the end of a run. Both are gone, because they told the person nothing. Whoever builds from the document would bring them back.
- **Smallest change.** One dated section says what the person hears now, and the four older sentences that said otherwise point to it.
- **Left out on purpose.** What holds a run back is not touched. The document names one open limit and does not repair it: the end of a run in the coding tool's own goal loop says nothing about open work.
- **In both cases.** A run that ends at its goal or its time limit with open work says so in one sentence, and the person may ask which pieces. The document also lists every case in which this sentence does not come, and how a person changes the goal of a running run.
- **Over-block.** Nothing is blocked; documents only.
- **Under-block.** The document describes the present behaviour from the code and its tests, also where it is weak.
- **Layer and authority.** The rule lives in the hook at the end of a run and in the server. The document only records it. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The older rounds of the document stay readable; where they no longer hold, they name the new section.
- **Multi-machine posture.** Not affected: documents only. The record of a run stays on the machine of the run, as the document says.
- **External surfaces.** None. Documents only.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole document: 20 findings, the fit to the parent article is "weak". The text was not changed by them, because it records what the code does.

- Sixteen findings are about parts of the document that this change does not touch: how open work is found, counted and approved.
- Nothing that mattered is silently lost, and channel parity: the goal loop of the coding tool, a server that does not answer, and other channels than Telegram bring no sentence. The document names these limits openly; before this change it promised a notice for every end.
- The agent carries the loop: the breaker lets a run end after repeated holds. That is older behaviour, and the sentence at the end is what tells the person of it.
- A directive holds until superseded: a new message of the person is needed for each change of the goal; whether it asks for the change is judged beside it. In the goal loop of the coding tool nothing compares the two, and the document says so.
- An approval that stands beside later amendments: the amendment says in its first line that it is not yet approved.

### Seen before

- **Searched:** the document on the present main, the code of the hook and the server, and open pull requests on the same file.
- **Found:** the code landed without its document, because an approved document is not changed inside a code change.
- **Differs:** no new document; one dated amendment in the existing one.

## Member: The document says that a guessed stop no longer ends the work

- **Harm:** the document still said that a message which only sounds like a stop ends the session. That behaviour ended running work by mistake and is repaired. Whoever builds from the document would bring it back.
- **Smallest change:** one dated section says what ends a session and what only interrupts it, and the older sentences that said otherwise point to it.
- **Left out on purpose:** The article of the constitution on this point is not changed here. The document names the difference openly until it is decided.

### Summary of the change

The design document still said that a message which only sounds like a stop ends the session. Now only a plain stop does. The document says what a guess does, what the check may read, and which gap is left. Tier 1.

### Decision-point inventory

*(none)*: no decision point is added or changed; the document records what landed.

### What a reader finds now

A plain stop word ends the session at once. A longer message that sounds like a stop interrupts the running step, and the session reads the whole message and decides. Reading the messages before it is a setting that is off until somebody turns it on.

### 1. Over-block

Nothing is blocked; documents only.

### 2. Under-block

The document describes the present behaviour from the code, its tests and one real run, also where it is weak.

### 3. Level-of-abstraction fit

The rule lives in the stop check of the server. The document only records it.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The exact stop words work as before. The older rounds of the document stay readable; where they no longer hold, they name the new section.

### 6. External surfaces

None. Documents only.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — documents only

### 7. Multi-machine posture

Not affected: documents only. The document names one gap: if the conversation runs on another machine, the message arrives there with a warning, but the running step is not broken off.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole document: 13 findings, the fit to the parent article is "weak". The text was not changed by them, because it records what the code does.

- Structure decides alone only on an exact match (twice): the article asks that an inferred stop ends the session. Since the repair it only interrupts, because guesses had ended wanted work. The document names this difference openly, and the article itself is decided separately.
- Judgment within floors, the reading of three messages: the number is a limit of what leaves the machine, and the reading is off until somebody turns it on.
- Decision provenance: the messages before are not written into the judgment record on purpose, for privacy.
- The other findings are about time limits, other channels and replays, in parts this change does not touch.
- An approval that stands beside later amendments: the amendment says in its first line that it is not yet approved.

### Conclusion

The document and the code say the same again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing. No registered class names this fault.

### Evidence pointers

none; documents only.

### Seen before

- **Searched:** the document on the present main, the code of the stop check, and open pull requests on the same file.
- **Found:** the code landed without its document, because an approved document is not changed inside a code change.
- **Differs:** no new document; one dated amendment in the existing one.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS on 2026-12-28 by a session that did not write the text; the open difference to the article of the constitution is named in the document.

Tier 1. Runtime files: none; documents only. Test file: none; documents only.

- **Harm removed.** The document still said that a message which only sounds like a stop ends the session. That behaviour ended running work by mistake and is repaired. Whoever builds from the document would bring it back.
- **Smallest change.** One dated section says what ends a session and what only interrupts it, and the older sentences that said otherwise point to it.
- **Left out on purpose.** The article of the constitution on this point is not changed here. The document names the difference openly until it is decided.
- **In both cases.** A plain stop word ends the session at once. A longer message that sounds like a stop interrupts the running step, and the session reads the whole message and decides. Reading the messages before it is a setting that is off until somebody turns it on.
- **Over-block.** Nothing is blocked; documents only.
- **Under-block.** The document describes the present behaviour from the code, its tests and one real run, also where it is weak.
- **Layer and authority.** The rule lives in the stop check of the server. The document only records it. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The exact stop words work as before. The older rounds of the document stay readable; where they no longer hold, they name the new section.
- **Multi-machine posture.** Not affected: documents only. The document names one gap: if the conversation runs on another machine, the message arrives there with a warning, but the running step is not broken off.
- **External surfaces.** None. Documents only.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole document: 13 findings, the fit to the parent article is "weak". The text was not changed by them, because it records what the code does.

- Structure decides alone only on an exact match (twice): the article asks that an inferred stop ends the session. Since the repair it only interrupts, because guesses had ended wanted work. The document names this difference openly, and the article itself is decided separately.
- Judgment within floors, the reading of three messages: the number is a limit of what leaves the machine, and the reading is off until somebody turns it on.
- Decision provenance: the messages before are not written into the judgment record on purpose, for privacy.
- The other findings are about time limits, other channels and replays, in parts this change does not touch.
- An approval that stands beside later amendments: the amendment says in its first line that it is not yet approved.

### Seen before

- **Searched:** the document on the present main, the code of the stop check, and open pull requests on the same file.
- **Found:** the code landed without its document, because an approved document is not changed inside a code change.
- **Differs:** no new document; one dated amendment in the existing one.

## Member: The documents say what a restart keeps when two agents pair

- **Harm:** three design documents described older behaviour. One still said that a restart forgets the tap "It's one of my agents"; whoever builds from it would build the old behaviour again, and a reviewer would call the new one a fault.
- **Smallest change:** the sentences that no longer hold are replaced, and the rules that landed are added at their places, each with its date.
- **Left out on purpose:** No older amendment is rewritten, and no open point of the documents is decided here.

### Summary of the change

Three design documents described older behaviour. They now say what landed: a tap in Telegram is checked again at the start, a waiting question comes back, a typed letter corrects its record, and the newest check run counts. Tier 1.

### Decision-point inventory

*(none)*: no decision point is added or changed. The changed rows in the document about the checker name decisions that landed with their code.

### What a reader finds now

A tap made in Telegram is checked once when the agent starts, and then counts or allows nothing. A Finish question that waited over a restart is asked again. The list of received messages may correct "not handed on" to "handed on" when the text was proven typed. For the check of a design text the newest run counts.

### 1. Over-block

Nothing is blocked; documents only.

### 2. Under-block

The documents describe the repeats after a failed send and the sentence about another computer from the code and its tests; these two were not seen in a real run.

### 3. Level-of-abstraction fit

The rules live in the pairing code, in the list of received message ids and in the checker of design texts. The documents only record them.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The paragraph about one message for the steps of a pairing stays as it is. The two rhythms of asking again are kept apart: one for ordinary questions, one for the Finish question after a restart.

### 6. External surfaces

None. Documents only.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — documents only

### 7. Multi-machine posture

Not affected: documents only. The kept tap stays beside the invite on the machine that made it, as the document says.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole pairing document with the changed lines of the two others: 18 findings, the fit to the parent article is "fit". No finding changed the text.

- Fifteen findings are about parts of the pairing document that this change does not touch, such as the length of an invitation, the numbers of the handshake and the code that is pasted.
- Judgment Within Floors, the repeats after 5 and 30 seconds: they are in the code and bounded, and a last failure is told. This change only writes them down.
- Each Gate Has Its Own Bar, the newest run counts: that rule landed with its own reasons, and the document now says it. The outbound reviewer still sees every recorded run.
- An approval that stands beside later amendments: each amendment names its own date and its own approval.

### Conclusion

The documents and the code say the same again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing. No registered class names this fault.

### Evidence pointers

none; documents only.

### Seen before

- **Searched:** the three documents on the present main, the code of each rule, and open pull requests on the same files.
- **Found:** the code landed without its document, because an approved document is not changed inside a code change.
- **Differs:** no new document; dated amendments in the existing ones.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS on 2026-12-28, after three corrections: the paragraph about one message for the steps was restored, the two rhythms of asking again were separated, and the check of the kept tap is described as made once at the start. The PASS covers the wording only; the amendment itself still says that it is not yet approved.

Tier 1. Runtime files: none; documents only. Test file: none; documents only.

- **Harm removed.** Three design documents described older behaviour. One still said that a restart forgets the tap "It's one of my agents"; whoever builds from it would build the old behaviour again, and a reviewer would call the new one a fault.
- **Smallest change.** The sentences that no longer hold are replaced, and the rules that landed are added at their places, each with its date.
- **Left out on purpose.** No older amendment is rewritten, and no open point of the documents is decided here.
- **In both cases.** A tap made in Telegram is checked once when the agent starts, and then counts or allows nothing. A Finish question that waited over a restart is asked again. The list of received messages may correct "not handed on" to "handed on" when the text was proven typed. For the check of a design text the newest run counts.
- **Over-block.** Nothing is blocked; documents only.
- **Under-block.** The documents describe the repeats after a failed send and the sentence about another computer from the code and its tests; these two were not seen in a real run.
- **Layer and authority.** The rules live in the pairing code, in the list of received message ids and in the checker of design texts. The documents only record them. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The paragraph about one message for the steps of a pairing stays as it is. The two rhythms of asking again are kept apart: one for ordinary questions, one for the Finish question after a restart.
- **Multi-machine posture.** Not affected: documents only. The kept tap stays beside the invite on the machine that made it, as the document says.
- **External surfaces.** None. Documents only.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole pairing document with the changed lines of the two others: 18 findings, the fit to the parent article is "fit". No finding changed the text.

- Fifteen findings are about parts of the pairing document that this change does not touch, such as the length of an invitation, the numbers of the handshake and the code that is pasted.
- Judgment Within Floors, the repeats after 5 and 30 seconds: they are in the code and bounded, and a last failure is told. This change only writes them down.
- Each Gate Has Its Own Bar, the newest run counts: that rule landed with its own reasons, and the document now says it. The outbound reviewer still sees every recorded run.
- An approval that stands beside later amendments: each amendment names its own date and its own approval.

### Seen before

- **Searched:** the three documents on the present main, the code of each rule, and open pull requests on the same files.
- **Found:** the code landed without its document, because an approved document is not changed inside a code change.
- **Differs:** no new document; dated amendments in the existing ones.
