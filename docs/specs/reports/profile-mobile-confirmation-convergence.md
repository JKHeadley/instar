# Convergence Report — Mobile conversation change confirmation

## Cross-model review: codex-cli:gpt-6.2-astra

A real Codex Astra external review ran on round 1 and returned MINOR ISSUES. Its four design/precision questions were incorporated into the spec. Re-runs on the revised body were attempted, including the final wording, but each returned `degraded: timeout` within the reviewer wrapper. The clean spec-level flag records the successful first round; it does **not** claim a successful external reading of the final body.

related-work-review-sha256: 97c47d67647f9cde59b9e452d87cd0e18ce4de58d0a60c5ca44e6757004b4460

## Iteration Summary

| Round | Review and changes | Standards-Conformance Gate |
| --- | --- | --- |
| 1 | Security, integration/performance, adversarial/lessons, and external Codex Astra reviewed the initial design. Production ingress still had a lowercase-only gate; expired receipts vanished before explanation; an ineligible owner could consume a request. Code and spec were revised. External reviewer asked for tombstone bound, overlapping-proposal behavior, live proof, and related-work inventory. | Ran; 4 advisory flags on the initial draft. |
| 2 | Fresh independent code reviewer found no remaining material authorization or expiry defect. Decision-completeness reviewer required separating the invariant no-write-after-expiry from product-choice retention and clarifying legacy lifetime; both were revised. The related-work inventory was added. | Ran on revised draft; 6 advisory flags, addressed or disclosed below. |
| 3 | Lessons-aware reviewer found that the temporary expiry tombstone remains issuer-local. The spec now labels the interim P21 multi-machine-entity gap and makes the second shared-custody PR required closure under the Chief of Staff's ordered sequence. Final reviewers found no further material design change for PR1. Codex Astra re-runs degraded with timeout. | Ran; 6 advisory flags remain signal-only, with dispositions below. |

## Advisory standards findings and disposition

- **Intelligence Infers, Keywords Only Guard:** This is a narrow write authorization protocol. The delivered reply receipt and exact affirmative word are the accepted consent form; an anchored “Yes, please” receives no write authority and may be handled conversationally with a fresh exact confirmation. The repair only removes accidental phone capitalization rejection.
- **Judgment Within Floors, lifetime:** Thirty minutes is the Chief of Staff's product decision after the incident. It is a displayed deadline, not an immutable safety threshold. A minute-31 reply is an honest rejection under that displayed deadline.
- **Judgment Within Floors, tombstone:** Thirty further minutes is a bounded in-memory explanatory guarantee, not a safety threshold. Beyond it, ordinary conversation may answer the user but deterministic expiry recognition is lost. No write becomes possible.
- **P21 multi-machine entity:** **Accepted interim constitutional gap, not a pass.** The existing issuer-local receipt gets a longer-lived tombstone; a successor machine can still report `unknown-request`. The Chief of Staff ordered a second PR for shared proposal authority, epoch fencing, and durable receipts. This first PR is not the complete incident repair and does not assert an operator-ratified permanent exception.
- **Attributed Statements Trace to Their Source:** The draft wrongly attributed the exact thirty-minute choice to Justin; revised text attributes it to the Chief of Staff's 19:50 incident disposition.
- **Live-User-Channel Proof Before Done:** The post-merge throwaway proof drives the actual Telegram adapter with a synthetic owner-authored, reply-anchored capitalized `Yes`, and checks persisted state and deployed version. It excludes a human typing in the Telegram app because a dedicated demo user does not exist yet; that limit is explicit. No Slack surface is changed by this Telegram repair.

## Decisions completed before build

Three choices were frontloaded: exact affirmative and receipt binding, a thirty-minute identified-proposal lifetime, and a bounded late-reply explanation. There are no unresolved operator questions in this PR. The other two policy choices, independently answerable pending questions and unchanged legacy lifetime, are labeled as judgment candidates. No cheap-to-change-after claim was used; no contested cheap tag remains.

## Left behind

The shared cross-machine custody defect is a required second PR, with the two-instance reproducer in `.instar/state/handoffs/solving-puzzles-ingress-fixture/reproduce-profile-custody.mjs`. A person-typed Telegram demo proof awaits a dedicated organization-controlled demo user; the current proof will explicitly state that step is untested. No other material finding is left behind for PR1's scope.

## Full Findings Catalog

- Initial security review: production lowercase gate, receipt disappearance, and owner-consumption ordering were DESIGN findings; fixed in code and covered by focused tests.
- Initial integration/performance review: identified the private ingress wiring gap in the E2E harness; covered by source-level wiring test and required post-merge adapter ingest proof.
- Initial adversarial/lessons review: expiry wording and stale receipt behavior were DESIGN findings; fixed and documented with bounded tombstones.
- External Codex Astra round 1: tombstone bound, overlap semantics, live proof, and related-work inventory were raised; all incorporated. Later review attempts on the revised body timed out, disclosed above.
- Fresh code reviewer: no material authorization or expiry defect; post-merge adapter proof remains necessary.
- Decision-completeness reviewer: split invariants from product decisions and called out the >60-minute explanation gap; incorporated and disclosed.
- Lessons-aware reviewer: identified the interim P21 machine-local tombstone; spec revised and accepted only for this first PR's ordered scope, with second PR required.

## Convergence verdict

Converged for the **first, narrow PR** at round 3. The final round found no further change to what this PR builds. The known interim P21 gap is explicitly accepted as a staged incident response, not as constitutional compliance or a closed cross-machine finding. The spec is ready for the agent's approval and build gates with that limitation visible.
