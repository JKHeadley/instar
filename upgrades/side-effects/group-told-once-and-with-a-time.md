# Side-Effects Review — Group: a disk shortage is told once at each step, and long waits stand in the log

**Version / slug:** `group-told-once-and-with-a-time`

**Change class:** correction — corrects: observed: one shortage of disk space was told again and again for days, and a failed project check could wait a day without a log entry — surface: the notices about disk space and the automatic retries of project checks and session moves

1. **Harm, one per member:** (1) A person was told for days about a disk that had not changed, and once that uploads are refused when they were not. Who gets such notices stops reading them and then misses the one that matters. (2) A project check could wait a day with no explanation. A failed move of a session could also leave a long gap in the log.
2. **Smallest change:** (1) The machine remembers which step of a shortage a person was already told, and the sentence about refused uploads is read from the free space itself. No new setting. LIVE: on with the installation. (2) The wait is reported where it starts, and the default wait of a project check ends after at most four hours. LIVE: on with the installation.
3. **Left out:** (1) What is cleaned and when, the limits, the setting of the topic, and the page with all figures. No daily reminder is added. (2) After five failed moves of a session the full day of rest stays, because a shorter one moved the same session again and again in a test.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A shortage of disk space is told once at each step and no longer again and again | group-told-once-and-with-a-time.md | upgrades/side-effects/told-once-and-with-a-time.eli16.md |
| The server log says when a failed project check or a failed move of a session can try again | group-told-once-and-with-a-time.md | upgrades/side-effects/told-once-and-with-a-time.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one tells a shortage of disk space once at each step, and one writes into the log when a failed check or move can try again, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the disk notices a revert does. For the long waits a revert does.

## Side-effects questions

1. **Over-block:** A person who forgets the first notice gets no second one while nothing changes. A check can still wait for what it depends on after the time that is shown.
2. **Under-block:** A lost receipt can bring one notice twice. A check without a reader promises no further try.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The change only decides whether a notice is sent. It deletes nothing. No right and no lease changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The cleaning itself keeps its limits and its times. The same lease and the same rights of a session apply.
6. **External surfaces:** Fewer and shorter notices about disk space; One line in the server log when a long wait starts.
7. **Multi-machine posture:** Each machine remembers what was told about its own disk; the one that holds the sending writes the text. The machine that stores a failed check writes the line. Session moves and their lines stay on their machine.
8. **Rollback cost:** revert the commit, or one member's files. The notices repeat again. The older version ignores the two extra fields in the state file. The waits grow up to a day again, without a line. Nothing stored needs a repair.

## Framework generality

The disk watcher is the same for every engine. The waits are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The disk notices, on 28 December 2026: the disk watcher was driven through days of quarter-hour rounds with an invented disk. One shortage brings four notices: start, serious, full and end. All cases pass.
- The long waits, on 28 December 2026: a missing reader, a refused write, an unavailable reader, the private address of a contact, the order of the waits and a hold set by hand were tried, and all cases pass.

## 6b. Operator-surface quality

No page and no route changes for the disk notices; the page of the site about this feature says the new order. No page changes for the long waits.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop is added. A notice that cannot be sent is tried again with growing pauses, as before. No timer is added. In a long outage the tries for one step stay at least four hours apart.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Each cleaning round could send a notice of its own. A wait of up to a day began without a line in the log.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the disk notices; one run for the long waits), every run completed; every point is answered in the member's record: One completed run for the disk notices, eight points, all answered in the record of the change, One completed run for the long waits, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A full disk is told at the start, when it gets worse, and at the end, not again and again

- **Harm:** A person was told for days about a disk that had not changed, and once that uploads are refused when they were not. Who gets such notices stops reading them, and then misses the one that matters.
- **Smallest change:** the machine remembers what a person was already told about this shortage, and the sentence about refused uploads is read from the free space itself. No new setting.
- **Left out on purpose:** what is cleaned and when, the limits, the owner’s own setting of the topic, and the page with all figures. No daily reminder is added.

