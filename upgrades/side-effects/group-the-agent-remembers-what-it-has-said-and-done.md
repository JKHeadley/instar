# Side-Effects Review — Group: the agent remembers what it has said and done

**Version / slug:** `group-the-agent-remembers-what-it-has-said-and-done`

**Change class:** correction — corrects: observed: between 2026-12-17 and 2026-12-25 one agent recorded the same weekly quota warning up to 81 times in a day and a needless self-repair notice 53 times in seven days, and a report says that a finished activity note is thrown away — surface: the quota warning, the self-repair notice and the notes about earlier work

1. **Harm, one per member:** (1) The warning that the weekly quota runs low should come once for each level; one agent recorded it 19 times on 24 December 2026 and at least 81 times on 17 December. (2) At nearly every server start a high notice says that a self-repair needs attention, although nothing is wrong: 53 times in seven days on one agent. (3) When the first try to write a note about earlier work fails and the second one succeeds, the finished note is paid for and thrown away: one report of 25 December 2026.
2. **Smallest change:** (1) An estimated reading no longer goes to the part that warns. (2) A repair case that was given up stays given up, but its open restart is settled once the settings are healthy. (3) The waiting item keeps its time window, and both tries go through the same code.
3. **Left out:** (1) the estimate itself, the thresholds and the pause of the scheduler; (2) whether a late restart counts as a success and when such a case is forgotten, which is the next written order; (3) the number of tries, the pauses between them and waiting items of the old kind, which stay where they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only a real reading warns or lets the mark be forgotten | group-the-agent-remembers-what-it-has-said-and-done.md | upgrades/side-effects/the-agent-remembers-what-it-has-said-and-done.eli16.md |
| A case that was given up stays given up; only its open restart is settled | group-the-agent-remembers-what-it-has-said-and-done.md | upgrades/side-effects/the-agent-remembers-what-it-has-said-and-done.eli16.md |
| First and second try go through the same code | group-the-agent-remembers-what-it-has-said-and-done.md | upgrades/side-effects/the-agent-remembers-what-it-has-said-and-done.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three correct one piece of memory the agent keeps about its own doings, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused. A warning that would rest only on an estimate no longer comes; the next real reading decides.
2. **Under-block:** if the provider gives no real reading for a long time, no quota warning comes. A later fault of the same repaired settings is neither repaired nor told by that part, as before.
3. **Level of abstraction:** each correction stands where the wrong thing was forgotten or asked for.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none.
6. **External surfaces:** none. Two repeated messages stop.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine reads its own quota, keeps its own repair cases and writes notes about its own work.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No member branches on the program that runs a session (claude-code, codex-cli or gemini-cli) beyond what the members' records say.

## Self-action

unbounded-self-action: no timer, retry or job is added. Two repeated messages stop, and a try that was made before now keeps its result.

## Tests

- Quota warning: without the repair 30 of 32 cases of the test file pass and exactly the two planned fail; with it all 120 cases of the 14 named files pass, none skipped.
- Self-repair notice: without the repair 8 of 10 cases of the test file pass and exactly the two planned fail; with it all 317 cases of the 33 named files pass, none skipped.
- Activity note: without the repair 8 of 10 cases of the test file pass and exactly the two planned fail; with it all 406 cases of the 21 named files pass, none skipped.

## 6b. Operator-surface quality

No new text or button. Two notices come less often.

## 6c. Delight the user

The owner is told once instead of again and again, and the agent finds its notes about earlier work.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; repeated messages and one lost result fall away.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** the three corrections stand in parts that were there before.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, all three runs completed; every point is answered in the member's record: three for the quota warning, four for the self-repair notice and two for the activity note.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A quota warning comes once

- **Harm:** the warning that the weekly quota runs low should come once for each level. On 24 December 2026 one agent recorded it 19 times, most of them two minutes apart, and at least 81 times on 17 December. Between two real readings the agent sometimes only estimates the usage from its own records. Such an estimate can be far too low. It made the agent forget that it had warned, so the next real reading warned again.
- **Smallest change:** an estimated reading no longer goes to the part that warns. Real readings warn as before.
- **Left out on purpose:** the estimate itself, the other uses of it, the thresholds, and the pause of the scheduler, which is still lifted by an estimate on purpose. No new setting.

