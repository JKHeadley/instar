# Side-Effects Review — Group: a server starts sooner: a short wait for other machines, no new count of all usage rows

**Version / slug:** `group-the-start-of-the-server-takes-less-time`

**Change class:** correction — corrects: observed: a server start used up the full three seconds it may wait for the first answers of the other machines, and the answers came later anyway; every server start counted the whole table of usage rows, only to write a number that already stood there — surface: the start of the server and the start of the server

1. **Harm, one per member:** (1) When the server starts on an agent with several machines, it asks the others whether their versions and switches fit. It waited up to three seconds for the first answer. An answer over the network often takes longer, so the whole time was used up and the start went on without it. During these seconds nobody gets an answer from the agent. (2) The server keeps a table of how much each model was used. At every start it counted all rows of that table, and nothing else could go on in the server meanwhile. The table grows with every day, so the start grew longer with it. The number that came out was thrown away, because it was already written down.
2. **Smallest change:** (1) One number: the longest wait at the start is a quarter of a second instead of three seconds. LIVE: on with the installation. (2) One condition in front of one existing line: count only when no number is written down yet. LIVE: on with the installation.
3. **Left out:** (1) The check itself, what it needs before it allows anything, its repetition while the server runs, what happens with an error, and the line in the log that a machine is still answering. (2) How rows are written and removed, how the number is kept with each of them, the upper limit of the table, and the first start of a new table.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A server start no longer waits three seconds for the other machines | group-the-start-of-the-server-takes-less-time.md | upgrades/side-effects/the-start-of-the-server-takes-less-time.eli16.md |
| A server start no longer counts all usage rows again | group-the-start-of-the-server-takes-less-time.md | upgrades/side-effects/the-start-of-the-server-takes-less-time.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both shorten the start of the server, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the wait a revert does. For the count a revert does.

## Side-effects questions

1. **Over-block:** The wait refuses nothing. The count refuses nothing.
2. **Under-block:** A machine that answers between a quarter of a second and three seconds was waited for until now; its answer counts a moment after the start has gone on. The first start with a table that has no number yet still counts once.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** What the check needs before it allows anything stays as it is. The number serves only the upper limit of the table, as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The question runs on beside the start, and an answer counts whenever it comes, by the same rules. Rows and number are written in one step, so after a crash both are there or both are not.
6. **External surfaces:** None for the wait: nobody reads anything new; None for the count: nobody reads anything new.
7. **Multi-machine posture:** Every computer waits for itself, and what the computers send each other stays as it is. Every computer keeps its own table and its own number.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the start waits up to three seconds again; nothing is stored. After a revert the rows are counted at every start again; the stored number stays right for both versions.

## Framework generality

The start of the server is the same for every agent program. The table of model use is kept the same way for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change and joined with the main line exactly one of the 8 cases of the test file fails, the one with a machine that never answers. With it all 294 cases of the 33 named files pass on Linux and on a Mac, none skipped.
- Without the change and joined with the main line exactly one of the 18 cases of the test file fails, the one that starts a second time. With it all 732 cases of the 51 named files pass on Linux, none skipped.

## 6b. Operator-surface quality

No page for the wait. No page for the count.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; one existing wait is shorter. The repetition of the check while the server runs keeps its pace. The count adds no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** Nothing but the number; the handling of late answers and late errors was there. The old line counted first and then kept the number that was there.

## Constitution check

Checked for each change by 29 December 2026 (one check for the wait; one check for the count), every run completed; every point is answered in the member's record: One completed check for the wait with two possible points, answered in its record, One completed check for the count with one possible point, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A server start no longer waits three seconds for the other machines

- **Harm:** When the server starts on an agent with several machines, it asks the others whether their versions and switches fit. It waited up to three seconds for the first answer. An answer over the network often takes longer, so the whole time was used up and the start went on without it. During these seconds nobody gets an answer from the agent.
- **Smallest change:** one number: the longest wait at the start is a quarter of a second instead of three seconds.
- **Left out on purpose:** the check itself, what it needs before it allows anything, its repetition while the server runs, what happens with an error, and the line in the log that a machine is still answering.

### Summary of the change

MachineIdentityActivationGate.ts: the limit of the wait is 250 milliseconds instead of 3000, and its comment says why.

### Decision-point inventory

Has the answer come before the time is over: one clock. No judgment is made.

### 1. Over-block

Nothing is refused that was allowed. An exchange of a machine identity begins when the answers are there, as before.

### 2. Under-block

The check stays closed until an answer allows it. A shorter wait cannot open it, because running out of time never counts as a yes.

### 3. Level-of-abstraction fit

Simplest sound route: the limit of the wait is changed where it is written, and its only caller takes it from there.

### Framework generality

