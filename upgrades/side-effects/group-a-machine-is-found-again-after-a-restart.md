# Side-Effects Review — Group: a machine is found again after a restart, and four small things work as they should

**Version / slug:** `group-a-machine-is-found-again-after-a-restart`

**Change class:** correction — corrects: observed: on 25 December 2026 a restarted machine answered nobody for eight minutes, because its server had started before its private network and announced only its home address; reported once on 27 November 2026 and repeated on 25 December 2026 with a made-up job: a note of 3,000 letters was gone from the run record; a check mistook the name of a file in a delivery receipt for an internal job name and held back the message, reported on 10 December 2026; from 23 November to 8 December 2026 the check of the capability map reported the same change in every run, although nobody had changed a file; on a page with seven tab controls of its own, the browser script for Linux refused every command, although the window had one browser tab, reported on 19 December 2026 — surface: how the computers of one agent find each other after a restart and the note a job leaves for its next run and a receipt can include the delivery filename without triggering this particular warning and what an agent answers when it is asked which of its parts were changed and the browser helper for Linux

1. **Harm, one per member:** (1) A computer tells the others its addresses once, when its server starts. On 25 December 2026 one was restarted, and its server was up before its private network, so it announced only the address of its home network. The others held it for dead for eight minutes, until it was repaired by hand. (2) A job can leave a note for its next run. The record of a run may take 2,048 bytes. When it was larger, the note was dropped whole, and the next run was handed an older note as if it were the last one. Reported once on 27 November 2026 and repeated on 25 December 2026 with a made-up job. (3) A check mistook the name of a file in a delivery receipt for an internal job name and held back the message. Reported on 10 December 2026. (4) From 23 November to 8 December 2026 the check of the capability map reported the same change in every run, although nobody had changed a file. An agent had a hook of its own with the same name as a built-in one, and the map kept one entry for both. A real change is hard to see beside a report that never ends. (5) On 19 December 2026 an agent on Linux could not work on a page at all. The page draws seven tab controls of its own, and the browser script took them for browser tabs. It refuses a window with more than one tab, so it refused every command.
2. **Smallest change:** (1) If one of its own addresses is missing at the start, the server looks every 30 seconds whether it is there now, announces once more, and stops looking. (2) The note is cut to the longest start that fits, with a mark at its end. If nothing of it fits, the next run gets no note, and never an older one. (3) The complete name of a delivery file is ignored only while the check looks for internal job names. (4) An own hook whose name also exists among the built-in ones gets an id of its own. (5) One line leaves a tab control out of the count when it lies inside a page document that the script has just found.
3. **Left out:** (1) announcing an address that changes later while the server runs, taking back an address that is gone, and any new setting. (2) the limit of 2,048 bytes, the full output of a run, how a note is written, and notes that fit. (3) every other check still sees the original text; other archive names follow the usual rules. (4) every other id, the name, domain and origin of both entries, the check itself, and how often the map is renewed. (5) the refusal of two real browser tabs, of two visible pages and of a second window, every other command, and scrolling, which the same report mentions.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| If one of its own addresses is missing at the start, the server looks until it is there and announces once more | group-a-machine-is-found-again-after-a-restart.md | upgrades/side-effects/a-machine-is-found-again-after-a-restart.eli16.md |
| The note a job leaves for its next run is cut to what fits and never replaced by an older one | group-a-machine-is-found-again-after-a-restart.md | upgrades/side-effects/a-machine-is-found-again-after-a-restart.eli16.md |
| A receipt can name its delivery file without being held as if it named an internal job | group-a-machine-is-found-again-after-a-restart.md | upgrades/side-effects/a-machine-is-found-again-after-a-restart.eli16.md |
| The check of the capability map names the hook that really changed, and reports nothing if none did | group-a-machine-is-found-again-after-a-restart.md | upgrades/side-effects/a-machine-is-found-again-after-a-restart.eli16.md |
| The browser helper for Linux counts only real browser tabs | group-a-machine-is-found-again-after-a-restart.md | upgrades/side-effects/a-machine-is-found-again-after-a-restart.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A delivery file name with a second ending is still open to review. A tab of unknown place still counts and can lead to a needless refusal, which is the safe side.
2. **Under-block:** A computer that never has a private network looks at its own list of networks every 30 seconds for as long as the server runs; it starts no program for that and writes nothing. An address that changes later is still announced only at the next start or after a sleep. What does not fit into the record of a run is not in it. A text that has exactly the form of a delivery file name is passed over by the check for job names only. When a second hook of the same name comes or goes, the check says so once until the map is renewed; that is a real change. No gap is known for the tab controls: a browser tab does not lie inside a page document.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. There is never more than one look at a time: each new announcement ends the older one, and the first find ends it for good. The error text of a run is cut as before, after the note; the mark is written once, also when a record grows later. The look for schedules runs first, and the other checks of a message get it unchanged. The three routes of the capability map show the new id; the saved map is renewed at every start, so no old id is left over. All commands of the Linux script that read or type go through this one function; the scripts for the Mac and for Windows are not touched.
6. **External surfaces:** the other computers of the same agent get the announcement once more; its form is unchanged; the note in the instructions of the next run, in the category report and in the job command; a receipt with the full name of its delivery file is sent; one id in the capability map looks different, and only where two hooks share a name; the browser helper for Linux gives the same answers, and one refusal has become rarer.
7. **Multi-machine posture:** every computer looks after its own addresses and the others read them as before; the other four changes are machine-local by design.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The change is framework-agnostic: which addresses a computer announces is decided by the server alone, the same for claude-code, codex-cli and gemini-cli. The other changes do not depend on the program that runs in a session either.

