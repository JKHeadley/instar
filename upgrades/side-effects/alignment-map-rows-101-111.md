# Side-Effects Review — the alignment map gains its eleven missing rows and loses three private numbers

**Version / slug:** `alignment-map-rows-101-111`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** `one independent reader that wrote none of it, see below`
**Change class:** `Change class: no-behaviour-change — one working document, docs/constitution-alignment-map.md, plus this file, the plain note and the trace; no code path, switch or setting changes`

Tier 1. One working document. No test, build or suite was run by the author.

## Summary of the change

`docs/constitution-alignment-map.md` compares the 1.x standards registry with the 2.0 purpose and rule book, row by row. The registry on main holds 111 articles with a Rule line; the map had 100 rows. This adds the eleven missing rows, 101 to 111.

Row 101 is *At a Glance — Visuals Lead, Detail Waits for a Tap*, ratified in 1.x on 2026-12-11 (#4573). Row 102 is *The Owner Needs Only a Phone and a Face or Fingerprint* (#4634), which the registry lists as proposed in 1.x and pending ratification there. Rows 103 to 111 are nine older articles in the order they reached main: *A Safeguard Must Leave a Benefit*, *Documents Stand on Their Own*, *Delight the User*, *Security Must Leave a Way Forward*, *The Owner Approves Security Trade-offs*, *The Owner Approves Metered API Spend*, *A Design Composes With Instar's Shipped and In-Progress Designs*, *Claims Carry Their Evidence and Its Limits* and *Deadlines Reflect the Work and the Wait*. All eleven are 1.x-only today: the 2.0 rule book on its main line has 123 rules and none carries these obligations. Seven of the last nine have a rule proposed in an open 2.0 pull request, and each row names it; a rule that exists only in an open pull request is not counted as a counterpart.

Four summary lines move with the rows. The count cell says all 111 articles with a Rule line have a row and names the pull requests that carried the eleven. The map result says fifteen 1.x-only rows where it said three: the table already held four (rows 41, 70, 93 and 99) where the summary said three, and these eleven make fifteen. One sentence that said "the three 1.x-only articles" says fifteen. It also points at row 108, which says where its fit with the master is unsure, so the sentence does not claim more than that row does. The note on the registry header, which said two proposed amendments, names the seven the header on main lists by row and the eight unlisted articles with no 2.0 counterpart.

Three owner conversation numbers are removed: a topic number in the row for article 39, an approval message number in the row for article 99, and a message number in one row of the change table. The dates and the approvals they refer to stay. This repository is public and those numbers point into a private conversation, so they may not appear here; each approval remains findable by its date in the operator's own conversation record, and the pull requests named in the same rows (#3219, instar-2 #204) carry the approved text. No statement is newly credited to anyone by this change.

This change replaces an earlier, unpublished one that carried row 101 alone; that one was cut before #4634 merged and its counts would have been one short.

**The 2.0 books (One Constitution, Two Books Aligned).** The map is a working document, not a book: it is not on the pairing check's list, and this change touches neither book. No counterpart applies.

**Simplest robust route.** One change to one file, replacing two smaller ones (row 101 alone, then the rest) that would each have landed counts already out of date. Deriving the counts by script instead of by hand would be sturdier but is a new mechanism and belongs in its own change.

## Decision-point inventory

- `docs/constitution-alignment-map.md` — modify — eleven rows added, four summary lines corrected, three private numbers removed.

No runtime decision point is added or changed. No file under `src/` or `tests/` is touched.

## 1. Over-block

No block/allow surface is added or changed.

## 2. Under-block

None. The map is checked by no machine and gates nothing.

## 3. Level-of-abstraction fit

The map is where the two books are compared, so missing comparisons are added in the map. Whether any of these articles is adopted into the master is the operator's decision and is not made here.

## 4. Signal vs authority compliance

No block/allow surface. The map states of itself that it is not an authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added. The judgment in each row is that the nearest master rules do not carry the article's obligations; each row names those rules and what they leave out. For *The Owner Approves Metered API Spend* the row says plainly that it is unsure whether approval before any metered request fits the purpose's sign-off list.

## 5. Interactions

- Seven rows name a rule proposed in open instar-2 #207, #208 or #210. Nothing here says those will merge or what they will say when they do. If one merges, its rows are re-read against the merged text before any status changes; that re-read is on the author's carried list reported to the Chief of Staff with the master amendment, so it is owned and resurfaced, not left to memory.
- Rows 101 and 102 are re-read the same way if the master adopts those two articles; that is the operator's decision.
- The four summary lines are kept by hand and had drifted (three where the table held four). This change corrects them and does not add a check that would stop the next drift; that gap is reported to the Chief of Staff as its own item, not fixed here.
- The removed numbers stay in the repository's history. Removing them from history is not attempted here.

## 6. External surfaces

None. The map is not shipped as an asset any agent reads at run time and is not on the protected list.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## Constitution check

The built-in check was run four times on the changed lines and this note (2026-12-12, 15:07 to 15:08 PT). The first two runs raised six standards between them; the text was corrected for four (a prediction about unmerged pull requests removed, the follow-up given an owner, the simplest route stated, row 108's uncertainty carried into the summary sentence). Two remain on both later runs and are answered, not fixed: *Attributed Statements Trace to Their Source* (the private numbers may not stay in a public repository; the dates and the approving pull requests remain) and *Remove What Demands Attention* (the hand-kept counts; reported as its own item).

## Second pass

One independent reader, which wrote none of the text, checked rows 103 to 111 against the registry and the map on instar main and the rule book, purpose and open pull requests #206 to #208 and #210 on instar-2 on 2026-12-12, and asked for seven fixes, all applied. An independent reader had earlier checked row 101 and its counts against the same sources and concurred. Row 102 and the final counts (111 articles, 111 rows, 15 1.x-only, seven listed amendments) were added after #4634 merged; a further independent reader, which wrote none of it, checked the whole map against the registry on main at that merge: 111 Rule lines, 111 rows numbered without gap, every title an exact match, 55 aligned, 41 differs, 15 1.x-only, the seven listed and eight unlisted articles, and no private number left. It concurred with no fix required. One clause naming row 108 in the summary sentence was added by the author after that read.