The start of the server on every agent. On an agent without other machines there is nobody to wait for.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The repeated question while the server runs goes the same way and has its own rhythm. The comparison of the machines that starts next uses its own data and no result of this wait.

### 6. External surfaces

None. Nobody reads anything new.

### 7. Multi-machine posture

Every machine waits for itself. What the machines send each other stays as it is.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The start is shorter, and nothing is allowed sooner or on less proof. To be looked at after the installation: the time between the two log lines around this wait at the first start.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question that goes on beside the start ends with its answer or its error, as before.

### Evidence pointers

tests/unit/MachineIdentityActivationGate.test.ts. To be looked at after the installation: the time between the two log lines around this wait at the first start.

### Seen before

- **Searched:** every use of the wait and of its result in the start of the server, and every place that lets the check say yes.
- **Found:** one caller. After a wait that ran out it writes one line and goes on. The part of the start that comes next asks for no result of the check.
- **Used again:** the wait that is there, with its handling of late answers and late errors.
- **Differs:** nothing but the number.
- **Honest limit:** a machine that answers between a quarter of a second and three seconds was waited for until now. Its answer now counts a moment after the start has gone on.

### Constitution check

One completed run on the record on 29 December 2026 at 20:48 Pacific, 113 standards, 2 possible points, all answered here:

- **A fixed quarter of a second (Judgment Within Floors):** the change adds no limit, it shortens one that was there. The harm of the old one was seen: the whole three seconds were used up at the start, and the answers came later. No answer is rejected. The question runs on beside the start, and an answer counts whenever it comes, by the same rules. The number decides only how long the start stands still, never what is allowed. Some wait is kept so that an agent without other machines has its result at once.
- **The look at the time comes after the installation (No Deferrals):** the look has an owner and a moment, the first start with this version, and stands in the list of planned looks. The change does not depend on it: the longest wait is held by the test.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The change is one number, from 3000 to 250 milliseconds, and the matching assertion of the test.
2. A wait that runs out still counts as "not finished".
3. Only the verdict of the check itself can allow an exchange of a machine identity. A check without an answer therefore cannot become allowed because the wait is shorter.
4. The reader ran no tests. The test runs are listed apart. After the reading the same patch was put on the base of this package; its lines are the same.

Tier 1. Runtime file: src/core/MachineIdentityActivationGate.ts. Test file: tests/unit/MachineIdentityActivationGate.test.ts.

- **Harm removed.** When the server starts on an agent with several machines, it asks the others whether their versions and switches fit. It waited up to three seconds for the first answer. An answer over the network often takes longer, so the whole time was used up and the start went on without it. During these seconds nobody gets an answer from the agent.
- **Smallest change.** One number: the longest wait at the start is a quarter of a second instead of three seconds.
- **Left out on purpose.** The check itself, what it needs before it allows anything, its repetition while the server runs, what happens with an error, and the line in the log that a machine is still answering.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If no machine answers, the start goes on after a quarter of a second and the question is asked again while the server runs. An error within the wait is reported as before, a later one is written to the log.
- **Does the server wait?** At most a quarter of a second at the start of the server, instead of three seconds.
- **Layer and authority.** No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine waits for itself. What the machines send each other stays as it is.
- **External surfaces.** None. Nobody reads anything new.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every use of the wait and of its result in the start of the server, and every place that lets the check say yes.
- **Found:** one caller. After a wait that ran out it writes one line and goes on. The part of the start that comes next asks for no result of the check.
- **Used again:** the wait that is there, with its handling of late answers and late errors.
- **Differs:** nothing but the number.
- **Honest limit:** a machine that answers between a quarter of a second and three seconds was waited for until now. Its answer now counts a moment after the start has gone on.

### Constitution check

One completed run on the record on 29 December 2026 at 20:48 Pacific, 113 standards, 2 possible points, all answered here:

- **A fixed quarter of a second (Judgment Within Floors):** the change adds no limit, it shortens one that was there. The harm of the old one was seen: the whole three seconds were used up at the start, and the answers came later. No answer is rejected. The question runs on beside the start, and an answer counts whenever it comes, by the same rules. The number decides only how long the start stands still, never what is allowed. Some wait is kept so that an agent without other machines has its result at once.
- **The look at the time comes after the installation (No Deferrals):** the look has an owner and a moment, the first start with this version, and stands in the list of planned looks. The change does not depend on it: the longest wait is held by the test.

### Framework generality

The start of the server on every agent. On an agent without other machines there is nobody to wait for.

## Member: A server start no longer counts all usage rows again

- **Harm:** The server keeps a table of how much each model was used. At every start it counted all rows of that table, and nothing else could go on in the server meanwhile. The table grows with every day, so the start grew longer with it. The number that came out was thrown away, because it was already written down.
- **Smallest change:** one condition in front of one existing line: count only when no number is written down yet.
- **Left out on purpose:** how rows are written and removed, how the number is kept with each of them, the upper limit of the table, and the first start of a new table.

