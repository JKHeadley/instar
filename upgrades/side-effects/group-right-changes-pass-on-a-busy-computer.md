# Side-Effects Review — Group: tests keep their port, and a short stop of the computer turns none of them red

**Version / slug:** `group-right-changes-pass-on-a-busy-computer`

**Change class:** no-behaviour-change — tests only, no product code

1. **Harm, one per member:** (1) Nine test files close a port and open the same one again, to check that the agent is reachable after a restart. In between, the system could give that port to another test, and a whole run failed for it on 30 December 2026. Measured beside a full load, the same steps lost their port 121 times in 52,429 tries, and never in 7,420 without load. (2) A test that measures time counts a stop of the computer as the fault of the program. In one night the computer stood still for about two seconds several times, and two full runs before a landing failed although the changes were right.
2. **Smallest change:** (1) The nine files take their port from the shared helper of the tests, which hands out ports below the range the systems give away, and the two that failed say which port was refused. LIVE: with the landing, for the tests only. (2) Every test file of the full run was run with a stop of 2.6 seconds inside each test, and the 68 files that turned red for it are repaired at that place. LIVE: with the landing, for the tests only.
3. **Left out:** (1) Test files that close a port only at the end, or that move on to a new one. A second try when the port is taken would hide a program that does not give its port back. (2) Tests that only a change of the program could repair, and the cause of the stops, which is looked for on its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A port that is opened again belongs to its test | group-right-changes-pass-on-a-busy-computer.md | upgrades/side-effects/right-changes-pass-on-a-busy-computer.eli16.md |
| Tests do not blame the program for a short stop | group-right-changes-pass-on-a-busy-computer.md | upgrades/side-effects/right-changes-pass-on-a-busy-computer.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both remove a way in which a busy computer turns a right change red, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the ports a revert does. For the short stops a revert does.

## Side-effects questions

1. **Over-block:** None is known; the same cases run with another port. A test that is really broken can fail some seconds later than before.
2. **Under-block:** Two tests can still draw the same port from the helper at the same time. A caller that answers some seconds late for another reason than a stop is no longer seen in two of the tests.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The ports decide nothing outside a test. The repaired tests decide nothing outside a test run. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The files with the ports are changed by no other member. The repaired files read no port of the other member.
6. **External surfaces:** None; tests only; None; tests only.
7. **Multi-machine posture:** The ports are drawn on the computer that tests. The repaired tests run on the computer that tests.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the nine files draw a port from the system again. After a revert the tests count a short stop as a fault again.

## Framework generality

The ports belong to the tests and know no agent program. The repaired tests cover all agent programs as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The nine files passed three times on a Mac and three times on Linux, 122 cases a run, each time joined with the main line. The fault is a race, so no case fails by plan without the change. It was measured: beside a full run a port opened again was refused 65 times in 25,209 tries, and never in 38,230 when it was drawn the new way.
- All 73 test files concerned pass on Linux, 2,025 cases, and every repaired file passes on a Mac, also with a real stop at two different moments. Two programs that were made wrong on purpose still turn the tests red.

## 6b. Operator-surface quality

No page for the ports. No page for the short stops.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added; only tests change. The ports get no second try. The waits in the repaired tests have an end of their own.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A port that is opened again belongs to its test: 2026-12-28 #5572 "The port tests take ports from outside the usual range of the system"; 2026-12-30 #5703 "Tests knock where nobody can listen"; 2026-12-27 #5483 "A new agent gets a port that is really free, and setup checks that the right agent answers".
  - Tests do not blame the program for a short stop: 2026-12-24 #5068 "Three more test files give a started program more time".
- **Differs:** The shared helper was there; nine more files use it. The waits of the test tool were repaired this way before; these are the tests that look at the clock themselves.

## Constitution check

Checked for each change by 30 December 2026 (one check for the ports; one check for the short stops), every run completed; every point is answered in the member's record: One completed check for the ports with three remarks, all answered in its record, One completed check for the short stops with five remarks, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A port that is opened again belongs to its test

