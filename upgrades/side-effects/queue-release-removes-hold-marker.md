# Side effects: a queue release removes the [HOLD] marker its hold added

Rung 3 (Ladder Compass car 6, Chief a60148e6, 10 Dec 2026). A queue hold with `blockMerge: true` adds a `[HOLD: …] ` prefix to the pull request's title so the merge watcher will not merge it. `POST /local-verify/queue/release` ended the queue hold but left that prefix (it answered `mergeHold: 'not-removed'`), so a later passing run could not merge until someone edited the title by hand. On 9 Dec a hold placed while the other machine was running the change also cost that run (#4514, about 30 runner-minutes).

## Summary
The hold records the exact prefix its `blockMerge` added (`mergeMarker` on the hold record). The release reads it before clearing the hold and removes exactly that prefix through the merge watcher; a title that no longer starts with it, or a marker a person set, is left alone. The release answers `removed`, `already-gone`, `none-added`, `failed` or `unavailable`. If the marker is set but cannot be recorded, the hold's answer says `markerRecorded: false` with a note that the release will not remove it (Throughput 21182a4b). A hold placed while the other machine is running the change still sets the marker (a hold that blocks merging means the change must not merge) and now says so with `peerRunning: true`, so the holder can decide whether that run is wanted.

## Over-block
None added.

## Under-block
A hold placed before this ships has no recorded marker, so its release still leaves the marker (as today).

## Fit
The hold and release handlers in localVerifyRoutes.ts; two small methods in LocalVerifyService (record and read the marker); one optional field in operatorQueue.ts; a remove function in GreenPrAutoMerger and its wiring; tests for each side.

## Self-action
The release edits one pull request's title once, removing only the prefix its own hold added.

## Signal and authority
Unchanged: holds and releases are still the operator's requests; the merge watcher's gates are unchanged.

## Data and state
One optional string on a hold record in operator-queue.json; old records without it read as "no marker added".

## Rollback
Revert this commit. Markers added under it stay on their titles until removed by hand, as before.

## Screen

Laptop run-903 (Turns 1dd07335): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 4ee46bf4-d60e-4119-b05c-51e31898a3f8, harm-only, one round: "CONCUR on the marker-persistence fix. If the merge marker was set but could not be recorded, the hold response now says markerRecorded:false and explains manual cleanup; the test covers it. The queue hold still applies, so it does not allow a held change to merge."
