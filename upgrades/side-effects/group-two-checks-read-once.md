# Side-Effects Review — Group: two checks before the tests read and count once

**Version / slug:** `group-two-checks-read-once`

**Change class:** correction — corrects: observed: in each of the eight full runs of 24 December 2026 (#5125 to #5132) two checks before the tests took 10.6 to 11.8 and about 9 seconds, because they asked for or counted the same thing again and again — surface: the same two checks give the same result in less time

1. **Harm, one per member:** In each of the eight full runs of 24 December 2026 (#5125 to #5132) all tests waited for two checks. (1) The check of the documented-only deadlines works alone for 10.6 to 11.8 seconds, because it starts 524 git processes. (2) The check for raw typing into terminals takes about 9 seconds and is the last of its group, because it counts all lines from the start of the file for every bracket.
2. **Smallest change:** the first reads the files under src with one git process and searches in what it read, which leaves 147 processes; the second counts the lines along while it reads, three lines of code.
3. **Left out:** what the two checks look for and what they allow; about 140 single reads outside src; and the check of deleting file calls, now the slowest of its group. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Same result; if the one read fails, it reads the old way | group-two-checks-read-once.md | upgrades/side-effects/two-checks-read-once.eli16.md |
| Same places and lines reported | group-two-checks-read-once.md | upgrades/side-effects/two-checks-read-once.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both shorten the same first minute of every full run and are independent. One test run serves them, and each can be undone alone.
- **What is run:** the own tests of the members the two older tests that run or read the whole check of the written rules, and all 117 tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program. The two checks themselves run in the gate before the push.
- **Interactions between the members:** none. They are two separate checks.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused. Both checks report the same places as before.
2. **Under-block:** if the one read of the first check fails or is not complete, every question goes to git one by one as before, so nothing is passed over.
3. **Level of abstraction:** the reading stays in the one helper that measures, and the counting in the one check that needs it.
4. **Signal vs authority:** both keep the authority they have. See docs/signal-vs-authority.md.
5. **Interactions:** the first check needs about 70 MB more memory for a few seconds.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local by design: a check runs where the tests are started.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

Neither check depends on the program that runs a session; there is no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer, retry or job is added. Fewer processes are started.

## Tests

- Deadlines: 65 of 65 cases in 4 files pass, joined with main 6cbf24a6. On the old code the 8 new cases fail because the function did not exist, which shows that it is new, not that an old answer was wrong. All 3,788 files under src and 65 search words were compared with git, without a difference.
- Terminals: 22 of 22 cases in 2 files pass, joined with main d2d3853a. There is no case that fails on the old code, because the old answer was right and only slow. Old and new were compared on 3,447 program files at 75,095 places, without a difference.
- Time: on another, busy computer the first went from 19.9 to 8.5 seconds and the second from about 13 to 2.8. On the test machine itself the time after the change is not measured yet; ten runs before and after the landing will be compared.

## 6b. Operator-surface quality

No screen, button or message changes.

## 6c. Delight the user

Nothing visible changes. Updates pass their tests a little sooner.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Two read-only checks read and count less; no action is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** both checks have been in the list before the tests for long; only their cost was noticed now.
- **Differs:** this change touches the cost of two checks, not the order in which the checks run.

## Constitution check

Checked once for each change on 24 December 2026, 112 standards each, both runs completed, one point each, both answered in the member's record. Deadlines: what supports the limit of 512 MB; it bounds one answer of git, the files are 67 MB today, and beyond it the check still answers by the old way. Terminals: the section for this check was still empty; it is filled.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The check of the deadlines reads main in one go

### What this change holds

Harm. The check of the documented-only deadlines starts one git process for every file of main it reads and one for every word it looks for: 524 in one run. In every full run it works alone, 10.6 to 11.8 seconds in the last eight, and all tests wait for it.
Smallest change. The files under src are read with one git process, and the words are searched in what was read. That leaves 147 processes. If the one read fails or is not complete, every question goes to git one by one as before.
Left out. The about 140 single reads outside src stay, and so does the question to the server for the newest main. The rules of the check do not change.

### Decision points

None is added. Which rule has a guard is decided as before, from the same files of the same commit.

### Over-block and under-block

The same articles pass and fail: the full report before and after is identical apart from its time stamp.

### Failure modes

If git cannot list or deliver the files, or delivers fewer than listed, the one read counts as failed and each question goes to git alone as before. It needs about 70 MB of memory for a few seconds; the limit is 512 MB, and above it the old way is used.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, a read-only check starts fewer git processes and no action is added.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: a check of the source code reads a commit and holds no state that machines could share. An update replaces the whole installed package.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the history of main for this file, the open pull requests, and the finished packages of the other sessions.
- **Found:** an earlier change made each different question run only once (891 processes before it). #4963 of 22 December lets four checks run side by side and keeps this one alone, because it writes a report.
- **Differs:** this change removes the cause of its length instead of asking less often.

### Constitutional review

One run on the final text, 112 standards, one finding.
- *Judgment Within Floors* asked what supports the limit of 512 MB. It is not a rule about repositories. The call that starts git needs an upper bound for its answer, and without a larger one it stops at 1 MB. The files under src are 67 MB today, so the bound leaves room for more than seven times that. Beyond it the check still gives its answer, by the old way. No judgment is taken away and nothing is refused.

### Second-pass review

**simplestRobustRoute** Outcome: the tests of every full run start sooner. Failure prevented: seconds lost in each run to starting helpers. The other route, running this check beside the others, would let them read a half-written report. Cost: about 70 MB for a few seconds. Guard: cases compare the one read and the word search with git itself.

**Reviewer:** Ladder Operations, who did not write this change, read the exact head 5e72c97f line by line and passed it on 24 December 2026 (f6e3ffa5). It confirmed that a failed, short or misnumbered batch leads back to the old way, and that the word rule matches git for the names the caller lets through.

## Member: The check for terminals counts each line once

### What this change holds

Harm. The check for raw typing into terminals counts all lines from the start of the file for every bracket it meets. In the last eight full runs it took about 9 seconds each time and was the last of its group, so everything after it waited.
Smallest change. It counts the lines along while it reads. Three lines of code change.
Left out. What the check looks for does not change. The check of deleting file calls, now the slowest of the group, is not touched.

### Decision points

None is added. The check finds the same places as before.

### Over-block and under-block

The same code passes and fails: 75,095 places compared, none different.

### Failure modes

If the running count were wrong, the check would still find the mistake but name a wrong line. A new case checks the line for arrays that share a line, nest or span lines.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, a read-only check counts lines once and no action is added.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: a check of the source code reads files and holds no state that machines could share. An update replaces the whole installed package.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the history of main for this file, the open pull requests, and the finished packages of the other sessions.
- **Found:** no earlier change of the line count. #4963 of 22 December lets four checks run side by side; this one is the last of them to finish.
- **Differs:** this change shortens the check itself.

### Constitutional review

One run on the final text, 112 standards, one finding: this section was still empty.
- *Structure beats Willpower* fits: the guard stays in the code and keeps running before every test run; only its cost goes down.
- *Claims Carry Their Evidence and Its Limits* fits: the times on the M5 come from its own logs, the comparison before and after from another computer, and the text says so.

### Second-pass review

**simplestRobustRoute** Outcome: the group of checks ends sooner in every full run. Failure prevented: seconds lost to counting the same lines again. The other route, skipping files without the command, was tried and helps less, because the largest files contain it. Cost: none. Guard: a case for the reported line.

**Reviewer:** Ladder Operations, who did not write this change, read the exact head e9697513 line by line and passed it on 24 December 2026 (f6e3ffa5): the line is counted before the bracket, so the number is the same as before.