### Summary of the change

UsageLedger.ts: the count at the opening of the table runs only when no number of rows is written down.

### Decision-point inventory

Is a number written down: one look into the table. No judgment is made.

### 1. Over-block

Nothing is refused.

### 2. Under-block

A number that somebody changed by hand in the table would be believed. That was so before: the count at the start never replaced a number that was there.

### 3. Level-of-abstraction fit

Simplest sound route: the line that counts is changed itself. To count beside the start would only hide work nobody needs.

### Framework generality

The table of model use of this agent on this machine. Other tables that are read at the start stay as they are.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The clean-up of old rows uses the number for its upper limit and gets the same one as before. The two repairs of older tables add columns and leave the rows alone.

### 6. External surfaces

None. Nobody reads anything new.

### 7. Multi-machine posture

Every machine keeps its own table and its own number. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. The stored number stays right for both versions.

### Conclusion

The same number stands in the same place, and it is no longer counted anew at every start. To be looked at after the installation: the time the server needs at its first start to open the usage table.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing runs on after the opening of the table.

### Evidence pointers

tests/unit/UsageLedger.test.ts. To be looked at after the installation: the time the server needs at its first start to open the usage table.

### Seen before

- **Searched:** every place that writes or removes rows of this table, and every use of the number.
- **Found:** three places write rows and one removes them. Each changes the number in the same step as the rows. Outside the tests the number is used only for the upper limit of the table.
- **Used again:** the number that is already kept.
- **Differs:** nothing is new. The old line counted first and then kept the number that was there.
- **Honest limit:** the first start with a table that has no number yet still counts once.

### Constitution check

One completed run on the record on 29 December 2026 at 20:48 Pacific, 113 standards, 1 possible point, answered here:

- **Every machine keeps its own table and number (An Instar Agent Is Always a Multi-Machine Entity):** this was so before and the change does not touch it. The number is the count of the rows in one table on one disk, and serves only the upper limit of that table. A number for all machines would be wrong for each of them. What people see of the use on several machines is put together by the existing views, which this change leaves alone.

### Second-pass review

**Reviewer:** Token Pacing, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The difference was read in full, and with it every place of the file where rows are written or removed.
2. Three places insert rows. Each counts only rows that were really inserted, and writes the number in the same transaction.
3. One place removes rows, also in the same transaction, and never goes below zero. No table is dropped or renamed, and the two added columns leave rows alone.
4. So a crash cannot part the rows from their number. The count at each start never repaired anything, because the old number was kept.
5. The new case is red for the right reason: without the change the second opening counts as well.
6. The reader ran no tests. The test runs are listed apart. After the reading the same patch was put on the base of this package; its lines are the same.

Tier 1. Runtime file: src/monitoring/UsageLedger.ts. Test file: tests/unit/UsageLedger.test.ts.

- **Harm removed.** The server keeps a table of how much each model was used. At every start it counted all rows of that table, and nothing else could go on in the server meanwhile. The table grows with every day, so the start grew longer with it. The number that came out was thrown away, because it was already written down.
- **Smallest change.** One condition in front of one existing line: count only when no number is written down yet.
- **Left out on purpose.** How rows are written and removed, how the number is kept with each of them, the upper limit of the table, and the first start of a new table.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If the server goes down while it writes rows, the rows and the number are both there or both not, because they are written in one step. Without a number the next start counts once.
- **Does the server wait?** The start no longer waits for the count, except the first time for a table without a number.
- **Layer and authority.** No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine keeps its own table and its own number. Nothing is sent between machines.
- **External surfaces.** None. Nobody reads anything new.
- **Rollback.** Revert the commit. The stored number stays right for both versions.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes or removes rows of this table, and every use of the number.
- **Found:** three places write rows and one removes them. Each changes the number in the same step as the rows. Outside the tests the number is used only for the upper limit of the table.
- **Used again:** the number that is already kept.
- **Differs:** nothing is new. The old line counted first and then kept the number that was there.
- **Honest limit:** the first start with a table that has no number yet still counts once.

### Constitution check

One completed run on the record on 29 December 2026 at 20:48 Pacific, 113 standards, 1 possible point, answered here:

- **Every machine keeps its own table and number (An Instar Agent Is Always a Multi-Machine Entity):** this was so before and the change does not touch it. The number is the count of the rows in one table on one disk, and serves only the upper limit of that table. A number for all machines would be wrong for each of them. What people see of the use on several machines is put together by the existing views, which this change leaves alone.

### Framework generality

The table of model use of this agent on this machine. Other tables that are read at the start stay as they are.
