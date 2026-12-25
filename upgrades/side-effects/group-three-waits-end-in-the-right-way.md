# Side-Effects Review — Group: three waits end in the right way

**Version / slug:** `group-three-waits-end-in-the-right-way`

**Change class:** correction — corrects: observed: on 24 December 2026 in 24 hours 63 saves of a small note held the server of an agent with several machines for 49 seconds, up to 4.5 seconds each; between 6 and 24 December 2026 13 test runs failed because a folder was not empty while it was deleted; and on 24 December 2026 releasing a lock was reported as failed although it was free — surface: the replies of an agent with more than one machine, the shared delete of a folder, and the lock before typing into a session

1. **Harm, one per member:** (1) On an agent with several machines, 63 saves of a small note held the server for 49 seconds in 24 hours on 24 December 2026, up to 4.5 seconds each. (2) Between 6 and 24 December 2026, 13 test runs in 10 files failed because a folder was not empty while it was deleted, and six earlier changes each repaired one file. (3) On 24 December 2026 a test run failed because releasing a lock was reported as failed, although the lock was free; in the dispatcher that error replaces the result of an action that has already happened.
2. **Smallest change:** the note about a visit is saved without waiting for the disk to confirm it; each repeat of a folder's deletion lists the folder again; and releasing a lock waits up to two more seconds for the end of a helper that was already ended by force.
3. **Left out:** the archive of lessons itself, which is still confirmed by the disk; more repeats or longer waits; the delete that does not block; any change to taking the lock. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The archive of lessons is still confirmed each time | group-three-waits-end-in-the-right-way.md | upgrades/side-effects/three-waits-end-in-the-right-way.eli16.md |
| The number of repeats and the waits stay as they are | group-three-waits-end-in-the-right-way.md | upgrades/side-effects/three-waits-end-in-the-right-way.eli16.md |
| A failure is reported only if the helper is still there | group-three-waits-end-in-the-right-way.md | upgrades/side-effects/three-waits-end-in-the-right-way.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** in all three the program waited for the wrong thing or gave up in the wrong way, and one test run serves them. Each can be undone alone, because no file is shared.
- **What was tested, and what not:** no separate test run of this group was made before the pull request (no screen), because it is small and its members share no file. For it stand the members' own runs named under Tests, each read by a non-author, and, on the exact joined tree, the types and the tests that touch the changed files. The full test run decides before the landing.
- **Interactions between the members:** none. The note about a visit, the deletion of a folder and the lock before typing are three separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** a folder that cannot be deleted still ends in the same error after ten repeats; a helper that is still there two seconds after it was killed is still a failure.
3. **Level of abstraction:** the delete and the lock are repaired in the shared function, not in the places that call it.
4. **Signal vs authority:** no new authority. What may be deleted and who may take the lock stay unchanged. See docs/signal-vs-authority.md.
5. **Interactions:** a crash right after the note can lose it; then a machine is asked once more than needed.
6. **External surfaces:** no route, page, setting or message changes.
7. **Multi-machine posture:** machine-local by design: each machine keeps its own note of its visits, its own folders and its own locks.
8. **Rollback cost:** revert the commit, or one member's files. Nothing has to be repaired.

## Framework generality

None of the three has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer or job is added. The repeats stay inside one call and keep the limit of ten; the added wait is at most two seconds and happens once.

## Tests

- Note: without the repair exactly one of 35 cases fails; with it all 1329 cases of 18 files pass, none skipped.
- Delete: without the repair exactly one of 31 cases fails on Node 24, the number of repeats. The fault itself was measured on Node 22: the old way failed 5 of 5 times while another process was writing, the new way 0 of 3 times. With the repair 888 unit, 97 integration and 78 end-to-end cases pass, none skipped.
- Lock: without the repair exactly one of 7 cases fails; with it 52 unit and 3 integration cases pass, none skipped.

## 6b. Operator-surface quality

No page, button or message changes.

## 6c. Delight the user

