# Side effects: related-work review asks for the smallest useful first step (pilot)

Change: three questions added inside the existing `INSTAR:SPEC_RELATED_WORK` block of `skills/spec-converge/SKILL.md`, approved as a five-spec pilot by the Chief of Staff (message 9845b503, 2026-11-30), from the Layered Summaries post-mortem (items 2 and 3).

1. Over-block: none. The questions add no gate, no refusal and no new required field; `related-work-preflight.mjs` and the convergence tag writer are unchanged.
2. Under-block: none. Existing related-work checks are unchanged.
3. Level of abstraction: right layer. The questions sit in the one review that already asks reviewers to challenge reuse, before implementation is committed.
4. Signal vs authority: signal only. The answers are recorded for reviewers, not enforced by code.
5. Interactions: `PostUpdateMigrator.migrateSpecExperienceReview(result, true)` copies this block into installed agents' `.instar/skills/spec-converge/SKILL.md`. The block still contains `related-work-review-sha256`, which that migration requires, so installed agents receive the questions on update. `tests/unit/spec-review-experience-migration.test.ts` was run.
6. External surfaces: none. Agent-facing skill text only.
7. Rollback: revert the commit; the next update restores the previous block text on installed agents.
8. Multi-machine posture: unified; skill text ships with the release and the migration applies it on every machine.
9. Self-action: not applicable; no automated action is added.

Evidence: a blind replay of four cases with two internal reviewers (existing wording versus wording plus the questions), recorded at .instar/state/handoffs/design-review-pilot/result.md on the M5. Both reached the expected decision on all four; the questions made the first step smaller and the held-work list explicit, at about the same effort. Limits: one reviewer per arm, one model family, cases written by the author.

## Second-pass review
**Reviewer:** not required (Tier 1, wording only). Outside-model review is paused today by the Chief of Staff (d5a22463).
