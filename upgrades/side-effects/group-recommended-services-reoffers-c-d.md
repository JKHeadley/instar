# Side-Effects Review — Group: re-offer after a restore with no off-machine copy (slice C) and after repeated address outages (slice D)

**Version / slug:** `group-recommended-services-reoffers-c-d`

**Change class:** capability — ladder: entry: recommendedServices.reoffers

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| PR #3536: slice C (`state-loss-risk`, restore marker) and slice D (`address-repeatedly-down`, tunnel give-ups counted once per real outage) of docs/specs/recommended-services.md rollout step 4 | recommended-services-reoffers.md | With the switch off nothing is counted or sent; with it on, at most one re-offer a day under the spec's floor; an outage counts only after the address was seen up, never per retry or after an intentional stop |

This group has one member. It names its reviewers and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 339ebaaf (#4481 landed after the first screens; it touches none of this group's files). The member's content is PR #3536 (head 372f124a) with the repair trees prepared by Gap Fixes: code 440c5cf7 (outage counter, idle reset, temp-file write with cleanup) and side effects 67850c33. This group is that code on main 339ebaaf plus: this record; the member's corrected records (release note, side-effects record); the spec's rollout step 4 wording (slice D: the first give-up after an observed up state, reset on idle; slice C: the marker clear is attempted, not guaranteed) and its related-work review section and stamp, which the commit gate has required since 29 Nov; and the rollout entry recommendedServices.reoffers added to src/data/feature-ladders.json (registry data only; the code default stays off). Then its trace and decision record from the hooked commit. With the switch off, the effects are the restore marker write and its attempted clear, named in the member record. The final tree is screened once more, with the ladder coverage and parser tests added.
- **Original attribution:** the member's work is commits 29596511 (slice A), 7e0781e9 (slice B), a4fb65c8 (slice C) and 32b05afd (slice D) by Instar Agent (echo), 20 Nov 2026; slices A and B already landed in #3531 and #3534. The repair commits made without hooks (1aaf9426, 339b0961) and the screen commit 026d4dec are not carried: only their trees are.
- **Scope:** src/recommended/reoffers.ts, src/core/restoreMarker.ts, src/core/BackupManager.ts, src/server/recommendedServiceRoutes.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/data/awareness/recommended-services-reoffers.md, src/data/feature-ladders.json (the one rollout entry recommendedServices.reoffers), the spec docs/specs/recommended-services.md with its related-work section and its convergence report docs/specs/reports/recommended-services-convergence.md (round 7 appended), the spec's two plain overviews, the unit, integration and e2e tests, the member record, its release note, and the member's original decision records and traces of 21 Nov 2026. PR #3536 stays open and is not changed.
- **Reviewers:** member code: ODC (non-author), CONCUR on the repair 1aaf9426 (tree 440c5cf7) after its hold on an intentional stop followed by a failed restart was fixed; Ladder Operations' startup-counting finding fixed. Member side effects and release note: Increasing Throughput, independent non-author, CONCUR on final tree 689e041c (06b988b7, 18 Dec), after holds on the marker-clear wording were fixed. This composition: Jobs and Projects, independent non-author, CONCUR on final tree 689e041c on 339ebaaf (7f26f136, 18 Dec); the spec's related-work review and the rollout entry: Jobs and Projects CONCUR (body 5f3ade73, registry 3f72a34b).

## Self-action
unbounded-self-action: none; none added: the outage counter is a listener on the tunnel's own lifecycle events and adds no loop, retry or timer; re-offers stay bounded to one a day by the existing floor

## Signal vs authority
Signal only. A re-offer never changes a person's choice; only their confirmed yes does. The restore marker and outage count are inputs to that signal.

## Multi-machine posture
Outage counts are kept per machine. Re-offer rows replicate with the existing recommendedServices store, and only the machine that can reach the person sends, as for slices A and B.

## Rollback cost
Turn re-offers off on sending machines before reverting. Leave them off while an older sender could resume a pending C or D offer it cannot format: the parent accepts re-offer rows by kind syntax and resumes pending reservations before checking the kind, so an unexpired C or D reservation would reach a missing template. A reservation expires after seven days. A revert leaves ledger rows and local outage data in place. Only code with the restore check attempts to clear a valid marker, on the first tick with a ledger and owner, even with offers off; a revert can leave the marker behind.

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 339ebaaf; CONCUR on the final tree 689e041c (7f26f136). Member side effects: Increasing Throughput CONCUR (06b988b7). The member's code review: ODC, non-author, CONCUR on 1aaf9426 (tree 440c5cf7).