An agent on several machines pauses a little less often.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, for the repeated delete and the bounded wait. Evidence: `tests/unit/SafeFsExecutor.test.ts` makes every removal fail and expects exactly ten calls and then the error; `tests/unit/PhysicalEffectLock.test.ts` holds the real lock with a helper that never ends by itself.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** six earlier changes each repaired one test file that met the delete's fault; none touched the shared delete.
- **Differs:** the shared function is repaired, so the next file does not need its own repair.

## Constitution check

Checked once for each change on 24 December 2026; every possible finding is answered in the member's record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A note about a visit does not wait for the disk

Tier 1. Runtime files: src/core/EvolutionArchive.ts, and one comment in src/core/EvolutionArchiveSync.ts. Test file: tests/unit/evolution-archive.test.ts.

- **Harm removed.** An agent with several machines asks each of them every 15 minutes whether its archive of lessons has grown, and notes twice per visit when it may ask again. Each note was forced through to the disk before the server went on. On 24 December 2026 the record of slow calls held 63 such notes of 250 ms or more in 24 hours, 49 seconds together, the longest 4.5 seconds, and nothing else runs in that time.
- **Smallest change.** The note is written and put in place as before, but the server no longer waits for the disk to confirm it. The archive of lessons is still confirmed each time.
- **Left out on purpose.** The archive itself, which stays fully confirmed because it is memory; its 2 MB rewrite for each closed action; the interval between visits.
- **What a power cut can now cost.** This is the point to look at. The note also counts failed requests, six of which stop the visits to a machine. It is still saved before each request, and a restart or a crash of the server keeps it, because the system holds the written file. Only a power cut or a crash of the whole machine can lose the last seconds. It can also leave the file empty, not only without its last entry. Then the notes and failure counts of all machines are gone: that costs one repeated visit for each machine and up to six more requests to one that keeps failing. The existing tests for a missing, cut off and empty file show that such a file does no harm. The bound can therefore not be escaped by a loop of server restarts, only by repeated power cuts.
- **A failed save still stops the request.** Writing and putting in place throw as before, for example on a full disk, and no request is sent. The existing tests for this are unchanged.
- **The archive.** Same code, same two confirmations (file and folder), same comparison after writing. A test holds this.
- **The specification** docs/specs/evolution-retention-cap-saturation.md stays true: each page is confirmed in the archive before the note moves on, and a stopped machine stays stopped after a restart.
- **Multi-machine posture.** Machine-local on purpose, as before: each machine notes its own visits. The archive the visits carry between machines is unchanged.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair; the file keeps its form.

### Seen before

- **Searched:** landed and open changes on the evolution archive, its peer visits and the freeze list, and docs/specs/evolution-retention-cap-saturation.md.
- **Found:** #5025 moved the note out of the 2 MB archive into a file of its own, so that a visit no longer rewrites the archive. It moved the wait with the note and did not bring it: before, the note was saved with the whole archive and waited for the disk twice as well. An earlier change set the 15 minutes between visits. Both stay.
- **Differs:** what was left is the wait for the disk itself, seen in the record since that change.

### Constitution check

One run, completed, three possible findings.

- **Ordinary bounded operations retain their whole cause at least locally.** The finding assumes that the note can disappear before the request is finished, so that a crash erases it. A crash or restart of the server does not: the note is written and put in place before the request, and a test starts afresh and finds it. Only a power cut of the whole machine can lose the last seconds. The cause of a visit is not kept in this note in any case, only the time of the next one.
- **Self-Hosting.** The finding asks for a detector of a lost note. A missing or damaged file is noticed at the next reading: the visit then happens at once and writes the note anew. That path is older than this change and has its own tests (missing, cut off, wrong shape, empty). A further alarm would report something that repairs itself within one visit.
- **Judgment Within Floors.** The 15 minutes and the six failures are named as retained. They are not part of this change, which moves neither.

### Framework generality