## Self-action

unbounded-self-action: one timer is added: while an address of its own is missing, the server looks every 30 seconds whether it is there now.

## Tests

- The missing address: without the repair exactly the four planned cases of the two test files fail and the other 53 of that run pass; with it all 124 cases of the ten named files pass (107 unit, 14 integration, 3 end to end), none skipped.
- The long note: without the repair exactly the eight planned of 15 cases fail; with it all 449 cases of the 31 named files pass (342 unit, 95 integration, 12 end to end), none skipped.
- The file name: without the repair exactly the one planned of 24 cases fails; with it all 237 cases of the 12 named files pass (219 unit, 18 integration), none skipped.
- The two hooks of one name: without the repair exactly the four planned of six cases fail; with it all 239 cases of the 10 named files pass (235 unit, 4 integration), none skipped.
- The tab controls: without the repair exactly the two planned of seven cases fail; with it all 642 cases of the 15 named files pass (626 unit, 6 integration, 10 end to end), none skipped. The cases run the shipped script against a made-up window; it was not tried on a real Linux window.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

Four answers or warnings that were wrong or incomplete are right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One new look: while an address of its own is missing, the server reads its own list of networks every 30 seconds. There is never more than one look at a time, it starts no program and asks nobody, and the first find ends it for good. The other four changes add no loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: one for the missing address, with one possible point that is answered in its record, one for the long note, with four possible points, answered in its text; one rest is named: a next run is not told of a note that did not fit at all, one for the file name, with one possible point that is answered in its record, one for the two hooks of one name, with one possible point that is answered in its record, one for the tab controls, with three possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A machine announces an address that comes after its start

- **Harm removed.** Each computer of an agent tells the others under which addresses it can be reached. It does so once, when its server starts, and after a sleep. On 25 December 2026 a computer in another network was restarted at 13:53:20. Its server was up before its private network, so it announced only the address of its home network, which nobody outside can use. The other computers held it for dead from 13:53:02 until it was repaired by hand at 14:01:03. Without the repair it would have lasted until its next start. After a power cut this can happen to every computer at once, and since the same day the conversations of a computer that is silent for 15 minutes are moved to another one.
- **Smallest change.** If one of its own addresses is missing at the start, the server looks every 30 seconds whether it is there now, announces once more, and stops looking.
- **Left out on purpose.** Announcing an address that changes later while the server runs; taking back an address that is gone; and any new setting. No harm from these has been seen.

