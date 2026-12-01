---
title: Read-only project purpose review
status: draft
parent-principle: "Signal vs. Authority"
approved: true
approved-by: Echo Jobs and Projects after internal and external preview spec review
eli16-overview: docs/specs/project-anchor-batch-confirmation.eli16.md
review-convergence: "2026-11-28T16:32:07.962Z"
review-iterations: 2
review-completed-at: "2026-11-28T16:32:07.962Z"
review-report: "docs/specs/reports/project-anchor-preview-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
---

# Read-only project purpose review

## Scope

A signed-in dashboard operator can review proposed project purpose wording at `/dashboard?tab=projects&view=alignment-anchors`. The scope follows Signal vs Authority: the preview supplies verified evidence, while any later decision remains with the existing project authority. This slice provides the initial read and recalculates a server-issued snapshot identifier as the operator changes sources or exclusions. Confirmation, approval prompts and registry writes are a later slice. The preview confers no action authority.

## Normal path

An operator-configured manifest nominates original message references. Both GET and POST require the existing authenticated dashboard operator proof and send no-store responses. The GET picks the first verified nominee per project in manifest order, initially included, and returns other verified nominees as alternatives. The POST accepts project IDs, exact source references and inclusion flags, then returns every row in request order, including exclusions. Reject more than two rows or duplicate project IDs with 400 before reading history. The review ID is a digest of the ordered rows: project ID, version, binding, title, verbatim owner wording, source conversation, message ID, timestamp and inclusion flag. The source quote itself is the proposed wording. The browser invalidates the ID on every edit or reload. A request generation and a selection revision discard obsolete responses even for A → B → A. Retain an ID only after rendering or verifying that the latest response matches the exact visible snapshot. PIN renewal is explicit; the browser pauses refused requests until proof is restored.

The fixed manifest location is `local/project-anchor-proposals.json` under the serving agent's state directory. Require version 1, unique project IDs. This Echo preview admits at most two source references and uses the existing bounded history reader. Keep the candidate set fresh and verify live latency before sharing; broader rollout requires measured or off-loop batched reads. The manifest contains no purpose text. A missing or malformed manifest makes the preview unavailable. The registry supplies title, revision and a unique active project binding. Candidates must come from that same bound conversation. On POST, each project and exact source must also be in the current manifest. An authentic same-topic message outside the manifest is unavailable. The server reads original owner authorship, timestamp and exact text from durable Telegram history. Refuse forwarded, wrong-author, missing, confined or ambiguous sources. Incomplete local history supplies no evidence. Return an unavailable-project count distinct from a deliberately empty manifest. The browser loads once and offers explicit Refresh rather than repeating history scans when the endpoint is empty or unavailable. Before sharing, verify that Echo’s chosen pilot login grants dashboard operator proof exclusively to the owner and that no viewer can read the current project and source without that proof. If another operator can acquire proof, hold release until the route checks a verified owner identity and an HTTP test proves the other viewer receives no text. Refuse any confined or uncheckable project or source conversation. A selection that is no longer backed by verified source returns 409; 403 with `dashboard-operator-session-required` is reserved for operator proof. Unknown fields and malformed selections return 400.

## Decision points touched

- invariant: require exact dashboard proof, binding and original owner source; basis: irreversible-consequence; evidence: disclosing private owner text cannot be undone.
- invariant: accept a review ID only for the displayed snapshot; basis: enumerable-domain; evidence: the finite ordered snapshot fields are defined above.

## Multi-machine posture

The project registry and Telegram history remain canonical. The operator-managed manifest is a temporary single-host deployment input. Provision and withdraw it atomically through the approved Echo deployment process, with no purpose text in the file. A missing manifest disables the route. The pilot link targets the verified Echo host. Do not graduate to a multi-host rollout until a unified manifest authority and canonical history readiness remove manual copying and routing.

## Verification and rollout

Verify operator refusal, missing manifest, forwarded and wrong-author messages, cross-project references, malformed input, exact row order and exclusion, and 409 on unavailable selection. Verify the browser's stale response, refresh and PIN renewal behavior. Exercise A → B → A with the first response arriving last, changed wording with the same reference, and valid but unnominated same-topic text. Verify the distinction between absent, empty and unverifiable proposals. For the phone preview verify a real signed-in row and source switch, compare 390 and 1280 screenshots, and recheck the real endpoint. Deploy with no manifest by default. Roll back by withdrawing the configured manifest and the preview link. This takes effect at the next request. Refresh after withdrawal clears existing rows and the retained ID. No registry write is part of this release.

## Maturation plan

- **test-agent-live:** Exercise GET and POST authorization, refusal, source integrity, and signed-in phone layout with two verified source references.
- **dev-agent-live:** Preview on Echo using a small verified manifest. Compare the visible source text and date with the original and observe read latency.
- **fleet:** Leave unconfigured by default. Make the preview available to operators only after reviewed live evidence supports broader use.
- **graduation criterion:** No unauthorized disclosure, mismatched snapshot, or project mutation in the preview; both widths and the signed-in source switch verified.
- **dark-window:** Keep fleet manifest provisioning off until the preview evidence and read latency are reviewed.
- **ladder:** chiefOfStaff.topic