The change is framework-agnostic: it saves a file of the server and has no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** an agent with several machines asks each of them every 15 minutes whether its archive of lessons has grown, and notes twice per visit when it may ask again. Each note was forced through to the disk before the server went on. On 24 December 2026 the record of slow calls held 63 such notes of 250 ms or more in 24 hours, 49 seconds together, the longest 4.5 seconds, and nothing else runs in that time.
- **Smallest change:** the note is written and put in place as before, but the server no longer waits for the disk to confirm it. The archive of lessons is still confirmed each time.
- **Left out on purpose:** the archive itself, which stays fully confirmed because it is memory; its 2 MB rewrite for each closed action; the interval between visits.

### Summary of the change

One function gets the choice to wait for the disk or not; the note about a peer visit does not wait. Tier 1.

### Decision-point inventory

None added or changed. Whether a machine may be asked is decided from the same note by the same rule.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

After a power cut each machine can be asked once more than its note would have allowed, a failing one up to six times more. Six failures still stop the visits.

### 3. Level-of-abstraction fit

Simplest sound route: the function that replaces the file exists; only the wait is left out for the file that can be lost.

### Framework generality

The change is framework-agnostic: it saves a file of the server and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

The brake on requests keeps its authority and its numbers. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The record of slow calls keeps its label for this place, so the effect can be read there after the install.

### 6. External surfaces

None.

### 7. Multi-machine posture

Machine-local on purpose, as before: each machine notes its own visits. The archive the visits carry between machines is unchanged.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A visit to another machine no longer holds the server for the sake of a note that may be lost.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the existing bound of six failures and its save before each request stay.

### Evidence pointers

tests/unit/evolution-archive.test.ts

### Seen before

- **Searched:** landed and open changes on the evolution archive, its peer visits and the freeze list, and docs/specs/evolution-retention-cap-saturation.md.
- **Found:** #5025 moved the note out of the 2 MB archive into a file of its own, so that a visit no longer rewrites the archive. It moved the wait with the note and did not bring it: before, the note was saved with the whole archive and waited for the disk twice as well. An earlier change set the 15 minutes between visits. Both stay.
- **Differs:** what was left is the wait for the disk itself, seen in the record since that change.

### Constitution check

One run, completed, three possible findings.

- **Ordinary bounded operations retain their whole cause at least locally.** The finding assumes that the note can disappear before the request is finished, so that a crash erases it. A crash or restart of the server does not: the note is written and put in place before the request, and a test starts afresh and finds it. Only a power cut of the whole machine can lose the last seconds. The cause of a visit is not kept in this note in any case, only the time of the next one.
- **Self-Hosting.** The finding asks for a detector of a lost note. A missing or damaged file is noticed at the next reading: the visit then happens at once and writes the note anew. That path is older than this change and has its own tests (missing, cut off, wrong shape, empty). A further alarm would report something that repairs itself within one visit.
- **Judgment Within Floors.** The 15 minutes and the six failures are named as retained. They are not part of this change, which moves neither.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (messages a44e91fe, code reading of head c243857a on 24 December 2026).

Verdict: PASS. Read completely. The archive of lessons still waits for the disk, with both confirmations; the note about a visit does not. Asked for a sharper sentence, now in the member record: a power cut can leave the note file empty, which costs one repeated visit for each machine and up to six more requests to a failing one. Asked whether #5025 brought the wait or only moved it: it moved it. No file changed on main since the base. The untouched case for the archive and its folder still holds.

## Member: A repeated delete lists the folder again

### What this change holds

