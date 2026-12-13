# Side-Effects Review — four more alignment-map figures recounted

**Version / slug:** `alignment-map-count-check-2`
**Date:** `2026-12-12`
**Author:** `echo`
**Reviewer:** One Decision Card, a non-author session: concur; ran the check clean on the map with rows 101 to 111
**Change class:** `Change class: no-behaviour-change — four more comparisons in one docs check script and their unit tests; no agent code path, switch or setting changes`

Tier 1. Stacked on `alignment-map-count-check` (commit 30d31765). The author ran the script on the real files and on edited copies. Round 1 ported its test cases to a node driver; the two purpose-rule test cases added in round 2 have not run anywhere. No test suite, build or tsc was run.

## Summary of the change

The first check left four hand-kept figures of `docs/constitution-alignment-map.md` unchecked; an independent reader showed edits to each still passed. `scripts/lint-alignment-map-counts.mjs` now also recounts:

- the "Eight more articles have no 2.0 counterpart" figure, as 1.x-only rows minus the registry's listed amendments;
- the Class breakdown line "Of the differs rows: ...", each class figure against the differs rows of that Class, and the figures' sum against the differs total (so a class left off the line is caught);
- the Map result's "plus 25 rule rows 2.0-only", against the 2.0-only rows of the section 6 table;
- the Map result's "13 purpose rules 2.0-only (6 partial)", against the section 7 `| Purpose rule | Status | Note |` table: the first figure against rows whose Status is exactly `2.0-only`, the second against rows whose Status begins `partial`.

Each follows the first check's pattern: a line it cannot find is reported as missing (exit 2), a figure that differs is a problem (exit 1). The header comment's measured and not-certified lists are updated.

Correction to round 1: the first version of this change left the purpose-rule totals out, saying the table held 12 rows marked 2.0-only and 7 marked partial. That was the author's miscount. The table holds 13 and 6, exactly as map line 16 says (owner ruling, Ladder Compass 15:58; a mechanical count agrees). The map needs no change, and the purpose-rule figures are now checked.

## Decision-point inventory

- `scripts/lint-alignment-map-counts.mjs` — modify — four comparisons added; rows now also keep their Class cell.
- `tests/unit/lint-alignment-map-counts.test.ts` — modify — the fixture map gains the three lines, the purpose-rule figures, the 2.0-only table and a purpose-rule table (two 2.0-only rows, one `partial: #99`); a refusal case for wrong purpose-rule figures and a missing-table case; one refusal case per new check; the header-figure case now changes the map's word instead of the registry list, because changing the list also (correctly) moves the "more articles" figure.

## 1. Over-block

A correct map is refused only if its wording for one of the four figures or the purpose-rule table header changes (exit 2, names the line), or if a listed amendment is ever not a 1.x-only row (the "more articles" figure assumes every listed amendment is one; true for all seven today).

## 2. Under-block

Still hand-kept, and stated in the header: the article-number lists beside the "more articles" figure, the parenthetical list in the count cell, and whether any row's status or Class is right. A purpose-rule Status that is neither `2.0-only` nor begins `partial` is counted in neither figure; none exists today (13 + 6 = 19 rows).

## 3. Level-of-abstraction fit

Same script, same pattern, same lint-chain entry. No new file, no new wiring.

## 4. Signal vs authority compliance

Arithmetic on figures restated from tables; no judgment.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point.

## 5. Interactions

Lands after `alignment-map-count-check` (it is stacked on it) and needs the map from that same line. On the real map at 30d31765 the script prints clean (111 rows, 55 aligned, 41 differs, 15 1.x-only, 7 listed amendments). Edited copies showed each new check fires: "12 purpose rules" (1 problem, exit 1), "(7 partial)" (1 problem, exit 1), "Nine more" (1 problem), "9 `CONFLICT`" (2 problems: the class and the sum), "plus 99 rule rows" (1 problem), and the breakdown with "4 `minor`" removed (1 problem: the sum).

## 6. External surfaces

None. A development check; not shipped to agents.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## Second pass

Pending: one non-author reading.
