# Side-Effects Review — Group: a restored copy of an agent finds its place, and an idle second test machine says why

**Version / slug:** `group-a-copy-finds-its-place`

**Change class:** correction — corrects: observed: on 25 December 2026 a made-up backup that held only the inside of the folder of an agent was recognised by the setup wizard, and the restore ended there; on 25 December 2026 at 21:17 the second test machine was switched on, three independent changes waited, nothing started, and the log held no line about it — surface: the setup wizard, restoring an agent from GitHub and the log of the test queue, for a second test machine that is switched on

1. **Harm, one per member:** (1) A backup can hold only the inside of the folder of an agent. The setup wizard recognised such a copy, said that it could not put it in place, and stopped. Whoever had lost the old machine had the memory of the agent in hand and could not go on. Shown on 25 December 2026 with a made-up backup. (2) The second test machine was switched on, three independent changes waited, and nothing started. The log held no line about it. The cause was found only by reading the program, and the first machine had to work alone meanwhile. Seen on 25 December 2026 at 21:17.
2. **Smallest change:** (1) The wizard puts the copy into the folder of the agent, as a whole and with its history. The setup then adds settings, a new key and the ordinary instructions if they are missing. (2) While the setting is on and the second machine runs no change, one log line names the reason, and a new line comes only when the reason changes.
3. **Left out:** (1) An agent that is already on the machine, instructions and settings that are there, and how a new agent is made. (2) No message to anybody, no new page or route, no change to what is started or landed, and no repair of the old state by the program.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The setup wizard moves a copy of the inside of an agent folder into its folder, and the setup adds only what is missing | group-a-copy-finds-its-place.md | upgrades/side-effects/a-copy-finds-its-place.eli16.md |
| One log line names the reason, and a new one comes only when the reason changes | group-a-copy-finds-its-place.md | upgrades/side-effects/a-copy-finds-its-place.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An agent of the same name stops the step until another name is given. Nothing is blocked. A line can also be written for the short moment between two runs of the first machine; what it says is true then too.
2. **Under-block:** Additions by hand to the old instructions are only on the old machine; the wizard says so. If the running change is a stacked one, or a waiting one is a repeat, the line names no independent change; that is rare and close enough.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A project that was set up without instructions while an agent lives in it gets the ordinary ones when the setup runs a second time. The reason is worked out from the same readings the queue uses at every step, and nothing reads the line to decide.
6. **External surfaces:** Two steps in the text of the setup wizard, and the setup command for a folder that has an agent but no instructions; One line in the log of the test queue, and one sentence each in the description and its overview.
7. **Multi-machine posture:** a restored agent gets a new machine key and a free port on the machine it is restored on; the machine that leads the test queue writes the line into its own log.
8. **Rollback cost:** revert the commit, or one member's files. No migration: the setup wizard and the setup command run from the installed package. A restored agent stays as it is, and the log line stores nothing.

## Framework generality

The ordinary instructions are written only where claude-code is in use, as before. The keys and the ignore list are the same for codex-cli and gemini-cli. The text of the setup wizard is used by claude-code and Antigravity. The log line has nothing to do with a framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The restored copy: joined with main, all 417 cases of 27 files pass (380 unit, 33 integration, 4 end to end), none skipped; without the repair exactly nine of 43 cases fail.
- The log line: joined with main, 467 of 467 cases pass, none skipped; without the repair seven of 467 fail, all at the missing line.

## 6b. Operator-surface quality

No new button; the text of the setup wizard has new lines in one step.

## 6c. Delight the user

A person who has only a copy of the inside of an agent folder gets the agent back.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The log line is written in an existing step of the queue and starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, both runs completed; every point is answered in the member's record: one run for the restored copy, three points, answered in its record, one run for the log line, two points, none of which led to a change of the program.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A restored copy of an agent is put into its place

- **Harm:** a backup can hold only the inside of the folder of an agent. The setup wizard recognised such a copy, said that it could not put it in place, and stopped. Whoever had lost the old machine had the memory of the agent in hand and could not go on.
- **Smallest change:** the wizard puts the copy into the folder of the agent, as a whole and with its history. The setup then adds settings, a new key and the ordinary instructions if they are missing.
- **Left out on purpose:** an agent that is already on the machine, instructions and settings that are there, and how a new agent is made.

### Summary of the change

