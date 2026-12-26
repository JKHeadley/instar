<!-- bump: patch -->
## What Changed

While main is suspect or red, the merge line now lands a change at once if it passed the full test on exactly the live main, or if only certified releases landed since. The watcher, the pull request status and `safe-merge` apply the same rule. A hold set in the verify queue now also stops the regular watcher round, and the lead is asked again directly before each merge.

A release of a hold with `blockMerge` now removes the hold's title mark before it ends the hold. If the mark cannot be removed, the change stays held and the answer is 502 `marker-not-removed`; the release can be sent again.

## What to Tell Your User

If you use Local Verify, a change that was fully tested on the newest main no longer waits or gets tested twice while main is being checked. A hold you set on a change in the test queue now also keeps your agent from merging it. If you put a change on hold and release it again, its HOLD mark now always goes too. If GitHub does not answer at that moment, your agent says so and can repeat the release.

## Summary of New Capabilities

No new setting. `GET /local-verify` lists under `mainHealth.releaseAdmitted` the changes proved to have only certified releases in between.

## Evidence

(1) Counted in the log of the test line of one coordinator from 14 to 26 December 2026: 16 changes were kept back with the reason that main is suspect although the main they were tested on was exactly the live main. 13 of them were tested again in full because main had moved on by the time it was healthy; one landed after 35 minutes. On 26 December #5344 was kept back by the line at 11:30 and landed by the watcher at 11:40, on the same main.

(2) One case in the log of one coordinator on 26 December 2026: release at 11:49:29 while the server was going down, green at 12:02:49, refused as held at 12:03:03, mark taken off by hand at 12:05:19, landed at 12:14:37. Until 10 December a release did not remove its mark at all (#4543).
