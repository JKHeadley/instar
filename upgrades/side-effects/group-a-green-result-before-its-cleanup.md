- **Harm:** Before a change lands, a second machine runs all tests. A green run deleted its work folders first and handed out its result afterwards. In seven green runs on 27 December 2026 this deletion took between 6.8 and 8.6 seconds, 7.6 on average. For that long the result was ready and nobody could see it, at every landing.
- **Smallest change:** A green run ends its leftover programs, hands out its result and then deletes the folders. The machine that asked gets the result at once. The machine that ran it takes its next run only when the program has ended, as before.
- **Left out on purpose:** A red run is as before: some of its folders are kept as evidence, and its result names them. A run in the second lane, a small trial and a run on the leading machine itself are not taken early either. How the next run is started is a change of its own.

# Side-Effects Review — Group: a green test result no longer waits for the deletion of its folders

**Version / slug:** `group-a-green-result-before-its-cleanup`

**Change class:** correction — corrects: observed: on 27 December 2026, in seven green runs on a second test machine, the finished result was handed out only after the work folders were deleted, 6.8 to 8.6 seconds later. — surface: the time between the end of a green test run and its landing.

## Summary of the change

A green result is handed out before the folders of its run are deleted. The next run still waits for the end.

## Composition

The single member is upgrades/side-effects/a-green-result-before-its-cleanup.md, with its plain record upgrades/side-effects/a-green-result-before-its-cleanup.eli16.md and its release fragment upgrades/next/a-green-result-before-its-cleanup.md.

## Decision-point inventory

May this result go out before the end? Only a finished, valid and green result of a run for another machine. Everything else goes the way it went.

## 1. Over-block

None. Nothing is refused that was taken before.

## 2. Under-block

A next run that arrives while the deletion still goes on is told that the machine is busy, as before. Until now none came that early.

## 3. Level-of-abstraction fit

Simplest sound route: The order of the steps is changed where the steps stand, and the early answer is given where the question is answered. No second file and no timer is added.

## Framework generality

The test line runs without an agent framework. Nothing here depends on Claude Code or Codex.

## 4. Signal and authority

No authority changes. The result is checked in the same way, signed with the same key and judged by the same machine. See docs/signal-vs-authority.md. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The result file is still written in one step, so nobody reads half of it. The end of the program closes the run as before; it finds that the result was handed out and does not record it a second time. A run that was called off gives no early result.

## 6. External surfaces

None is changed. The answer to the other machine has the same form and the same signature.

## 7. Multi-machine posture

The change works between two machines: the one that runs the tests writes the result early, the one that asks receives it on the same signed way as before. Both need this version. With an older version on either side everything goes as before. For a team nothing changes: the result goes only to the machine that asked, over the same signed way, and nobody else can read or act on it.

## 8. Rollback cost

Reverting brings the old order back. Nothing stored changes.

## Conclusion

A green change no longer waits for the cleaning. After the installation on both machines, the time from the end of a green run to the answer is read for seven runs. It was 7.6 seconds on average before; it must be under 2 seconds. Beside it is counted whether a next run was turned away because the machine was still busy: none is expected.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop and no retry. Each run hands out its result once.

## Evidence pointers

tests/unit/localVerify/orchestrator.test.ts, tests/unit/localVerify/peerVerifier.test.ts. After the installation on both machines, the time from the end of a green run to the answer is read for seven runs. It was 7.6 seconds on average before; it must be under 2 seconds. Beside it is counted whether a next run was turned away because the machine was still busy: none is expected.

## Seen before

- **Searched:** every place where a run deletes its folders, every reader of the result file, the start of the next run, the sweeps at the start of a run and of the server, and the tests of all of these.
- **Found:** the result file was written by the last step of the program, behind the deletion. The leftover programs must still be ended before the result goes out, because they could disturb it; that order is kept.
- **Measured first:** in 22 earlier results the next run was sent 14.7 seconds after a green result at the earliest, and the longest deletion took 8.6 seconds. These runs are from before the change and prove no minimum. A run that comes sooner is told that the machine is busy and is sent again, as today; how often this happens is counted after the installation.
- **Runs that a restarted server takes over** are left out without a new rule: a run handed over by another machine is never taken over.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; both are answered here.

- **Claims carry their evidence and its limits.** Right. The 22 results are from before the change and prove no shortest time between two runs. The text now says so, says what happens when a run comes sooner (it is told that the machine is busy and is sent again, as today), and has this counted after the installation.
- **An agent always serves a team.** The text now names it: the result goes only to the machine that asked, on the same signed way as before. Who may receive a result or act on it does not change.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference against the service, the program and the order of steps on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 5c4ac8fe7ee693d377f524eefd28f4e4063fcc62

1. It asked that a run taken over after a restart must not hand out its result early. That case cannot occur: a run handed over by another machine is never taken over. The reader checked this and withdrew the wish.
2. It measured seven deletions, 6.8 to 8.6 seconds. A next run that comes sooner than that would find the machine busy; none does today. A later change that starts runs sooner must ask the machine again.
