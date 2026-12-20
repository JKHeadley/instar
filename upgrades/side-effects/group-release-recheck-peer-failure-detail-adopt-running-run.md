# Side-Effects Review — Group: a passed run survives a release that is seconds old, a peer's failed run says why, and a run survives a server restart

**Version / slug:** `group-release-recheck-peer-failure-detail-adopt-running-run`

**Change class:** correction — corrects: observed: a pull request passed its full run and was sent back for a second one because a release had reached main seven seconds earlier, and a failed run on another test machine reached the machine in charge without its reason, and an unplanned server restart stopped a healthy test run and started it again — surface: the hand-off checks such a release again for up to a minute before it asks for a new run, and a failed run from another machine names its failed files, and a pull request's run that is still alive after a server restart is kept

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| the merge hand-off in src/localVerify, its release walk and its unit tests | pass-kept-across-a-fresh-release.md | one screen of the composed commit through Turns; receipt named in the description |
| the peer answer and its import in src/localVerify, one report script, and their unit tests | peer-pr-failure-detail.md | one screen of the composed commit through Turns; receipt named in the description |
| boot, adoption and stop of a live run in src/localVerify with the service tests (carries #3141) | lv-adopt-running-verify.md | one screen of the composed commit through Turns; receipt named in the description |

Each member keeps its own record with its decision points and its rollback.

## Decision points
- **Shared files:** all members change src/localVerify/LocalVerifyService.ts, and two also share its unit test file. The usual rule keeps such changes apart. The Chief of Staff agent made one exception on 2026-12-20, because each would otherwise wait for the landing before it.
- **Base:** main at the cut, the commit's only parent. The members were merged onto it in the order of the table, without a conflict.
- **Before READY:** one non-author read of the combined source, then one focused screen with every member's test list.

## Self-action
unbounded-self-action: gap, tracked as ACT-2754.

- **lvar8, a cancelled adopted run.** After the cancel grace, each tick of `checkAdoptedRun()` stops the run's process group again until the group is gone. While its leader is alive but cannot be identified, each tick reads `ps` again and signals nothing. Neither repeat has an attempt cap, a backoff or an entry in `src/testing/selfActionRegistry.ts`, so this group does not close the class: ACT-2754 tracks a bounded, registered controller for both. Until then the slot stays held and the snapshot says why (`stopWithheld`); nothing starts beside the run.
- **lvar8, the rest.** A kept run that ends without a result goes through the registered, bounded local-verify retry rule, and the past-ceiling stop fires once per run. lvar8's own record calls its closure a guard and says the stop fires at most once per run; that covers the past-ceiling stop only, and this section is the complete answer for the group.
- **rel1b.** One bounded re-check inside a single merge hand-off: at most four waits of 3, 7, 15 and 25 s under `RELEASE_RECHECK.maxMs`, a fresh read of main after each, and a stop when the hand-off loses ownership. It never starts itself again.
- **fm1d.** None: one log line per imported red answer.

## Signal vs authority
No authority added. A pass still needs the same proof, and no decision reads the failure detail. A kept run's result is read from its own result file, as any run's is.

## Multi-machine posture
Only the machine that holds the merge lease checks a release again, as before. The failure detail appears once both machines have the change; mixed versions are safe both ways. Each coordinator keeps only its own run on its own machine.

## Rollback cost
Revert the commit, which undoes every member. No stored data changes shape. Keeping a live run can also be switched off alone with monitoring.localVerify.adoptRunningRun.

## Seen before

- **Searched:** the history of releaseChain.ts, releaseDelta.ts, handoffReadRetry.ts and the hand-off in LocalVerifyService.ts, and every reader of the run-detail lines, and the boot path with its handling of left-over runs
- **Found:** 2026-12-18 #4757 and #4766, 2026-12-19 #4775 (a pass is kept across certified releases); 2026-12-13 #4666 and 2026-12-14 #4712 (a pass whose read of main or of the pull request failed is offered again); 2026-12-19 #4817 (a pass the merger was not ready for is offered again). The failure detail already travels for a failed check of main; 2026-11-13 #3139 and 2026-11-19 #3500 keep the result of a run that ends around a server stop
- **Differs:** none of those covers a proof that fails because GitHub cannot answer yet about a release that is seconds old, or carries the detail for a pull request, or keeps a run that is still going

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Each member was read on 2026-12-20; the answer on the combined source is recorded in the pull request's description.
