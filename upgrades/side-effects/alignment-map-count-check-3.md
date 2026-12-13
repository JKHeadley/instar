# Side-Effects Review — a cut-short purpose-rule row is reported, not a crash

**Version / slug:** `alignment-map-count-check-3`
**Date:** `2026-12-12`
**Author:** `echo`
**Reviewer:** a non-author helper session of the Ladder Compass: concur; read both diffs and traced the new test case by hand, ran nothing
**Change class:** `Change class: no-behaviour-change — one guard line in one docs check script and one unit test; no agent code path, switch or setting changes`

Tier 1. On main `ae6eea10`, which carries both earlier count checks. The author ran no test suite, build or tsc; the new unit test has not run anywhere before the screen.

## Summary of the change

A non-author reader of the second count check (the publisher session, 12 December) noted that in the purpose-rule comparison a table row with no second `|` (fewer than three cells) leaves the Status undefined, and the next line calls `startsWith` on it and throws. The lint then dies with a stack trace instead of saying which line of the map is wrong. `scripts/lint-alignment-map-counts.mjs` now reports such a row as a problem that names its line number and goes on counting. The row is counted in neither figure, so the count comparison also reports the difference.

## Decision-point inventory

- `scripts/lint-alignment-map-counts.mjs` — modify — one guard and one comment line in the purpose-rule loop.
- `tests/unit/lint-alignment-map-counts.test.ts` — modify — one case: a purpose-rule row cut to one cell gives the line message and the count difference, and does not throw.

## 1. Over-block

None added. A well-formed row always has a Status cell.

## 2. Under-block

A cut-short row in the main table or the 2.0-only table is unchanged by this: those loops do not call a string method on a missing cell (the main table reports an unknown status; the 2.0-only table counts rows only).

## 3. Level-of-abstraction fit

Same script, same pattern. No new file, no new wiring.

## 4. Signal vs authority compliance

Arithmetic on figures restated from tables; no judgment. A malformed row fails the lint before and after this change; only the message differs.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point.

## 5. Interactions

None. The exported function's return shape is unchanged. On the real map every purpose-rule row has three cells, so the new line does not fire there.

## 6. External surfaces

None. A development check; not shipped to agents.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## Rollback

Revert the commit. The check then throws again on a cut-short purpose-rule row.

## Second pass

One non-author reading, concur with no required fix. It confirmed the diff is only the guard and the one test, that no other loop can throw on a missing cell, and that a row typed with an empty Status never threw and still gets only the count message. Not checked by the reader: that the test passes when run (the screen proves it).