### Over-block and under-block

A computer that never has a private network looks at its own list of networks every 30 seconds for as long as the server runs. It starts no program for that and writes nothing. The look recognises a private network by the name of its connection, as the first of the two ways at the start does. If a system names it differently, only the start with its second way finds it, as before. An address that changes later is still announced only at the next start or after a sleep.

### Failure modes

If the list of networks cannot be read, the next look tries again. If the announcement fails, it is not repeated until the next start or sleep, as today. Each new announcement ends an older look, so a waiting look never repeats an older public address. An announcement that is already running is not ended: if a waking computer gets a new public address while an older announcement still waits for the program of its private network, at most 3 seconds, the older address could stay until the next start or sleep. This has never been seen. Two announcements of the same addresses write nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, one look at a time, which ends with the first find and is ended by each newer announcement, held by tests in tests/unit/MeshEndpointAdvertiser.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Every computer looks after its own addresses; the others read them as before. It takes effect on a computer when that computer is updated.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the history of the announcement, its design records and open changes that touch the same function.
- **Found:** the design record names the announcement at the start and after sleep as the only two occasions; the look at the connections instead of the program of the private network was added earlier.
- **Differs:** those changes made the reading at the start more reliable. This one covers the case that there is nothing to read yet.

### Constitutional review

One run on this record on 25 December 2026, completed, one possible finding.

- **No Unbounded Loops.** Followed in this way: there is never more than one look at a time, each new announcement ends the older one, and the first find ends it for good. A look reads this computer's own list of networks; it starts no program, asks nobody, and writes nothing. It has no hard end on purpose: a computer whose network returns an hour after a power cut is exactly the case that must be found, and a hard end would bring the harm back. The 30 seconds are chosen against the 15 minutes after which a silent computer's conversations are moved away: thirty looks fit in before that. The honest counterexample is a computer that never has a private network: it looks for as long as the server runs, at the cost of one read of a short list.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 7c1258d2 (note 409fefd9)

**Verdict:** PASS on the code, by reading, on 25 December 2026.

**simplestRobustRoute:** one look at the computer's own list of networks, only while an address is missing, and the announcement that already exists.

1. Holds: the look uses the same two functions as the announcement itself, so what it finds the announcement finds too, and it cannot announce in circles. If only the home address comes, one announcement follows and the look goes on for the private one.
2. Holds: the new addresses really reach the other computers, because the exchange reads the own entry freshly each time.
3. Holds: looking on without end is good enough here; a hard end would bring the harm back.
4. Brought in line after the reading: an announcement already running is not ended by a newer one; the record now says so.

### Framework generality

The change is framework-agnostic: it is about the network of a computer and has no branch on claude-code, codex-cli or gemini-cli.

## Member: A long note for the next run is cut, not dropped

- **Harm:** a job can leave a note for its next run. The record of a run may take 2,048 bytes. When it was larger, the note was dropped whole, and the next run was handed an OLDER note as if it were the last one. Reported once on 27 November 2026. Repeated on 25 December 2026 with a made-up job and a note of 3,000 letters.
- **Smallest change:** the note is cut to the longest start that fits, with a mark at its end. If nothing of it fits, the next run gets no note, and never an older one.
- **Left out on purpose:** the limit of 2,048 bytes, the full output of a run, how a note is written, and notes that fit.

### Summary of the change

When a record is too large, the reflection is dropped before the note, and the note is cut with a mark; an empty stored note ends the search for the last one. Tier 1, the lightest of the review levels: one file, no new data, undone by a revert.

### Decision-point inventory

One: a run whose note did not fit at all hides the older notes.

### 1. Over-block

An empty note left by hand hides the older one.

### 2. Under-block

What does not fit into the record is not in it.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that holds the size of a record, and the one that looks for the last note.

### Framework generality

No difference: the run record is written and read in the same way for a job on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The error text is cut as before, after the note. The mark is written once, also when a record grows later.

### 6. External surfaces

