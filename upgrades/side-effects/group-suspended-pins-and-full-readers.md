# Side-Effects Review — Group: a suspended pin keeps no conversation down, and the source readers read everything

**Version / slug:** `group-suspended-pins-and-full-readers`

**Change class:** correction — corrects: observed: on 26 and 27 December 2026 the restart of a working conversation was refused twice because of a pin that had been suspended since November; on 26 December 2026 the source had grown to 62.65 MiB, and three readers stop without a word at 64 MiB; on 26 December 2026 a finished change was refused because one new import had moved a note in the server file out of the part a check reads — surface: a conversation after a restart of your computer and the reports on which rules are guarded and the check that a file names the rule that governs it

1. **Harm, one per member:** (1) A conversation can be pinned to one computer. When that computer goes away and another one takes over, the pin is suspended. The restart of a stopped conversation ignored that: on 26 and 27 December 2026 one working conversation was refused twice, in the name of a computer that was away, and stayed stopped until somebody set the pin anew. (2) Three readers look through the whole source for the names of guards and stop without a word after 64 MiB. On 26 December 2026 the source stood at 62.65 MiB and would have crossed that in the first days of January. From then on a guard whose name stands only in the unread files would have counted as missing, and nobody would have been told. (3) A check reads the first 4,000 characters of a file and looks for a note there. In the server file the note stood behind the imports, at character 3,883, so one more import moved it out. On 26 December 2026 a finished change was refused for that.
2. **Smallest change:** (1) One condition in the function that refuses, and one line that hands it the state the server already computes. (2) The limit goes to 256 MiB, it counts bytes instead of characters, and a reader that stops says so once. (3) Five lines of comment move to the top of the file.
3. **Left out:** (1) The start of new sessions for incoming messages, which also reads the pin and where no harm was seen. Pins are neither rewritten nor removed. (2) What is looked for, how it is judged, and the size of the source itself. (3) The text of the note, the check and its limit, and every line of code.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A pin that is awake and another computer that owns the conversation still refuse the start | group-suspended-pins-and-full-readers.md | upgrades/side-effects/suspended-pins-and-full-readers.eli16.md |
| What the readers look for and how they judge stay as they are | group-suspended-pins-and-full-readers.md | upgrades/side-effects/suspended-pins-and-full-readers.eli16.md |
| No line of code changes | group-suspended-pins-and-full-readers.md | upgrades/side-effects/suspended-pins-and-full-readers.eli16.md |

Two members, the one about the suspended pin and the one about the note, both change src/commands/server.ts: one adds a line in the middle of the start, the other moves a comment to the top. The third member shares no file with them. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or measured, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** In the first moments after a start the part that knows suspended pins is not there yet; such a try is refused as before and tried again.
2. **Under-block:** If the pinned computer comes back in the same moment and starts the conversation itself, two sessions are possible for a short time, as for every conversation that was taken over. A reader that stops at the new limit still counts unread names as missing, but now says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The one refusal that changes refuses one case less, and none more. See docs/signal-vs-authority.md.
5. **Interactions:** two members change the server file in different places, and no member reads what another one writes. The owner is asked first and then the pin, as before; both are asked again right before the start. The three readers keep the same limit, and one test compares the two that grade a guard. An import that is added later no longer moves the note.
6. **External surfaces:** The restart request answers with success instead of a refusal in this one case.
7. **Multi-machine posture:** the state of a pin is read at the moment of the question from what the machines already share; nothing new is sent. The other two members concern the source of one checkout.
8. **Rollback cost:** revert the commit, or one member's files. No stored form changes and nothing has to be repaired.

## Framework generality

Where a conversation may start does not depend on the program that runs in it: the same for claude-code, codex-cli and gemini-cli. The other two changes concern the source and no session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The pin: without the repair 10 of 11 cases of the changed test file pass and exactly one fails; with it, joined with main, all 286 cases of the 19 named files pass (225 unit, 57 integration, 4 end to end).
- The readers: the new test on the old readers passes in 17 of 18 cases and exactly one fails; with the repair, joined with main, all 1244 cases of the six named files pass.
- The note: a comment moves, so no test can fail without it; the check that refused the other change is part of the run. Joined with main, all 227 unit cases of the 13 named files pass, none skipped.

## 6b. Operator-surface quality

No new text or button. A conversation that stayed silent answers again.

## 6c. Delight the user

A conversation comes back after a restart, and a check that cannot read everything says so.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The restart asks the same two questions as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: three possible points for the restart, all answered in the text, four possible points for the readers, all answered in the text, one point for the note, answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A stopped conversation with a suspended pin starts again by itself

- **Harm and count:** On 26 and on 27 December 2026 one working conversation was refused its restart, with the name of a computer that was away. Its pin had been suspended since November. It would have stayed down at every further try; letters to it were dropped meanwhile.
- **Smallest change:** One condition in the one function that refuses, and one line that hands it the state the reconciler already computes.
- **Left out on purpose:** The admission of new sessions for incoming messages also reads the pin; no harm was seen there. Pins are not rewritten or removed.

