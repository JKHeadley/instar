# Side-Effects Review — Group: three tests allow a slow start

**Version / slug:** `group-three-tests-allow-a-slow-start`

**Change class:** no-behaviour-change — tests only: three test files stop failing when a busy machine starts a program slowly; no product file is changed

1. **Harm, one per member:** the watchdog progress test failed three times in four days without a fault in the product, 129 seconds each time. One case of the Codex provider test ran out of its 20 seconds in two checks of main within 24 hours, and spends about 11 seconds in every full unit run. One case of the locked-proof test missed its limit once on 24 December 2026 (2.5 seconds against 2). A repeat within 24 hours costs main a further full check.
2. **Smallest change:** one test asks again for at most 5 seconds while its helper starts; one fake program answers the version question; one limit is 5 seconds instead of 2, and the case asks for exit code 1.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One case asks again for at most 5 seconds while its helper shell is still starting | group-three-tests-allow-a-slow-start.md | upgrades/side-effects/three-tests-allow-a-slow-start.eli16.md |
| Two lines in the fake program of one case answer `--version` at once | group-three-tests-allow-a-slow-start.md | upgrades/side-effects/three-tests-allow-a-slow-start.eli16.md |
| One limit is 5 seconds instead of 2, and exit code 1 is asked for | group-three-tests-allow-a-slow-start.md | upgrades/side-effects/three-tests-allow-a-slow-start.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one test run serves all three. Each can be undone alone, because no file is shared.
- **What was screened:** the three members' whole test lists on this head.
- **Interactions between the members:** none. Each is one case in its own test file.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none; no product file is changed.
2. **Under-block:** a refusal of the lock that takes between 2 and 5 seconds is no longer noticed by its case. The other two tests notice what they noticed before.
3. **Level of abstraction:** in each case the test itself, or its own fake program, caused the miss, so the test is the place.
4. **Signal vs authority:** no authority: test files only.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local BY DESIGN: the same on every machine that runs these tests.
8. **Rollback cost:** revert the commit, or one member's file. Nothing is stored.

## Self-action

