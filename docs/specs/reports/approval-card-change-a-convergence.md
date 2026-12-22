Harm. From December 9 through December 21 at 19:37 PT, the Studio recorded 28 requests refused for lack of an approver. The log does not distinguish how many were due to app setup.
Smallest change. Use the existing private chat card during app setup for tool requests with a configured owner chat. Match its reply code to the exact request on the dashboard.
Left out. The approval button is separate. The short iPhone and Mac card with a matching code and one tap to the full input follows installation of Change A.

related-work-review-sha256: d37ec767a27a6e7c4f27c55f91a78f4d23a754906e414456d70b9a3e7ab740db

# Approval card review, 21 December 2026, Pacific time

## Cross-model review: codex-cli:gpt-6.3-astra

Four completed CLI reads of the specification and supporting records. The separate Claude Code reader returned an error in every round. Gemini was unavailable. Two internal Codex reviewers covered security, decision completeness, integration, performance and rollback. They read source and tests without running the suites.

## ELI10 Overview

Two cards can name the same person. A short code helps the owner find the right message. Phone and Mac approvals keep the full details.

## Original vs Converged

The first draft shortened the summary everywhere. Only private chat and its dashboard record now use short text. The original escaped summary remains the basis for the size limit.

## Iteration Summary

All four rounds used the 97a38a39 assessment of 111 standards and its four responses on dashboard effort, incomplete descriptions, shortening and typed approval. Under the one-run instruction the revised change gets its own check once sealed. These are review results, not release tests.

1. At 21:42:11 the CLI flagged listing access, code collisions and repeat delivery. The internal readers also found device disclosure loss and rollback exposure. Design changes required.
2. At 21:45:14 the CLI asked about late delivery. The internal readers confirmed the device correction. Jobs and Projects separately passed f93ae9b2 at 21:44–21:45 after checking two messages and the expanded size in isolation.
3. At 21:46:47 the CLI raised misleading labels and rollback during new arrivals. The internal readers verified receipt precedence against the store and its replay tests.
4. At 21:47:42 the CLI raised three precision items and no design change. Both internal readers found no design issue and noted the same label caveat. No unresolved owner decision.

## Proportion

The simplest robust route is to keep the old default disclosure, opt into chat wording after verification and reuse the existing reply code. A separate matching service would duplicate the request store.

## Left behind

- Control filtering covers the listed ranges in plainWord. It does not remove every Unicode control, including C1 and U+061C. Labels remain untrusted.
- The dashboard uses the effective chat adapter for one-action rows even before delivery confirmation. The existing unconfirmed status is separate. Confirmed chat evidence wins over a device carrier.
- Draining sends includes outstanding confirmations even when the request has closed.
- Related-work coverage is partial. A title search cannot exclude all overlap with receipt work. Performance at large history sizes was not measured.

## Full Findings Catalog

The authenticated listing already returned tool arguments through the old summary. The dashboard control changes presentation only. The local store checks all recorded codes and fails after 64 unsuccessful draws. A late receipt cannot reopen a consumed request. The revised spec distinguishes delivery from authority, documents the separate reply instruction and requires a quiet rollback window. The device correction protects both chat-originated and native records. Jobs and Projects also checked reversed dashboard rows at 21:18 and the typed-reply explanation.

## Convergence verdict

Converged in round 4 with zero remaining design findings and four distinct precision topics. Automated tests remain pending.
