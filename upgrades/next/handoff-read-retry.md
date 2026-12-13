<!-- bump: patch -->
## What Changed
A change that passed its tests on current main is no longer stranded when one GitHub read fails at the moment it is handed to the merge watcher. If the pull request read, the live main read, or the branch settings read fails before any merge is attempted, the passing result is kept, the queue moves on, and no new test run is started. The next successful status check of that change, with the settings readable again, offers it to the merge watcher once more, through every normal merge check. A failed read is now named for what it is: the watcher no longer calls an unreadable main a "stacked base" problem, and a main that really moved still asks for a fresh test run as before.

A running test of main no longer delays that retry, just as it never delayed the normal hand-off. If this machine stops being in charge while it reads main (checked after each read, right before acting), nothing is assumed: no new test run is started and no other hand-off's lock is touched. Only a main that has really moved asks for fresh tests. One behavior change: when the merge watcher itself reports that main moved under a change tested on current main, a fresh test run is now requested (before, nothing was requested).

## What to Tell Your User
Nothing changes for you. A short GitHub outage at the moment a change is ready no longer leaves that change waiting for a later pass that may never see it.

## Summary of New Capabilities
One bounded retry for a current-main merge hand-off that failed on a read before any merge attempt, woken by the next successful status check of that change. It shares the existing one-extra-attempt budget (spent when the retry is kept), expires after 10 minutes, and is visible in `mergeLine.readRetries` on GET /local-verify. How kept results ended without a retry (expired, evicted, invalidated, exhausted) is counted in `mergeLine.readRetryEnded`. Each of them is left to the ordinary watcher, which can only see it once the watcher pages through every open pull request.

## Evidence
On 12 Dec 2026 the M5 passed #4661. Studio accepted the current main base at 00:19:28 Pacific, a settings read failed at 00:19:37, and the watcher answered `stacked-base-unreadable` at 00:19:54 with nothing attempted. Settings recovered at 00:21:16, 82 seconds later, and the green waited for an ordinary watcher pass that could not see the change.
