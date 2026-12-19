# Side-Effects Review — Group: queue pace reads three kinds of change correctly

**Version / slug:** `group-queuepace-adapter-drift`

**Change class:** correction — corrects: CMT-5196 — surface: the Pace card and GET /queue-pace no longer show finished improvement items as abandoned or turn hours with short-lived items into "unknown"

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Queue pace reads three transitions correctly: (A) an evolution action created and archived between two hourly reads counts as an arrival and an exit; (B) where an adapter declares untimestamped returns (`snapshotDerivedArrivals`: feedback triage and fix), a completion of an item that was not open is an implied return plus the completion, marked `turnover: 'incomplete'`; (C) an archived evolution action with status `completed` is a completion, never `exitedOther: auto-expired`, and a cancelled one is labelled `cancelled` | queuepace-adapter-drift.md | docs/specs/queue-pace.md §1 (adapter table) and §2 (reconciliation); CMT-5196 |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 67d70bf5 (release v1.3.2230). Main has since moved to 84427c17 (#4750). That change touches none of this member's files, and the patch has no path overlap with it.
- **Scope:**
  - code: src/monitoring/QueuePace.ts and src/monitoring/QueuePaceAdapters.ts;
  - tests: tests/unit/queue-pace.test.ts and tests/unit/queue-pace-adapters.test.ts;
  - records: the member's release note, record and plain overview, plus this group record.
  - Nothing from the queuePace fleet rung (CMT-5088) is included, and no fleet default changes.
- **Tier:** declared 1. The gate signal, reproduced from scripts/lib/classify-tier.mjs on the staged src and tests paths, is: suggested 2 by size (4 files counting tests), risk floor 1, no risk reasons. It is declared at the risk floor because a revert fully undoes it: it is measurement only, with no config, migration, route or stored-shape change.
- **Reviewers:**
  - member: one read-only, non-author Claude reviewer, 2026-12-18 11:55 PST. Concern raised, then fixed in the member record: the record had claimed the tuner skips incomplete rows, which the code does not do. The enforcement gap is tracked as CMT-5197. The reviewer concurred on everything else, including a replay over the real evolution archive.
  - this composition: Echo Ladder Operations, independent non-author, CONCUR on 52712ce9 (2026-12-18 ~12:11 PST): reviewed the single-member composition against the adapter source, event deduplication, reconciliation, the test cases and the manifest; no new activation or configuration; the incomplete marker is essential; the tuner gap remains CMT-5197.

## Self-action
unbounded-self-action: none; none added. The member changes how hourly reads are counted. It starts no action, loop, message or write beyond the existing ledger row.

## Signal vs authority
The member adds no decision authority. Queue pace is a signal. The only consumer that acts is the triage tuner, which is off by default and dry-run when on. Its exposure is stated in the member record (sections 1 and 5).

## Multi-machine posture
Unchanged: each machine measures its own owner stores, read through the existing `?scope=pool` view. During a rollout, machines on different versions read the same kind of hour differently until all have updated.

## Rollback cost
Revert the commit. No stored data changes shape. Old ledger rows stay as written.

## Seen before

- **Searched:** the queue-pace history on main; the ledger on Echo; open and recent PRs touching src/monitoring/QueuePace*.ts (none open).
- **Found:** queue pace v1 shipped 2026-10-31 (#2481), with snapshot-derived arrivals and exits (docs/specs/queue-pace.md) and the evolution adapter reading every archived action as an auto-expiry exit. The evolution archive sync fix of 2026-11-27 (dfbb071e) changed how the archive is written, not how queue pace reads it. The three misreadings were first traced on 2026-12-18 (CMT-5196; docs/specs/reports/queuepace-fleet-graduation-evidence.md on the queuepace-fleet branch). No earlier report of them was found.
- **Differs:** archived actions now count as arrivals and are labelled by status, and the snapshot-derived arrival rule extends to completions of items that were not open.

## Second-pass review

**Reviewer:** one read-only, non-author Claude reviewer for the member (see Decision points). Composition: Echo Ladder Operations, independent non-author, CONCUR on 52712ce9 (2026-12-18 ~12:11 PST): reviewed the single-member composition against the adapter source, event deduplication, reconciliation, the test cases and the manifest; no new activation or configuration; the incomplete marker is essential; the tuner gap remains CMT-5197.
