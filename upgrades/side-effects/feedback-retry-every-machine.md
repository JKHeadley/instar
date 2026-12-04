# Side-effects review: every machine retries its own un-forwarded feedback

## Summary
Tier 1 (a revert fully undoes it; no state migration). Two source files, one new test file. Not a gate, sentinel or watchdog; no second pass required by the skill's list, but an independent reviewer is used anyway (Studio commit rule).

## What changes
- `src/core/FeedbackManager.ts`:
  - `startAutoRetry()`: an unref'd timer runs `retryUnforwarded()` 2 minutes after boot plus a random 0 to 5 minutes (so a fleet restarting together does not post at once), then every 30 minutes, and returns a stop function.
  - `retryUnforwarded()` shares one in-flight pass between the timer, the `feedback-retry` job and `POST /feedback/retry`.
  - After a pass, the forwarded flags are written onto a fresh read of the file, not the snapshot loaded before the network calls. If the fresh read is empty while the snapshot is not (file missing or unparseable mid-pass), the snapshot is written instead, so the store is never emptied.
  - `capFeedbackItems()` drops the oldest forwarded items first and keeps un-forwarded ones unless nothing else is left.
- `src/commands/server.ts`: calls `feedback.startAutoRetry()` where the FeedbackManager is built.

## Questions
1. **Over-block:** none. Nothing is refused that was allowed before.
2. **Under-block:** a machine whose config sets `feedback.enabled: false` still never sends (the M5 has been like this since at least 4 Nov). That is a configuration decision, out of this change. If the endpoint keeps failing for longer than the store fills, the oldest un-forwarded items can still be dropped once everything left is un-forwarded.
3. **Level of abstraction:** the retry lives with the store it retries, in the manager, not in a job, because the scheduler does not run jobs on a standby. The job is kept as a harmless second caller.
4. **Signal vs authority:** no decision point; this is delivery plumbing.
5. **Interactions:**
   - the timer, the job and the route can no longer run two passes at once, so no item is posted twice by overlapping passes;
   - `submit()` is unchanged: it already writes with a fresh read;
   - the 429 backoff state is shared, so a submit inside the backoff window still skips the POST;
   - each POST carries the item's `feedbackId`; whether the canonical front de-duplicates a re-posted id is the front's behaviour and is not proven in this repository. Overlapping passes on one machine no longer occur, and an item is marked forwarded only after a success response.
6. **External surfaces:**
   - every machine can now POST its backlog to the canonical front, at most one pass per 30 minutes and halted on a 429;
   - the first pass on each machine after this ships may send a backlog (the Laptop's 33 are already sent; the M5 sends nothing while its config disables feedback).
7. **Multi-machine posture:** machine-local by design. Each machine retries only its own `.instar/feedback.json`, where its un-forwarded items are written. The item id is a fresh random id made by the machine that received the report. I found no sync of `feedback.json` between machines, but did not trace every sync allowlist, so this states what was checked rather than a proof.
8. **Rollback cost:** revert the commit. Items marked forwarded stay forwarded; nothing to repair.

## Second-pass review
**Reviewer:** independent fresh subagent (no author context, read-only), CONCUR on staged tree `d2c90935e357b9e39a31c4dc2ede021e61f2d2df`, with three optional edits: keep the snapshot when the fresh read-back is empty, jitter the first run, and soften two claims it could not confirm from this repository. All three were applied, and it gave CONCUR again on `6af4397fe883b6af300d16ff0f6634b7e3ff04c5`. It checked the in-flight promise clears on failure; both timers are unref'd; a disabled config returns early; the in-process re-read cannot interleave with `submit()`; the cap keeps order; each test fails without the change.