### Summary of the change

An estimated quota reading no longer reaches the part that warns the owner. Tier 1, one condition in one runtime file.

### Decision-point inventory

One added: whether a reading is an estimate, from the mark that the reading already carries.

### 1. Over-block

A warning that would rest only on an estimate no longer comes. The next real reading decides.

### 2. Under-block

Two real readings of different accounts could still make the warning repeat. That was looked for and not found.

### 3. Level-of-abstraction fit

Simplest sound route: the manager knows whether a reading is an estimate and already uses that for the change of account. The notifier only sees a number.

### Framework generality

The change is the same for claude-code and codex-cli agents: a codex-cli reading is always a real one or none, so nothing changes there. A gemini-cli agent has no such meter.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The threshold events for other parts, the lifting of the pause and the change of account run as before, in the same order.

### 6. External surfaces

A repeated warning no longer comes. The text of the warning is unchanged.

### 7. Multi-machine posture

Each machine reads its own quota and keeps its own memory of what it has warned about, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Each level is told once. That the record shows no repeats is checked after the release. Nineteen recorded warnings on 24 December 2026 and at least 81 on 17 December, while the account stood at a steady 93 percent through the evening of 24 December by its separate history.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; repeated messages fall away.

### Evidence pointers

tests/unit/quota-manager.test.ts. Nineteen recorded warnings on 24 December 2026 and at least 81 on 17 December, while the account stood at a steady 93 percent through the evening of 24 December by its separate history.

### Seen before

- **Searched:** the history of the quota manager, the notifier and the collector, and open changes that touch them.
- **Found:** the move to another account already ignores estimates unless a setting allows them. The warning never had that rule. The report fb-41890fdc of 21 July 2026 names this place.
- **Differs:** the same distinction is now made for the warning, without a setting.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Can one agent on two machines warn twice?** Yes, as before. Each machine can be signed in to another account and reads its own meter, so one machine cannot know that the other has warned about the same allowance. No report names it.
- **Does "once for each level" hold back a true repeat?** No. The rule is old and is not changed here. After a real fall below the lowest mark the warning comes again; the second half of the new test shows it.
- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new test with the real notifier gives two warnings instead of one, joined with main. The reader reads the code and runs no tests; the runs are separate.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading, after one more test case. It ran no tests.

1. Only the call to the notifier is skipped for an estimate. Threshold events, the lifting of the pause and the change of account keep their order.
2. The cause was checked against the separate usage history: the account stood at 93 percent all evening, and the repeats ended at its weekly reset both times. So the low readings in between were not that account.
3. The added case uses the real notifier and shows the harm itself.
4. Seven type errors in the test file are old and stand on lines this change does not touch.

Tier 1. Runtime file: src/monitoring/QuotaManager.ts. Test file: tests/unit/quota-manager.test.ts.

- **Harm removed.** The warning that the weekly quota runs low should come once for each level. On 24 December 2026 one agent recorded it 19 times, most of them two minutes apart, and at least 81 times on 17 December. Between two real readings the agent sometimes only estimates the usage from its own records. Such an estimate can be far too low. It made the agent forget that it had warned, so the next real reading warned again.
- **Smallest change.** An estimated reading no longer goes to the part that warns. Real readings warn as before.
- **Left out on purpose.** The estimate itself, the other uses of it, the thresholds, and the pause of the scheduler, which is still lifted by an estimate on purpose. No new setting.
- **Over-block and under-block.** No real reading is held back. A true warning still comes at each level.
- **Failure.** While the provider gives no real reading, no warning comes. The next real reading brings it. The brake that stops new work is a separate part and still sees the estimate.
- **Does the server wait?** No. One comparison before a call that existed already.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own quota and keeps its own memory of what it has warned about, as before.
- **External surfaces.** A repeated warning no longer comes. The text of the warning is unchanged.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the quota manager, the notifier and the collector, and open changes that touch them.
- **Found:** the move to another account already ignores estimates unless a setting allows them. The warning never had that rule. The report fb-41890fdc of 21 July 2026 names this place.
- **Differs:** the same distinction is now made for the warning, without a setting.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Can one agent on two machines warn twice?** Yes, as before. Each machine can be signed in to another account and reads its own meter, so one machine cannot know that the other has warned about the same allowance. No report names it.
- **Does "once for each level" hold back a true repeat?** No. The rule is old and is not changed here. After a real fall below the lowest mark the warning comes again; the second half of the new test shows it.
- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new test with the real notifier gives two warnings instead of one, joined with main. The reader reads the code and runs no tests; the runs are separate.

