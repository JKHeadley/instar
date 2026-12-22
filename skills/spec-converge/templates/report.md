# Convergence Report — {{SPEC_TITLE}}

**Spec:** [{{SPEC_PATH}}]({{SPEC_PATH}})
**Slug:** `{{SPEC_SLUG}}`
**Converged at:** {{CONVERGED_AT}}
**Iterations:** {{ITERATION_COUNT}}
**Final-round design findings:** 0

---

## ELI10 Overview

<!--
Two or three paragraphs in plain English. No jargon. Tell the user:
1. What this spec is (the problem it solves, the design it proposes)
2. Why it matters — what changes for users if it ships
3. The main tradeoffs — what this design does well and what it deliberately doesn't do

Tone: "We're adding a way for different parts of the agent to know what each
other is doing, because right now the user-facing session and the session
handling agent-to-agent messages are blind to each other..."

Assume the reader is smart but not a systems engineer. The user should be able
to read this section alone and decide whether to approve.
-->

## Original vs Converged

<!--
A dedicated section describing what the review process changed, also in
ELI10 terms. This is the most important section for the user to read.

Structure as: "Originally the spec said X. After review, it now says Y,
because [plain-English reason]."

Cover the 3-6 most significant changes. Skip cosmetic/minor ones. If a
major redesign happened, put that first.

Example:
  - Originally: any session could write anything to the ledger.
    After review: writes are restricted to a curated set of server-side
    sources. Why: untrusted writes made adversarial scenarios (session
    writing false commitments, poisoning context) too hard to defend
    against — the safer default is "read-only to sessions, writes only
    from infrastructure the user controls."

The user reads this section to understand what convergence changed.
-->

## Experience fit

<!-- The mandatory lessons-aware review's Q5, including abbreviated reviews.
Record: the attributable user goal/source; the ordinary journey and contrasting
cases; evidence and its limits; material findings and their disposition.
For trust/approval surfaces, assess needless repeat asks and unsupported coverage,
semantic task scope versus authority floors, and observed versus proposed ask-load
measurements. A no-conflict table is not proof of the intended outcome.
If the lens or its trust portion does not apply, give a surface-specific reason.
No invented approval quota or new constitutional obligation. -->

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
{{ITERATION_TABLE}}

## Full Findings Catalog

<!--
Structured dump for detail-oriented readers. Organize by iteration,
then by reviewer perspective. For each finding: severity, reviewer,
original finding text, resolution taken.
-->

{{FINDINGS_CATALOG}}

## Proportion

<!-- One line: change size (tier; files/LOC or spec lines), rounds used vs the
tier cap (3 for Tier 1, 6 for Tier 2+). Flag plainly when out of line. Signal only. -->

## Simplest robust route

<!-- simplestRobustRoute: the simplest route that delivers the behaviour, and why the spec does more
(or "the spec is that route"). Then the lessons-aware reviewer's Q6 list, one row per restriction:
harm prevented (seen, or only possible) | ordinary work it can stop | without it | keep or cut, by the
reviewer and not the author. The review is not finished while this section is empty. -->

## Left behind

<!-- Every PRECISION / long-tail finding not iterated on, one line each, plus any
design finding accepted at the cap with its reason and the queue it went to. -->

## Convergence Verdict

{{CONVERGENCE_VERDICT}}

<!--
Plain statement: "Converged at round N. The final review round
found nothing that changes what gets built; M items left behind. Spec is ready to approve and
build. To approve: the approver (the agent for its own spec; the operator only for a constitution
or protected-list amendment, or what their recorded instructions reserve) edits the spec's
frontmatter to set approved: true with approved-by naming who and why, then /instar-dev can
proceed with implementation."
-->