The note in the instructions of the next run, in the category report and in the job command. No route, request format or limit changes.

### 7. Multi-machine posture

No state of its own. Each machine writes its own run records, as before.

### 8. Rollback cost

Revert the commit. Records that were cut stay readable.

### Conclusion

The next run gets the newest note as far as it fits, or none, and never an older one in its place. Tried on 25 December 2026 with a made-up job in plain Node. Before: with a note of 3,000 letters the stored record had no note. After: records of 2,047 and 2,048 bytes; a note exactly at the limit stays whole, one byte more and it is cut; a reflection written later leaves 1,630 of 1,666 letters.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/JobRunHistory-note-cut.test.ts, tests/unit/JobRunHistory-launch-cap.test.ts. Tried on 25 December 2026 with a made-up job in plain Node. Before: with a note of 3,000 letters the stored record had no note. After: records of 2,047 and 2,048 bytes; a note exactly at the limit stays whole, one byte more and it is cut; a reflection written later leaves 1,630 of 1,666 letters.

### Seen before

- **Searched:** both writers of the note, every reader, the tests of the run record, open pull requests and waiting changes.
- **Found:** the error text of a run is already cut to what fits, in the same file; the note uses the same way of measuring.
- **Differs:** no waiting change touches this file.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Why exactly 2,048 bytes (Judgment Within Floors)?** The limit is not from this change. It holds the file of all runs small, and it stays as it is. What changes is that the note uses the room that is there. A summary by a model would cost a call at the end of every long run, and it could leave something out without a sign.
- **Can the cut take the most important sentence (Never Silently Cut)?** Yes, if it stands at the end. The cut is not silent: a line at the end says so, and the next run reads it. Before, everything was gone and an older note stood in its place. The record tells people to put the most important thing first.
- **Is a note that does not fit at all lost without a sign?** The record of that run is marked as shortened, but the next run is not told that there was a note. This happens only when the fixed parts of a record fill it almost alone. It gets no note, and no longer a wrong one. This rest is named here and not solved.
- **Does the note follow a job to another machine?** No, as before. Run records are kept by each machine. This change neither helps nor harms that.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 9a9a1971 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The reflection rightly gives way before the note. The next run works with the note; of the reflection only a preview of 100 letters is read.
2. The cut finds the longest start that fits, never halves a letter, and marks once, also when the record grows later. The limit stays.
3. An older note is never handed over for one that did not fit. A gap is honest, an old note passed as new is not.
4. The changed old case now says what is so.
5. New beside that: an empty note left by hand hides the older one. That is sensible, and the record says it.
6. The planned red run was accepted: exactly eight of nine.

Tier 1. Runtime file: src/scheduler/JobRunHistory.ts. Test file: tests/unit/JobRunHistory-note-cut.test.ts, tests/unit/JobRunHistory-launch-cap.test.ts.

- **Harm removed.** A job can leave a note for its next run. The record of a run may take 2,048 bytes. When it was larger, the note was dropped whole, and the next run was handed an OLDER note as if it were the last one. Reported once on 27 November 2026. Repeated on 25 December 2026 with a made-up job and a note of 3,000 letters.
- **Smallest change.** The note is cut to the longest start that fits, with a mark at its end. If nothing of it fits, the next run gets no note, and never an older one.
- **Left out on purpose.** The limit of 2,048 bytes, the full output of a run, how a note is written, and notes that fit.
- **Over-block and under-block.** Over-block: an empty note left by hand now also hides the older one; before, the older one was handed over. Under-block: what does not fit is not in the record; it stands in the full output of the run, if the run printed it.
- **Failure.** If nothing of the note fits, the next run is told of no note.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state of its own. Each machine writes its own run records, as before.
- **External surfaces.** The note in the instructions of the next run, in the category report and in the job command. No route, request format or limit changes.
- **Rollback.** Revert the commit. Records that were cut stay readable.

### Seen before