### Framework generality

The change is the same for claude-code and codex-cli agents: a codex-cli reading is always a real one or none, so nothing changes there. A gemini-cli agent has no such meter.

## Member: A settled repair raises no alarm at every start

- **Harm:** at nearly every server start the owner gets a high notice that the self-repair of the feedback defaults needs attention, although nothing is wrong. On one agent it came 53 times in seven days. The repair worked on 26 November 2026, but the restart it asked for came after 25 minutes instead of 10, so the case was closed as given up while its restart was still open. Every later start tried to turn given up into recovered, which the store rightly forbids, and that refusal was told to the owner as a failure of the store.
- **Smallest change:** a case that was given up stays given up, but its open restart is settled once the settings are found healthy. One line.
- **Left out on purpose:** whether a restart that comes late should count as a success, and when such a case is forgotten. Once settled, a case of this one repair stays given up, so a later new fault of the same defaults is neither repaired nor told by this part. That was so before for every case that was given up; nobody has reported it. The way out is one call that other repairs already make to forget such a case after a day; it belongs in a change of its own.

### Summary of the change

A repair case that was given up keeps that state, and its open restart is settled once the settings are healthy. Tier 1, one line in one runtime file.

### Decision-point inventory

None added.

### 1. Over-block

None. No repair is refused that ran before.

### 2. Under-block

A new fault of the same defaults after a case that was given up is neither repaired nor told by this part, as before. It is named above under what is left out.

### 3. Level-of-abstraction fit

Simplest sound route: the part that settles a restart is the place that asked for the forbidden step. Loosening the store would let a repair call itself solved after it gave up.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a repair inside the server and no session program.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The answer to the start says healed, because the settings were just found healthy. The server only counts it as a success. The two other repairs that use this part clear their verdict on it, which is right for the same reason. Checked by a separate session.

### 6. External surfaces

One notice that came at every start no longer comes. Old open notices stay in the list until somebody closes them.

### 7. Multi-machine posture

Each machine keeps its own record of repairs, as before. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The notice at every start ends. That it does not come from a version with this change is checked after the release. Fifty-three notices between 18 and 25 December 2026 on one agent, and the saved record of 26 November that explains them.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a write that was tried and refused at every start falls away.

### Evidence pointers

tests/unit/SelfHealGate.test.ts. Fifty-three notices between 18 and 25 December 2026 on one agent, and the saved record of 26 November that explains them.

### Seen before

- **Searched:** the history of src/core/SelfHealGate.ts, everything that uses it, and open changes that touch the file.
- **Found:** the store has forbidden leaving the given-up state since it was written. That rule is right and stays. The two other repairs that use the same part call a clean-up that forgets such a case after a day; the feedback repair does not.
- **Differs:** no rule is loosened. The change only stops asking for the forbidden step.

### Constitution check

One completed run, 112 standards, four possible points. They are answered here; the code stays.

