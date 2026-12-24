# Side-Effects Review — Group: seven test files wait longer for a start

**Version / slug:** `group-seven-tests-wait-longer-for-a-start`

**Change class:** no-behaviour-change — tests only: fixed time limits in seven test files become the shared ones that are three times as long, or a larger one of them; no product file is changed

1. **Harm:** ten misses of seven test files in five checks of main, in the night of 23 to 24 December 2026, and no fault in the product was found. Three of the five checks were red. A repeat within 24 hours costs main a further full check.
2. **Smallest change:** the fixed limits go through the helper that other tests already use (`waitDeadlineMs`): three times the limit, never less than before. One case measures a duration instead; its margin is 10 seconds instead of 1.5.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Three test files use the shared limit, and one measured margin is 10 seconds | group-seven-tests-wait-longer-for-a-start.md | upgrades/side-effects/seven-tests-wait-longer-for-a-start.eli16.md |
| Four test files use the shared limit, one of them with a larger start value | group-seven-tests-wait-longer-for-a-start.md | upgrades/side-effects/seven-tests-wait-longer-for-a-start.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the two members' whole test lists on this head.
- **Interactions between the members:** none. Both only call the same helper, which is not changed.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none; no product file is changed.
2. **Under-block:** a program that is late, but not later than three times its old limit, is no longer noticed by these tests. A program that hangs still fails them.
3. **Level of abstraction:** the helper is the one place that sets how far test limits stretch.
4. **Signal vs authority:** no authority: test files only.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local BY DESIGN: the same on every machine that runs these tests.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

unbounded-self-action: no loop, retry or repeated action is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** every failure and second try in the checks of the last three days on one test machine (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its one run on 24 December 2026, with three findings each, answered here, with no change of direction:

- **Rule 57: Judgment Within Floors (both; why three times, why 10 and 60 seconds):** the factor is the one that other tests already use, not a new measurement. The 60 seconds only have to be longer than the wait inside the case. A start that takes longer than the new limits still fails the test.
- **Rule 24: Distrust Temporary Success (the guard test failed again at 15 seconds):** true. The command that was slow is not known. The test now gets 30 seconds, the limit that another test of the same guard already has. A further miss would point to another cause than the limit.
- **Claims Carry Their Evidence and Its Limits, and Zero-Failure (the scripts are called faultless):** the members' texts say more than is proven. Exact wording: no fault was found, the slow command is not known, and a repeat that passes does not prove a script right.
- **Rule 26: Verify the State, Not Its Symbol (the guard may be up to 10 seconds late):** the case still runs the real guard against a lookup that sleeps 20 seconds. The guard has to refuse before 15, so one that waits for the lookup still fails.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Three more test files give a started program more time

### Three questions

1. **Harm removed, and how often:** six misses in one night, in five checks of main, without a fault in the product. reply-scripts missed on 23 December 2026 at 19:47 PT and on 24 December at 00:30. dangerous-command-guard-fail-closed missed on 23 December at 23:53 and on 24 December at 01:24, hooks-no-secret-argv on 24 December at 01:24 and 02:56. Three of these checks were red, and a repeat within 24 hours costs main a further full check.
2. **Smallest change:** the fixed limits in these files go through the helper that other tests already use (waitDeadlineMs). It gives three times the limit and never less than before. One case measures a duration instead; its margin grows from 1.5 to 10 seconds.
3. **Left out on purpose:** four other test files that missed in the same night, which a separate change covers; test files with a fixed limit but no counted miss since their last change; and the scripts under test, which are not at fault.

### What is known and what is inferred

- Known: reply-scripts ended both times with its own message "hung for >10s"; hooks-no-secret-argv both times with "hook writers still running after 20000 ms".
- Known: in dangerous-command-guard-fail-closed one case took 7,516 ms where 6,500 were allowed, and another ended without an exit code at its limit of 10 seconds.
- Known: reply-scripts and hooks-no-secret-argv passed when their missed cases were run again alone.
- Not known: which command inside the scripts was slow.

### What changes

- `tests/unit/reply-scripts.test.ts`: one limit of 10 seconds, and the message that names it.
- `tests/unit/hooks-no-secret-argv.test.ts`: one limit of 20 seconds, for the start of a hook and for its writers.
- `tests/unit/dangerous-command-guard-fail-closed.test.ts`: one limit of 10 seconds. In the case of the hanging lookup the margin is 10 seconds and the fake lookup sleeps 20 instead of 8, so a guard that waited for it would still fail.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A program that needs more than three times its limit still fails the test, as it should. The case of the hanging lookup no longer notices a guard that is up to 10 seconds late; the case before it still checks the deadline inside the guard itself, without a clock.

### 3. Level-of-abstraction fit

The helper is the one place that sets how far test limits stretch.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The three files share only the helper. Another open change edits other lines of the guard test; the two join without a conflict.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: a helper that exists, in the files that failed.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every failure and second try in the checks of the last three days on one machine, each compared with the last change of its test file on main
- **Found:** two corrections of 24 December for eight other files of this kind
- **Differs:** they covered other files; these three have two misses each and no repair since.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: Four test files wait longer for the program they start

### Three questions

1. **Harm removed, and how often:** four test files failed in two red checks of main in one night, without a fault in the product. On 23 December 2026 at 23:53 PT it was secret-externalization-hook-injection and systemd-stable-start; on 24 December at 01:24 it was dangerous-command-guard-force-with-lease and model-tier-hooks-behavior. Both checks had to be repeated.
2. **Smallest change:** the fixed limits in these files go through the helper that other tests already use (waitDeadlineMs). It gives three times the limit and never less than before. The guard test uses it already, with 5 seconds; it now asks for 10, as other tests of the same guard do.
3. **Left out on purpose:** deployment-coherence and telegram-reply-end-to-end, with one miss each and no proven cause; three other files of the same night, which a separate change covers; and the scripts under test, which are not at fault.

### What is known and what is inferred

- Known: systemd-stable-start ended with its own message "node never started", at 10 seconds; model-tier-hooks-behavior with "spawnSync bash ETIMEDOUT", at 10 seconds.
- Known: dangerous-command-guard-force-with-lease ended without an exit code, at 15 seconds.
- Inferred: secret-externalization-hook-injection got empty output, which is what it sees when it stops the script at its limit of 8 seconds.
- Not known: which command inside the scripts was slow.

### What changes

- `tests/unit/model-tier-hooks-behavior.test.ts`: two limits of 10 seconds.
- `tests/unit/dangerous-command-guard-force-with-lease.test.ts`: the limit handed to the helper is 10 instead of 5 seconds.
- `tests/unit/secret-externalization-hook-injection.test.ts`: one limit of 8 seconds; its timer is now cleared when the script ends.
- `tests/unit/systemd-stable-start.test.ts`: one limit of 10 seconds; the case itself may take 60 instead of 20, so that the longer wait fits into it.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A program that needs more than three times its limit still fails the test, as it should.

### 3. Level-of-abstraction fit

The helper is the one place that sets how far test limits stretch.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

None. The four files share only the helper.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: a helper that exists, in the files that failed.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every failure and second try in the checks of the last three days on one machine, each compared with the last change of its test file on main
- **Found:** two corrections of 24 December for eight other files of this kind, and one of 22 December that already gave the guard test 15 seconds
- **Differs:** three of these files were never touched for this; for the guard test 15 seconds were not enough.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
