# Side-Effects Review — The local verify orchestrator test type-checks cleanly

**Version / slug:** `orchestrator-test-types`

**Change class:** no-behaviour-change — test only: tests/unit/localVerify/orchestrator.test.ts gets three type corrections so a type check of the file reports no errors; no assertion and no shipped file changes

## What changes

A type check of this one test file reported 12 errors (13 Dec 2026, on the main head and on Group 27's tree). The project's own type check leaves tests out and Vitest does not type-check, so no run failed, but every gate that type-checks a changed test file had to tell these old errors apart from new ones. The three causes and corrections:
- 10 errors: a fixture built `as const` makes its lane statuses a read-only tuple, while the fake's options type wanted a mutable `string[]`. The options type and the two report helpers now take `readonly string[]`; they only read the list.
- 1 error: the busy-slot test read `r.overlaps` on the result union without narrowing. It now throws a clear error unless the result is a requeue (already asserted the line above), then reads `overlaps`.
- 1 error: `arg in unitFiles` did not narrow an object-literal index. `unitFiles` is now typed `Record<string, string[]> | null`.

## Decision-point inventory
- None: types only; the one added line throws only if the existing assertion above it would already have failed.

## 1. Over-block
None.

## 2. Under-block
None: no assertion is removed or weakened.

## 3. Level-of-abstraction fit
Types in the test file only.

## 4. Signal vs authority compliance
No change.

## 5. Interactions
None outside this test file.

## 6. External surfaces
None.

## 7. Multi-machine posture
None; test only.

## 8. Rollback cost
Revert one test file.

## Evidence

Narrow type check of the file with the project's compiler options and the tree's own src and scripts, on the Studio, 13 Dec 2026 11:25 PT: 12 errors before (Group 27's tree 78ad36ab), 0 after.

## Seen before

Searched: orchestrator.test.ts type errors | FakeOpts laneStatuses (tests on main and Group 27's tree, 2026-12-13)
Found: 2026-12-13, the same 12 errors on main 33eff130, 3113d625 and 046f9f7a; first raised for item 9 and item 1 builds, tracked in orchestrator-test-tsc-12.
Differs: removes them at the source rather than counting only errors on added lines.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 11:28 PT (66a25d4f): CONCUR on tree c91d2250 over aa7f3568: every edit is a type widening or a narrowing guard (readonly string[] on three read-only parameters and fields, an explicit Record<string, string[]> | null on unitFiles, a throw unless r.kind is requeue before r.overlaps, where the line above already asserts it); no assertion removed and no behaviour change.
