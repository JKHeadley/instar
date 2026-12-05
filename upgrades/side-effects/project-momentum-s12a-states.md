# Side-Effects Review — Project Momentum S12a (wait facets, last verified, unknown, drifting, repeat-wake floor)

**Version / slug:** `project-momentum-s12a-states`
**Date:** `2026-11-29`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent subagent with no author context (code review, two reads); verdict recorded below`

## Summary of the change

This is the first half of docs/specs/project-momentum-s12-states.md (converged at the round-6 cap, approved). It is built on S9 (#4113) and is dark behind `projectMomentum.enabled` and the new `stateSync.projectMomentumS12` capability gate.

- **§0 validation.** `validateWaitJudgmentBody` checks the new judge answers on write and receive. Answers count only on judge-written records. Twelve S12 record types are registered as server-only, and none is session-writable. `gatedMomentumWrite` re-reads the gate before every write.
- **§1 facets.** All-held counting covers horizons, structural lineage and the 7-day node cap, over a non-empty runnable set. The `momentumFacet` input is applied before the Chief of Staff judge call. Supporting changes:
  - a `waitFacet` field on the check-event;
  - `clears()` skips facet events;
  - `workProjectsRoutes` shows "All steps waiting";
  - carry-forward is skipped after a facet tick.

  Only all-held is produced in S12a. The owner and fix-in-progress facets are typed for S12b.
- **§4 last verified and budget.** A budget skip writes one couldn't-check record with reason `budget`, only while the gate is open.
- **§5 unknown.** `source-probe` records are written by the lease holder with a slot-derived id. Writes are limited to three per streak and then one per source per day, with one `ok` record on recovery. The streak is carried per lineage.
- **§6 drifting.** Progress evidence ids (`pr:<N>` from the merged-PR read) are compared with node artifacts, and unlinked activity is passed to `assessTurn`. Ids are written only when Momentum pacing is on.
- **§7 floor.** A `linked-progress` binding-lifecycle event is written for a turn end assessed as progress, deduped by change key. `foldProjectCheckState` applies:
  - the floor;
  - the weekly floor-wake cap;
  - the breaker exemption with no parking;
  - the `restartsWithoutProgress` reset.

  A single `checkStateConfigFor` helper builds config for all nine call sites. A held wake is recomputed with `max(refusal + 30 min, next allowed)`.

## Decision-point inventory

| Decision point | Change | Floor |
|---|---|---|
| All-held facet before the judge | new, invariant (enumerable domain) | non-empty runnable set; horizons; never on uncovered nodes |
| Unknown after 3 failed probes | new | judgment-candidate, floor 3 |
| Repeat-wake floor / breaker exemption | changed pacing | never below `minCadenceHours`; overflow returns to full cadence, never parks |
| Drift label | new label | label only, no action |

## 1. Over-block

The facet suppresses a restart only when every runnable node is covered by a judge-written blocking wait. Carry-forward after a facet now forces a fresh judgment, so a facet cannot hold a project quiet once its waits stop counting.

## 2. Under-block

- Owner waits never count toward all-held in S12a, because the judge prompt does not yet ask for owner answers. This is safe: it means a restart may happen that S12b would suppress.
- The notes for leaving the horizon, not-confirmed and unknown-per-source are S12b.

## 3. Level-of-abstraction fit

Facets are folds over replicated records, and pacing stays inside the Chief of Staff's own fold, reading its own journal. No new authority is added.

## 4. Signal vs authority

The facet and the drift label are signals. The only behaviour change is pacing: a shorter floor after verified linked progress, which the Chief of Staff agreed on 28 Nov at 23:28.

## 5. Interactions

- Legacy wait cards: `clears()` skips facet events.
- Older peers: the lifecycle event goes through the unknown-event path, and new check-event fields are stripped.
- Five read paths now apply the existing per-project jitter, so the displayed `nextCheckAt` shifts by up to ±10%. This is intended.

## 6. External surfaces

`workProjectsRoutes` shows the facet wording. The Momentum read route returns `states` and keeps evidence ids out of the bearer view. No owner-facing card or message is added.

## 7. Multi-machine posture

Unified:
- New records replicate on the `project-momentum-record` kind and are written only under the S12 capability gate.
- `linked-progress` replicates through the Chief of Staff journal.
- Probes are lease-holder only, with slot-derived ids, so machines cannot double-count.

## 8. Rollback cost

- Turning `projectMomentum.enabled` off removes every behaviour change. The off state is byte-identical, which tests check for progress ids, budget records and the held-wake minimum.
- Code rollback is a revert. Records already written are ignored by older readers.

## Second-pass review

Reviewer: independent code-review subagent, no author context, reading only.
- First read: CONCERN. One blocker (facet carry-forward) and four should-fix items (off-state progress ids, held-wake minimum, gate on budget records, drift id format). All of them are fixed, with tests.
- Second read: CONCUR. Every fix was verified correct and complete, including the merged-PR read's cache key (`merged-list:`) and the unchanged evidence hash; nothing new broke.

Concur: second-pass reviewer, 2026-11-29 05:50 PT.

Booked test record (Studio, through with-heavy-turn.sh, 05:50:47 to 05:52:16): tsc clean; unit 619/619 (23 files); integration 15/15 (3 files); e2e 5/5 (1 file).

## Landed-parent verification

This update carries the wait-state and repeat-wake changes onto the landed Momentum rehearsal commit. The conflict resolution preserves verified progress, complete roster reads, the roster cache, and existing turn-end wiring. The wait-state code and its deployment gates stay within the reviewed design.

An independent reviewer concurred on tree `a78c0bc9` after inspecting both conflict resolutions and the integration with the landed parent. On Laptop Node 24.14.1, type-checking passed along with 449 unit, 42 integration, and 5 end-to-end tests.

## Local restart judgment and action safety

This slice judges restart evidence on the session's owner machine. That machine checks local journal records and starts a new fingerprint baseline whenever attempt or binding ownership changes. A retry and a failed source read cannot reuse a fingerprint as new progress. Pacing credit belongs to the started attempt and passes a scope check when written.

An enabled pool whose replica lacks enrollment evidence treats that project's enrollment as unknown. This can withhold legacy restarts for some projects until fresh peer enrollment proof exists. The Momentum wake checks the open episode, latest stall, signed lease, and owner pause inside the executor lock after journal durability. It checks them again after reading session work state, before injecting text.

Cross-machine judgment is separate work. Project Momentum owns its design, with a draft due December 3 at noon Pacific. Review confirmed the final scoped authority and enrollment changes on source tree `897f2584e98a2873e87d69e59ec60259cc84ea2e`.

Exact Studio verification on Node 22 finished at 04:01:29 Pacific on d4f3ce0b. TypeScript passed, with 367 unit cases passed and six skipped, 17 integration cases passed and six end-to-end cases passed. Identity and the fixture reviewer both concurred on this exact tree.
