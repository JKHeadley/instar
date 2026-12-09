# Convergence Report — Fast review, never skipped review

related-work-review-sha256: 8d994c528552781fa5ccf223585899da674e026ca8b83b4fcb959a911b9841ee

## Cross-model review: codex-cli:gpt-6.2-sol

A real GPT-tier external pass ran through the agent's codex CLI (`codex exec --sandbox read-only … < /dev/null`) in all three rounds. Each round returned a full review.

## ELI10 Overview

When the owner asks for a design quickly, an agent could treat the deadline as permission to skip review, or show a draft without saying how much it had been checked. This change adds one short note to every agent's instructions: start review straight away, use the fastest review the rules allow, never skip a required check, and open any shared design with one honest status line ("unreviewed draft", "draft under review", or "converged").

It is guidance only. It adds no new gate, setting or stored data. It reaches every agent through the existing feature-notes registry, the same way other notes do. The trade-off: guidance cannot force a correct label. The costly case, asking the owner to approve an unreviewed design, is already partly covered by an existing outbound check, and a fuller check is specified in the approved frontier design-review standard.

## Original vs Converged

- Originally the note said only to label an early draft. After review it also says never to ask for approval on an early draft, and to use the less-reviewed label when unsure.
- "Draft under review" now covers paused, blocked and awaiting-fixes reviews, not only a review that is running. A changed design goes back to "unreviewed draft" until re-review starts.
- "Converged" now needs the workflow's finished review of this exact content (for a spec, a convergence tag matching its current body), plus any gap the record discloses. A recorded run alone is not enough.
- The note names `/spec-converge` for instar-development specs and says to use the standard review when eligibility for the shorter one cannot be confirmed.
- The spec originally said an existing frontier check arbitrates labels and gates approval requests. That was wrong: the live B25 check only requires that an approval request reports the constitution-check result. The spec now says so, and that this note is the only protection this change adds against skipped review.
- The multi-machine posture now says the text is identical on machines at the same release only where the registry block renders.
- The first-line rule applies to messages the agent writes. The spec-review publisher's own message keeps its format.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | lessons-aware/decision-completeness (2), codex (5) | 7 | 6 | arbiter, floor in entry, no approval on drafts, route floor, paused/edited labels, converged as invariant, multi-machine wording |
| 2 | codex (7) | 7 | 3 | B25 scope, label definitions, publisher scope, skill named, render-error posture |
| 3 | codex (2 new, 2 partial) | 3 | 3 | applied as one-line entry edits at the cap (see Left behind) |

Standards-Conformance Gate: unavailable: the local server rejected the session's auth token (`Invalid auth token`) in all three rounds; not retried by other means under this task's limits.
Externals: ran in rounds 1, 2 and 3 (body changed each round, so no delta-skip).
Internal reviewers: round 1 ran two Claude subagents (lessons-aware + decision-completeness; security + scalability + adversarial + integration). Rounds 2 and 3 ran one combined Claude subagent (lessons-aware, decision-completeness, integration, adversarial). Security and scalability did not apply beyond round 1 (guidance text, no routes, secrets or hot path).

## Proportion

Tier 1, one awareness entry (about 1,060 characters) plus a ~170-line spec. Three rounds used of a three-round cap. ⚠ Three rounds on a guidance-only change; most findings were wording accuracy in the entry, which matters because it ships to every agent.

## Related work

The related-work-json block was generated with `related-work-preflight.mjs --evidence` and validated with `--spec`. Decisions: reuse spec-converge, the awareness registry and the "unreviewed draft" wording from the frontier design-review standard; reuse #3787, #4148 and #4177; set aside #3362 and #4054. The project registry (2 projects, 2 initiatives, read at 21:11Z) had no match. The three pilot questions (#4177) did not change the decision or the first step: one entry was the smallest result from the start. They did make explicit why a new gate was rejected.

## Experience fit

Source: CMT-2520 fix 4 (the owner wanted a design fast and the review was skipped). Contrasting cases: an early look that is clearly labelled (wanted), and an early look presented as finished or sent for approval (the failure). Disposition: the ordinary journey now gives an early look with one honest status line and no early approval ask. Evidence limit: this is guidance; whether agents follow it is measured by the graduation criterion (the next five early shares), and a mislabel opens a spec for a structural check.

## Left behind

- Round 3, codex: the entry's tag example could be read without checking that it matches the current revision. Applied at the cap as a one-line edit ("a spec whose convergence tag matches its current body"); not re-reviewed.
- Round 3, codex: the publisher exception was only in the spec. Applied at the cap as a one-line edit to the entry; not re-reviewed.
- Round 3, codex: a matching record from an unfinished frontier review round could be called converged. Applied at the cap ("its workflow finished review of this exact content"); not re-reviewed. Accepted risk: guidance only, no safety, security or data-loss effect.
- Round 3, internal (precision): the side-effects summary sentence and the upgrade note's "changed since review" wording. Both fixed.
- Round 2, internal (precision): the reviewer said "unreviewed draft" does not appear in the frontier standard. It does appear (its B26 suggestion text), so the reuse claim stands.
- Round 1, integration (precision): the entry file must be committed through the instar-dev gate (decision-audit). Added to Verification.

## Full Findings Catalog

Round 1
- Lessons-aware, DESIGN medium: wrong arbiter for draft labels. Resolved: the sharing agent is the arbiter; B25 scope stated.
- Lessons-aware, DESIGN low: the less-reviewed floor was missing from the entry. Resolved.
- Codex, DESIGN medium: an early draft could become an approval request. Resolved: "never ask for approval on it".
- Codex, DESIGN medium: the abbreviated-route floor was incomplete. Resolved in the spec's decision row and proposed design.
- Codex, DESIGN medium: labels mishandled interrupted reviews and edited drafts. Resolved.
- Codex, DESIGN low: "converged" evidence should be invariant. Resolved: invariant row with basis and evidence.
- Codex, DESIGN low: multi-machine overstated. Resolved.
- Precision (5 integration, 3 lessons-aware, 1 codex): "exactly one" label, first line, headroom test, decision-audit gate, trim wording, Structure > Willpower cited, non-spec designs. All applied.

Round 2
- Internal: converged, 3 precision (label provenance, frontier status, report pending). Frontier status fixed ("approved, check not yet live").
- Codex, DESIGN: B25 overstated; paused reviews; tag-only example and "fully reviewed"; publisher conflict; skill scope; render-error posture; convergence claimed early. All resolved in round 3 except the last, which is resolved by this report and the stamp.

Round 3
- Internal: converged, 3 precision. Fixed.
- Codex, DESIGN: tag example partial; publisher exception not in entry; matching record from an unfinished round. Applied at the cap (see Left behind).

Decision-Completeness (final round): frontloaded decisions 4, cheap-to-change tags 0, contested then cleared 5, open user decisions 0.

## Convergence verdict

Converged at round 3, the Tier 1 cap. The final internal round found no design findings. The final codex round's three design findings were narrow wording gaps in the entry. They were applied as one-line edits and listed in Left behind, because none touches safety, security or data loss. The spec is ready to approve and build.
