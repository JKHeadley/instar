# Side-Effects Review — Group: updates, the disk notice and the watchdog give up, ask and interrupt less

**Version / slug:** `group-upkeep-gives-up-asks-and-interrupts-less`

**Change class:** correction — corrects: observed: between 2026-12-11 and 2026-12-24 updates failed nine of nine times on a slow line, thirty-three disk notices offered a cleanup the agent does by itself, and five reports said that the session watchdog interrupts tool servers — surface: updates, the disk notice and the tools of a session

1. **Harm, one per member:** (1) An update has two minutes to download and install; on a slow line that is never enough and every try starts from zero: nine of nine tries in a report of 22 December 2026, while the download alone needed 304 seconds. (2) When a disk gets full, the notice offers the owner a command to clear caches that the automatic cleanup clears by itself: 33 times between 11 and 24 December 2026. (3) The session watchdog takes some tool servers and the Swift language server for stuck commands and interrupts them: five reports between 18 and 24 December 2026.
2. **Smallest change:** (1) The limit is ten minutes instead of two, for the update and for the way back to the version before. (2) The offer comes only where the automatic cleanup is off or only practises. (3) Two more entries in the list of programs that run for long on purpose.
3. **Left out:** (1) the number of tries, the limits of all other steps and a download that continues where it stopped; (2) the cleanup, its schedule, the rest of the notice and the request itself; (3) every other rule of the watchdog, so a hung test run is still stopped.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Ten minutes instead of two, for the update and the way back | group-upkeep-gives-up-asks-and-interrupts-less.md | upgrades/side-effects/upkeep-gives-up-asks-and-interrupts-less.eli16.md |
| The offer comes only where the automatic cleanup does not remove by itself | group-upkeep-gives-up-asks-and-interrupts-less.md | upgrades/side-effects/upkeep-gives-up-asks-and-interrupts-less.eli16.md |
| Two exact entries; a test file with a similar name is still judged | group-upkeep-gives-up-asks-and-interrupts-less.md | upgrades/side-effects/upkeep-gives-up-asks-and-interrupts-less.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three correct the agent's own upkeep by one value, one condition or two list entries, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** an update that really hangs is ended after ten minutes instead of two; a tool server that really hangs is no longer interrupted by the watchdog and ends with its session.
3. **Level of abstraction:** each correction stands where the wrong value, condition or list already was.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none.
6. **External surfaces:** none. One line of the disk notice is missing where it does not apply.
7. **Multi-machine posture:** machine-local by design: an update, a disk and a session each belong to one machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

No member branches on the program that runs a session (claude-code, codex-cli or gemini-cli); the watchdog judges the helper programs of every kind of session by the same list.

## Self-action

unbounded-self-action: no timer, retry or job is added. The watchdog interrupts less.

## Tests

- Slow line: without the repair 28 of 30 cases of the test file pass and exactly the two planned fail; with it all 1696 cases of the 46 named files pass, none skipped.
- Disk notice: without the repair 29 of 31 cases of the two test files pass and exactly the two planned fail; with it all 948 cases of the 32 named files pass, none skipped.
- Watchdog: without the repair 22 of 24 cases of the test file pass and exactly the two planned fail; with it all 661 cases of the 31 named files pass, none skipped.

## 6b. Operator-surface quality

One line of the disk notice is left out where the cleanup runs by itself. No new text or button.

## 6c. Delight the user

Updates arrive on a slow line, the owner is not asked to do what the agent does by itself, and a session keeps its tools.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One time limit, one condition and two list entries; no action is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** the three corrections touch a value, a condition and a list that were there before.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, all three runs completed; every point is answered in the member's record: one for the slow line, three for the disk notice and three for the watchdog.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An update finishes on a slow line

- **Harm:** an update has two minutes to download and install the new version. On a slow line the download alone takes longer, and every try starts from zero. So the agent never gets an update again. A report of 22 December 2026 shows nine failed tries out of nine; without the limit the download took 304 seconds there.
- **Smallest change:** the limit is ten minutes instead of two, as one named value for the update and for the way back to the version before.
- **Left out on purpose:** the number of tries, the limits of all other steps, the limit of the update request, a download that continues where it stopped, and a download shared by several agents.