- **Searched:** both writers of the note, every reader, the tests of the run record, open pull requests and waiting changes.
- **Found:** the error text of a run is already cut to what fits, in the same file; the note uses the same way of measuring.
- **Differs:** no waiting change touches this file.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Why exactly 2,048 bytes (Judgment Within Floors)?** The limit is not from this change. It holds the file of all runs small, and it stays as it is. What changes is that the note uses the room that is there. A summary by a model would cost a call at the end of every long run, and it could leave something out without a sign.
- **Can the cut take the most important sentence (Never Silently Cut)?** Yes, if it stands at the end. The cut is not silent: a line at the end says so, and the next run reads it. Before, everything was gone and an older note stood in its place. The record tells people to put the most important thing first.
- **Is a note that does not fit at all lost without a sign?** The record of that run is marked as shortened, but the next run is not told that there was a note. This happens only when the fixed parts of a record fill it almost alone. It gets no note, and no longer a wrong one. This rest is named here and not solved.
- **Does the note follow a job to another machine?** No, as before. Run records are kept by each machine. This change neither helps nor harms that.

### Framework generality

No difference: the run record is written and read in the same way for a job on claude-code, codex-cli or gemini-cli.

## Member: A delivery file name is not a job name

- **Harm:** A check mistook the name of a file in a delivery receipt for an internal job name and held back the message. Reported on 10 December 2026.
- **Smallest change:** Ignore the complete delivery filename only while checking for internal job names.
- **Left out on purpose:** Every other check still sees the original text. Other archive names follow the usual rules.

### Summary of the change

After cron detection, B7 masks only a bounded filename with two lowercase words around 64 hexadecimal characters, separated by hyphens and ending in .zip. Equal-length spaces preserve the offsets of nearby matches. Tier 1.

### Decision-point inventory

The words may vary. Both the exact middle length and the boundaries of the complete filename matter.

### 1. Over-block

Adding a second extension still leaves the name open to review.

### 2. Under-block

A string that exactly matches the delivery format gets the exception only in the job name check.

### 3. Level-of-abstraction fit

Simplest sound route: The job name check is where the extension was lost.

### Framework generality

The same message check applies regardless of which program wrote the reply.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Schedule detection runs first. The remaining checks get the unmodified message.

### 6. External surfaces

A receipt can include the delivery filename without triggering this particular warning.

### 7. Multi-machine posture

Each machine checks the text it would send. No file is opened or shared.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The exception covers a filename and leaves the rest of the receipt visible. The report of 10 December 2026 described a delivery receipt held back because the included filename resembled an internal label.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/unit/GateSignalDetectors.test.ts. The report of 10 December 2026 described a delivery receipt held back because the included filename resembled an internal label.

### Seen before

- **Searched:** I checked the reported example, the review used when a second reader is unavailable and pending changes to the detector.
- **Found:** The check stops at the dot before the extension. The part it sees looks like an internal job name.
- **Differs:** A short ordinary filename did not cause the same problem. The long delivery name has a specific shape that can be recognized in full.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Should a small check of this kind be able to hold a message at all?** This change does not decide that. The check gives a hint, and the review that sees the whole message makes the decision. Here the hint itself was wrong, because the name of a delivered file is not the name of an internal job. Correcting the hint is the smaller step and leaves the review as it is. A file with a second ending keeps today's treatment, because no such refusal was reported.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at d2155178. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only a complete name is passed over: a small word, 64 characters, a small word and the ending. Longer and shorter names are not.
2. A name in backticks is recognised too; the first version missed that, and the reader found it.
3. The places in the text stay the same, and an internal number beside the name is still found.

Tier 1. Runtime file: src/core/GateSignalDetectors.ts. Test file: tests/unit/GateSignalDetectors.test.ts.

