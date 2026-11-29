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

### Second revision (2026-11-28 15:00 PT): the registry owner's wording

Design Standards, which owns the registry, agreed with correcting both articles and keeping 2026-12-21, and asked for three wording changes: scope "no recurring end-to-end probe runs today" to the originating fleet; describe the app send-and-reply probe as the first covered outcome, with the mesh refusal path and other critical outcomes as separate coverage duties; and say the canary "existed as an agent-home script" rather than "ran", since there is no run receipt.

- **Independent reader, different model family (Codex CLI, read-only, no author context):** four rounds on the revised text.
  1. NOT CONCUR: two sentences lacked the fleet scope; one sentence said the app probe *is* the first covered outcome; "last referenced as live", "which makes ... while still exercising" and an uncited "runs dry" implied activity. Fixed.
  2. NOT CONCUR: "nothing schedules it" unscoped; the prober described as dialing and proving without a cite; "30-minute cadence" read as observed; the two Merged-into sentences on "the original failure" read as contradictory. Fixed: scoped, cited and labelled as design, and the failure named (end-to-end delivery silently lost while every component reports healthy).
  3. NOT CONCUR, one blocker: "dials only links already marked dead" overstated `src/core/RopeRecoveryProber.ts` (it keeps probing an open episode until reclaim). Fixed.
  4. CONCUR: both articles scope the gap to the originating fleet, call G4 an agent-home script, name the app round trip as the first planned covered outcome with mesh refusal and other outcomes separate, and keep the countdown id and date unchanged.

## Disposition

- No unresolved design question.
- The family's reference-resolution floor is kept as recorded; this change lowers no floor and cites no new file.
- The Building family's enforcement classification is unchanged: no article moved between classes.
