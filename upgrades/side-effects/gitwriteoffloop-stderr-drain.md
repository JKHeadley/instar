# Side-Effects Review — wait for git's error output before reporting a failed write

**Version / slug:** `gitwriteoffloop-stderr-drain`

**Change class:** correction — corrects: observed: WorktreeManager-create-off-event-loop.test.ts line 132 failed on 3 of 5 GitHub main runs on 12 Dec 2026 because a failed git write was reported one event-loop turn after exit and the error text lost git's own words — surface: gitWriteOffLoop failure message in WorktreeManager

## Summary of the change
- `src/core/WorktreeManager.ts` (`gitWriteOffLoop`): on a non-zero exit, the failure message is built when git's stderr ends or closes, capped at 250 ms by an unref'd timer; if stderr is already ended or destroyed, it settles on the next turn as before.
- The code commit was written by the owner in a cloud coding session and is carried unchanged. This records commit adds only this review, the release note and the trace.

## Decision points
1. Wait for the stream's own end or close signal, not a longer fixed delay: the message then holds everything git wrote, as soon as it is written.
2. A 250 ms cap: a helper process that outlives git can hold the pipe open, and a failure must still be reported promptly. `settle` runs once, so a late end after the cap does nothing.
3. The timer is unref'd, so it never keeps a process alive.

## Fit
Same settle-once pattern the function already used; only the moment the failure message is built changes.

## Signal vs authority
Not a gate. It changes the text of an error, not whether a write succeeds or fails.

## Multi-machine posture
Local to each process; nothing shared.

## Rollback cost
Revert the one code commit; the message goes back to being built one turn after exit.

## Self-action
None: at most one 250 ms timer per failed git write.

## Carried content
The code commit also adds `.instar/instar-dev-decisions/2026-12-12T16-25-52-657Z-dormant-studio-serving-trace.json`, a decision record whose slug names other work. It is carried byte for byte as the owner committed it; whether it stays is the owner's decision.

## Seen before
Searched: late stderr lost after exit | error text arrives late on a loaded runner
Found: 12 Dec 2026 the same late-text class in the Quick tunnel provider, which classifies a tunnel failure from error text that can arrive late (filed for its own small fix).
Differs: that is a different process and file; this change covers only the worktree git write.

## Second-pass review

**Reviewer:** Small Failures, an independent session that wrote none of this change, 12 Dec 2026, before 09:52 PT: CONCUR on the code at head 1be54ff2: the wait is bounded, settle runs once, the success path is unchanged. Accepted by the Chief at 09:52 PT.