- **Harm removed.** A check mistook the name of a file in a delivery receipt for an internal job name and held back the message. Reported on 10 December 2026.
- **Smallest change.** Ignore the complete delivery filename only while checking for internal job names.
- **Left out on purpose.** Every other check still sees the original text. Other archive names follow the usual rules.
- **Over-block and under-block.** Names outside the exact format can still trigger review.
- **Failure.** An incomplete name stays subject to the original rule.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks the text it would send. No file is opened or shared.
- **External surfaces.** A receipt can include the delivery filename without triggering this particular warning.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I checked the reported example, the review used when a second reader is unavailable and pending changes to the detector.
- **Found:** The check stops at the dot before the extension. The part it sees looks like an internal job name.
- **Differs:** A short ordinary filename did not cause the same problem. The long delivery name has a specific shape that can be recognized in full.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Should a small check of this kind be able to hold a message at all?** This change does not decide that. The check gives a hint, and the review that sees the whole message makes the decision. Here the hint itself was wrong, because the name of a delivered file is not the name of an internal job. Correcting the hint is the smaller step and leaves the review as it is. A file with a second ending keeps today's treatment, because no such refusal was reported.

### Framework generality

The same message check applies regardless of which program wrote the reply.

## Member: Two hooks of one name are kept apart

- **Harm:** from 23 November to 8 December 2026 the check of the capability map reported the same change in every run, although nobody had changed a file. An agent had a hook of its own with the same name as a built-in one, and the map kept one entry for both. A real change is hard to see beside a report that never ends.
- **Smallest change:** an own hook whose name also exists among the built-in ones gets an id of its own, hook:custom/NAME.
- **Left out on purpose:** every other id, the name, domain and origin of both entries, the check itself, and how often the map is renewed.

### Summary of the change

CapabilityMapper gives a hook in hooks/custom the id hook:custom/FILE when hooks/instar/FILE exists; otherwise the id stays hook:FILE. The link to a finished evolution proposal falls back to hook:FILE for such a hook. The id depends on the file being there, not on the order of reading. Tier 1.

### Decision-point inventory

None. The map informs and decides nothing.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

When a second hook of the same name comes or goes, the check says so once until the map is renewed. That is a real change.

### 3. Level-of-abstraction fit

Simplest sound route: the place that gives a hook its id, because everything after it, saving, comparing and showing, uses the id.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The map reads the same two folders.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The routes /capability-map, /capability-map/drift and /capability-map/refresh show the new id. The server renews the saved map at every start, so no old id is left over.

### 6. External surfaces

One id in GET /capability-map and GET /capability-map/drift looks different, and only where two hooks share a name. No new route, no setting and no new stored field.

### 7. Multi-machine posture

Each machine maps the hooks on its own disk, as before. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. The server renews the saved map at its next start.

### Conclusion

Two hooks of one name are two entries, and the check reports real changes only. On 25 December 2026, outside the test runner, with two made-up hooks of one name and no edit: the old mapper reported a change at every check, the new one none.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The server renews the saved map at its next start.

### Evidence pointers

tests/unit/capability-mapper-same-hook-name.test.ts. On 25 December 2026, outside the test runner, with two made-up hooks of one name and no edit: the old mapper reported a change at every check, the new one none.

### Seen before

- **Searched:** the mapper, its tests, the routes that use it, open changes and changes not yet landed in the same file.
- **Found:** built-in and own hooks already lie in two folders; only the id left the folder out.
- **Differs:** no earlier change touches the id of a hook.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Verify the State, Not Its Symbol.** Can a finished proposal that names hook:FILE be tied to the wrong one of the two hooks? It can not reach the built-in one: an entry that the list of built-in parts knows is settled one step earlier, before proposals are looked at. So the proposal can only belong to the own hook. This was so before the change too, because the own hook had exactly this id. Without the fallback a true link would be lost. A proposal written from now on can name hook:custom/FILE and is found first.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The new id depends on whether the built-in file exists, not on the order of reading. Every other id stays, so no agent sees a wave of changes.
2. A real edit names the edited hook only.
3. A finished proposal still finds its hook.
4. After the update the check may name the pair once if somebody asks before the server has saved the map at its start.

Tier 1. Runtime file: src/core/CapabilityMapper.ts. Test file: tests/unit/capability-mapper-same-hook-name.test.ts.