### Summary of the change

The download and installation of an update has ten minutes instead of two. Tier 1, one value in one runtime file.

### Decision-point inventory

None added. One fixed limit has a new value.

### 1. Over-block

None. Fewer updates are cut off, none more.

### 2. Under-block

A hanging download is noticed after ten minutes instead of two.

### 3. Level-of-abstraction fit

Simplest sound route: the limit stands in the part that runs the installation. A limit that looks at progress, or a download that continues, would need a new mechanism, and the reported line does not need it.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns the update of the program and no session program.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The request for an update keeps its 15 minutes; one whole try fits into it. Nothing else was worked out from the old value, checked by the project that looks after updates.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine updates its own copy, as before. A roll-out over several machines waits 14 minutes for one of them, so one whole try fits there too.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A slow line no longer keeps an agent on its old version for ever. That no such report comes from a version with this change is checked after the release. One report (b0b23d08) of 22 December 2026 with nine failed tries in three rounds, and a measured download of 304 seconds for 51 MB on the same line.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; repeated downloads from zero fall away.

### Evidence pointers

tests/unit/update-checker-apply.test.ts, and the report.

### Seen before

- **Searched:** the history of src/core/UpdateChecker.ts, everything that relies on the 120 seconds, and open changes that touch the file.
- **Found:** a change of 1 December 2026 (#4163) made the limits of the update steps hard, so that a frozen server cannot stretch them. The request for an update has 15 minutes, a value that was worked out from the 120 seconds.
- **Differs:** the limit stays hard, only its value changes. Ten minutes were chosen because one whole try then still fits into the 15 minutes of the request.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Would it not be better to tell a slow download from a hanging one?** Yes, that would be the better limit. It needs a new part that watches the progress of a foreign program. The one line that was reported needs about five minutes, so ten are enough for it. If a report shows a line that needs more, watching the progress is the next step, not a still higher number. The fixed limit is not new; it only fits now.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change. Safe Build, also separate, checked what relies on the old limit.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. One value is used in two places, the update and the way back. In the middleware only a comment changes.
2. The 15 minutes of the update request hold one whole try: ten for the installation, one for the native rebuild, and the check.
3. The version without the repair differs only in the two source files.
4. What remains is right and stands in the record: three tries can take about 33 minutes.

Tier 1. Runtime file: src/core/UpdateChecker.ts. In src/server/middleware.ts only a comment changes. Test file: tests/unit/update-checker-apply.test.ts.

- **Harm removed.** An update has two minutes to download and install the new version. On a slow line the download alone takes longer, and every try starts from zero. So the agent never gets an update again. A report of 22 December 2026 shows nine failed tries out of nine; without the limit the download took 304 seconds there.
- **Smallest change.** The limit is ten minutes instead of two, as one named value for the update and for the way back to the version before.
- **Left out on purpose.** The number of tries, the limits of all other steps, the limit of the update request, a download that continues where it stopped, and a download shared by several agents.
- **Over-block and under-block.** A line that needs more than ten minutes still fails. That was not reported.
- **Failure.** If all three tries run into the limit, it lasts about 33 minutes instead of 9. A second update is refused as busy in that time, and a caller who waits gets a time-out answer. The agent keeps running on its old version, because the active copy is replaced only after a checked download.
- **Does the server wait?** No. The installation runs as a program of its own beside the server.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine updates its own copy, as before. A roll-out over several machines waits 14 minutes for one of them, so one whole try fits there too.
- **External surfaces.** None. The message about a reached limit names the new number by itself.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of src/core/UpdateChecker.ts, everything that relies on the 120 seconds, and open changes that touch the file.
- **Found:** a change of 1 December 2026 (#4163) made the limits of the update steps hard, so that a frozen server cannot stretch them. The request for an update has 15 minutes, a value that was worked out from the 120 seconds.
- **Differs:** the limit stays hard, only its value changes. Ten minutes were chosen because one whole try then still fits into the 15 minutes of the request.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Would it not be better to tell a slow download from a hanging one?** Yes, that would be the better limit. It needs a new part that watches the progress of a foreign program. The one line that was reported needs about five minutes, so ten are enough for it. If a report shows a line that needs more, watching the progress is the next step, not a still higher number. The fixed limit is not new; it only fits now.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns the update of the program and no session program.

## Member: The disk notice offers only what is left to the owner

- **Harm:** when a disk gets full, the notice offers the owner to write clear disk on, followed by the name of the machine. It does so even where the automatic cleanup runs and clears the same caches by itself. That happened 33 times between 11 and 24 December 2026.
- **Smallest change:** the notice shows this offer only where the automatic cleanup is switched off or only practises. This is the same condition by which the cleanup itself decides whether it may remove anything.
- **Left out on purpose:** the cleanup, its schedule, the rest of the notice, and the request itself: whoever writes it is still served in every mode.

### Summary of the change

The disk notice offers a manual cleanup only where the automatic one is not active. Tier 1, one condition in each of two runtime files, and three pages that describe it.

### Decision-point inventory

One changed: the notice counts the cleanup as active only if it is switched on and does not merely practise.

### 1. Over-block

None. The notice itself still goes out as before.

### 2. Under-block

Where the cleanup is active, caches that lie there until its next run are not named in the notice.

### 3. Level-of-abstraction fit

Simplest sound route: the place that writes the offer asks whether it still has a purpose. The watcher already tells it whether the cleanup is on; it only counted practising as on.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a notice of the server and no session program.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The typed request, the cleanup, its schedule and the levels of the warning are unchanged.

### 6. External surfaces

One line falls away in the disk notice where the automatic cleanup is active. No new text.

### 7. Multi-machine posture

Each machine says in its own notice whether its cleanup is active. The machine that sends the notices uses that word. While machines run different versions, a machine with the older one that only practises can lose the offer; the typed request still works there.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The offer no longer stands where the agent clears by itself. That no such notice comes from a version with this change is checked after the release. Thirty-three notices between 11 and 24 December 2026, counted in the stored messages. Nobody ever answered one with the offered words.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a needless request falls away.

### Evidence pointers

tests/unit/diskSteward.test.ts and tests/unit/diskStewardPoster.test.ts, and the stored notices.

### Seen before

- **Searched:** the history of src/monitoring/DiskStewardPoster.ts and src/monitoring/DiskSteward.ts, and open changes that touch either.
- **Found:** a change of 24 December 2026 (#5095) keeps the automatic cleanup running while the disk is short. Before, it paused, and the offer had a purpose then.
- **Differs:** that change left the offer in the notice. This one removes it where it has lost its purpose.

### Constitution check

One completed run, 112 standards, three possible points. Each is answered here; the code stays.

- **Does a switch prove that the cleanup works?** No. The notice does not claim that. It says how much space is left, and after three weak runs that cleaning does not help enough. Only the offer goes. A person who writes the request would start the same cleanup that the agent starts by itself, so the offer adds no other way to free space.
- **A machine with an older version that only practises can lose the offer.** Right, and accepted: only until it is updated. The notice itself still comes, and the typed request still works there.
- **Was it shown in a real conversation?** Not before the release. The tests render the real notice for every mode. The next notice after the installation is read against this record.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change. Disk Steward, also separate, read the subject.

**Verdict:** PASS from both, on 25 December 2026, by reading. Neither ran tests.

1. The mark is read in two places only, the offer and the last sentence. The status answer still shows on, off and practice mode separately.
2. The offer stays where the cleanup is off or only practises. The typed request does not pass this place and works in every mode.
3. The version without the repair differs only in the two source files.
4. Asked for in the record: the corrected sentence about three weak runs, and the notice that comes above the warning line. Both are there.

Tier 1. Runtime files: src/monitoring/DiskStewardPoster.ts and src/monitoring/DiskSteward.ts. Test files: tests/unit/diskSteward.test.ts and tests/unit/diskStewardPoster.test.ts. Page: site/src/content/docs/features/disk-steward.md. The spec docs/specs/disk-steward.md stays as it is: its sentences on the offer remain true (it comes where cleanup is off, and only when something can be cleared).

- **Harm removed.** When a disk gets full, the notice offers the owner to write clear disk on, followed by the name of the machine. It does so even where the automatic cleanup runs and clears the same caches by itself. That happened 33 times between 11 and 24 December 2026.
- **Smallest change.** The notice shows this offer only where the automatic cleanup is switched off or only practises. This is the same condition by which the cleanup itself decides whether it may remove anything.
- **Left out on purpose.** The cleanup, its schedule, the rest of the notice, and the request itself: whoever writes it is still served in every mode.
- **Over-block and under-block.** Between two automatic cleanups there are up to six hours. In that time caches may lie there and the notice does not name them. The next run takes them.
- **A sentence that comes a little more often.** Where the cleanup only practises and less than half a GiB is left to clear, the notice now ends with the old sentence that nothing here is safe to clear automatically. Before, that sentence came only where the cleanup was off.
- **What the notice no longer covers.** It can also come above the warning line, when the disk is only forecast to fill within days. The cleanup does not run yet then, and the notice no longer offers it. It runs by itself as soon as the line is crossed. If a cleanup fails or npm is busy, the notice still says how little space is left.
- **A correction that came along.** The page on the site said that the cleanup stops after three weak runs. It warns and goes on, and the page says so now.
- **Failure.** Nothing new is read or stored.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine says in its own notice whether its cleanup is active. The machine that sends the notices uses that word. While machines run different versions, a machine with the older one that only practises can lose the offer; the typed request still works there.
- **External surfaces.** One line falls away in the disk notice where the cleanup is active.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of src/monitoring/DiskStewardPoster.ts and src/monitoring/DiskSteward.ts, and open changes that touch either.
- **Found:** a change of 24 December 2026 (#5095) keeps the automatic cleanup running while the disk is short. Before, it paused, and the offer had a purpose then.
- **Differs:** that change left the offer in the notice. This one removes it where it has lost its purpose.

### Constitution check

One completed run, 112 standards, three possible points. Each is answered here; the code stays.

- **Does a switch prove that the cleanup works?** No. The notice does not claim that. It says how much space is left, and after three weak runs that cleaning does not help enough. Only the offer goes. A person who writes the request would start the same cleanup that the agent starts by itself, so the offer adds no other way to free space.
- **A machine with an older version that only practises can lose the offer.** Right, and accepted: only until it is updated. The notice itself still comes, and the typed request still works there.
- **Was it shown in a real conversation?** Not before the release. The tests render the real notice for every mode. The next notice after the installation is read against this record.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a notice of the server and no session program.

## Member: The watchdog leaves tool servers alone

- **Harm:** the session watchdog takes some helpers of a session for stuck commands and interrupts them: tool servers started from a file named mcp-server.js, and the Swift language server. The session loses these tools for the rest of its life. Five reports came in between 18 and 24 December 2026.
- **Smallest change:** two more entries in the list of programs that run for long on purpose: a file named exactly mcp-server with the ending js, mjs, cjs or ts, and sourcekit-lsp.
- **Left out on purpose:** every other rule of the watchdog. A test file named mcp-server.test.ts is still judged, because a hung test run must be stopped.

### Summary of the change

The session watchdog leaves two more kinds of long-running helpers alone. Tier 1, two list entries in one runtime file.

### Decision-point inventory

None added. The existing list of helpers that run long on purpose has two more entries.

### 1. Over-block

None. Fewer programs are interrupted, none more.

### 2. Under-block

A plain mcp-server file that really hangs stays until its session ends. A test file with a similar name is still judged.

### 3. Level-of-abstraction fit

Simplest sound route: the list in this file is the place where the watchdog records which programs run long on purpose. The words mcp anywhere in a command would be too wide, because a hung test of such a server would then never be stopped.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the list looks at the command line of a helper and not at the session program.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

All other steps of the watchdog, its waiting times and its messages are unchanged.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine watches its own sessions with the same list, as before. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The reported helpers are left alone. That no such report comes from a version with this change is checked after the release. Five reports (4cf8f86c, 32bb87ec, aab41aa8, 9b981f48 and ea74570d), received between 18 and 24 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a wrong interruption falls away.

### Evidence pointers

tests/unit/SessionWatchdog-mcp-exclusion.test.ts, and the five reports.

### Seen before

- **Searched:** the history of src/monitoring/SessionWatchdog.ts and open changes that touch it.
- **Found:** the list already holds entries for tool servers with a name before the hyphen, such as foo-mcp-server.js, and for several fixed names.
- **Differs:** a plain mcp-server.js has no name before the hyphen, so no entry fits. No language server was in the list.

### Constitution check

One completed run, 112 standards, three possible points. Each is answered here; the code stays.

- **Is a file name proof enough?** No, and the record says so: a server of this name that really hangs is left alone too. Every entry in this list works that way. The other choice was seen five times in a week: a working tool is taken from a session that is still using it.
- **Why only four file endings?** These are the endings of programs that run in Node, as in the reports. A Python server with the plain name mcp-server.py has not been reported. It is named here and not covered.
- **Was the failure shown?** Partly. The tests ask the watchdog's own function about command lines of the reported kind. Without the change it calls them stuck candidates; with it they are left alone. No real server was started and interrupted for this.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The change is one change: four lines of source and the new cases.
2. The version without the repair differs only in the source file.
3. It joins without conflict with main and with all waiting changes.
4. The entry for the language server is a plain word. A hung command that names it is not interrupted. The older entries work the same way, and the record says so.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts. Test file: tests/unit/SessionWatchdog-mcp-exclusion.test.ts.

- **Harm removed.** The session watchdog takes some helpers of a session for stuck commands and interrupts them: tool servers started from a file named mcp-server.js, and the Swift language server. The session loses these tools for the rest of its life. Five reports came in between 18 and 24 December 2026.
- **Smallest change.** Two more entries in the list of programs that run for long on purpose: a file named exactly mcp-server with the ending js, mjs, cjs or ts, and sourcekit-lsp.
- **Left out on purpose.** Every other rule of the watchdog. A test file named mcp-server.test.ts is still judged, because a hung test run must be stopped.
- **Over-block and under-block.** A server of this name that really hangs is no longer interrupted. The same already holds for every other tool server on the list. The entry for the language server is a plain word, so a hung command that only names it, for example a build of that product, is not interrupted either.
- **Failure.** The list is fixed text in the program. Nothing is read or stored, so nothing new can fail.
- **Layer and authority.** The watchdog keeps its authority; two kinds of helpers leave its reach. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own sessions with the same list, as before. Nothing is sent to another machine.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of src/monitoring/SessionWatchdog.ts and open changes that touch it.
- **Found:** the list already holds entries for tool servers with a name before the hyphen, such as foo-mcp-server.js, and for several fixed names.
- **Differs:** a plain mcp-server.js has no name before the hyphen, so no entry fits. No language server was in the list.

### Constitution check

One completed run, 112 standards, three possible points. Each is answered here; the code stays.

- **Is a file name proof enough?** No, and the record says so: a server of this name that really hangs is left alone too. Every entry in this list works that way. The other choice was seen five times in a week: a working tool is taken from a session that is still using it.
- **Why only four file endings?** These are the endings of programs that run in Node, as in the reports. A Python server with the plain name mcp-server.py has not been reported. It is named here and not covered.
- **Was the failure shown?** Partly. The tests ask the watchdog's own function about command lines of the reported kind. Without the change it calls them stuck candidates; with it they are left alone. No real server was started and interrupted for this.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the list looks at the command line of a helper and not at the session program.
