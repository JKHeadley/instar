# Side-Effects Review — Group: three tests that needed a second try

**Version / slug:** `group-three-tests-that-needed-a-second-try`

**Change class:** no-behaviour-change — tests only: a stuck helper is cut off and tried again, a fake tmux may start slowly, and a second claim may lose in two ways

1. **Harm, one per member:** (1) job-portable-bundle needed a second try in three checks of main (15 and 19 December 2026): the thirteenth start of a helper hung for 299 seconds, until the case gave up. (2) tmux-private-launch needed a second try in two checks of main (19 and 23 December 2026), each time after the ten seconds that the program allows a start. (3) telegram-origin-store needed a second try in one check of main (21 December 2026) with "database is locked", where two workers claim the same message at once.
2. **Smallest change:** during the restore one case cuts the helper off after 4 seconds, so that the second attempt of the program can come; one file starts its fake tmux from the shared script and waits up to 60 seconds; one case counts a claim refused with exactly "database is locked" as lost.
3. **Left out:** the program and its own limits (3 seconds with repeats, 10 seconds, 250 milliseconds); why the helper hangs, which is not known and stays an open item. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The restore part of one case gives the helper a short limit, as the program does | group-three-tests-that-needed-a-second-try.md | upgrades/side-effects/three-tests-that-needed-a-second-try.eli16.md |
| One file starts its fake tmux from a shared script and waits up to 60 seconds | group-three-tests-that-needed-a-second-try.md | upgrades/side-effects/three-tests-that-needed-a-second-try.eli16.md |
| One case counts a claim refused by a locked store as lost | group-three-tests-that-needed-a-second-try.md | upgrades/side-effects/three-tests-that-needed-a-second-try.eli16.md |

The three members share no file and change test files only. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves all. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head.
- **Interactions between the members:** none.
- **Which setting removes it?** None.

## Framework generality

No program file changes, so nothing differs between claude-code, codex-cli and gemini-cli.

## Side-effects questions

1. **Over-block:** none. Nothing is refused.
2. **Under-block:** a fake tmux that really hangs is noticed after 60 seconds instead of 10; the case is still red. A helper that hangs three times in a row is still red. Two claims that both lose are still red.
3. **Level of abstraction:** in the tests that were red. One of them now uses a helper script that exists already.
4. **Signal vs authority:** no authority; test files only.
5. **Interactions:** none between the members. See each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** the same on every machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

None. No program file changes.

## Class-Closure Declaration

unbounded-self-action: closure n/a, no program file changes.

## Seen before

- **Searched:** the second tries of the checks of main in December, by the members' author (2026-12-24).
- **Differs:** see each member's section.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A stuck helper is cut off and tried again

### Three questions

1. **Harm removed, and how often:** job-portable-bundle needed a second try in three checks of main: 15 December 16:42, 19 December 03:47 and 19:07 PT. Each time twelve helper starts took 25 to 66 ms and the thirteenth, the restore, hung for 299 seconds until the case gave up after five minutes.
2. **Smallest change:** during the restore the test now cuts a helper off after 4 seconds. The program does so after 3 and then tries again, at most three times within 10 seconds. The test had stretched the limit to the whole five minutes, so the second attempt never came.
3. **Left out on purpose:** the program, whose own limit and repeats already cover a stuck helper; every other limit in the file; the reason why the helper hangs, which is not known.

### What is known and what is inferred

- Known: the times of all thirteen starts, from the message of the test itself.
- Inferred: that a second attempt helps on the busy machine too. In the proof run the thirteenth start is replaced by a program that never ends, and the second attempt restores the file.
- Not known: why the helper hangs, and why always at the restore.

### What changes

- `tests/unit/job-portable-bundle.test.ts`: the one case or setting named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A helper that hangs once in the restore no longer turns the test red. The case prints the time of every start, so a hang stays visible there as a start of 4 seconds. Three hangs in a row are red, and so is a hang before the restore.

### 3. Level-of-abstraction fit

The rule stands in the one test file that needs it.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. The setting is put back when the case or the file ends.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: no new repeat; the three attempts are the program's own.

