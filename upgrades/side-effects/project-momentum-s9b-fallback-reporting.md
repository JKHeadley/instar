# Side-Effects Review — Project Momentum: report the stack's catch fallbacks (S9 follow-up)

**Version / slug:** `project-momentum-s9b-fallback-reporting`
**Date:** `2026-11-29`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent subagent with no author context (code review); verdict recorded below`

## Summary of the change

Every Project Momentum pull request (#4072 to #4113) failed two repo-wide ratchet tests in Throughput's verify on 29 Nov 2026. The focused Rule 7 lists never ran those tests.

1. **`no-silent-fallbacks`.** Main sits at the baseline of 493. The stack added 19 catch blocks that the ratchet counts as silent fallbacks. Each block now does one of two things:
   - **Reports through `DegradationReporter`** (11 blocks): capture fold, fingerprints, own logins, owner pause, command runner throw, priority-suggestion ask, spend reserve, spend settle and turn-end queue parse. The two capture-runtime `.catch` calls were already reported through the local `report()` helper; they now name `DegradationReporter` on the counted line.
   - **Carries a specific `@silent-fallback-ok` reason** where an empty result is the defined contract (8 blocks): `realpath` refusal, missing Codex cursor, non-JSON command spec, the judge outage recorder, strict JSON parses, a missing queue file, and the records envelope schema-reject counter.

   The count is now 493, and the per-file counts match main's.
2. **`feature-ladders-coverage`.** The ladder line on the spec in this tree already names the real entry, `projectMomentum`, which S9 adds. Nothing more is needed here.

The stack now merges once, through #4113 (Throughput decision, 29 Nov at 07:18 PT). Main is merged into this branch in a separate merge commit. The only conflict is `src/data/feature-ladders.json`, where both entries are kept.

## Decision-point inventory

None. Reporting a degradation is a signal, not a decision. No control flow or return value changes.

## 1. Over-block

No new block. Behaviour is unchanged.

## 2. Under-block

No change. The paths were already degraded. They are now visible on the degradation surface.

## 3. Level-of-abstraction fit

This uses the repo's existing degradation surface (`DegradationReporter`) and the established `@silent-fallback-ok` exemption.

## 4. Signal vs authority

These are signals only. DegradationReporter observes and never gates.

## 5. Interactions

The added reports sit on failure paths only. Core reports go through a new front, `src/core/momentumDegradationReporter.ts`, which does three things:

- It reports each (feature, key) at most once an hour. `DegradationReporter.report()` does not dedupe, and it persists the report and can file feedback, so without this a fold that keeps failing would report on every lease pass. The `dueKeys` report is keyed per project.
- It swallows any throw from the reporter, so reporting can never change the caller's control flow.
- It keeps at most 2,000 keys.

The turn-end parse reason states only the line's byte count and the error name, never the parse message, because that message quotes the start of the line.

## 6. External surfaces

Degradation events with feature names `ProjectMomentum.<area>`. These appear only when Momentum is on, which is dark by default.

## 7. Multi-machine posture

Unchanged. Degradation events are the existing per-machine reporter surface.

## 8. Rollback cost

A revert. No state changes.

## Second-pass review

Reviewer: independent code-review subagent with no author context, reading only.

- First read: CONCERN. Two should-fix items: the `dueKeys` report could fire every pass for each failing project, and the report calls were unguarded. There were also two nits: the parse reason could quote line text, and the records comment was overstated. All are fixed. The fix adds a rate-limited, guarded front, a fixed parse reason and a reworded comment, and adds `tests/unit/momentumDegradationReporter.test.ts`.
- Second read: CONCUR. The front's dedupe, the throw guard, the ratchet count (493) and the no-empty-catch-blocks result all check out. Behaviour is unchanged on every path, and the test covers the dedupe, the window and a throwing reporter.

Concur: second-pass reviewer, 2026-11-29 07:38 PT.

## Merge of origin/main (same PR)

origin/main was merged in. There were two conflicts:

- `feature-ladders.json`: both entries kept.
- `server.ts`: main's `lineSteward` key kept.

Main's `_stateSyncStoresResolved` resolver sits right at TypeScript's TS2563 control-flow limit. So the Momentum store now joins after main's unchanged resolver, through `withProjectMomentumStore()`. The store switch is `projectMomentumStoreOn()`, and the union and runtime start through `startProjectMomentumForServer()`. With Momentum off, main's resolved stores pass through as the same object. This was found by bisecting eight hunks; tsc on the merged tree was clean at 07:53.

Reviewers: one independent read of the pure merge (CONCUR: scope clean, no main key lost). A second independent read of the refactor (CONCUR 08:01: behaviour equivalent, the edge case is impossible, no circular import, the source-string tests still match).

The main-side split of that resolver is owned separately (Chief of Staff, due 1 Dec).
