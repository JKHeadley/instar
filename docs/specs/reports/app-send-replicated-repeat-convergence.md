# Convergence Report — An app message resent to a second machine: flag a possible repeat to the agent

## Cross-model review: codex-cli:gpt-6.2-astra

Every round ran GPT (codex-cli) and a clean-door Claude Fable 5.2 read alongside six internal reviewers. The clean-door read is not cross-family.

## ELI10 Overview

When the phone loses an answer and resends a message, the resend can land on a second machine after a takeover, and the agent gets the same words twice. Tests on 29 November showed this every time. The records the machines keep cannot prove the agent actually acted, so throwing the resend away could lose a message, which is worse. This change does the safe part: when the records show the message was already handed over once, the agent gets one line saying it may be a repeat and to check before acting. Nothing is dropped. It runs on the development agent first and goes to every agent once a live two-machine test passes there.

## Original vs Converged

- Draft 1 answered a resend from the stored record (delivered, intercepted, refused) without handing it off. Review showed a `delivered` record only proves the hand-off call returned, not that the agent acted, and that some paths would lose messages.
- Drafts 2 to 5 narrowed this to replaying a recorded interception and never skipping a delivery, added the repeat line, recording reasons, and a drain fix.
- Drafts 6 and 7 found and closed a relabel attack, a false "stopped" answer, and refusal writers the spec had missed.
- Draft 8, the converged version, keeps only the repeat line. Everything that changes delivery, and the recording it relies on, moved to CMT-133 by the Chief of Staff's split rule.

## Iteration Summary

- Round 1. Standards-Conformance Gate: ran. Externals and six internal reviewers found serious issues; design changed.
- Rounds 2 to 4. Standards-Conformance Gate: ran each round. Delivered-is-not-proof; the owner-liveness skip was dropped.
- Round 5. Standards-Conformance Gate: ran (1 flag). Refusal kinds and writer collisions were found.
- Round 6 (the Tier 2 cap). Standards-Conformance Gate: ran (0 flags). Four narrow design findings, one safety-class (a replayed kill); resolved by narrowing in draft 7.
- Round 7 (one narrow extra round, approved by the Chief of Staff, on the 6-to-7 change). Standards-Conformance Gate: not re-run on the diff; run on draft 8 below. Security and adversarial were quiet. GPT and clean-door found design points, all in the gated parts, so the spec was split.
- Draft 8. Standards-Conformance Gate: ran 5 times, LLM-judged and varying run to run. Each flag was disposed:
  - recording with no user-facing use: moved to CMT-133;
  - review shorthand: rewritten;
  - live proof: added;
  - per-machine switch: put in the coherence manifest;
  - fix versus capability: the Chief of Staff chose a short ladder.

## Full Findings Catalog (by theme)

- **Proof**: a delivered record is not proof of action; no skip on it (rounds 2 to 4).
- **Loss**: the drain skips another machine's refusals, including an undeliverable one. Moved to CMT-133.
- **Authority**: unsigned writer and kind labels; an enrichment relabel; a forged `handled` record. All moved to CMT-133 with that work.
- **Safety**: a replayed kill could report stopped while a session runs. Removed.
- **Line**: the line sits inside the server-only tag in both injection forms, its name is cleaned, it stays outside the 500-character choice, and a failed registry read is safe. In the converged spec.
- **Left behind** (precision): the message id in the line (CMT-133); the synchronous registry read; a re-forward writing a second undeliverable record (CMT-133).

## Experience fit

Source: the lessons-aware reviewer, rounds 5 and 6, and the person's stated outcome (the message reaches the agent once, is never lost, with no added delays). Verdict: fits. The line adds no wait and drops nothing. Contrasting case: a suppression would remove doubles but can lose messages, which the record cannot exclude. Limits: the line relies on the agent checking, and the double itself stays until CMT-133.

## Convergence verdict

Converged at draft 8 with the Chief of Staff's split ruling. The remaining design findings belong to parts that left this spec and are tracked on CMT-133 (Fri 4 Dec 18:00 PT).

## Related work review

The related-work search (five sources, 2026-11-30 07:10 UTC) is recorded in the spec's Related work section; every match is reused, extended or set aside with a reason.

related-work-review-sha256: cdeb97858eb7a7f1af46bb3ecc2dc1a09913b762784b9ec363563eeca17f4227
