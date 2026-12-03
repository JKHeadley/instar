# Engine control authorization review

Design converged after three focused passes. Author: Echo. Independent reviewers: /root/independent_review (security/adversarial/constitutional), /root/design_review (integration/deployment/scalability/decision completeness), /root/lessons_review (architecture/lessons).

related-work-review-sha256: b706476c637478b9b8b786a78264bb695ce48ed220bd90583a3b3513cf715d86

## Governing evidence
Complete protected-main purpose then rule book read from JKHeadley/instar-2 at e575f8232881dbb8f22cb65321413f154203ec91. Full documents are upstream docs/00-the-purpose.md and docs/01-the-rules.md. Status headers preserved as source facts, not ratification evidence. Retained 1.x registry subordinate. Reviewer identities above assessed the actual code layers and spec, not just a field marker. All-tier helper advisory unavailable because PR3383 is unmerged; this is not a clean result.

## Iteration summary
1. The known/unconfined local-domain proposal failed independent review: TeamConfinement can lag other machines; malformed entries and corrupt operator state can resemble absence. Review rejected importing a new owner identity from those facts. Standards-Conformance Gate: ran, three flags (state versus symbol, live-user proof, dispatch framing), legacy registry source; no clean master-source claim. Cross-model CLI pass: degraded timeout, gpt-6.2-astra, no findings returned.
2. Coherent replacement preserved exact token predicate using remote actual-store existence only, with a request-bound signed boolean rather than any human principal. Three independent reviewers accepted the change subject to exact conversation namespace. Standards-Conformance Gate: unavailable HTTP503. Cross-model CLI pass: degraded timeout, gpt-6.2-astra, no findings returned.
3. Added actual Telegram wire chat/thread scope to request, independent handler resolution and signature, including secondary issues-group mapping. Integration reviewer independently verified this repair and converged on body 444e2dc9f6bee09854b0c3520760d280833723033072fb95aeb816426bae47f5. Mechanical classification labels subsequently made explicit; no semantic change. Security and lessons reviewers had zero remaining design findings on operation-scoped signed existence. No operator-only policy question identified.

## Constitutional assessment and reconciliation
Rules31/113: remove machine-location dependence by live scoped read, while preserving honest refusal when record-holder cannot answer. Rules28/89: token remains api-token; no binding, human approval, or cross-topic confirmer is created. Rule123 and purpose least revelation: do not infer owner standing from stale team absence; signed same-agent response reveals only existence in the exact forum/thread. Rule116: existing transport and store with one signed fact is the simplest robust route; unsigned responses can be substituted on LAN, so signature is substantive. Rules34/62/70: final implementation must prove cryptographic HTTP and actual AgentServer composition, and report fixture proof separately from production rollout. The old restriction was deliberate; the final design retains its predicate and changes the location of evidence, rather than bypassing it.

## Left behind
External cross-model review produced no opinion due to timeouts; independent in-session reviewers supplied substantive assessment. No external success is claimed. Existing local binding race semantics are retained; this is an operation-scoped readiness observation, not a new global identity protocol. Production rollout/live user switching must not be claimed from fixture results.

## Decision
Independent review converged on final design and identified no constitution amendment or authority-policy question. Ordinary engineering design approval is agent-owned. Implementation remains subject to tests, side effects and independent final-diff review.

## Implementation review and focused evidence
Read-only reviewers /root/independent_review and /root/design_review assessed the actual signed helper, all four awaiting mutation callers, namespace codec, current active-key lookup, real source store and production mesh wiring. Security found no blocking issue and requested mixed-peer and in-flight namespace tests. Integration found missing primary-chat coercion validation; repaired and independently accepted. An invalid-config test assertion was split to respect an existing constructor rejection. No constitutional amendment or ordinary engineering approval was identified.

The booked M5 run used a fresh history-bearing checkout at base 71a3820434b61281c45e6e873eb1ff9593894e5a, exact staged patch/file-list comparison, Node24.14.1, npm ci and two workers. Source/evidence tree e7c4140c4814d60ddb5a52568562858638d7241e matched Studio and M5. Final focused results: 89 unit checks in three files, 1 signed HTTP integration check, 3 two-AgentServer lifecycle checks; all pass. An initial lifecycle failure identified a missing fixture default-model callback, repaired before repeating all five files. Runtime source did not change between booked invocations. The M5 slot was released.

The lifecycle proof uses real HTTP and signed mesh request/response with isolated stores. It verifies durable profile application and normal restart-port invocation; it does not launch a production engine. Full-suite evidence remains the post-push test line's responsibility under the active Studio coordination instruction. The current master source was rechecked and remains e575f8232881dbb8f22cb65321413f154203ec91. No advisory or production rollout success is invented from these checks.

## Publication marker correction — 2026-12-03
The first publication commit 43b1e29b completed its normal hooks. Its dry push exposed a spec compatibility error: the ladder exemption used `not-applicable (...)`, while the shipped registry check accepts `not applicable: <reason>`. The spec now uses `not applicable: correction with no switched-off capability`. This changes only the declaration spelling; the converged design, related-work section, production code, tests and authorization predicate are unchanged. No policy or constitutional amendment is introduced.

Before another dry push, a fresh M5 checkout applied the full candidate from base 71a38204, installed its own dependencies, and ran the four exact pre-push rule files with two workers at nice 10. All 291 tests in four files passed (20:53:36 PST start, 8.10 seconds). The original 93 focused checks remain the implementation evidence; no new production launch is claimed. The failed dry push published no remote branch.