### Summary of the change

`deadTopicRefusal` in `src/core/SessionRefresh.ts` asks the recorded owner first and then the pin. A pin that `pinStateOf` reports as suspended is now skipped. `src/commands/server.ts` passes that state in. The restart asks twice, at the beginning and right before it starts; both go through this function.

### Decision-point inventory

One existing decision, whether a stopped conversation may start on this computer. It allows one case more and refuses none more.

### 1. Over-block

None added. If neither owner nor pin can be read, the start is allowed, as before. In the first moments after the server starts, the part that knows about suspended pins is not there yet; the pin then counts as before, that try is refused, and the program that brings sessions back tries again.

### 2. Under-block

If the pinned computer comes back in the same moment and starts the conversation itself, two sessions are possible for a short time. That is the same as for every conversation that was taken over; the usual handover settles it. A new pin set by a person is awake and refuses again.

### 3. Level-of-abstraction fit

Whether a pin is suspended is decided in one place, `claimSuspensionExcludesPin`, through `pinStateOf`. The refusal only asks for the result. No second comparison is written.

### Framework generality

Placement knows nothing of the program that runs in a session. The change holds for each of them.

### 4. Signal and authority

The refusal is the authority and gets a more exact signal. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call.

### 5. Interactions

The program that brings sessions back after a restart sees fewer refusals. The reconciler and the way of incoming messages are unchanged. It follows the earlier correction by which the active owner is asked before the pin; that one left open the case in which no owner is recorded, and this is that case.

A conversation that a person stopped stays stopped. That question is asked by the caller that starts sessions by itself: a session ended on purpose is not handed to this function at all. This change does not touch it. Somebody who asks for the restart by hand gets it, as before.

### 6. External surfaces

The restart request answers with success instead of status 409 in this one case. No page, setting or text changes.

### 7. Multi-machine posture

Read at the moment of the question from the state that the computers already share. Nothing is sent. On a single computer there is no such pin and nothing changes.

### 8. Rollback cost

Revert the commit. No migration, no state repair.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

### Evidence pointers

tests/integration/session-refresh-dead-topic-route.test.ts, case "restarts an unowned conversation whose remote pin is suspended". Fails without the change (409 instead of 200).

### Constitution check

One run on 27 December 2026 on the final text. Three possible points, none changes the program.

- **Ownership-Gated Side Effects.** A conversation without an owner and without a pin was always started here. A suspended pin is the server's own statement that its computer is not acting on it, so the case is now treated the same. A remote owner still refuses, and both questions are asked again right before the start.
- **Verify the State, Not Its Symbol.** The case proves the decision, which is what changes. That the start itself brings a session up is proven by the existing cases of the respawner and was seen in use for every other conversation in the same restart.
- **Live-User-Channel Proof Before Done.** After the installation the log of the program that brings sessions back is read at the next restart: no refusal in the name of a suspended pin.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The readers of the source read all of it again

### What this change holds

Harm. Three programs look up in our source whether a named guard exists. Each stops after 64 MiB and says nothing. On 26 December 2026 the source was at 62.65 MiB, a week before at 60.95. Around 1 January the last folders would no longer be read: a guard that is named only there counts as missing, and a good change can be refused for a reason nobody sees.
Smallest change. The limit goes to 256 MiB in all three, counted in bytes, and a search that leaves a file unread prints one warning with the place where it stopped.
Left out. The three programs are not merged into one: the check for pull requests runs without a build and cannot use the compiled one. What is read and how names are matched stays the same.

### Decision points

The class-closure check decides whether a named guard is real. It decides by the same rule as before, on all files instead of the first 64 MiB.

### Over-block and under-block

Before: a guard in the last folders could be called missing, which blocks a good change. After: only a source tree over 256 MiB could still do that, and then a line says so. Nothing passes that did not pass before, except names that are really there.

### Failure modes

A tree far larger than ours takes longer, up to four times the old reading. Ours takes about as long as before, because it was read almost whole. The warning goes to the error output and changes no result.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, a reading limit in a check changes and no action is added.

### Signal vs authority

Signal: the new warning only informs. Authority: the class-closure check keeps the authority it has, with the same rule and full reading.

### Multi-machine posture

machine-local BY DESIGN: each program reads the source folder it runs in and stores nothing. An update replaces the installed package, so every machine gets it and no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. Nothing is stored.

### Seen before

- **Searched:** the limit of 64 MiB in src/ and scripts/, and earlier changes to the three readers.
- **Found:** three readers of src/ with the same silent stop. The other places with this number are output buffers of child programs.
- **Differs:** no earlier change touched the limit.

### Constitutional review

One run on 26 December 2026, 113 standards, four possible findings, each answered:

