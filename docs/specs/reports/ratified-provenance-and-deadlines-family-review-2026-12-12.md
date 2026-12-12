# Standards family review: two ratified Substrate articles join the registry (2026-12-12)

## Scope and authority

This change adds two articles to The Substrate: *Claims Carry Their Evidence and Its Limits*, a tree node under *Verify the State, Not Its Symbol*, and *Deadlines Reflect the Work and the Wait*, a tree node under *Self-Unblock Before Escalating*. The owner approved both on 1 December 2026 at 18:07 PST; each article's own "Ratified by" line states that approval in plain words, with its date and time.

They were first prepared on 2 December against an older main and never landed. This is the same change carried onto main `21fa181907` (after the countdown re-date). The family review recorded on 2 December was bound to the Substrate text of that day, which no longer exists, so it is replaced by this one and is not published.

The approval that lets this merge is the owner's approving review on the pull request, on its exact final commit. Nothing here claims it has been given.

## The delta, measured

Against main `21fa181907`, `docs/STANDARDS-REGISTRY.md` gains:

- the two articles (Rule, In practice, Tree placement, Ratified by, Documented-only until), placed as the last two articles of The Substrate, before the line that closes the family;
- one "Tree node beneath it" line under each of the two parents;
- two list lines and the count line in the generated hierarchy block (51 relations become 53; parents stay at 28; articles without a parent stay at 57).

The Rule and In practice paragraphs and the Tree placement lines are the ones carried from the 2 December preparation without a changed character: the 31 added registry lines of the carried change were compared with the 31 added lines on this main before the two edits named in findings 5 and 7, and they were identical.

No existing article's text, tracker, date or reference changes. The Substrate goes from 28 to 30 articles and the registry from 108 to 110.

## What the reviewer read

The two new articles in full; the Rule, placement and enforcement lines of their two parents; and the Rule lines of the neighbours most likely to overlap or collide: *Quantitative Claims Must Bind a Subject*, *A Dispatch Supplies the Question and Withholds the Answer*, *Never a False Blocker*, *The Stop Reason Is the Work*, *Close the Loop* and *Deferral = Deletion*. This is a review of the two additions against their family, not a new audit of all 30 Substrate articles.

## Findings

1. **Placement of *Claims Carry Their Evidence and Its Limits*: fits.** The parent binds a check's account of the world and of itself: a symbol is not the state, and the absence of a signal is not the condition being true. The child applies the same demand to a claim an agent relies on or relays: an absence claim names where and when it looked and what it could not check, and a "never" claim needs a record that covers the scope. The child adds no rule about detectors and the parent states none about relayed claims, so neither restates the other.

2. **Overlap with *A Dispatch Supplies the Question and Withholds the Answer*: complementary, no collision.** That article governs how a check is requested (question in, expected answer out) and keeps a measurement apart from a guess about its cause. The new article's In practice paragraph describes a research brief that gives the question, likely sources and criteria, and asks for contrary evidence. It does not tell the requester to state an expected answer, so the two can both be followed.

3. **Placement of *Deadlines Reflect the Work and the Wait*: fits.** The parent says a blocker is the agent's to solve first, within its permissions. The child says the same about time: check the tools and the history before estimating, do now what can be done now, and name the real wait when one exists. It does not restate the parent's escalation ladder, which that article reserves to itself.

4. **No collision with *Close the Loop* or *Never a False Blocker*.** "If the dependency has no reliable end time, it gives the next check-in" is a cadence, which is what *Close the Loop* asks for. The article names a person's reply as one kind of real wait; it does not widen the closed list of human-only items in *Never a False Blocker*.

5. **Defect found and fixed: an admitted gap with no date.** Both articles arrived with the line "Documented-only until. Runtime checks are tracked separately." That uses the registry's heading for an admitted gap but gives no date and names no tracker. The registry's own rule is that documented-only is a countdown, not a resting state, and the countdown check's words for an undated gap are "a false claim with better manners". The check did not catch it because it only requires a date from a named list of articles. Fixed in this change: each line now reads with the date `2027-03-22`, the date the rest of The Substrate carries, and its own tracker (`STD-COUNTDOWN-claims-carry-evidence`, `STD-COUNTDOWN-deadlines-work-and-wait`). The countdown check now counts 6 article countdowns, up from 4. This line is registry metadata written by the preparing agent, not part of the wording the owner approved on 1 December; it is in the diff he reviews on the pull request.

6. **Stated, not changed: the two articles are not on the countdown check's required list.** They are counted because they now carry a parseable date. Adding them to the required list is a script change and is left for a code change, so that this stays a registry-and-records change.

7. **Found by the second reader and fixed: the ratification lines carried links and internal ids.** As carried, both "Ratified by" lines held two links into the owner's private conversation and two internal document ids, and the test comment held a conversation and message number. This repository is public, and a change must not add such numbers. Both lines now say in plain words who approved, when, and in reply to what; the test comment gives the date. The exact pointers are kept outside the repository. Three older ratification lines on main still carry such links; they are not touched here and are noted for a separate small change.

No finding is left open that concerns the design of either article.

## Checks run on the final tree

Run by the reviewer on the uncommitted tree, node from the agent's own install; no test suite or build was run:

- `generate-standards-hierarchy --check`: clean, 53 relations.
- `lint-registry-insertion-placement`: clean, 110 articles, 100 declaring a placement.
- `lint-registry-tree-parentage`: clean, 53 relations, all resolving in both directions.
- `lint-documented-only-countdown`: clean, 6 article countdowns and 39 sub-obligation countdowns, soonest 22 March 2027.
- `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path`: clean.
- `standards-coverage --json`: 110 articles, no false claim, no dangling reference; The Substrate reads 30 articles with its reference floor unchanged at 16 of 26.

`tests/unit/standards-coverage-ratchet.test.ts` now requires both titles and raises the article count from 105 to 107. That test was not run here; the count is reasoned from main's 105 plus two and must be observed on the test line.

## Limits of this review

One reviewer, who did not write the articles and did not make the re-application onto this main, but who did make the fix in finding 5 and wrote this report. A second reader who wrote none of it checks the fix and the figures before the change is handed to the test line; the side-effects record names that reader.
