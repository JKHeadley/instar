# Side-Effects Review — Report the first refused merge watcher listing

**Version / slug:** `watcher-list-alert`

**Change class:** correction — corrects: observed: the review of #4665 on 13 December found that one malformed check on the last page stops discovery for all changes and the first failed pass only writes a local audit entry — surface: GreenPrAutoMerger discovery through buildGreenPrDeps.listOpenPrs

## Summary of the change

A failed listing opens one Attention condition for the repository through the existing hub policy. The paged reader supplies structural page and positive safe pull request numbers. The hub records the observation time and receives the configured repository, a fixed failure category and those coordinates. Full diagnostic messages stay local. The watcher rethrows the listing failure and keeps the existing breaker.

## Decision points

A repeated failure of the same category at the same location stays quiet. A changed category or location refreshes the same condition. The first complete mapped listing, including an empty one, reconciles a prior condition even after a restart. A direct read never clears it. The hub controls delivery and reopening under the existing lifecycle preferences.

## Over-block

A delayed notification cannot stall selection. Synchronous errors and rejected delivery promises write list-alert-failed and leave a subsequent ordinary pass able to retry. No new timer, automatic verification, hold or merge is created.

## Under-block

Missing or muted Attention can leave a failure visible only in the audit. An open breaker delays evidence of recovery until a complete listing runs. A page failure may have no attributable pull request. The watcher never infers a number from command output.

## Signal vs authority

The current full listing remains authoritative for discovery. Attention is a signal only. No partial result, individual read or notification outcome can authorize a merge.

## Self-action

The watcher observes an existing scheduled read and updates one condition. It never schedules itself or changes another job.

## Multi-machine posture

Only the watcher on the lease holder makes the normal discovery pass. Suppression is in memory per watcher. Durable deduplication uses the repository condition in the existing Attention store. No new replicated state or configuration.

## Rollback cost

Revert the change and resolve any remaining listing item after checking the log. No data migration is needed.

## Seen before

Searched: listOpenPrRowsPaged, list-failed, postAttentionAggregate, watcher-paging-all-pages, exact handoff in the watcher source and side-effects records.
Found: 2026-12-13 (Pacific) #4665 validates every page and the watcher records tick-failed on rejection. The aggregate alert for individual changes runs separately.
Differs: the first refusal now reaches the hub even when the pass ends before individual candidates are gathered.

## Verification and review

The wiring tests exercise changed locations, repeated failures, command output privacy, reopening and a failing hub. HTTP tests cover the first failed reading and the existing breaker. The lifecycle test covers a corrupt check after an earlier merge, a direct target read and recovery.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec, handoff 4cd0ad28. Non-author source read of 60abed02 (5d9d39fa plus delta). The existing Attention hub applies its policy to one condition per repository keyed by fixed category and location. It clears on the first complete listing. Delivery is never awaited. Hub text includes the repository, a fixed category and coordinates only. The local log keeps an allowlisted cause. Concur.