- **The boundary of 256 MiB is not measured against the server.** True; it is chosen, not measured. It is four times today's source. At the growth of the last week, about 1.7 MiB, it lies more than two years away. A reader that works in pieces would be a larger change for a tree nobody has.
- **Past the limit the answer is still "missing", with only a warning.** True, and named above. It is better than before, when nothing was said, and the direction is the careful one: a guard that was not seen is never called present. Giving the checks a third answer, "not fully read", would change what all their readers expect; it is not needed while the whole source is read.
- **A partly read tree counts as proof of absence.** The same point. This change removes the case for our own source, which was a few days away.
- **Who sees the results.** Unchanged: the audit and the coverage report are read by whoever may read them today, and the check for pull requests by everybody who can read the repository. The new line names a file path of the source and nothing about a person.

### Second-pass review

**simplestRobustRoute** Outcome: the checks see all of our source. Failure prevented: a good guard is called missing because its folder was not read. Simpler route: taking the limit away needs no warning, but the audit runs inside the server, and a gigantic folder would hold it for minutes. Guard: the comparison test of the two graders, with a tiny limit.

**Reviewer:** Ladder Operations, who did not write it, read all four files on 26 December 2026: CODE PASS. No fourth reader of src/ with this limit was found. The third program has no case of its own for the warning; the reader accepted that, because its lines are the same.

## Member: The note on protected folders stands at the top of the server file

- **Harm:** on 26 December 2026 a finished change was refused although nothing was wrong with it. A check reads the first 4,000 characters of the server file and looks for a note there. The note stands behind the imports, so one new import had moved it out of that part. It now stands at character 3,883; the next import would do the same again.
- **Smallest change:** five lines of comment move to the top of the file. No other line changes.
- **Left out on purpose:** the text of the note, the check and its limit, and every line of code.

### Summary of the change

In src/commands/server.ts the comment "Governed by: Avoid TCC-Protected Directories" stands above the first import instead of behind the imports.

### Decision-point inventory

None.

### 1. Over-block

None.

### 2. Under-block

None. The check still refuses a file that loses its note.

### 3. Level-of-abstraction fit

Simplest sound route: the file itself. A longer limit in the check would only delay the same refusal.

### Framework generality

A comment. It has no effect on any framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A change that touches the first lines of the same file can meet it when both are joined. It is then joined with changes that do not.

### 6. External surfaces

None.

### 7. Multi-machine posture

None: nothing that runs changes.

### 8. Rollback cost

Revert the commit.

### Conclusion

A new import in the server file can no longer push the note out of the part that is checked. The file before and after holds exactly the same characters in another order. The note stood at character 3,883 of the 4,000 that are read and now stands at the first. No new test: the check that refused the change on 26 December catches this fault already.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats.

### Evidence pointers

none changed; the check of governing notes that exists is the test. The file before and after holds exactly the same characters in another order. The note stood at character 3,883 of the 4,000 that are read and now stands at the first. No new test: the check that refused the change on 26 December catches this fault already.

### Seen before

- **Searched:** the check, the other files it reads, the open pull requests and the history of the file.
- **Found:** nothing else moves the note.
- **Not a repeat:** earlier changes put their import below the note; that has to be thought of every time.
- **Honest limit:** other long files can meet the same check. Only this one was close to the limit.

### Constitution check

One completed run, 113 standards, one possible point, answered; it led to no change in the code.

- **Should the check read the whole file instead of the first 4,000 characters?** The limit is there so that the note stands where a reader meets it first. A name of an article somewhere in the middle of a long file would count as well if the whole file were read. This change puts the note where the check wants it, and the check stays as strict as it is

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. Five comment lines move to the first line of the file. No other character changes.
2. No new test is right. The check that refused a change on 26 December catches the same fault itself.
3. It does not share a run with a change that touches the first fifty lines of the same file.

Tier 1. Runtime file: src/commands/server.ts. Test file: none changed; the check of governing notes that exists is the test.

- **Harm removed.** On 26 December 2026 a finished change was refused although nothing was wrong with it. A check reads the first 4,000 characters of the server file and looks for a note there. The note stands behind the imports, so one new import had moved it out of that part. It now stands at character 3,883; the next import would do the same again.
- **Smallest change.** Five lines of comment move to the top of the file. No other line changes.
- **Left out on purpose.** The text of the note, the check and its limit, and every line of code.
- **Over-block and under-block.** Over-block: none. Under-block: none; the check is as strict as before.
- **Failure.** Nothing can fail at run time: a comment moved.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** None: nothing that runs changes.
- **External surfaces.** None.
- **Rollback.** Revert the commit.
- LIVE: It has no behaviour: a comment moved. Nothing is switched.

### Seen before

- **Searched:** the check, the other files it reads, the open pull requests and the history of the file.
- **Found:** nothing else moves the note.
- **Not a repeat:** earlier changes put their import below the note; that has to be thought of every time.
- **Honest limit:** other long files can meet the same check. Only this one was close to the limit.

### Constitution check

One completed run, 113 standards, one possible point, answered; it led to no change in the code.

- **Should the check read the whole file instead of the first 4,000 characters?** The limit is there so that the note stands where a reader meets it first. A name of an article somewhere in the middle of a long file would count as well if the whole file were read. This change puts the note where the check wants it, and the check stays as strict as it is

### Framework generality

A comment. It has no effect on any framework.