### Summary of the change

levels.ts: three steps of a shortage, read from the free space alone. DiskSteward.ts: remembers the last step that was told and since when; a round without a worse step is only recorded; the end is told after a day; a waiting notice takes the figures of the moment at every look, gives way to a worse one, and is dropped when nothing new is left to tell; after a whole day better than what was told, the same step can be told again. DiskStewardPoster.ts: the sentence about uploads is read from the free space in the notice; no folder names, no forecast.

### Decision-point inventory

One, by numbers: is the disk in a worse step than the one a person was told? No model is asked.

### 1. Over-block

A long shortage that does not change is told once at each step, not daily. This is on purpose: the notices are meant for the start, the serious step and the end. Two cases go beyond that: that the disk is full, and that a step is told again when things were better for at least a day and then get as bad again. A step that is worse than what was told always goes out, also when an earlier notice is still waiting.

### 2. Under-block

If a notice was sent and its receipt was lost, the same notice can come a second time. A rare double is better than a missing warning.

### 3. Level-of-abstraction fit

Simplest sound route: the disk watcher of each machine, because it alone knows what was already told about its disk.

### Framework generality

No framework difference. The server measures, cleans and sends; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The change only decides whether a notice is sent; it deletes nothing and blocks nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The general rules for notices stand after this and are unchanged. A notice they record quietly does not count as told and is tried again. The cleaning keeps its rounds and its growing pauses.

### 6. External surfaces

No route and no screen changes. The notices in the topic for disk space are shorter: folders are no longer named, and the text says since when space is low. The full list stays in the answer of the existing page.

### 7. Multi-machine posture

Every machine remembers for itself what was told about its own disk; the one that holds the sending writes the text. While versions are mixed, an older sending machine still writes the old text, and an older machine can still ask for a repeat; the sentence about uploads is right as soon as the sending machine is updated.

### 8. Rollback cost

Revert the commit. The two extra fields in the state file are ignored by the older version, which repeats its notices again.

### Conclusion

A person hears about a disk when something about it has changed, and what the notice says is true at that moment. Two small fields more in the state file of each machine. No new reading of the disk.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer is added. The rounds every quarter of an hour exist already. A notice that cannot be sent is tried with growing pauses and dropped after a day, as before. A step is told again only after a whole day without a break in which things were better, so notices for one shortage cannot follow each other round after round.

### Evidence pointers

tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/diskSteward-wholeDisk.test.ts. Two small fields more in the state file of each machine. No new reading of the disk.

### Seen before

- **Searched:** every place that writes, holds back, sends or repeats a notice about disk space, and the tests that name its sentences.
- **Found:** each cleaning round could send a notice of its own. An earlier change made the pauses between them longer but never ended them. The sentence about uploads was tied to a forecast, not to the space that is free.
- **Not a repeat:** the longer pauses stay, now for the cleaning rounds only.
- **Honest limit:** a disk that stays full for a week is said once, not every day. The state can be read at any time. A notice may in rare cases come twice, when it was sent but its receipt was lost. To be looked at after the installation, and entered with an owner in the list of such looks: the first shortage on a machine brings one notice at its start and none for the rounds after it.

### Constitution check

One completed run on the final record on 28 December 2026 at 01:40 Pacific, 113 standards, eight possible points:

- **Something worse inside one step, and the day before a step is told again (Judgment Within Floors, twice):** on purpose. The last step is the line at which uploads are refused; nothing a person could do changes below it, and the page shows the figures at any time. A shorter pause than a day brings back what this change ends: a disk that goes up and down around a line sends notice after notice. A disk that is full again after 23 hours of more room is still being cleaned and stands on the page.
- **A notice is dropped after a day (Accepted Intake Must Drain):** only its old text is dropped, and the step does not count as told. The next round writes a new notice with the figures of that moment, so the warning goes on until it reaches a person.
- **A notice that is recorded quietly is tried again (Capacity Safety):** the pauses grow from 15 minutes to six hours, as before this change, and there is never more than one waiting notice for each machine.
- **The sentence about uploads and a notice that waited (Verify the State, Not Its Symbol):** the point was right and is repaired. A waiting notice now takes the figures of the moment at every look, at least every quarter of an hour and right before each try, and is dropped when nothing new is left to tell. Two new cases show it.
- **A notice can come twice when its receipt is lost (a single machine):** as before this change. On one machine the receipt is given inside the same process; only a stop between sending and noting can repeat it. A rare double was preferred to a lost warning.
- **Who agreed (Attributed Statements):** the sentence was taken out. The paper now says only what the change does.
- **The look afterwards (No Deferrals):** the cases run in this change over days of invented rounds. The look at a first real shortage is entered in the list of looks owed after an installation, with an owner.

### Second-pass review

**Reviewer:** No Security Stalls read the code on 28 December 2026. It did not write the change.

**Verdict:** PASS

1. The first drafts lost a notice in some orders of events: a start notice that is held back while the disk fills up, a cleaning that cannot start on a full disk, a restart during the first cleaning, and an end that was sent without a receipt. Each is repaired and has a case.
2. A notice from long before does not silence a new shortage, and a notice carries the free space after the cleaning.
3. A disk that is full a second time within one shortage, after at least a day with more room, is told again. A change every twelve hours is not.
4. The constitution check found one more order of events: a notice that waited while the disk got better was sent with its old figures. It now takes the figures of the moment.
5. The section about related work in the design page was read again; two rows changed, because this change goes on with that work.
6. No quoted text in another test breaks, and no silent fallback is added.
7. Older cases that change: the case that demanded a repeat every 24 hours goes, because this change ends that repeat. The case of a second quiet shortage that then gets worse also goes; its fault, a real drop that waits behind the long pause, is still caught. This was shown once by a script: with the end of the pause taken out, the case "critical with nothing to clear" turns red; with the check for a worse step taken out as well, the case "a state from before this rule" turns red too. On the real code both are green.

Tier 1. Runtime file: src/monitoring/DiskSteward.ts, src/monitoring/DiskStewardPoster.ts, src/monitoring/diskSteward/levels.ts, docs/specs/disk-steward.md, docs/specs/disk-steward-quiet-repeats.eli16.md, site/src/content/docs/features/disk-steward.md. Test file: tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/diskSteward-wholeDisk.test.ts.

- **Harm removed.** A person was told for days about a disk that had not changed, and once that uploads are refused when they were not. Who gets such notices stops reading them, and then misses the one that matters.
- **Smallest change.** The machine remembers what a person was already told about this shortage, and the sentence about refused uploads is read from the free space itself. No new setting.
- **Left out on purpose.** What is cleaned and when, the limits, the owner’s own setting of the topic, and the page with all figures. No daily reminder is added.
- **Over-block and under-block.** Over-block: a person who forgets the first notice gets no second one while nothing changes. Under-block: a lost receipt can bring one notice twice.
- **Failure.** If a notice cannot be sent, it is tried again, each time with the figures of that moment; after a day the next round writes a new one with the figures of that moment. If the cleaning cannot start because the disk is full, the notice still goes out. If the state file cannot be read, the machine starts without a memory and tells a running shortage once more.
- **Does the server wait?** No.
- **Layer and authority.** None is added. The change only decides whether a notice is sent; it deletes nothing and blocks nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine remembers for itself what was told about its own disk; the one that holds the sending writes the text. While versions are mixed, an older sending machine still writes the old text, and an older machine can still ask for a repeat; the sentence about uploads is right as soon as the sending machine is updated.
- **External surfaces.** No route and no screen changes. The notices in the topic for disk space are shorter: folders are no longer named, and the text says since when space is low. The full list stays in the answer of the existing page.
- **Rollback.** Revert the commit. The two extra fields in the state file are ignored by the older version, which repeats its notices again.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes, holds back, sends or repeats a notice about disk space, and the tests that name its sentences.
- **Found:** each cleaning round could send a notice of its own. An earlier change made the pauses between them longer but never ended them. The sentence about uploads was tied to a forecast, not to the space that is free.
- **Not a repeat:** the longer pauses stay, now for the cleaning rounds only.
- **Honest limit:** a disk that stays full for a week is said once, not every day. The state can be read at any time. A notice may in rare cases come twice, when it was sent but its receipt was lost. To be looked at after the installation, and entered with an owner in the list of such looks: the first shortage on a machine brings one notice at its start and none for the rounds after it.

