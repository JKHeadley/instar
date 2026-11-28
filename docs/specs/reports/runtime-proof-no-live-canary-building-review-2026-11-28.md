# Building area review — two articles stop claiming a live delivery canary

Date: 2026-11-28. The change edits two articles in the Building family of `docs/STANDARDS-REGISTRY.md`: *Runtime End-to-End Proof — the canary standard* (Rule, Merged-into, In-practice and Applied-through fields) and *A Refusal Stays a Refusal* (Merged-into and Applied-through fields). This review records the family audit for the changed article content.

## What changed in the articles

- *Runtime End-to-End Proof* no longer says the G4 delivery canary is live. It says no recurring end-to-end probe runs today: the canary was an agent-home script, still on one machine, and none of the originating agent's five machines schedules it (pool job list, 2026-11-28). The only shipped recurring prober dials links already marked dead, is off on the fleet and runs dry on a development agent.
- Its Merged-into field no longer says a structure prevents the original failure; it says none does today, which makes the rule more urgent, not obsolete.
- `STD-SUBCOUNTDOWN-runtime-probe-generalization` keeps its date, 2026-12-21. The app send round-trip probe (Telegram Parity) is named as the remedy tracked under it.
- *A Refusal Stays a Refusal* drops the canary from the list of things preventing `sender-rejected` from becoming success, and its Applied-through field says the canary is not scheduled on any machine and names the same countdown; its Merged-into field points to *Runtime End-to-End Proof*.
- No other article and no other field changed.

## Review

- **Author:** echo (Telegram Parity), asked by the Chief of Staff because Design Standards, which owns the registry, is paused. `lint-documented-only-countdown`, `lint-standard-code-backreference` and `generate-standards-hierarchy --check` all exit 0.
- **Independent reader, read-only (claude-code subagent):** four rounds.
  1. NOT CONCUR: four wording findings: the canary did exist as an agent-home script; "only shipped prober" overstated (the hand-back check is one-shot); the Merged-into sentence contradicted the Rule; unverifiable spec dates. All four fixed.
  2. CONCUR on the article, with one more finding: the sibling article *A Refusal Stays a Refusal* made the same claim at its Merged-into and Applied-through fields. Fixed in the same change.
  3. NOT CONCUR on the accompanying side-effects and ELI16 notes only (they still said one article; the audit record was not yet written; one evidence pointer overstated). All fixed in this commit; the registry text itself was confirmed accurate.
  4. CONCUR: the audit, report and area hashes match, the floor is unchanged, and `standards-coverage.mjs --check` fails only on the direction guard for the two edited articles, which needs the operator's approving review on the commit (this PR is code-owned and waits for that review).

## Disposition

- No unresolved design question.
- The family's reference-resolution floor is kept as recorded; this change lowers no floor and cites no new file.
- The Building family's enforcement classification is unchanged: no article moved between classes.