- **Is the clean-up of a case that was given up put off?** It is not part of this harm, and it is not left lying. It is the next written order for the same day, as a change of its own with its own test, because it changes when a repair may run again.
- **Is a later fault left without anybody knowing?** Yes, in this one repair, and that was so before for every case that was given up. This change neither makes nor hides it. The order named above closes it.
- **Why does each machine keep its own record?** The repair concerns a settings file on that machine. A record of another machine would say nothing about it.
- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new test fails with both kinds of store, joined with main. The reader reads the code and runs no tests; the runs are separate.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The store forbids only leaving the given-up state, not clearing the restart.
2. A case is settled only when the check says healthy. Not healthy leaves it open, and a second start finds nothing left to check.
3. The answer "healed" is only counted by the server; two other repairs clear their verdict on it, both rightly.
4. One gap, no condition: a settled case of this repair stays given up for ever, because this repair never calls the clean-up that others use. It was so before and is named under what is left out.

Tier 1. Runtime file: src/core/SelfHealGate.ts. Test file: tests/unit/SelfHealGate.test.ts.

- **Harm removed.** At nearly every server start the owner gets a high notice that the self-repair of the feedback defaults needs attention, although nothing is wrong. On one agent it came 53 times in seven days. The repair worked on 26 November 2026, but the restart it asked for came after 25 minutes instead of 10, so the case was closed as given up while its restart was still open. Every later start tried to turn given up into recovered, which the store rightly forbids, and that refusal was told to the owner as a failure of the store.
- **Smallest change.** A case that was given up stays given up, but its open restart is settled once the settings are found healthy. One line.
- **Left out on purpose.** Whether a restart that comes late should count as a success, and when such a case is forgotten. Once settled, a case of this one repair stays given up, so a later new fault of the same defaults is neither repaired nor told by this part. That was so before for every case that was given up; nobody has reported it. The way out is one call that other repairs already make to forget such a case after a day; it belongs in a change of its own.
- **Over-block and under-block.** The one notice for a case that was given up still comes. Only the wrong notice about a failing store ends.
- **Failure.** If the settings are not healthy at a start, the restart stays open and nothing is settled, as before. If the store really cannot be read or written, that notice still comes.
- **Does the server wait?** No. One small row is written once, where before the same write was tried and refused at every start.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own record of repairs, as before. Nothing is sent to another machine.
- **External surfaces.** One notice that came at every start no longer comes. Old open notices stay in the list until somebody closes them.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of src/core/SelfHealGate.ts, everything that uses it, and open changes that touch the file.
- **Found:** the store has forbidden leaving the given-up state since it was written. That rule is right and stays. The two other repairs that use the same part call a clean-up that forgets such a case after a day; the feedback repair does not.
- **Differs:** no rule is loosened. The change only stops asking for the forbidden step.

### Constitution check

One completed run, 112 standards, four possible points. They are answered here; the code stays.

- **Is the clean-up of a case that was given up put off?** It is not part of this harm, and it is not left lying. It is the next written order for the same day, as a change of its own with its own test, because it changes when a repair may run again.
- **Is a later fault left without anybody knowing?** Yes, in this one repair, and that was so before for every case that was given up. This change neither makes nor hides it. The order named above closes it.
- **Why does each machine keep its own record?** The repair concerns a settings file on that machine. A record of another machine would say nothing about it.
- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new test fails with both kinds of store, joined with main. The reader reads the code and runs no tests; the runs are separate.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a repair inside the server and no session program.

## Member: A note written at the second try is kept

- **Harm:** when the summary of a piece of session activity fails, its text is put aside for a second try. When that second try succeeded, the finished summary was saved nowhere: the waiting text was removed, the model call was paid, and the memory of that piece of work was gone. One report of 25 December 2026. On the agent where this was checked, 41 waiting folders were emptied on 22 December; how many of them by success is not recorded.
- **Smallest change:** the waiting item keeps the time window, the session name, the topic and the end mark. First and second try go through the same code, which saves the summary and the names found in it.
- **Left out on purpose:** the number of tries and the pauses between them, the summary of a whole session that was already written, and waiting items of the old kind. Those carry no time window. They stay where they are, are not tried again, and no time is made up for them.

### Summary of the change

A note about session activity that succeeds on its second try is saved like one of the first try. Tier 1, two runtime files, one shared path instead of two.

### Decision-point inventory

One added: a waiting item without a time window is left alone. No model is asked for it.

### 1. Over-block

