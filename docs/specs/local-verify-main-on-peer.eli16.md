# The test of the main line can run on either test machine

## What this is

Instar tests every change before it is merged. It also tests the main line itself from time to time, to be sure the merged result still works. With two test machines, one of them (the coordinator) hands out the work and the other (the helper) runs what it is given.

## What went wrong

Only the coordinator could run the main-line test. The helper was allowed to test changes, never the main line. So when the main-line test was due, it waited for the coordinator's own slot even while the helper sat free, and while it ran it took the coordinator away from the changes waiting in line. On 2026-11-17 the main-line test waited 82 minutes on average, and it used 426 minutes of the coordinator in one day.

## What changes

The main-line test can now go to whichever machine is free first. This is a setting, and it is off until you turn it on (`monitoring.localVerify.mainOnPeers` on the coordinator, read live).

- The same fairness rule applies on both machines: while the main line is healthy, waiting changes go first until the main-line test has waited its 90 minutes. The helper is not handed the main-line test at every chance.
- The helper is only given the main-line test while the main line is healthy. If the helper's test fails, the main line is marked as under suspicion and the coordinator repeats the test itself. Only the coordinator's own failing test can mark the main line as broken, so a helper with a broken setup cannot stop all merging by itself.
- Only one main-line test runs at a time, on either machine.
- A newer version of the main line never stops a main-line test that is already running on the helper. It waits behind it, the same as it does on the coordinator.
- The helper checks for itself that the version it is asked to test really is part of the main line before it starts.
- If the helper's test fails, it sends back which test files failed, so the coordinator can still tell a repair from a change that is bound to fail.
- If the coordinator restarts while the helper is testing, it picks the same test back up afterwards.
- If the helper stops answering for five minutes, the coordinator takes the test back and runs it itself.
- If the helper three times in a row cannot confirm the version it was asked to test, it gets no main-line test for 30 minutes and you are told.

## Added on 30 December 2026

One detail has changed since this was written. If the helper answers "I don't know this test", for example after a restart, the coordinator used to take the main-line test back after two minutes. Now it first asks twice, tells the helper to cancel, and checks that the helper's place is really empty; this does not count as a fault. If the helper does not accept the cancellation, or its place is not empty, the coordinator still takes the test back after five minutes, and that does count as a fault. This change has been on main since 29 December 2026 (#5688).

## What you will notice

Nothing until you turn the setting on. With it on and two test machines, the main-line test starts sooner and changes waiting to be tested get the coordinator back more often. With one machine, or with the setting off, nothing changes.

A coordinator can also wait up to five minutes for a screened group that is about to be ready. It only waits when the group and the next main check have time to finish within the usual health limits. Main repair, overdue baselines and deliberate reruns still take their usual turns. The switch is off by default and can be turned off while the server is running.

A second machine can also help while changes wait in line, but this is off until you name it in the settings (`secondLaneMachineId`). It takes one change that touches different files than the change being tested and than two others in line. While it works, the first machine takes such others first and leaves a change that would clash for a little later. A change that somebody put in front on purpose never waits for this. When it is done, its change waits and goes in only between two tests of the first machine, so the first machine never loses a test because of it. If you remove the name, it gets no new change; one it is still testing is finished and goes in the same careful way. If the name is set and the machine still starts nothing, the log says why, for example that fewer than three changes are waiting.

This machine can be the second one as well, with borrowed Linux machines for the long part (`secondLaneOutside`, off until you name the program). It joins, builds and judges the change itself and sends only the test files out. Tests that need a Mac run here, or on another Mac if you name a program for that too (`secondLaneOutsideMac`), so that this machine stays free to answer you. A result from outside can only help to say "all tests passed": a missing answer, a doubt or a red test gives the change back to the first machine, which tests it as always. Changes to the test machinery or to shell scripts are never sent out. When a change touches code for macOS, only the tests that can reach that code stay on a Mac, and the others go out. If those are too many, or nobody can say which they are, the whole change stays. If its program is not there, because no machine is borrowed at the moment, every change simply goes to the first machine. When the first machine rests, this one tests every change itself, and then the borrowed machines can take over the long part of each of them, one change after the other. After silence it pauses for an hour, and after too many false reds for a day.

While the fast machine is away, a second computer can lead one such run while this one is still testing a change (`secondLaneOutsidePeer`, off until you name it). It takes only the change that builds on the one being tested here, and that change can only land after the first one has.
