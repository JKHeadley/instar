# Side-Effects Review — Group: a program count that forgot itself is gone, and a code check writes its last line

**Version / slug:** `group-forgetful-count-and-last-line`

**Change class:** capability — ladder: not applicable: one member only takes a count away, the other corrects how a code check ends, and nothing acts by itself

1. **Harm, one per member:** (1) The server could count selected programs on its own machine, but kept the counts only in memory. The list was gone after every restart, so a count on Monday said little about a change since Friday. Its optional alarm had no way to reach anyone. (2) A test of the main branch failed although nothing was wrong with the code. The check it calls had ended before its text was written out, and the last line was missing. The repeat passed; it was the first time in the kept records.
2. **Smallest change:** (1) The temporary count, its alarm, its read route and the instructions for it are removed together. LIVE: on with the installation. (2) One line: the script sets its exit code and ends by itself, instead of ending at once.
3. **Left out:** (1) Processor and memory readings, rate limits, the clean-up of sessions and all controls on starting work. (2) The same form in other scripts. No lost output was seen from them; whether a slow reader could cut theirs too was not tried.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The temporary process count has been removed | group-forgetful-count-and-last-line.md | upgrades/side-effects/forgetful-count-and-last-line.eli16.md |
| A check writes its last line before it ends | group-forgetful-count-and-last-line.md | upgrades/side-effects/forgetful-count-and-last-line.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one removes a count of programs that began again at every restart and one lets a code check write all its text before it ends, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the count a revert does; its old settings have no effect. For the check a revert does.

## Side-effects questions

1. **Over-block:** A tool of your own that asked for the old count gets no answer any more. None: the answer of the check is the same as before.
2. **Under-block:** The server itself keeps no count of programs any more. A slow climb of running programs is still counted outside the server, by a count every five minutes that is kept on disk. Other scripts that end at once were not changed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No decision to start, stop or promote work changes. What the check accepts and refuses is the same. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Nothing in the other member reads the removed count. The check for undefined values reads nothing that the other member removes.
6. **External surfaces:** GET /resources/footprint is gone; GET /resources/summary stays; None.
7. **Multi-machine posture:** The count belonged to one server; each machine loses its own with its own update. The check reads the files of the machine it runs on.
8. **Rollback cost:** revert the commit, or one member's files. After a revert and an installation the count starts empty. For the check nothing is stored.

## Framework generality

The server behaves the same for sessions of every engine. The check runs without a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The removed count, joined with main, on 27 December 2026: without the change but with the new tests 83 of 85 cases of the eight test files pass and exactly two fail. With it all 2362 cases of the 175 named files pass on a Linux machine and the Mac mini, none skipped.
- The last line, joined with main, on 27 December 2026: eight test files with 60 cases pass on Linux, among them the test that had failed on GitHub. There is no planned failing run, because the failure needs a slow reader; with a reader that starts two seconds late, 437 of 3493 lines arrived before the repair and all of them after it, with the same exit code.

## 6b. Operator-surface quality

No page showed the count. The check has no page.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The timer of the count is removed; none is added. The check runs once and ends; nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The resource ledger measures processor and memory use separately and stays as it is. The exit code is set instead of forced, so the text has time to arrive.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the removed count; one run for the last line), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, one possible point, answered in the record of the change, One completed run on 27 December 2026, one note, corrected in the text; the corrected text was not checked again.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The temporary process count has been removed

- **Harm:** the count started over at every restart. Its optional alarm had no way to reach anyone.
- **Smallest change:** remove the temporary count, its alarm, its read route and the instructions for it together.
- **Left out on purpose:** processor and memory readings, rate limits, session cleanup and all controls on starting work.

### Summary of the change

Retire the monitor and its unused alarm together. Clean up the shipped guidance while retaining custom process notes.

### Decision-point inventory

The updater compares the two known stock lines after normalizing the local port.

### 1. Over-block

Only clients asking for the retired route lose a response.

### 2. Under-block

A slow increase needs measurements kept outside this temporary list.

### 3. Level-of-abstraction fit

Simplest sound route: The server owned the sampler, its route and its guide.

### Framework generality

The server behaves the same for all session engines.

### 4. Signal and authority

No new authority. No decision to start, stop or promote work changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model makes a decision in this change.

### 5. Interactions

The resource ledger has its own reader. No dashboard code calls the retired route. The separate system count includes more programs and should not be compared directly.

### 6. External surfaces

GET /resources/footprint is removed. The guide still names GET /resources/summary.

### 7. Multi-machine posture

The count belonged to one server and was held only in memory. Updating another machine removes its own count independently.

### 8. Rollback cost

Revert and install again. A fresh sampling window starts. Earlier in-memory readings are unavailable after any restart.

### Conclusion

The server stops polling for a count it cannot keep across restarts. The sampler kept a rolling list in memory. The server supplied a process reader but no recipient for an alarm.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The sampling timer is removed. No replacement timer is added.

### Evidence pointers

tests/integration/machine-maintenance-pool-route.test.ts, tests/integration/machine-maintenance-route.test.ts, tests/integration/machine-wedge-route.test.ts, tests/integration/overload-shed-route.test.ts, tests/integration/pool-readiness-route.test.ts, tests/integration/work-admission-route.test.ts, tests/unit/maturation-registered-features.test.ts, tests/unit/retired-process-count.test.ts. The sampler kept a rolling list in memory. The server supplied a process reader but no recipient for an alarm.

### Seen before

- **Searched:** the server, the count, configuration, registry, guides, dashboard, tests and design pages.
- **Found:** the old capacity plan mentions the route. No live dashboard caller was found. The count was enabled on development installations. Other installations may have opted in.
- **Differs:** the resource ledger measures processor and memory use separately and remains available.