unbounded-self-action: the one new loop ends after 5 seconds and lives only in one test.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the run logs of both test machines for the three files, and their history (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its one run on 24 December 2026. The Codex provider test had no finding; the other two had two each, answered here, with no change of direction:

- **Rule 55: No Unbounded Loops (the pipe is asked every 25 ms, without a growing pause):** the loop is bounded: at most 5 seconds, on one error only, against a local pipe of the test's own helper. A growing pause would only make the test slower.
- **Rule 57: Judgment Within Floors (why exactly 5 seconds):** no measurement gives the exact number. A helper that listens one second late was tried and passes; how late it was in the three failures is not known. A helper that needs longer fails the case as before.
- **Rule 26: Verify the State, Not Its Symbol (exit code 1 can have another cause):** true, the code alone does not name the lock. It is still stricter than before, when any failure counted. The case checks first that the other process holds the lock.
- **Claims Carry Their Evidence and Its Limits (the comment gives all 2.5 seconds to the start of python):** the measured time holds both the start and the refusal; the comment says it too simply. This record is the exact wording.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The watchdog progress test waits until its pipe has a reader

### Three questions

1. **Harm removed, and how often:** one case of tests/e2e/watchdog-test-runner-progress-alive.test.ts failed three times without a fault in the product: on 21 December 2026 and at 01:13 PT on 24 December in checks of main, and at 04:58 PT on 24 December in a full run on the faster test machine. Each second try runs the file three times, 129 seconds.
2. **Smallest change:** on the one error that means "no reader yet" the test asks again every 25 ms, for at most 5 seconds. One place in one test file.
3. **Left out on purpose:** a longer time limit anywhere, and any change of the watchdog.

### What is known and what is inferred

- Known: all three failures are ENXIO at the same line, where the test opens a named pipe for writing without blocking.
- Known: the test first waits until its helper shell belongs to process 1. On a busy machine that is true before the shell has reached its `read`, so the pipe has no reader yet.
- Reproduced in a small program: with a reader one second late the old way fails at once and the new way opens the pipe.

### What changes

- `tests/e2e/watchdog-test-runner-progress-alive.test.ts`: opening the pipe is asked again on ENXIO only, every 25 ms, for at most 5 seconds. Any other error is thrown at once.
- The comment there named only one meaning of ENXIO, a shell that is gone. It now names both.
- Every expectation is unchanged.

### 1. Over-block

None.

### 2. Under-block

A shell that needs more than 5 seconds to reach its `read` still fails the case, as before.

### 3. Level-of-abstraction fit

The race is between this test and its own helper shell, so the test is the place.

### 4. Signal vs authority compliance

No authority: a test file only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

None. The other cases of the file do not use the pipe.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: the new loop ends after 5 seconds and lives only in one test.

### Simplest robust route
simplestRobustRoute: this is it: the test waits for what it needs instead of assuming it.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine that runs the lane.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run logs of both test machines for this file, and its history
- **Found:** three failures, all in this case; the last change of the file on 19 December, which added the case
- **Differs:** that change made the helper stop reliably; this one waits until it is ready.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: The fake Codex of one case answers the version question

### Three questions

1. **Harm removed, and how often:** the case "timeout-mid-stream" of tests/unit/codex-cli-provider-execjson.test.ts ran out of its 20 seconds in two checks of main within 24 hours, at 13:32 PT on 23 December and at 05:05 PT on 24 December 2026, without a fault in the product. A repeat within 24 hours costs main a further full check. The same cause adds about ten seconds to every full unit run.
2. **Smallest change:** two lines in the fake program of that one case: it answers `--version` at once, as the real program does and as another fake in the same file already does.
3. **Left out on purpose:** a longer time limit, a shorter loop in the fake program, and any change to the case "self-heals a retired model", which missed once, on 21 December, for a cause not yet known.

### What is known and what is inferred

- Known: before a call the provider asks the program for its version. This fake did not know the question and ran its whole loop of a hundred short waits first.
- Known: the setup of our tests multiplies the 2 seconds allowed for that question by ten, so nothing cut the loop short.
- Known: the loop takes about 11 seconds on a quiet machine, so little of the 20 seconds was left when the machine was busy.
- Measured on 24 December 2026, this case alone, with that limit at five times: 10.7 seconds before, 0.8 seconds after.

### What changes

- `tests/unit/codex-cli-provider-execjson.test.ts`: the fake program of "timeout-mid-stream" prints `codex-cli 0.169.0` for `--version` and ends.
- For the real call it does what it did before. Every expectation and every time limit is unchanged.

### 1. Over-block

None.

### 2. Under-block

None known. The case still depends on the fake program starting within half a second in the real call, as before.

### 3. Level-of-abstraction fit

The fake program is what differs from the real one, so it is corrected there.

### 4. Signal vs authority compliance

No authority: a test file only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

None: the fake program belongs to this one case.

### 6. External surfaces

None. The real Codex program is not started.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the wait is taken away, not given more time.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run logs of both test machines for this file, its history, the version question in the provider, and the setup of the tests
- **Found:** two misses of this case within 24 hours, and the same two lines already in another fake program of this file
- **Differs:** the earlier lines were written for the cases about a lingering program; this case was left without them.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: The held-lock case allows a slow start and asks for a real refusal

### Three questions

1. **Harm removed, and how often:** tests/unit/locked-proof-watch-end.test.ts needed a second try in five checks of main since 22 December 2026. This change repairs one of its cases, the one of 05:05 PT on 24 December: a refusal that should come "promptly" took 2.5 seconds against a limit of 2. It was a repeat within 24 hours, which costs main a further full check.
2. **Smallest change:** the limit of that one case becomes 5 seconds, and the case also asks for exit code 1. Two lines in one test file.
3. **Left out on purpose:** the other misses of the file, which happen while the supervisor is being armed. A change already on its way makes them name their reason; that is read first.

### What is known and what is inferred

- Known: the measured time holds the start of python, not only the refusal.
- Known: another process holds the lock for 15 seconds. A script that waited for the lock would take far more than 5 seconds, so the case still tells the two apart.
- Known: until now a call that was cut off by its own time limit of 6 seconds counted as "refused", because it had no exit code. Exit code 1 closes that gap.

### What changes

- `tests/unit/locked-proof-watch-end.test.ts`, case "a held store lock refuses promptly": limit 5 seconds instead of 2, and exit code 1 instead of "not 0".
- No other case is changed.

### 1. Over-block

None.

### 2. Under-block

A refusal that takes between 2 and 5 seconds is no longer noticed by this case.

### 3. Level-of-abstraction fit

The limit stands in this case, and that is where it is changed.

### 4. Signal vs authority compliance

No authority: a test file only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

A change on its way touches the same file in another place. The two join without a conflict.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: one number, and one check that is stricter than before.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine that runs the lane.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run logs of both test machines for this file, its history, and the script it tests
- **Found:** a change of 23 December that gave another case of this file more time, and one on its way that shows why arming failed
- **Differs:** neither touches this case.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
