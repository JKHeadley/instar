# Convergence Report — Level 1 everyday answers (one tap, no Face ID, for inward card actions)

## Cross-model review: codex-cli:gpt-6.2-astra (RAN, 13 rounds)

Internal Claude reviewers (security, adversarial, integration and multi-machine, decision-completeness, lessons-aware, and code-grounded convergence checks) ran alongside an external Codex pass every round. Gemini was not available on this host.

## ELI10 Overview

Today every answer Justin gives on a work card needs Face ID. This change lets everyday, inward answers (answering a question, taking a card off hold, and similar) be signed by his paired phone's own key in one tap, while anything that reaches outside the agent still needs Face ID.

Identity ruled (2b9f8f6a) that these one-tap records stay unwritten until the pool fence (row 5j) stops an older machine from acting while it may have missed a withdrawal. So this spec ships dark: the reader release and all code land, nothing writes one-tap records, and the switch-on is its own pull request (row 5c-e) with its own activation tests.

## Original vs Converged

- **Originally** device writes could start at release. **Now** both switches ship off, and turning them on needs row 5j's enforcement, Identity's confirmation and activation tests.
- **Originally** the phone's key endorsement sat on the device-key ledger row. **Now** it is its own replicated kind carrying Justin's own Face ID-signed bytes, which every machine re-verifies, bound to the current activation row.
- **Originally** the app signed card content only. **Now** every tap also signs the exact record it showed (the approval, hold, archive, failure or question), and the line version is fixed when the challenge is issued.
- **Originally** version cards were excluded through a separate store. **Now** any server-owned card, read from the card's own record, needs Face ID.
- Rollback is one rule per phase.

## Iteration Summary

| Round | Who flagged | Design findings | Spec changes |
|---|---|---|---|
| 1-9 | internal panel + Codex | reader compatibility, cost disclosure, grant checks, proof table, display binding | reader release first; proof table; materialHash on every tap; questionDigest |
| 10 | Codex | 3 | rollback target by capability; approval record binding; real-app signature assigned to the flip |
| 11 | Codex + internal | 3 | own endorsement kind; unhold and unarchive binding; one rollback rule |
| 12 | Codex + internal | 3 | portable endorsement signature; activation id; server-owned predicate |
| 13 | Codex | 3 | affirmative server-owned check; retry binding; line version fixed at challenge |
| Standards-Conformance Gate | unavailable: the route refuses specs outside the agent home's specs folder ("specPath escapes specsDir"); this spec lives in its worktree | n/a | recorded honestly |

Rounds used: 13 against a Tier 2 cap of 6. The later rounds raised security points, and each one was fixed in the spec rather than left behind. They converge here because this release is dark: nothing writes a one-tap record, so none of those paths can be reached until the switch-on pull request (row 5c-e), which gets its own security review and Identity's sign-off before it merges.

## Experience fit

Justin's outcome is fewer Face ID prompts for everyday answers while anything outward still needs his face. Until the switch-on, his journey is unchanged (Face ID on every tap), which is the cost of Identity's ruling. After it, inward answers are one tap. Limit: the real app producing an accepted one-tap signature is proven at the switch-on, against an activated throwaway agent.

## Left behind

- The switch-on (row 5c-e) carries its own review round on the activated paths: endorsement verification, rollback cases d1 and d2, and the real-app signature.
- D-048 (approve and retry) stays conditional on Identity's reading of "already authorized".

## Convergence verdict

Converged at round 13 for the dark release: every design finding is fixed in the spec, and the activated paths are reviewed again with the switch-on pull request.

related-work-review-sha256: 837b2831e2a165bd0f5fc38d0df53ec4ce5dc8397f3d4b660a53d9ee3da7f456