Step 2 of the restore moves a state-only copy into the folder of its agent; init writes ordinary instructions for an agent without any, and adds the keys to the ignore list of a restored copy. Tier 1, the lightest of the review levels: nothing is written over, undone by a revert.

### Decision-point inventory

One: whether an agent of that name is already there. The folder is made in a way that fails if it exists.

### 1. Over-block

An agent of the same name stops the step until another name is given.

### 2. Under-block

Additions by hand to the old instructions are only on the old machine.

### 3. Level-of-abstraction fit

Simplest sound route: the step of the wizard that so far stopped, and the setup command it already uses.

### Framework generality

The ordinary instructions are written only where claude-code is in use, as before. The keys and the ignore list are the same for codex-cli and gemini-cli. The restore text is used by claude-code and Antigravity.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A project that was set up without instructions while an agent lives in it gets the ordinary ones when the setup runs a second time.

### 6. External surfaces

Two steps in the text of the setup wizard, and the setup command for a folder that has an agent but no instructions. No route, request format or limit changes.

### 7. Multi-machine posture

The restored agent gets a new machine key and a free port here. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. A restored agent stays as it is.

### Conclusion

An agent whose backup holds only the inside of its folder can be restored, and nothing that is there is written over. Made-up copies in empty folders only, with the ignore list that a real backup uses. No real backup was opened.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/restore-state-only-copy.test.ts, tests/unit/setup-wizard-completeness.test.ts. Made-up copies in empty folders only, with the ignore list that a real backup uses. No real backup was opened.

### Seen before

- **Searched:** the restore steps, every caller of the setup, the update, the tests of both, open pull requests and waiting changes.
- **Found:** no update makes instructions that are missing, so the setup has to.
- **Order:** this stands on the change that keeps a restored agent from being written over, and that one on the change to the greeting after a restore. Other changes touch other places in the same file.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Do agents that exist already get this (migration)?** The wizard and the setup command run from the installed package, so everybody has them with the next update. Nothing in the folder of an agent has to be changed for it: an agent that works has its instructions. Only a copy that was just fetched lacks them, and for that the wizard runs the setup.
- **Was a real restore made through the live wizard?** No, and the record says so. The tests use made-up copies with the ignore list a real backup has, run the very lines of the wizard, and call the real setup. A restore from a real backup would create a second living copy of an agent.
- **Does the restore text reach only two frameworks?** The setup wizard is a conversation that runs in those two, as before this change. The setup command it calls serves all of them, and keys and ignore list are the same everywhere.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 408e6e0f on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The first version was not passed: a made-up ignore list in the test hid that the setup did not keep the keys of the machine out of a restored copy's next backup. The test now uses the list a real backup has, and the setup adds the missing lines.
2. The copy is moved as a whole into a folder that must not exist yet. An agent that is already there is not touched, and the copy goes back to where it was.
3. Instructions and settings that are there stay as they are.
4. Beside that: a project that was set up without instructions while an agent lives in it gets the ordinary ones at a second setup. The record says it.
5. The planned red run was accepted: exactly nine cases in two files.
6. Order of landing: S1178, then S1181, then this change. It replaces a sentence that S1181 puts into the text of the setup wizard, and the test of that sentence with it.

Tier 1. Runtime file: .claude/skills/setup-wizard/SKILL.md, src/commands/init.ts. Test file: tests/unit/restore-state-only-copy.test.ts, tests/unit/setup-wizard-completeness.test.ts.

- **Harm removed.** A backup can hold only the inside of the folder of an agent. The setup wizard recognised such a copy, said that it could not put it in place, and stopped. Whoever had lost the old machine had the memory of the agent in hand and could not go on.
- **Smallest change.** The wizard puts the copy into the folder of the agent, as a whole and with its history. The setup then adds settings, a new key and the ordinary instructions if they are missing.
- **Left out on purpose.** An agent that is already on the machine, instructions and settings that are there, and how a new agent is made.
- **Over-block and under-block.** Over-block: an agent of the same name stops the step until another name is given. Under-block: what was added by hand to the old instructions does not come back.
- **Failure.** If the folder cannot be made, the copy goes back to where it was and nothing is changed. If the settings are still missing afterwards, the wizard stops and says so.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The restored agent gets a new machine key and a free port here. Nothing is sent to another machine.
- **External surfaces.** Two steps in the text of the setup wizard, and the setup command for a folder that has an agent but no instructions. No route, request format or limit changes.
- **Rollback.** Revert the commit. A restored agent stays as it is.