None. An old waiting item is not tried again; its result was thrown away before.

### 2. Under-block

The summary of a whole session that was written before the second try does not gain the late note. The note itself is there and is found by a search.

### 3. Level-of-abstraction fit

Simplest sound route: the first try already did everything right, so the second one uses it. Saving in the second try separately would be a second copy that drifts.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the notes are written by the server from the activity of any session.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The late note carries the time of the activity, so it stands in the right place among the others. The names found in it go the same way into the memory of facts as on the first try. Only the waiting list calls the second try.

### 6. External surfaces

None. The count of new notes in the look at the activity now includes the ones of a second try.

### 7. Multi-machine posture

Each machine summarises the sessions that run on it and keeps its own waiting items, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Late notes are kept. That they appear is checked after the release on an agent with waiting items. One report (a82f5322) of 25 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the same tries run as before.

### Evidence pointers

tests/unit/SessionActivitySentinel-entity-extraction.test.ts. One report (a82f5322) of 25 December 2026.

### Seen before

- **Searched:** the history of both files, every caller of the waiting list, and open changes that touch either file.
- **Found:** a change of 5 December 2026 keeps an unchanged session from being summarised again, and one of 24 December (#5148) reads the notes without making the server wait. Neither touches the second try, which has thrown its result away since it was written.
- **Differs:** no second copy of the saving code is added; the second try now uses the first one's.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new tests fail, joined with main. The reader reads the code and runs no tests; the runs are separate.
- **Is it claimed that late notes are kept before anybody saw it on a running agent?** The words say what the tests show. The look at a running agent comes after the release and is written down as such in the conclusion.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code and gave no solution. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. Both tries go through one function; it saves the note with the window of the activity.
2. A stop between saving and tidying up is found by the window: no second call and no second note.
3. On the first path nothing changes: a note that exists is not asked for again, a failed window is tried again at the next look, and only the last failure puts the text aside.
4. Old items without a window stay. That is bounded, because no new item of that kind is written.

Tier 1. Runtime file: src/monitoring/SessionActivitySentinel.ts and src/memory/EpisodicMemory.ts. Test file: tests/unit/SessionActivitySentinel-entity-extraction.test.ts.

- **Harm removed.** When the summary of a piece of session activity fails, its text is put aside for a second try. When that second try succeeded, the finished summary was saved nowhere: the waiting text was removed, the model call was paid, and the memory of that piece of work was gone. One report of 25 December 2026. On the agent where this was checked, 41 waiting folders were emptied on 22 December; how many of them by success is not recorded.
- **Smallest change.** The waiting item keeps the time window, the session name, the topic and the end mark. First and second try go through the same code, which saves the summary and the names found in it.
- **Left out on purpose.** The number of tries and the pauses between them, the summary of a whole session that was already written, and waiting items of the old kind. Those carry no time window. They stay where they are, are not tried again, and no time is made up for them.
- **Over-block and under-block.** Nothing is held back that was saved before. Old waiting items without a time window are no longer tried; before, their result was thrown away anyway.
- **Failure.** If the second try fails again, it counts as before, and after the last one the item is removed. If the server stops between saving and tidying up, the note is found by its window and not written twice.
- **Does the server wait?** No more than before. One small file is read for each waiting item, and one look for an existing note comes before the model call.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine summarises the sessions that run on it and keeps its own waiting items, as before.
- **External surfaces.** None. The count of new notes in the look at the activity now includes the ones of a second try.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of both files, every caller of the waiting list, and open changes that touch either file.
- **Found:** a change of 5 December 2026 keeps an unchanged session from being summarised again, and one of 24 December (#5148) reads the notes without making the server wait. Neither touches the second try, which has thrown its result away since it was written.
- **Differs:** no second copy of the saving code is added; the second try now uses the first one's.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new tests fail, joined with main. The reader reads the code and runs no tests; the runs are separate.
- **Is it claimed that late notes are kept before anybody saw it on a running agent?** The words say what the tests show. The look at a running agent comes after the release and is written down as such in the conclusion.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the notes are written by the server from the activity of any session.