- **Harm removed.** From 23 November to 8 December 2026 the check of the capability map reported the same change in every run, although nobody had changed a file. An agent had a hook of its own with the same name as a built-in one, and the map kept one entry for both. A real change is hard to see beside a report that never ends.
- **Smallest change.** An own hook whose name also exists among the built-in ones gets an id of its own, hook:custom/NAME.
- **Left out on purpose.** Every other id, the name, domain and origin of both entries, the check itself, and how often the map is renewed.
- **Over-block and under-block.** None. The map refuses nothing.
- **Failure.** If the built-in hook can not be found, the own one keeps the plain id, as before.
- **Does the server wait?** One more look per own hook whether a file of that name exists among the built-in ones, while the map is built.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine maps the hooks on its own disk, as before. Nothing is sent to another machine.
- **External surfaces.** One id in GET /capability-map and GET /capability-map/drift looks different, and only where two hooks share a name. No new route, no setting and no new stored field.
- **Rollback.** Revert the commit. The server renews the saved map at its next start.

### Seen before

- **Searched:** the mapper, its tests, the routes that use it, open changes and changes not yet landed in the same file.
- **Found:** built-in and own hooks already lie in two folders; only the id left the folder out.
- **Differs:** no earlier change touches the id of a hook.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Verify the State, Not Its Symbol.** Can a finished proposal that names hook:FILE be tied to the wrong one of the two hooks? It can not reach the built-in one: an entry that the list of built-in parts knows is settled one step earlier, before proposals are looked at. So the proposal can only belong to the own hook. This was so before the change too, because the own hook had exactly this id. Without the fallback a true link would be lost. A proposal written from now on can name hook:custom/FILE and is found first.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The map reads the same two folders.

## Member: Tab controls of a page are not browser tabs

- **Harm:** on 19 December 2026 an agent on Linux could not work on a page at all. The page draws seven tab controls of its own, and the browser script took them for browser tabs. It refuses a window with more than one tab, so it refused every command.
- **Smallest change:** one line leaves a tab control out of the count when it lies inside a page document that the script has just found.
- **Left out on purpose:** the refusal of two real browser tabs, of two visible pages and of a second window, every other command, and scrolling, which the same report mentions.

### Summary of the change

frame_and_document in x-drive.py drops each PAGE_TAB for which self.inside(tab, document) is true for one of the page documents it has just collected, before it checks for more than one tab. The declaration of blocking scripts carries the new hash of the file. Tier 1.

### Decision-point inventory

One, already there: the script refuses a window with more than one browser tab. It now counts more exactly and blocks nothing new.

### 1. Over-block

A tab of unknown place still counts and can lead to a needless refusal. That is the safe side.

### 2. Under-block

None known. A browser tab does not lie inside a page document.

### 3. Level-of-abstraction fit

Simplest sound route: the function that finds the window and its page, because it already holds both lists and every reading and typing command goes through it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. All use the same script.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

All commands that read or type go through this function. The scripts for the Mac and for Windows are not touched.

### 6. External surfaces

The command line of the browser helper gives the same answers; one refusal has become rarer. No new route, no setting and no stored data.

### 7. Multi-machine posture

The script runs on the machine whose browser it drives, and only there. It is written anew on every machine with each update.

### 8. Rollback cost

Revert the commit. The next update writes the earlier script again. Nothing is stored.

### Conclusion

In the trial with a made-up window a page with tabs of its own is no longer refused, and two browser tabs are refused as before. The first use on a real Linux window is still to come. On 25 December 2026, outside the test runner: the old script refused both pages with tab controls, the new one reads them, and every refusal that has to stay stayed. It was not tried on a real Linux window.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Installed copies are always written anew on the next update.

### Evidence pointers

tests/unit/normal-chrome-linux-tabs.test.ts. On 25 December 2026, outside the test runner: the old script refused both pages with tab controls, the new one reads them, and every refusal that has to stay stayed. It was not tried on a real Linux window.

### Seen before

- **Searched:** the script, its earlier changes, its tests, open changes and changes not yet landed in the same file.
- **Found:** the script already has a way to ask whether something lies inside a document, limited to 500 steps. The new line uses it.
- **Differs:** the change the reporter made at home also left out a tab whose place could not be found out. This one keeps counting it.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

