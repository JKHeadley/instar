# Re-offer a current-base pass when main recovers

**Change class:** correction — corrects: observed: PR 4631 passed on current main at 12:21 Pacific on December 12 but its handoff was declined and the fresh request returned recorded — surface: Local Verify merge handoff after main health recovery

A pass declined solely for unhealthy main is retained in memory. The service offers it once after recovery when no verify or merge handoff is active. Holds retain their authority. A newer verdict supersedes the pass. The same lease and protected base are required, and the existing watcher checks the PR head and all landing rules. A changed base or lease uses fresh verification. The wait list is bounded by queue capacity and is cleared on server restart.

## Seen before

The existing stranded-green map re-offers status refusals after main recovers. This refusal occurs earlier, during base preparation, and needs a current-base-only retry with no persisted status marker.

## Scheduling tradeoff

The re-offer waits for active verification to finish so its merge cannot move protected main underneath an in-flight change. It may wait longer during steady traffic. If another change lands first, the retained result still needs a fresh run.

## Second-pass review

**Reviewer:** One Decision Card (echo-one-decision-card)

CONCUR on exact tree 381636d9 at 12:45 Pacific, handoff d38a9b05-c761-4b0a-8b7c-882c2ebccff0. The reviewer confirmed the unchanged-base requirement, existing merge gates and one re-offer limit. The idle-slot tradeoff is accepted for this change.