### Three questions

1. **Harm removed, and how often:** on 30 December 2026 a whole test run on a rented computer failed on one case of the home address for phones, although nothing was wrong. The case closes a port and opens the same one again. In between, the system had given that port to another test. Measured beside a full load, the same steps lost their port 121 times in 52,429; without load never in 7,420.
2. **Smallest change:** the nine test files that close a port and open the same one again take their port from our own helper, tests/helpers/freePort.ts, and the two that failed say which port was refused. It hands out ports below the range from which the systems give ports away.
3. **Left out on purpose:** test files that close a port only at the end, or that move on to a new one. A second try when the port is taken is left out as well: it would hide a program that really does not give its port back.

### What is known and what is inferred

- Two tests in different processes can still draw the same port from the helper at the same moment; it chooses from about six thousand. The comments in the tests speak of the system, which never gives such a port to anybody by itself.
- A new test that opens a port again and does not use the helper brings the fault back. The comment of the helper says when it is needed.
- The class was looked for twice, by two different searches of all test files. A test that says it in another way can have been missed.

### What changes

- **Home address for phones:** `same-network-first-phone` and `same-network-first-phone-alive`.
- **A server that comes back on its port:** `BootHealthBeacon`, `listen-early-boot-lifecycle`, `dashboard-restart-ingress`, `reply-while-server-is-down`.
- **Letters between agents:** `a2a-backup-routes`, in the unit and in the integration folder.
- **The test setup itself:** `test-setup-loopback-bind`.
- **A message that names the cause:** the two tests for the home address now say which port could not be taken and what the system answered. The small helper `tests/helpers/portRefusals.ts` reads that from a channel of Node and touches no server.

### 1. Over-block

None.

### 2. Under-block

None. No case is gone and no assertion is weaker; the one in `BootHealthBeacon` also checks that the wished port was really taken.

### 3. Level-of-abstraction fit

In each test, where the port is chosen. The shared setup cannot do it: it does not know which test wants its port back.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The earlier change gave a quiet port to tests that expect a closed port to stay free. This one does the same for tests that open it again, with the same helper.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a test that closes a port and opens it again gets it back, also while thousands of other tests run. Failure prevented: a whole run is repeated for a port that another test held. Guard: the measuring steps beside a full load, before and after. The race itself cannot be made red on purpose. In a trial another program holds the port before it is opened again: that one case turns red, and its message names the port and the reason.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier repairs of tests that failed on a port, for "port", "EADDRINUSE" and "already in use", and by meaning over all landed changes and orders
- **Nearest record:** the change of 30 December 2026 that gave ten test files a closed port that stays free
- **Found:** its helper fits here unchanged
- **Differs:** that change looked only for tests that expect nobody at the port; tests that come back to it were missed.

### Constitution check

Run once on the final text (30 December 2026, 113 rules checked): three remarks.
- Remove What Demands Attention: right, a later test can bring the fault back. A program cannot tell whether a test comes back to a port on purpose without reading its meaning, so the helper says when it is needed; the limit is named in the paper.
- Recall Is by Meaning, Not by Word-Match: a search by meaning over all landed changes and orders was made as well; the paper now says so.
- Claims Carry Their Evidence and Its Limits: the comments mean the system, which gives such ports to nobody by itself. That two tests can draw the same one is named as a limit.

### Second-pass review

**Reviewer:** Scaling the Test Line (non-author) read the head: CODE PASS (30 December 2026), and again after the message was added: exactly three files, only the message. It found the ninth file, which is in the change. Every setup is awaited, a second setup with the same folder takes the port from the stored state, no case fewer, no assertion weaker.

## Member: Tests do not blame the program for a short stop

### Three questions

