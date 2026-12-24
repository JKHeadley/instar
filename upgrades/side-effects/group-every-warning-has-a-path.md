# Side-Effects Review — Every Warning Has a Path (1.x proposal for instar-2 #193 (open))

Harm and count: on 5 November 2026, one app screen showed “Degraded” for every agent while one agent had 13 internal reasons behind the word and nothing to tap; the cost was a cryptic warning with no action path.
Smallest change: add the approved registry article, its hierarchy back-link, the 1.x/2.0 alignment row and count, the health-issues back-reference, and the existing release and audit records.
Left out: runtime behavior, new warning logic, new checks, and any claim that the named checks prove a warning’s path is useful or reaches the exact item.

**Change class:** no-behaviour-change — adds a written standards article and records existing checks.
**Version / slug:** `every-warning-has-a-path`
**Date:** `2026-12-23`
**Author:** `echo`
**Second-pass reviewer:** echo-no-security-stalls, final read before the owner's approval

## Summary of the change

A constitution text change. A new article, *Every Warning Has a Path*, is added to the Interaction family as a tree node under *Operator-Surface Quality*, which gains the back-link. It carries the wording in #2826 and instar-2 #193 (open). The checks it names landed in PR 2818 and, according to instar-2 #193, a test in the iPhone app.

The rule text is copied from #2826 and instar-2 #193 (open); the original messages could not be read again. The registry names `tests/unit/console-warning-paths.test.ts`, `src/monitoring/healthIssues.ts` and `tests/unit/console-needs-first-screen.test.ts` as the concrete checks and implementation back-reference; according to instar-2 #193, `WarningPathsLintTests` in the Instar iPhone app does the same there.

## Decision-point inventory

None added. No code path changes.

---

## 1. Over-block

No block surface. The checks it names already exist and fail only a new unannotated warning, at development time.

## 2. Under-block

The checks prove a path exists, not that it helps. Warnings in other wording than the checked tones are not seen. The article says so in **Applied through**.

## 3. Level-of-abstraction fit

A child of *Operator-Surface Quality*: that parent says a surface must be good once reached, and this says what a warning on it owes the person. *Near-Silent Notifications* is the neighbour: it decides what may interrupt, this decides what a warning must offer.

## 4. Signal vs authority compliance

Compliant: the article creates no runtime authority. The named checks are test floors.

## 5. Interactions

*Agent Proposes, Operator Approves* and *The Person Decides; the Agent Does the Rest* stay in force: a path to act is not a task handed to the person, and a fix a person must do is reduced to the smallest step. Rule text is the wording recorded in #2826, unchanged.

## 6. External surfaces

None at runtime. The published constitution text changes.

## 6b. Operator-surface quality

n/a, no surface changes here.

## 7. Multi-machine posture

Repo-tracked text; unified.

## 8. Rollback cost

A revert of the text, the map rows, the count assertion and the re-recorded Interaction audit.

## Second-pass review

**Reviewer:** echo-no-security-stalls, final read before the owner's approval

**Independent read of the artifact:** done, PASS 2026-12-23

Read the final diff against the wording recorded in #2826 and instar-2 #193 (open); see `docs/specs/reports/every-warning-has-a-path-constitution-review-2026-12-23.md`.

## Counterpart

instar-2 #193 (open) proposes the same wording for the 2.0 rule book.

## Test expectations changed

`tests/unit/standards-coverage-ratchet.test.ts`: article count up by one.
