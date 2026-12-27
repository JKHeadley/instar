# A green test result no longer waits for the deletion of its folders: side effects

**Change class:** correction — corrects: observed: on 27 December 2026, in seven green runs on a second test machine, the finished result was handed out only after the work folders were deleted, 6.8 to 8.6 seconds later. — surface: the time between the end of a green test run and its landing.

Tier 1. Runtime file: src/localVerify/orchestrator.ts, src/localVerify/runVerifyMain.ts, src/localVerify/LocalVerifyService.ts. Test file: tests/unit/localVerify/orchestrator.test.ts, tests/unit/localVerify/peerVerifier.test.ts.

- **Harm removed.** Before a change lands, a second machine runs all tests. A green run deleted its work folders first and handed out its result afterwards. In seven green runs on 27 December 2026 this deletion took between 6.8 and 8.6 seconds, 7.6 on average. For that long the result was ready and nobody could see it, at every landing.
- **Smallest change.** A green run ends its leftover programs, hands out its result and then deletes the folders. The machine that asked gets the result at once. The machine that ran it takes its next run only when the program has ended, as before.
- **Left out on purpose.** A red run is as before: some of its folders are kept as evidence, and its result names them. A run in the second lane, a small trial and a run on the leading machine itself are not taken early either. How the next run is started is a change of its own.
- **Over-block and under-block.** Nothing new is blocked.
- **Failure.** If the deletion fails, a line in the log says so, the green result stands, and the next run removes the rest. If the program ends badly after the result was written, the result stands as well.
- **Does the server wait?** No. The question for a result reads one small file more while a run goes on.
- **Layer and authority.** No authority changes. The result is checked in the same way, signed with the same key and judged by the same machine. See docs/signal-vs-authority.md. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change works between two machines: the one that runs the tests writes the result early, the one that asks receives it on the same signed way as before. Both need this version. With an older version on either side everything goes as before. For a team nothing changes: the result goes only to the machine that asked, over the same signed way, and nobody else can read or act on it.
- **External surfaces.** None is changed. The answer to the other machine has the same form and the same signature.
- **Rollback.** Reverting brings the old order back. Nothing stored changes.
- LIVE: on with the installation

## Seen before

- **Searched:** every place where a run deletes its folders, every reader of the result file, the start of the next run, the sweeps at the start of a run and of the server, and the tests of all of these.
- **Found:** the result file was written by the last step of the program, behind the deletion. The leftover programs must still be ended before the result goes out, because they could disturb it; that order is kept.
- **Measured first:** in 22 earlier results the next run was sent 14.7 seconds after a green result at the earliest, and the longest deletion took 8.6 seconds. These runs are from before the change and prove no minimum. A run that comes sooner is told that the machine is busy and is sent again, as today; how often this happens is counted after the installation.
- **Runs that a restarted server takes over** are left out without a new rule: a run handed over by another machine is never taken over.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; both are answered here.

- **Claims carry their evidence and its limits.** Right. The 22 results are from before the change and prove no shortest time between two runs. The text now says so, says what happens when a run comes sooner (it is told that the machine is busy and is sent again, as today), and has this counted after the installation.
- **An agent always serves a team.** The text now names it: the result goes only to the machine that asked, on the same signed way as before. Who may receive a result or act on it does not change.

## Framework generality

The test line runs without an agent framework. Nothing here depends on Claude Code or Codex.
