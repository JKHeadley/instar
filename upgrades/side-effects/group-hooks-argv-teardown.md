# Side-Effects Review — Group: wait for the completion pipe to close before cleaning up session hook tests

**Version / slug:** `group-hooks-argv-teardown`

**Change class:** correction — corrects: observed: on 2026-12-17 two compaction-recovery cases of tests/unit/hooks-no-secret-argv.test.ts failed in teardown with ENOTEMPTY on rmdir of their own temporary log folders (two distinct folders): the traced case ("bash -x prints no token") on main c1a35146, which passed on isolation rerun, and the plain case ("the token rides only on curl stdin") on #4744 run 5c3c17ab. Neither log identifies which process was still writing — surface: the hooks-no-secret-argv unit test harness

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The hooks token test reads a run's results only after its completion barriers, and its teardown releases the run, then waits up to 30 s for the writers' completion-pipe EOF (or a process that never started) before removing the folder, leaving the folder in place and failing if that is not proven; the harness also validates the hook's exit and the recording curl, stubs tmux, and asserts the compaction-resume POST | hooks-no-secret-argv.md (the 14 Dec record for the original fix, unchanged) | the Mini focused screen nxHk3b2 on main 1af84d0e (head 5e7c1ecc, tree 4a41ac1d, lockfile blob 43a825d4): GREEN-FOCUSED, unit 40/40 passed, 0 failed, 0 pending, 3 of 3 paths matched the manifest, nothing owed to the full run; hooks-no-secret-argv 30/30, including both compaction-recovery cases that failed (plain on #4744, traced on main) |

The original fix's record, hooks-no-secret-argv.md, is unchanged. This group record covers the four test-only commits that follow it.

## Decision points
- **Base:** directly on main 1af84d0e (release v1.3.2225); four commits 096be243 (r1), f1c1fc1e (r2), db37b5b8 (r3), 5e7c1ecc (r3b), final test tree 4a41ac1d; only tests/unit/hooks-no-secret-argv.test.ts differs from 1af84d0e
- **Observed failures:** main c1a35146, traced case: ENOTEMPTY on its log folder in teardown, isolation rerun passed, recorded as a named flake. #4744 run 5c3c17ab, plain case: ENOTEMPTY on a different log folder in teardown; the verifier classified it isolation-rerun-ineligible (noMainEvidenceForTest) and isolation-rerun-skipped (reason related-to-change), and recorded failure. Those are the runner's classifications, not a causal finding. Neither failure was an assertion
- **Suspected mechanism:** a writer still running when teardown removed the folder. The hook's backgrounded compaction-resume POST (compaction-recovery.sh lines 542-546) and the old harness's child close handler support this, but it is a hypothesis: neither log names the writer
- **What changes, success path:** results are read only after the run's completion barriers (four, including the writers' completion-pipe EOF and the hook's bash exit)
- **What changes, teardown:** release the run, then a bounded wait of 30 s for writer EOF or a never-started process; remove the folder only on that proof; otherwise leave it in place and fail
- **Other harness changes:** validation of the hook's exit and of the recording curl, a tmux stub, and assertions on the compaction-resume POST
- **Split:** none: the four commits are successive revisions of one test file and land together
- **Screen:** nxHk3b2 on the Mini, 2026-12-17 11:02:44Z to 11:03:13Z, one run, receipt sha256 e0e09079: GREEN-FOCUSED, 40/40 passed (hooks-no-secret-argv 30, test-fixed-wait-ratchet 5, whole-src-scan-tests-ratchet 5), 0 failed; the plain and traced compaction-recovery cases and the backgrounded compaction-resume POST cases (plain and bash -x) passed

## Self-action
unbounded-self-action: none; none added: the change is one unit test file; every wait in its harness is bounded (a 20 s safety bound, the writers deadline, and the 30 s teardown wait)

## Signal vs authority
The change adds no decision authority. It changes when a test reads its output and removes its folders, and what the test asserts.

## Multi-machine posture
None: the change is one unit test file, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the test returns to its earlier harness. No state, config or stored data changes.

## Seen before

- **Searched:** main for the original record of this test (hooks-no-secret-argv.md, 14 Dec), and the run logs of main c1a35146 and #4744 run 5c3c17ab for this file
- **Found:** the 14 Dec fix moved the token onto curl stdin and added this test; on 17 Dec the test failed twice in teardown with ENOTEMPTY, once traced on main and once plain on #4744, on two different temporary folders, with no writer named in either log
- **Differs:** the earlier record fixed the hooks; this one changes only the test harness, which now proves every writer finished before it reads or removes a folder

## Second-pass review

**Reviewer:** Increasing Throughput, independent non-author — static CONCUR 6571ac20 on the test-only revision 5e7c1ecc (tree 4a41ac1d). Approval of the exact final composition is recorded separately, in the trace.