### Constitution check

One completed run, 113 standards, one possible point, answered here. It changed one sentence of this record, not the code.

- **Does "nobody uses it" rest on more than the missing alarm?** Yes. The code, the dashboard, the jobs and the guides were searched for a caller of the address, and none was found apart from the instructions themselves. A program outside this repository cannot be seen from here. That is why the record does not say that nobody can lose anything: a tool of your own that asked for this count now gets no answer, and the note for users says so. The count itself could not carry a decision, because it began again at every restart.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026.

1. The counter had a limit and a warning, but the warning was connected to nobody, and no caller of its address was found.
2. The other readings of processor time, memory and rate limits are untouched.
3. The update takes out exactly the two shipped lines. A line edited by its owner stays, and a second update changes nothing.
4. The section of the public guide that described the old address was still there. It goes in the same change, as the reviewer asked.

Tier 1. Runtime file: src/server/AgentServer.ts, src/server/routes.ts, src/core/types.ts, src/core/SessionManager.ts, src/monitoring/guardManifest.ts, src/data/feature-ladders.json, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts and the removed src/monitoring/ProcessFootprintMonitor.ts. Test file: tests/integration/machine-maintenance-pool-route.test.ts, tests/integration/machine-maintenance-route.test.ts, tests/integration/machine-wedge-route.test.ts, tests/integration/overload-shed-route.test.ts, tests/integration/pool-readiness-route.test.ts, tests/integration/work-admission-route.test.ts, tests/unit/maturation-registered-features.test.ts, tests/unit/retired-process-count.test.ts.

- **Harm removed.** The count started over at every restart. Its optional alarm had no way to reach anyone.
- **Smallest change.** Remove the temporary count, its alarm, its read route and the instructions for it together.
- **Left out on purpose.** Processor and memory readings, rate limits, session cleanup and all controls on starting work.
- **Over-block and under-block.** Tools that requested the old count will lose that reading.
- **Failure.** The retired route no longer answers. There is no fallback count.
- **Does the server wait?** No extra wait or scheduled work.
- **Layer and authority.** No new authority. No decision to start, stop or promote work changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The count belonged to one server and was held only in memory. Updating another machine removes its own count independently.
- **External surfaces.** GET /resources/footprint is removed. The guide still names GET /resources/summary.
- **Rollback.** Revert and install again. A fresh sampling window starts. Earlier in-memory readings are unavailable after any restart.
- LIVE: on installation

### Seen before

- **Searched:** the server, the count, configuration, registry, guides, dashboard, tests and design pages.
- **Found:** the old capacity plan mentions the route. No live dashboard caller was found. The count was enabled on development installations. Other installations may have opted in.
- **Differs:** the resource ledger measures processor and memory use separately and remains available.

### Constitution check

One completed run, 113 standards, one possible point, answered here. It changed one sentence of this record, not the code.

- **Does "nobody uses it" rest on more than the missing alarm?** Yes. The code, the dashboard, the jobs and the guides were searched for a caller of the address, and none was found apart from the instructions themselves. A program outside this repository cannot be seen from here. That is why the record does not say that nobody can lose anything: a tool of your own that asked for this count now gets no answer, and the note for users says so. The count itself could not carry a decision, because it began again at every restart.

### Framework generality

The server behaves the same for all session engines.

## Member: A check writes its last line before it ends

### Three questions

1. **Harm removed, and how often:** a test of the main branch failed on 27 December 2026 although nothing was wrong with the code: the check it calls had ended before its text was written out, and the last line, the one that says the check could not look at anything, was missing. The repeat passed. It was the first time in the kept records.
2. **Smallest change:** one line. The script sets its exit code and ends by itself, instead of ending at once.
3. **Left out on purpose:** the same form in other scripts. No lost output was seen from them; whether a slow reader could cut theirs too was not tried.

### What is known and what is inferred

- Known: ending a program at once throws away output that still waits in a pipe.
- Known: tried with a reader that starts two seconds late. Before, 437 of 3,493 lines arrived and the last one was missing. After, all arrived. The exit code was 2 both times.
- Known: the ordinary run stays clean with exit code 0.
- Known: in the reviewer's trial the old form stopped after 65,536 bytes. A smaller output may be cut as well; that was not tried.
- Not measured: how often a reader is that slow on GitHub's machines.

### What changes

- `scripts/lint-no-undefined-erasing-default-merge.js`: the exit code is set with `process.exitCode`, and the program ends when its output is written.

### 1. Over-block

None.

### 2. Under-block

If somebody later adds a timer or a server to this script, it would no longer end by itself. It has neither today.

### 3. Level-of-abstraction fit

In the one line where the script ends.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The exit codes 0, 1 and 2 are the same as before, so everything that calls the check sees the same answer.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

None: no user sees this check.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: what the check says arrives whole. Printing less is out: the list names each file that could not be read. Failure prevented: a false red on the main branch, or a real message without its last line. Guard: the test that failed; it asks for that last line.

### 7. Multi-machine posture
machine-local BY DESIGN: No effect on machines: the script runs only where the code is checked. Reason: it is part of development, not of a running agent.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the scripts that end with the same form
- **Found:** a few more; their output was not measured
- **Differs:** only this one writes a line for every source file when it cannot read any.

### Constitution check

One run on 27 December 2026, completed, 1 note: the paper named a size of output below which the fault cannot happen, and nothing had shown that. Corrected: the size is now the one seen in the trial, and the other scripts are left out only because no loss was seen from them. The corrected text was not checked again.

### Second-pass review

**Reviewer:** No Security Stalls (non-author), 27 December 2026. VERDICT: PASS on the code. Tried on a copy: clean 0, violations 1, no parser 2; with a slow reader the new form delivers everything and the old form loses the last line.