1. **Harm removed, and how often:** in the night to 30 December 2026 the computer that tests finished changes stood still for about two seconds several times, and two full runs before a landing failed although the changes were right. A test that measures time counts such a stop as the fault of the program.
2. **Smallest change:** every test file of the full run was run while the computer seemed to stand still for 2.6 seconds inside each test, and the files that turned red once more with a real stop. 68 test files are repaired, each at the place that turned red. No product code changes.
3. **Left out on purpose:** tests that turned red only because of the way it was measured; tests that only a change of the program could repair; and the cause of the stops, which is being looked for on its own.

### What is known and what is inferred

- A stop that is longer than about four seconds can still turn some of these tests red.
- Where a test allows more time now, a program that became slower by less than that is no longer noticed there. Each limit stays below the time the fault would take, and one single short block below it is seen by the counters of a test, not by its times.
- A read that is slow only now and then can pass at its second try; the fault these tests are for hits every try.
- The round was measured once with each of two kinds of stop. A test that stands still at a rarer moment can have been missed.

### What changes

- **The clock belongs to the test:** where a short validity is checked, for example an answer that counts for two seconds, the test holds the clock and moves it itself.
- **Only the work counts:** where a computation has to be quick, the time the processor worked is measured and not the time that passed.
- **The limit has a shared margin:** where a test proves that something is not waited for, the limit is its own time plus a margin of four seconds, or the thing not waited for takes much longer.
- **A second try with new machines:** where a read has to be quick although another machine is silent, a slow read is tried once more from the start. A stop hits one of the two, the fault both.
- **Waits use the shared helper**, which knows the load of the computer.
- `tests/helpers/elapsedBound.ts`: the shared margin and the measurement of the work.

### 1. Over-block

None. No test became stricter.

### 2. Under-block

A slower program below the new limits; see the known limits.

### 3. Level-of-abstraction fit

In each test at the place that turned red. A single place for all of them is out, because each measures something else; what was the same is in the shared helper.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The shared setup already lets waits without a limit of their own outlast a short stop; that change landed before this one. None of the files is in both.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a test that is right stays green when the computer stands still for two or three seconds, and a wrong program still turns it red. Failure prevented: a finished change is sent back and a full run repeated for a stop that has nothing to do with it. Ruled out: running a failed test a second time, because that also hides real faults; a longer limit everywhere, because then a program that hangs would not be noticed. Guard: the same measurement on the repaired files, which stay green.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier repairs of tests that failed on a busy computer, for "stall", "pauses" and "short time limit"
- **Nearest record:** the landed change "Tests with a very short time limit no longer fail when the computer pauses them"
- **Found:** earlier repairs took the tests one by one, after each had failed; the shared helper for limits comes from there and is used here
- **Differs:** here every test was asked before it failed.

### Constitution check

Run once (30 December 2026, 113 rules checked), before the last two repairs, which come from it: five remarks.
- No Unbounded Loops: right. The wait in the desktop test now has an end of its own and says what did not come.
- Verify the State, Not Its Symbol (the retry of a signed request): right. The window the retry gets is now read exactly: what is left, not a second full one. A trial with a program that gives a second full window turns the test red.
- Verify the State, Not Its Symbol (the times handed to timers): kept. Both tests still wait for the answer itself; a caller that stays blocked runs into the time limit of the test. A caller that answers some seconds late for another reason is no longer seen there; the paper names that limit.
- Zero-Failure Standard: kept. The second try starts with new machines, and the fault the test is for, waiting for a silent machine, hits every try. A trial with a slow program turned it red. A fault that comes only now and then can pass there; the paper names that limit.
- Quantitative Claims Must Bind a Subject: kept. Every test file has a process of its own, and the measured function runs without a pause, so no other test works in that time.

### Second-pass review

**Reviewer:** Scaling the Test Line (non-author) read every changed file: CODE PASS (30 December 2026). Its first reading found two places where the new form would have hidden the fault the test is for: a second read that is quick in any case, and a page that says "answering" too early. Both were changed and read again. Then a real stop on a Mac found one more place, and the trial with a slow program another; that difference was read too and passed. The constitution check then found two weak places, a limit that would not have seen a second full time window and a wait without an end; both were repaired, read and passed.