### Seen before

- **Searched:** the restore steps, every caller of the setup, the update, the tests of both, open pull requests and waiting changes.
- **Found:** no update makes instructions that are missing, so the setup has to.
- **Order:** this stands on the change that keeps a restored agent from being written over, and that one on the change to the greeting after a restore. Other changes touch other places in the same file.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Do agents that exist already get this (migration)?** The wizard and the setup command run from the installed package, so everybody has them with the next update. Nothing in the folder of an agent has to be changed for it: an agent that works has its instructions. Only a copy that was just fetched lacks them, and for that the wizard runs the setup.
- **Was a real restore made through the live wizard?** No, and the record says so. The tests use made-up copies with the ignore list a real backup has, run the very lines of the wizard, and call the real setup. A restore from a real backup would create a second living copy of an agent.
- **Does the restore text reach only two frameworks?** The setup wizard is a conversation that runs in those two, as before this change. The setup command it calls serves all of them, and keys and ignore list are the same everywhere.

### Framework generality

The ordinary instructions are written only where claude-code is in use, as before. The keys and the ignore list are the same for codex-cli and gemini-cli. The restore text is used by claude-code and Antigravity.

## Member: The log says why the second test machine starts nothing

### What this change holds

Harm. On 25 December 2026 at 21:17 the second test machine was switched on, three independent changes waited, and nothing started. There was no line in the log. The cause, an old state of a rented pair that was still loaded, was found only by reading the program, and the first machine had to work alone meanwhile.
Smallest change. While the setting is on and the second machine runs no change, one log line names the reason, and a new line comes only when the reason changes.
Left out. No message to anybody, no new page or route, no change to what is started or landed, and no repair of the old state by the program.

### Decision points

None. The line is written after the existing decisions and from the same functions; nothing reads it to decide.

### Over-block and under-block

Nothing is blocked or let through by this. A line can be written for the short moment between two runs of the first machine; it then says that no single run is going, which is true. So with a lane that finds nothing about two lines come per run. If the running change is a stacked one, or a waiting one is a repeat, the line says `no-independent-change`; that is rare and close enough.

### Failure modes

The reason is worked out from the same readings the queue uses at every step. If the setting cannot be read, it counts as off, as today, and nothing is written. A full disk, short memory or a test program of somebody else on the machine has its own line already and is not repeated here.

### Self-action

None. The line is written in the existing step of the queue and starts nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The line comes again only when the reason changes.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

The coordinator writes the line for the one decision it makes for all machines, into its own log, where all other lines of the test queue already are. Nothing is replicated.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the log events of the test queue on main, and the description of the second lane.
- **Found:** `second-lane-green-waits` and `second-lane-green-offered` cover the landing; `local-start-declined`, `memory-hold` and `overlap` cover disk, memory and a foreign test program. Nothing covers the choice of a change.
- **Differs:** this adds only the missing line.

### Constitutional review

One run, 112 standards, two possible findings, none led to a change of the program.

- **Verify the State, Not Its Symbol:** a setting that cannot be read counts as off and gives no line. True, and it is so for every part of this setting today: without it the whole reservation for the first machine is off as well, which is seen at once. The new line answers one question only, why a lane that the program sees as on starts nothing. It makes no claim about a setting the program cannot read.
- **An Instar Agent Always Serves a Team:** the line holds a fixed reason and the name of the machine, no change, no person and no content. It goes into the log of the test queue on the agent's own machine, which has the same readers as before; no page and no route shows it.

### Second-pass review

**simplestRobustRoute** Outcome: whoever switches the second machine on sees at once why it does nothing. Failure prevented: an evening lost to a silent condition. The simpler route, a separate script that checks the conditions from outside, exists and was used the same evening, but it has to be kept in step with the program by hand. Guard: a case for each group of reasons and one that repeats must not add a line.

**Reviewer:** Ladder Operations, who did not write this change, read it in full on 25 December 2026: passed. With the setting off nothing is written; the line stands behind the choice of a change and takes nothing away from it; it leaves the same mark on a change that the choice itself leaves already, and that mark does not touch a change that runs on the first machine. Two remarks on the wording ("each time the reason changes" instead of "once per reason", and the rare stacked case) are taken over.