Between 6 and 24 December 13 test runs in 10 files failed with "directory not empty" while a folder was being deleted; six pull requests before this one each repaired one file (#1703, #4334, #4742, #4745, #4810, #4978).
The shared delete repeats up to ten times, but Node 22 lists the folder only once and then repeats only the last step. A file written after that listing makes every repeat fail. Now each repeat is a new delete that lists again.
The number of repeats and the waits stay as they are, and a caller's own setting still wins.
Left out: the delete that does not block (Node lists again there by itself, and Node 24 does so everywhere), more repeats, and any change in the ten test files.

### Decision points

None is added. Which paths may be deleted is decided before this step and stays unchanged.

### Over-block and under-block

Nothing more is refused and nothing more may be deleted: the guard for the path runs once before the first try, on the same path as before. The errors that are tried again are the five that Node itself repeats. Any other error, such as a missing permission, is reported at once.

### Failure modes

If something keeps writing without end, the delete gives up after ten tries and about 5.5 seconds, as today, with the same error. In that time the process waits, as today. Files that were added during the delete are removed too; that is what a delete of the whole folder asks for, and it was already so for every file added before the listing.

### Self-action

None. The repeats are bounded: ten at most, inside one call.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, the limit of ten repeats, held by tests/unit/SafeFsExecutor.test.ts.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: it concerns files and processes on the one machine it runs on. Each machine gets it with its update.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the test log since 6 December, the pull requests with this error, and the history of the delete function.
- **Found:** 13 failed runs in 10 files; six pull requests that each repaired one file or raised the limit. #1703 raised the repeats from 3 to 10 and said the deeper repair was still open.
- **Differs:** this repairs the common place, so a new test gets it without doing anything.

### Constitutional review

The review, run once on 24 December 2026 on this record, raised one point. Judgment Within Floors: is a fixed limit of ten repeats justified? The limit exists since July and is not changed here. It is needed because this delete blocks the whole process while it waits, about 5.5 seconds at most. A caller who expects a slower writer can set its own number, or use the delete that does not block.

### Second-pass review

**simplestRobustRoute** Outcome: a folder is deleted as soon as nobody writes into it any more. Failure prevented: all repeats fail on one late file. The simpler route, raising the number of repeats, was taken in July and does not help, because on Node 22 every repeat uses the old list. The other route, giving up Node 22, is a decision of its own and would take a supported version away. Cost: one small loop. Guards: a test with a real second process that writes during the delete, and a test of the limit.

**Reviewer:** Ladder Operations, who did not write this change, read the exact code (9093003d) and passed it on 24 December 2026.

## Member: A lock whose helper was killed is free

### What this change holds

On 24 December a test run failed with "flock helper did not release promptly" and needed a second try. The error comes from the program, not from the test.
A small helper process holds the lock. If it does not end within two seconds it is killed, and the system frees the lock with it. The release still reported a failure. In the dispatcher that error then replaces the result of an action that has already happened.
Now the release waits for the killed helper's end and succeeds. It fails only if the helper is still there two seconds after the kill.
Left out: a longer first wait, any change to taking the lock, and the variant that blocks, which does not report this error.

### Decision points

None is added.

### Over-block and under-block

Nothing more is refused. A release counts as done only when the helper has ended, so the lock is really free. A helper that is still running after the kill is still reported as a failure.

### Failure modes

If the helper survives the kill, the failure comes after four seconds instead of two. A helper that had already been ended by a signal was not recognised and cost the full wait; it now counts as ended at once.

### Self-action

None. One further wait of two seconds at most, once for each release.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, one wait of two seconds for a killed process, held by tests/unit/PhysicalEffectLock.test.ts.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: it concerns files and processes on the one machine it runs on. Each machine gets it with its update.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the test log, the server logs and the history of the lock file.
- **Found:** this error once, in a test run on 24 December; none in the server logs. The file has not changed since September.
- **Differs:** no earlier repair of this place exists.

### Constitutional review

The review, run once on 24 December 2026 on this record, raised one point. Judgment Within Floors: are two seconds before and after the kill justified? The first two seconds exist already and are not changed here; when they are over nothing is lost any more, because the kill frees the lock. The second two seconds are for a process that has already been killed. The system ends such a process at once; one that is still there afterwards is stuck in the system, and then a failure is the true answer.

### Second-pass review

**simplestRobustRoute** Outcome: the release says what is true. Failure prevented: a false failure takes the place of the result of an action that happened. The simpler route, a longer first wait, would only make the false message rarer. Cost: one further wait after the kill. Guard: a test with the real lock and a helper that does not end by itself.

**Reviewer:** Ladder Operations, who did not write this change, read the exact code (e54ab6c1) and passed it on 24 December 2026.
