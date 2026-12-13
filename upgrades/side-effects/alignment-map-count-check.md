# Side-Effects Review — a check that recounts the alignment map's summary figures

**Version / slug:** `alignment-map-count-check`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** `one independent reader that wrote none of it, see below`
**Change class:** `Change class: no-behaviour-change — one new docs check script, its unit test and one entry in the lint chain; no agent code path, switch or setting changes`

Tier 1. A docs check and its test. The author ran the script on files; the author ran no test suite or build.

## Summary of the change

`docs/constitution-alignment-map.md` states its totals in several places that are kept by hand. On 2026-12-12 they had drifted: the summary said three 1.x-only rows where the map's own table held four, 100 articles where the registry held 111, and two listed amendments where the registry listed seven. Nothing recounted them.

`scripts/lint-alignment-map-counts.mjs` recounts four of those places from the map's table and from `docs/STANDARDS-REGISTRY.md`, and exits non-zero when they differ: the count cell (articles in the registry, articles with a row), the map result line (aligned, differs, 1.x-only), the sentence that spells the 1.x-only figure in words, and the bullet that says how many amendments the registry header lists. It also refuses a table whose rows are not numbered 1 to N without gap or duplicate, and a status that is not one of the three. It is added to the `lint` chain in `package.json` beside the other registry checks, and `tests/unit/lint-alignment-map-counts.test.ts` covers each refusal and the repository's own map.

**Simplest robust route.** The figures could instead be generated into the map. That would be sturdier but rewrites a hand-edited working document on every run; a check that fails is the smaller change and keeps the file plain.

**The 2.0 books (One Constitution, Two Books Aligned).** Neither book is touched. No counterpart applies.

## Decision-point inventory

- `scripts/lint-alignment-map-counts.mjs` — add — a docs check; blocks only the lint run of a change whose map summary disagrees with the map's table or the registry.
- `package.json` — modify — one entry added to the `lint` chain.
- `tests/unit/lint-alignment-map-counts.test.ts` — add.
- `tests/unit/lint-chain-completeness.test.ts` — modify — the new lint's name added to the required list, in the same commit that adds it to the chain, as that test asks.

## 1. Over-block

It can refuse a correct map in two ways, both loud and both named in its message: the map's summary wording changes so a line is no longer found (exit 2, says which line and that either the wording or the check must be updated), or a count passes 99 (the number-word helper stops there; the message then shows the digit). A change to the registry that adds an article now also needs the map's row and counts in the same change, or lint fails. That is the intended coupling: it is the drift this check exists to stop.

## 2. Under-block

Stated in the script's header. It does not check that any row's status is right, that a title matches its article, the Class breakdown line, the "more articles have no 2.0 counterpart" figure or the article-number lists beside it, the parenthetical list in the count cell, or the 2.0-only tables. Those stay hand-kept. An independent reader showed three such edits pass.

## 3. Level-of-abstraction fit

A lint beside the other registry lints, run in the same chain. It reads two files and writes nothing.

## 4. Signal vs authority compliance

It is a hard check on a derived figure, not a judgment: the table and the registry are the facts, the summary restates them, and a restatement that differs is wrong by definition. No judgment is taken from a person or an agent.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point. The comparison is arithmetic.

## 5. Interactions

- It must land with or after the map change that adds rows 101 to 111. On the map before that change it fails (four differences and one missing line), and so does the test's last case.
- A registry change that adds or removes an article, or changes the header's list of proposed amendments, must update the map in the same change.

## 6. External surfaces

None. The script is a development check; it is not shipped to agents and reads no network.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## Second pass

One independent reader, which wrote none of it, read the script and the test, ran the script on the real map and registry, and reproduced test cases 1 to 7 with node, all matching. It asked for five fixes, all applied: the script exited 0 without checking anything when started through a linked path or a path with a space; an inherited property name passed as a status; the number words stopped at thirty; a missing line hid the real differences and an unreadable file gave a stack trace; the header understated what stays hand-kept. Two expected strings in the test changed with the clearer messages; the author re-ran those two cases through the function and they match. The test file itself was first run as a suite in the pre-commit screen, not by the author. The two wiring lines (the `package.json` chain entry and the required-list entry) were added by the author after that read.