### Constitution check

One completed run on the final record on 28 December 2026 at 01:40 Pacific, 113 standards, eight possible points:

- **Something worse inside one step, and the day before a step is told again (Judgment Within Floors, twice):** on purpose. The last step is the line at which uploads are refused; nothing a person could do changes below it, and the page shows the figures at any time. A shorter pause than a day brings back what this change ends: a disk that goes up and down around a line sends notice after notice. A disk that is full again after 23 hours of more room is still being cleaned and stands on the page.
- **A notice is dropped after a day (Accepted Intake Must Drain):** only its old text is dropped, and the step does not count as told. The next round writes a new notice with the figures of that moment, so the warning goes on until it reaches a person.
- **A notice that is recorded quietly is tried again (Capacity Safety):** the pauses grow from 15 minutes to six hours, as before this change, and there is never more than one waiting notice for each machine.
- **The sentence about uploads and a notice that waited (Verify the State, Not Its Symbol):** the point was right and is repaired. A waiting notice now takes the figures of the moment at every look, at least every quarter of an hour and right before each try, and is dropped when nothing new is left to tell. Two new cases show it.
- **A notice can come twice when its receipt is lost (a single machine):** as before this change. On one machine the receipt is given inside the same process; only a stop between sending and noting can repeat it. A rare double was preferred to a lost warning.
- **Who agreed (Attributed Statements):** the sentence was taken out. The paper now says only what the change does.
- **The look afterwards (No Deferrals):** the cases run in this change over days of invented rounds. The look at a first real shortage is entered in the list of looks owed after an installation, with an owner.

### Framework generality

No framework difference. The server measures, cleans and sends; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: Explain long waits before another attempt

- **Harm:** A project check could wait a day with no explanation. A failed move of a session could also leave a long gap in the log.
- **Smallest change:** Report the wait where it starts and cap the default delay for a project check at four hours.
- **Left out on purpose:** The fifth failed session move keeps its existing hold. A shorter hold allowed repeated moves of the same session in the convergence test.

### Summary of the change

Explain long retry waits and bound the project delay.

### Decision-point inventory

The move gate and its log share the delay calculation.

### 1. Over-block

A missing reader records the reason without suggesting a retry.

### 2. Under-block

A continually unavailable service may now be checked more often.

### 3. Level-of-abstraction fit

Simplest sound route: The existing timers own the retry decisions.

### Framework generality

A long pause should leave a reason when it starts.

### 4. Signal and authority

The same server lease and session permissions apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The command runner reports whether it stored its failure. The check service writes the line only after a successful record.

### 6. External surfaces

Only the server log changes. No notice is sent.

### 7. Multi-machine posture

The project checker needs a lease and a complete view. The command runner verifies the origin. The machine storing a failed check logs its wait. Session move holds and their logs remain local.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A repeated poll during the same wait produces no new line. At the next natural long wait after installation, compare the retry time in the log with the next attempt and check that polling produces no repeats.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer or recursive work is created. The existing project poll can keep checking a persistent outage. After the initial delays it can try once every four hours for unchanged inputs. The separate session hold limits repeated moves.

### Evidence pointers

tests/unit/MomentumCheckService.test.ts and tests/unit/usage-wall-rescue.test.ts. At the next natural long wait after installation, compare the retry time in the log with the next attempt and check that polling produces no repeats.

