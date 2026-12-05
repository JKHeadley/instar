# Convergence Report — Dormant Studio serving trace

## Cross-model review: codex-cli:gpt-6.2-astra

A separate trusted Codex CLI review ran successfully. Its final verdict was MINOR ISSUES. The CLI is a separate context and model invocation. This report does not infer model-family diversity for the authoring session.

related-work-review-sha256: 6d2a8303a45f3f1007a8ff7a5e4349b6334862cf375732879761cfcf16c79c20

## ELI10 overview

The Studio server can stop answering before a test has reported its result. In an approved investigation, a private timing file can show which named operations were getting started or finishing around that time. Normal use leaves the recorder off. An outside health check stays independent, so an incomplete trace can be useful without being mistaken for a full explanation.

The trace keeps fixed labels, timing and counts. It avoids message contents and other private input. A separately approved operator window and a local control file determine when it starts and stops.

## Original vs Converged

The port covers the synchronous tmux session-ID lookup added on main and preserves the existing asynchronous submit promise and delays. It documents pairing within a single capture, the possibility of missing starts even with available queue space, and the need to compare results with independent health and verifier observations. The backup regression proves the existing canonical-path protection on a directory alias.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
| --- | --- | ---: | ---: | --- |
| 1 | Security, adversarial, integration, scalability, lessons-aware, decision-completeness | 4 | 0 | Wrap the session-ID read; add alias regression and exact-main serving evidence; specify limits and custody. |
| 2 | Independent Codex CLI; internal lenses concurred on runtime | 2 | 1 | State best-effort start enqueue and invocation sequence semantics; name the existing after-completion recorder. |
| 3 | Independent Codex CLI; internal lenses concurred on runtime | 2 | 1 | Require pairing in the original exclusively created output and an induced-stall/disarm exercise before serving. |
| 4 | Internal six lenses concurred; independent Codex CLI noted operational interpretation | 0 | 3 | No runtime change. Address timing interpretation and race handling in the required serving evidence. |

- Standards-Conformance Gate, round 1: unavailable. Live route refused the isolated path as outside its specs directory.
- Standards-Conformance Gate, rounds 2–4: unavailable. Exact Markdown submissions timed out without a report.
- Internal reviewers used the current Codex agent and inherited its model; the external runner reported its model above.

## Proportion

Tier 2 because of the new bounded recorder on serving and delivery paths. Four rounds within the six-round cap; the final two dealt with evidence interpretation around an already converged runtime.

## Left behind

- Serving timing procedure: capture the outside probe's start and timeout times and document the shared clock or measured offset uncertainty. Mark ambiguous overlap unknown and exercise that case in disposable verification. This defines interpretation of evidence and does not require a code change to the dormant recorder.
- Cutoff race: classify writes by the last successful marker check used for their submission. A marker removed between that check and submission does not cancel the already accepted batch; a later observed removal discards pending work. The disposable disarm exercise must document this boundary and treat an ambiguous final row as inconclusive. No stronger durability or storage exposure is claimed.
- Related work coverage: local monitoring and watchdog searches were added, while the bounded open-PR and unavailable registry searches remain qualified. No comparable pre-invocation active-operation publisher was verified. No scope change follows from incomplete search.

## Full Findings Catalog

- Security/adversarial: an alias concern was withdrawn after inspection of the canonical child check in backup. A regression now exercises the alias and an ordinary-file control. Independently require actual process and artifact readback, verify forwarding and retain the used claim after evidence cleanup.
- Integration/scalability: the current-main tmux session-ID query now has a fixed site label and keeps the existing null fallback. The armed path performs bounded metadata checks with no promise of hard filesystem latency. A partial terminal record is excluded from interpretation.
- Lessons-aware/decision-completeness: distinguish a candidate open span from cause; justify local operation and custody; require exact-main disposable lifecycle before serving; verify all five related-work sources with their stated limits. Five frontloaded decisions, no unresolved items or cheap-change tags.
- Independent CLI: documented possible loss of a queued start, explicit sequence pairing, exclusive output and per-file pairing, intentionally asynchronous delays, boot and clock uncertainty, and interpretation of the last marker-checked batch. Existing completed timings and outside health capture are retained. No active-slot writer added because the incident owner approved a best-effort trace and the design keeps release and arming decisions separate.

## Convergence verdict

Converged at round 4 on the dormant pull-request scope. The final three interpretation items are required evidence for serving evaluation, not new runtime behavior or authorization. Exact-main startup and induced-stall/disarm remain separate from the 39 focused Mini test passes and from requesting Local Verify.
