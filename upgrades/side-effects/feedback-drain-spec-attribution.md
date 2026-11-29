# Side-effects review: the feedback drain spec quotes its operator approval (CMT-2351)

## Summary
Tier 1, documentation only: one spec file, two lines. No runtime surface.

## What changes
`docs/specs/feedback-factory-operating-drain.md`, following the constitution check of 27 Nov ("Attributed Statements Trace to Their Source"):
- The `approval-note` frontmatter used to say "Operator approved with frontier-model Instar agent as default readiness authority and human approval as escalation-only", with no words and no pointer. It now quotes Justin's approval message of 2026-07-20, with its marker `[source: telegram 29723/33857 2026-07-20]`. `GET /attribution/resolve` returns `found` for that marker. The reading of his caveat as the readiness-authority design is marked `[my inference]`.
- The body line "The operator requested one end-to-end merged PR" had no logged message behind it: the history search by words across machines for 10–21 July found none. It now states the choice as the spec's own and marks it `[source unknown]`.

## Questions
1. Over-block: no issue identified; no code changes.
2. Under-block: other specs may carry the same kind of unsourced credit. That is outside this commitment, which names this spec only.
3. Level of abstraction: the spec is where the credit was made, so it is where it is corrected.
4. Signal vs authority: not a decision point.
5. Interactions: the frontmatter still parses (js-yaml). `approved: true`, `review-convergence` and the rollout fields are unchanged.
6. External surfaces: none at runtime. Readers of the spec see the quote and the honest label.
7. Multi-machine posture: not applicable (a repository document).
8. Rollback cost: revert the commit.