### Seen before

- **Searched:** the check service, command runner, session rescue gate and server logger.
- **Who calls it:** the project check timer and the existing session recovery loop.
- **Reused:** the result of storing a check and the same delay calculation used to admit the next move.
- **Not used:** a second timer would add work and could disagree with the existing gates.

### Constitution check

One completed run on 28 December 2026 checked 113 standards and raised four points.

- The four-hour maximum follows the requested automatic retry schedule. During a day-long outage it can produce more checks. A missing reader records its absence once and does not generate retry messages.
- The project timer is a recurring poll. A failed check does not start another timer or enqueue a successor. In a continuing outage, once the maximum is reached, automatic attempts for the same unchanged step are at least four hours apart. They do not cease entirely. An explicit request or a newer measurement can permit an earlier check. The separate session convergence test supports keeping the hold after five failed moves.
- Codex Builder Two owns the installation check in the release follow-up record. Automated cases check the first deadline and duplicate suppression before release.
- The project checker needs its lease and a complete view. The command runner checks the origin. A line follows a stored result. The session log belongs to the machine attempting the move. The change adds no cross-machine delivery and no guarantee of a single log across lease changes.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

The reviewer checked the unchanged session gate and the measured cost of opening it earlier. The second reading confirmed that a missing reader does not promise a retry and that contact addresses stay out of the line.

The original tests ran on the changes based on e670111e. Operations compared the paths and every changed line on 656a0247. The red and fixed changes match, and the base update left all affected files untouched. The whole program passed the type check on the new fix 1326c713 with main f5ac9f20.

Tier 1. Runtime file: src/core/MomentumCheckService.ts, src/core/MomentumCommandRunner.ts and src/core/UsageWallRescue.ts. Test file: tests/unit/MomentumCheckService.test.ts and tests/unit/usage-wall-rescue.test.ts.

- **Harm removed.** A project check could wait a day with no explanation. A failed move of a session could also leave a long gap in the log.
- **Smallest change.** Report the wait where it starts and cap the default delay for a project check at four hours.
- **Left out on purpose.** The fifth failed session move keeps its existing hold. A shorter hold allowed repeated moves of the same session in the convergence test.
- **Over-block and under-block.** A check can still wait for its dependencies even after the displayed time.
- **Failure.** If a result cannot be stored, no wait is announced for it.
- **Does the server wait?** The project delay doubles from thirty minutes up to four hours. The session gate retains its configured hold.
- **Layer and authority.** The same server lease and session permissions apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The project checker needs a lease and a complete view. The command runner verifies the origin. The machine storing a failed check logs its wait. Session move holds and their logs remain local.
- **External surfaces.** Only the server log changes. No notice is sent.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: with the next installation

### Seen before

- **Searched:** the check service, command runner, session rescue gate and server logger.
- **Who calls it:** the project check timer and the existing session recovery loop.
- **Reused:** the result of storing a check and the same delay calculation used to admit the next move.
- **Not used:** a second timer would add work and could disagree with the existing gates.

### Constitution check

One completed run on 28 December 2026 checked 113 standards and raised four points.

- The four-hour maximum follows the requested automatic retry schedule. During a day-long outage it can produce more checks. A missing reader records its absence once and does not generate retry messages.
- The project timer is a recurring poll. A failed check does not start another timer or enqueue a successor. In a continuing outage, once the maximum is reached, automatic attempts for the same unchanged step are at least four hours apart. They do not cease entirely. An explicit request or a newer measurement can permit an earlier check. The separate session convergence test supports keeping the hold after five failed moves.
- Codex Builder Two owns the installation check in the release follow-up record. Automated cases check the first deadline and duplicate suppression before release.
- The project checker needs its lease and a complete view. The command runner checks the origin. A line follows a stored result. The session log belongs to the machine attempting the move. The change adds no cross-machine delivery and no guarantee of a single log across lease changes.

### Framework generality

A long pause should leave a reason when it starts.
