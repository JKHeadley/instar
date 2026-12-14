# Merge hand-off: bounded re-reads and re-offers on a slow path to GitHub (plain-English overview)

**Change class:** correction — corrects: observed: on 14 Dec a green, recorded group on current main sat unmerged for about eleven minutes (first hand-off 07:02:40, merged 07:14:03 PT) while the Studio's path to GitHub was slow (4-6 s TLS handshakes from about 07:01 to 07:12 PT): its hand-off failed reading main, the one automatic re-offer per head was spent, the re-offer failed on an unclassified checks read, and the opening PR read of a later pass failed once with gh's error text discarded; the same gap held another green for 51 minutes on 9 Dec — surface: scripts/safe-merge.mjs (the opening PR read), src/monitoring/MergeRunner.ts (which failed-read results keep a category), src/localVerify/handoffReadRetry.ts and src/localVerify/LocalVerifyService.ts (the re-offer budget and which read failures may use it), and their tests

When a group of changes has passed all its tests, the service asks the merge step to land it. The merge step reads GitHub several times first. This morning the Studio's connection to GitHub was slow for about ten minutes, so some of those reads failed. The service already tried once more after a failed read, but the slow spell used up that one try, and the finished group sat waiting.

Now three things are different. The merge step's very first read gets two quick second tries, as its checks read already did. When that read fails, the kind of failure is kept (never the raw message, which can contain private details). And a group that failed only because a read failed can be offered again up to three times instead of once. Each new try waits until the service has shown it can read GitHub again, and goes through every normal check. A failure after the merge was already sent, or one where that cannot be told, is never tried again; a person looks at it, as today.

## Seen before

- **Searched:** the local-verify journal for `refused:contexts-unverifiable` hand-off results (7 Dec, 9 Dec, 14 Dec), the existing re-offer store (handoffReadRetry.ts, from the 12 Dec #4661 outage) and safe-merge's checks-read retry.
- **Found:** 2026-12-09, a green PR refused the same way sat for 51 minutes until it was put back at the front by hand; 2026-12-12, #4661's 82-second outage, which added the single re-offer this change widens.
- **Differs:** that change made one re-offer; today's eleven-minute episode spent it inside itself. This keeps the same proof before each re-offer and allows three.
