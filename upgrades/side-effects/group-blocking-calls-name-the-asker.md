# The record of blocking calls names who asked: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the largest line of the record on one machine, 1,176 blocking terminal reads and 5.8 seconds in five minutes, named only the shared helper and none of the about forty places that call it — surface: the log that explains why the server answers slowly

Tier 1. Files: src/monitoring/SyncCallRecorder.ts, src/data/awareness/sync-call-recorder.md, tests/unit/SyncCallRecorder.test.ts, upgrades/next/blocking-calls-name-the-asker.md (release note).

- **Harm removed.** The largest cause of blocking calls could not be found from the record: one line of 1,176 calls for about forty callers.
- **Smallest change.** Where the call is wrapped by the existing funnel withSyncOp, the sum's line names the helper and the next caller. The reading of a stack moved into one function that both uses share.
- **Left out on purpose.** The single lines for calls over 250 ms stay as they are, and so do calls outside the funnel. No new setting and no new field.

## Review

- **Over-block and under-block.** Nothing is blocked; the record is a signal only.
- **Two helpers in a row.** Then the second helper is named, not the place behind it. That is still closer than before.
- **Depth of the stack.** Node keeps ten frames; the asker is the eighth in the common case. If it is missing, the helper alone is named.
- **More lines.** One helper can now take several of the twenty places at the top. What does not fit is added to the entry for the rest, as before, and the limit of 500 callers stays.
- **Privacy.** The added name passes the same filter for function and file names as every other one.
- **Cost.** The stack was captured already; a few more of its lines are read, only for calls of 1 ms and more and one in about 200 of the shorter ones.
- **Layer and authority.** See docs/signal-vs-authority.md. No decision and no authority.
- **Interactions.** Nothing in the code reads these lines; people and agents do.
- **External surfaces.** The text of `at` in the `sum` lines is longer in this one case; the awareness note says so.
- **Multi-machine posture.** Machine-local by design: each server records its own calls.
- **Migration.** None. The awareness note reaches existing agents by itself.
- **Rollback.** Revert the commit.

## Seen before

- **Searched:** the recorder, its notes and its tests.
- **Found:** a label passes over the frame of the labelled function itself, for sites wrapped with timedSync.
- **Differs:** the terminal reads carry no label, and there both names are wanted.

## Constitution check

One run, 112 standards, one finding, repaired in the text after it.

- **Claims Carry Their Evidence and Its Limits.** The release note promised a faster diagnosis, which nobody has measured. It now says only what the test shows: the log names who asked.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
