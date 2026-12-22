# Side-Effects Review — the simplest-route question in the two existing reviews

**Version / slug:** `group-simplest-route-question`
**Date:** `2026-12-21`
**Author:** `echo`
**Second-pass reviewer:** `a separate non-author reviewer`
**Change class:** no-behaviour-change — wording of two internal review forms and one reviewer prompt

**Tier:** 1. Wording in skill files, three rows in an existing update step, one test. A revert undoes it.

## Summary of the change

The standard *Occam's Razor — Simplest Robust Route* says each review records a `simplestRobustRoute` answer, and says itself that neither form has the field. This adds it: section 1b in `skills/instar-dev/templates/side-effects-artifact.md`, a section in the spec review report (`skills/spec-converge/SKILL.md`, `templates/report.md`), and a keep-or-cut verdict in the lessons-aware reviewer's existing Q6. The report rule for constitution-check flags is tightened. `PostUpdateMigrator.migrateChangeClassProducers` delivers the three files that are not always rewritten. `skills/instar-dev/SKILL.md` names the question in Phase 4 and Phase 5, so a brief written from it includes it.

## Decision-point inventory

None at run time. The reviewer's judgment gains one question.

## 1. Over-block

A reviewer can now hold a change over a check with no answer. That is the purpose. No code blocks anything.

## 1b. Simplest robust route

simplestRobustRoute: this is that route. The standard asks for a wording change to reviews that already run and argues against a checker.

- `three rows in the update step` — harm it prevents: existing agents keep the old forms (seen: these three files are not rewritten otherwise) — ordinary work it can stop or cost: none — without it: only new agents get the question — keep
- `a gate that refuses a missing answer` — harm it prevents: an empty section passes unnoticed (seen on 21 December) — ordinary work it can stop or cost: every change, for a well-formed but empty claim — without it: the reviewer must notice — cut, as the standard directs

## 2. Under-block

The update writes only the `.claude` copies of these three files; the `.instar` and `.agents` copies keep the old text, as they do today for the change-class wording. An answer can be written badly, and a reviewer can agree with it. The standard accepts this: the question is one of design judgment.

## 3. Level-of-abstraction fit

The question sits in the reviews that already hold the decision.

## 4. Signal vs authority compliance

No blocking logic. The reviewer keeps the authority they have today.

## 5. Interactions

`migrateChangeClassProducers` can visit the same file twice in one run. It replaces a stock file whole, so lines an agent added to one are lost, as before this change. The first copy brings the whole current file, so the second visit finds its marker and does nothing.

## 6. External surfaces

None outside agents that develop Instar. No operator-facing actions.

## 7. Multi-machine posture

Replicated by the ordinary update on each machine. No state.

## 8. Rollback cost

Revert the wording and ship a patch. Copies already updated keep one extra question, which does no harm.

## Seen before

- **Searched:** main and open pull requests for `simplestRobustRoute`
- **Found:** the standard itself, and specs that answer it in their own text; the reviewer's Q6 since 2026-11-19 (#3473)
- **Differs:** this puts the answer where its absence shows, and makes it decide something

## Second-pass review

**Reviewer:** a separate non-author subagent, read-only, 21 December 2026
**Independent read of the artifact: concur**

First read: HOLD, on two points (section 1b named no constitutional floor; the instar-dev skill did not mention the section) and five statements that were untrue, too broad or without a source. All were corrected. Second read: PASS. Its three wording points were then taken. Third read, after the constitution check: the new wording passes; two sentences of this record were corrected.

Section 1b, ruled in the third read: the three update rows, keep; the gate, cut.

## Constitution check

Ran on 21 December 2026 on this record and the full change: 111 standards, 5 findings.

- *Judgment Within Floors:* "only possible, so cut" was too absolute. Changed: such a harm counts when the author can say why it is likely or could not be undone.
- *Simplest Robust Route:* the answer can be short. Kept: most changes are small, and every extra piece still needs its own line.
- *Migration Parity:* the `.instar` and `.agents` copies keep the old text. True, and older than this change: they already lack the change-class wording. Those copies differ from the bundled file, so they need their own fix, tracked as CMT-5685.
- *Nothing that mattered is silently lost:* a stock file is replaced whole. The method is unchanged, but this change triggers it once more for these three files.
- *Verify the State, Not Its Symbol:* the step looks for a heading. Same step, same answer.

## Class-Closure Declaration (display-only mirror)

`defectClass: unbounded-self-action`, `closure: n/a`. No self-triggered action.
