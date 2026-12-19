# Side-Effects Review — queue pace adapters read three transitions correctly

**Version / slug:** `queuepace-adapter-drift`
**Date:** `2026-12-18`
**Author:** `Echo (maturation build session, CMT-5196; precondition of the queuePace fleet rung CMT-5088)`
**Second-pass reviewer:** `one non-author reviewer (see below)`
**Change class:** `Change class: correction — corrects: CMT-5196 — surface: the Pace card and GET /queue-pace no longer show finished improvement items as abandoned or turn hours with short-lived items into "unknown"`
**Tier:** `1` declared. Gate signal reproduced from scripts/lib/classify-tier.mjs on the staged src/tests paths: suggested 2 by size (4 files counting tests), risk floor 1, no risk reasons. Declared at the risk floor because a revert fully undoes it: measurement only, with no config, migration or stored-shape change.

## Summary of the change

Every count-drift row on Echo in the 14 days to 2026-12-18 was traced to one of three measurement gaps (record: `docs/specs/reports/queuepace-fleet-graduation-evidence.md` on the queuepace-fleet branch). This change closes all three:

- `src/monitoring/QueuePaceAdapters.ts`, evolution adapter:
  - (A) it emits `entered` from an archived action's `createdAt`, so an action created and archived between two reads is counted on both sides;
  - (C) an archived action with status `completed` is a `completed` event at its `completedAt`, never `exitedOther: auto-expired`. Any other archived action is `exitedOther`, labelled `cancelled` when that is its status. A live completed action that is also archived dedupes to one event (same id, kind and time).
- `src/monitoring/QueuePace.ts` `reconcileInterval` (B): where the adapter declares `snapshotDerivedArrivals` (the owner keeps no timestamp for some returns: feedback triage, feedback fix), a `completed` event for an id not in the open set counts as an implied return plus the completion, and the row is marked `turnover: 'incomplete'`. An orphan `exitedOther`, or any orphan without that declaration, stays drift.
- Tests: `tests/unit/queue-pace.test.ts` (the implied return; without the declaration it is still drift; an orphan exitedOther never counts as a return) and `tests/unit/queue-pace-adapters.test.ts` (created-and-archived cancelled and completed actions; a completion archived after the last read; a live and archived completion counted once). The existing evolution test (an archive entry with no status) still expects `exitedOther`.

Size: 2 source files and 2 test files, about 60 lines of code and tests, plus the overview and the release fragment. One review round.

## Decision-point inventory

- `reconcileInterval` drift rule — modify. A completion for an item that is not open is no longer drift where untimestamped returns are declared. It is a measurement classification, not a gate: nothing blocks on it. Correction from review: the parent spec says incomplete rows do not count toward tuner eligibility, but the code does not enforce that (`hourlyWindow` counts every `ok:true` row; `classifyVerdict` and the tuner never read `turnover`). So triage hours that used to be count-drift become covered `ok` rows. An implied return adds one to both inflow and outflow, so the change in open items is unchanged, but coverage rises and a triage verdict can move from `unknown` to a measured one, including `falling-behind`. The tuner stays default off and dry-run. The missing enforcement is tracked separately (CMT-5197).

## 1. Over-block

No block/allow surface.

## 2. Under-block

A queue that declares `snapshotDerivedArrivals` can no longer flag a real double-completion (an item genuinely completed twice without returning) as drift; it counts as a return plus a completion instead. For feedback triage a second decision really is a second pass through the queue, so this is the correct reading. For feedback fix, a merge of an item that was not open is rare, and the row is marked incomplete.

## 3. Level-of-abstraction fit

Evolution's fixes sit in its adapter, which owns the evolution store's shape. The implied-return rule sits in `reconcileInterval` next to the existing snapshot-derived arrival rule that it extends, and it uses the same declaration.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface. Queue pace is a signal.

## 4b. Judgment-point check

No new heuristic at a competing-signals point; it is an id-set accounting rule.

## 5. Interactions

- Verdicts: evolution will now show completions, so a queue that read `shrinking-by-exits` or `holding` may read `catching-up`. That is the intended correction.
- Coverage: fewer count-drift rows means fewer `unknown` verdicts (`last3Ok`).
- The tuner only acts on feedback triage, from the `falling-behind` verdict. Implied-return rows can make a triage verdict measurable where it was `unknown` (see the decision-point inventory). The tuner is off by default and dry-run when on, so on default settings nothing acts.
- An archived completed action with no `completedAt` falls back to `archivedAt`. The real archive has none.
- Old rows on disk are unchanged; only new intervals use the new reading.

## 6. External surfaces

`GET /queue-pace` and the Pace card show different (correct) numbers for evolution and fewer unknowns. No new route, field, message or model call.

## 7. Multi-machine posture (Cross-Machine Coherence)

Unchanged: each machine measures its own owner stores (proxied-on-read through `?scope=pool`). Machines on different versions during a rollout read differently for the same kind of hour. That is visible only as different per-machine verdicts in the pool view, and it settles once all machines update.

## 8. Rollback cost

A code revert. No stored data changes shape and nothing is migrated.

## Seen before

- **Searched:** `.claude/scripts/seen-before.mjs` on "queue pace count drift | evolution archive exitedOther completed | triage untimestamped return" (conversations, memory, rulings, handoffs, changes on main, the failure log), plus merged and open PRs on GitHub matching queue pace.
- **Found:** queue pace v1 shipped 2026-10-31 (#2481). That version introduced the archive-as-auto-expiry reading and the snapshot-derived arrival rule this fix extends. The evolution archive sync fix of 2026-11-27 (dfbb071e) concerned writing the archive, not reading it for pace. The misreadings themselves were first found on 2026-12-18, when the 16 count-drift rows were traced for the fleet rung (CMT-5088). No earlier report, failure or fix for them was found.
- **Differs:** this is the first correction of how queue pace reads these transitions. Archived evolution actions now count as arrivals and are labelled by status. A completion of an item that was not open is counted as an implied return only where the queue declares untimestamped returns.

## Second-pass review

Not required by the high-risk list. One non-author read before the commit per the standing one-review rule.

**Reviewer (2026-12-18 11:55 PST):** a read-only Claude reviewer started with the goal, the diff and the file list, no author conclusions, no tests run. **Verdict: Concern raised, then fixed in this artifact.** The artifact claimed the tuner skips incomplete rows, and the code does not (sections corrected above; enforcement tracked as CMT-5197). Everything else concurred:
- the dedupe order gives the intended result for created-and-cancelled, live-and-archived completed, earlier-window completions and restored actions;
- `snapshotDerivedArrivals` is set only for triage and fix, as stated;
- by reasoning the new tests pass and no existing queue-pace test breaks;
- a replay over the real archive gives each of the 12 class-A actions both `entered` and an exit in one window, with 2740 and 2749 to 2751 as completions;
- correction plus Tier 1 is reasonable.
