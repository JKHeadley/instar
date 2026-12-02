# Exact Feedback Group Preview Design Review

Spec: docs/specs/feedback-executor-exact-group-preview.md

Reviewed body digest:
related-work-review-sha256: 94cc604119e7d4db0027147a187ac1ef16598d9a4045351de6e0e2bd5ca1de21

## ELI10 Overview

The preview shows whether a particular group of feedback reports qualifies under the fixer's existing rules, even while starts are capped at zero. It reads the current owner and result without opening a worker, recording an attempt, or publishing a patch.

## Original vs Converged

- The peer request now carries the exact target, owner machine and lease epoch. The recipient never forwards it again, and both ends check the binding before returning. A standby does not use a stale answer.
- Both hops require the full-agent credential. The route returns fixed reason codes and the requested group's position, without report content or identity details.
- The owner must have the existing enabled executor and source checkout. The preview reads a zero cap as evidence without treating it as a preview refusal.

## Experience fit

The Chief's December 2 decision authorized a read-only preview as the independently useful first stage while full selector findings go to Identity. A trusted developer requests an exact group and sees eligible rank and current limits. A held or unknown ID produces no position. A changing owner or missing checkout gives an explicit unavailable result. Existing live approval stays separate and is not requested during a read. Design review establishes this behavior as the implementation contract. The focused suite and production lifecycle cases still must prove it.

## Iteration Summary

| Round | Review work | Outcome |
| --- | --- | --- |
| 1 | Independent security/adversarial, integration/scalability, lessons/decision completeness and Codex CLI GPT-6.2 Astra | Specify one authoritative owner hop and compare lease epoch on both sides. Assert practice observation and GitHub ports are unchanged. |
| 2 | Same internal lenses and Codex CLI GPT-6.2 Astra | Require full-agent access, fixed availability codes, owner-side source gate, independent maturity reads and matching tests. |
| 3 | Same internal lenses and Codex CLI GPT-6.2 Astra | Internal lenses concurred. The external reviewer identified an ordinary read-error mapping to carry into implementation. |

Standards-Conformance Gate: ran in each round against 103 standards. Round outputs and cross-model responses are retained in the worktree's .instar/state/build directory.

## Full Findings Catalog

Round 1 identified stale same-machine ownership epochs, potentially recursive peer forwarding and insufficient direct side-effect assertions. The design now pins exact owner and epoch, limits the peer hop, and asserts no attempt, practice record, GitHub lookup or spawn.

Round 2 identified a possible shortcut through scoped authentication, ambiguity around owner source checks, unbounded diagnostic text in a recognized response field, and missing independent maturity evidence. The revised spec adopts the existing full-agent comparator at both ends, applies the source gate only on the canonical owner, validates fixed reason codes, and requires two independent graduation reads.

## Proportion

The preview is a read-only projection on existing executor candidates. It received three design rounds because the read crosses machine ownership and authentication boundaries.

## Left behind

Related-work discovery for generic owner reads is partial. The existing shared triage proxy supplies the transport, and the preview adds bounded validation without changing status cache policy. An intra-request retry on ownership movement is unnecessary for this preview. A new caller request can use its fresh binding.

## Convergence Verdict

The preview design can proceed under the Tier 1 round cap. The final external reviewer raised one residual design issue about a ranking read throwing. Accept this as a read-error handling detail, with explicit implementation evidence required. A thrown ranking read returns a generic 503 through either path, never a plausible null position. This is an advisory read and the failure outcome cannot launch or authorize any action. The implementation tests must cover both direct and delegated errors. There are no unresolved safety, security or data-loss design findings.

The command help and agent awareness will name the Initiative ID returned by the triage queue and give an example. Broader wording searches did not establish a competing selector. The exact live selector remains separate.