An earlier run on the same day gave three points as well. One of them was right and changed the text: the conclusion now says only what the trial has shown, and that the first use on a real Linux window is still to come.

- **Judgment Within Floors.** The limits of one tab, one visible page and one window were there before and are not changed. The outer reason is that the script types into the window without a person beside it, and with two candidates it could type into the wrong one unseen. This change only removes a case in which that limit was applied to something that is no browser tab.
- **Verify the State, Not Its Symbol.** The way up has had its bound of 500 steps before; without a bound a page whose tree runs in a circle would hold the script for ever. An interrupted way is not taken as proof of anything: such a tab is counted, exactly as every tab was counted before. The change can only make refusals rarer.
- **Signal vs. Authority.** A tab of unknown place counts towards the refusal also for reading. That is how it was, and it is the safe side: a reading of the wrong page would steer the next click. A wrong refusal costs one more try. The reader of this change was asked exactly this and answered the same.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. A tab of unknown place must still count. A wrong refusal costs one try; a wrong reading would make the agent type into the wrong tab, and nobody would see it. The same holds for a tab in one of the documents of the browser itself.
2. The way up is limited to 500 steps and answers "not inside" when it breaks off.
3. Only page documents the function has just found count. A frame inside a page is covered by the way up.
4. The renewed content hash is that of the changed file.
5. The change was not tried on a real Linux window.

Tier 1. Runtime file: src/templates/scripts/browser/x-drive.py; scripts/blocking-decision-surfaces-baseline.json holds the new content hash of that script. Test file: tests/unit/normal-chrome-linux-tabs.test.ts.

- **Harm removed.** On 19 December 2026 an agent on Linux could not work on a page at all. The page draws seven tab controls of its own, and the browser script took them for browser tabs. It refuses a window with more than one tab, so it refused every command.
- **Smallest change.** One line leaves a tab control out of the count when it lies inside a page document that the script has just found.
- **Left out on purpose.** The refusal of two real browser tabs, of two visible pages and of a second window, every other command, and scrolling, which the same report mentions.
- **Over-block and under-block.** Less over-blocking: a page with tab controls is no longer refused. A tab whose place is unknown still leads to a refusal.
- **Failure.** If the way up from a tab breaks off or does not end after 500 steps, the tab counts, and the script refuses as before.
- **Does the server wait?** None. The script runs as a program of its own.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The script runs on the machine whose browser it drives, and only there. It is written anew on every machine with each update.
- **External surfaces.** The command line of the browser helper gives the same answers; one refusal has become rarer. No new route, no setting and no stored data.
- **Rollback.** Revert the commit. The next update writes the earlier script again. Nothing is stored.

### Seen before

- **Searched:** the script, its earlier changes, its tests, open changes and changes not yet landed in the same file.
- **Found:** the script already has a way to ask whether something lies inside a document, limited to 500 steps. The new line uses it.
- **Differs:** the change the reporter made at home also left out a tab whose place could not be found out. This one keeps counting it.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

An earlier run on the same day gave three points as well. One of them was right and changed the text: the conclusion now says only what the trial has shown, and that the first use on a real Linux window is still to come.

- **Judgment Within Floors.** The limits of one tab, one visible page and one window were there before and are not changed. The outer reason is that the script types into the window without a person beside it, and with two candidates it could type into the wrong one unseen. This change only removes a case in which that limit was applied to something that is no browser tab.
- **Verify the State, Not Its Symbol.** The way up has had its bound of 500 steps before; without a bound a page whose tree runs in a circle would hold the script for ever. An interrupted way is not taken as proof of anything: such a tab is counted, exactly as every tab was counted before. The change can only make refusals rarer.
- **Signal vs. Authority.** A tab of unknown place counts towards the refusal also for reading. That is how it was, and it is the safe side: a reading of the wrong page would steer the next click. A wrong refusal costs one more try. The reader of this change was asked exactly this and answered the same.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. All use the same script.