### Simplest robust route

simplestRobustRoute: this is it; one spot in one test file.

### 7. Multi-machine posture

machine-local BY DESIGN: the same on every machine.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** #4699 of 13 December, which gave the program the repeats and the test its list of start times. This change lets the test reach those repeats.
- **Differs:** that part stays as it is; only this file is adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026 on this record, raised two points, both about the same thing: the cause of the hang is not known, and a second attempt must not hide it. Accepted. The case prints the time of every helper start in each run, so a hang still shows as a start of 4 seconds. The hang stays an open item of the project Scaling the Test Line, which looks for the cause and counts those starts.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: A fake tmux may start slowly

### Three questions

1. **Harm removed, and how often:** tmux-private-launch needed a second try in two checks of main: 19 December 23:37 and 23 December 10:48 PT, each time with "tmux session creation unconfirmed", the message the program gives after waiting 10 seconds.
2. **Smallest change:** two steps in one file. The fake tmux comes from the existing helper writeStandInScript, so macOS does not check a new file at its first start. And the file sets the existing time limit of the program to 60 seconds for its own cases and puts it back at the end, as bounded-new-session does.
3. **Left out on purpose:** the program, whose limit stays 10 seconds; the cases with a real tmux; the macOS setting that would switch the check off.

### What is known and what is inferred

- Known: the message, and that it appears only after the 10 seconds. macOS checks every new executable file at its first start, one after the other for the whole machine.
- Inferred: that this check held the fake up. A longer limit alone is not safe: codexCapabilities waited 30 seconds for such a script on 21 December and still missed. So the file gets both.
- Not known: how long the check took in the two misses.

### What changes

- `tests/unit/tmux-private-launch.test.ts`: the one case or setting named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A fake tmux that needs 10 to 60 seconds no longer turns this file red. What the limit itself does is checked in bounded-new-session.

### 3. Level-of-abstraction fit

The rule stands in the one test file that needs it.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. The setting is put back when the case or the file ends.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: no repeat; one longer wait in a test.

### Simplest robust route

simplestRobustRoute: this is it; one spot in one test file.

### 7. Multi-machine posture

machine-local BY DESIGN: the same on every machine.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** bounded-new-session, which sets the same limit for its own cases, and #5018 of 23 December, which brought the helper for stand-in scripts.
- **Differs:** that part stays as it is; only this file is adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026, raised no point. It read the record as it was before the shared stand-in script was added; the longer time limit was in it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: The second claim can lose in two ways

### Three questions

1. **Harm removed, and how often:** telegram-origin-store needed a second try in the check of main of 21 December 09:16 PT with "database is locked" in the case where two workers claim the same message at once.
2. **Smallest change:** the case counts a claim refused with exactly "database is locked" as lost. There must still be exactly one winner, and only the winner may send.
3. **Left out on purpose:** the program. The second worker waits 250 ms for the store and is then refused; that is its chosen limit, and nothing is written or sent.

### What is known and what is inferred

- Known: the message and the case.
- Inferred: that the winner held the store longer than 250 ms on a busy disk. The proof run holds it for 1.5 seconds.
- Not checked: how often this happens outside tests. The current server log holds no such line.

### What changes

- `tests/unit/telegram-origin-store.test.ts`: the one case or setting named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

If both claims were refused, the case is red, because there is no winner. Any other message is red as before.

### 3. Level-of-abstraction fit

The rule stands in the one test file that needs it.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. The setting is put back when the case or the file ends.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: no repeat.

### Simplest robust route

simplestRobustRoute: this is it; one spot in one test file.

### 7. Multi-machine posture

machine-local BY DESIGN: the same on every machine.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** the recovery step of the same store, which already treats a locked store as "not reserved".
- **Differs:** that part stays as it is; only this file is adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026 on this record, raised two points. Verify the State, Not Its Symbol: the wording of the refusal alone does not prove that the loser wrote nothing. The case proves it by itself right after: exactly one claim won, only that claim may be sent, and the other worker is refused when it tries. Judgment Within Floors: why 250 ms. That limit belongs to the program and is not changed or judged here.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
