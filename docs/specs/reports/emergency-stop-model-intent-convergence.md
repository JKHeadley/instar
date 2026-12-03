# Convergence Report — Emergency stop intent and message custody

## Outside review through Codex CLI

An independent Codex CLI seat using GPT-6.2 Astra returned reviews on drafts 1, 4, 5 and 6. Attempts on drafts 2 and 3 timed out. This is an independent review through the same model family as the authoring session. Gemini authentication was unavailable, and no Grok reviewer was enabled.

## Overview

Telegram keeps the exact stop controls available when model service is unavailable, and uses Jev followed by Luna for conversational wording. A person sees the original request with the result. An accepted request keeps its local identity through a restart or storage failure so it cannot stop a second session on replay.

The design separates the stop from the receipt. An unknown or unfinished stop reports uncertainty instead of dispatching the message or repeating the effect. When the session is known stopped but queued work cannot be verified, the receipt says so.

## Original and reviewed design

The first submitted tree depended on a model even for exact commands. The subsequent candidate handled exact commands but left important gaps around missing owner configuration, storage failures and cross-chat messages. Review added a verified-owner fallback, a chat-scoped exclusive claim, a bounded judgment deadline and an age and generation check. The final delta enumerates punctuation literally, treats the Telegram addressed syntax as a platform encoding, tolerates a bounded future clock offset, and gives a plain-command instruction when bot identity cannot be established.

## Iteration summary

| Draft | Review evidence | Disposition |
| --- | --- | --- |
| 1 | Security, adversarial, integration, scalability, decision-completeness and lessons-aware. Outside reviewer returned material findings. | Require durable local replay, check the active generation, preserve transport provenance and split unknown outcomes from ordinary delivery. |
| 2 | Interim rewrite after the first independent tree review and the Chief of Staff scope decision. Outside attempt timed out. | Bound this revision to two-minute replay protection and local custody. Track replicated custody and proactive receipt retry. |
| 3 | Six internal perspectives. Outside attempt timed out. | Repair ordinary handling of a foreign bot name, cross-chat targeting, and SQLite read and reservation failure handling. |
| 4 | Six internal perspectives. Outside review found a missing fallback outcome, uncertain cleanup and serial-queue timing limits. | Make the fallback claim store the outcome, report cleanup uncertainty and limit the no-model claim to handler work. |
| 5 | Six internal perspectives. Outside review found a replay gap for model-confirmed stops during a SQLite outage. | Claim all admitted Telegram stops before actuation and make lookup independent of classification. |
| 6 | Six internal perspectives and an outside review. A standards check examined 103 standards and returned weak fit for Signal vs. Authority. A targeted exact-match recheck also read weak on the pre-delta wording. | Stop events already enter history before any claim. The final candidate also compares the original send time with the session start, and protects lookup when bot identity, the classifier or SQLite are unavailable. The Chief of Staff asked for a final independent design-and-code determination. |

The standards endpoint timed out on the early drafts. The successful live checks and their exact outputs were provided to the independent reviewer. The weak findings about punctuation and deterministic cutoffs were not treated as automated clearance. The frozen final delta answers the punctuation issue with literal entries and records the age fence as a named Chief of Staff design decision. The decision-convergence and experience reviewers counted ten frontloaded decisions with zero cheap-to-change decisions and zero contested limits cleared.

## Experience fit

The fixed cases cover an exact command with no model or no SQLite, a non-exact question or unavailable model going through ordinary delivery, a command that names another bot, a command whose bot identity cannot be verified, a private or wrong-chat collision, a same-second session start, a stale request, and a replay after replacement. The person sees a known outcome or a specific uncertainty rather than an invented stop result. A storage-failure replay reads the saved result without executing the stop again.

## Left behind

The scope decision retains a local guarantee. The project tracks replication across an immediate holder change, durable resending when Telegram does not replay the input, SQLite connection reuse and retention, other chat transports, and backlog priority. The two-minute cutoff protects against delayed replays but can refuse a legitimate delayed request. An authorized user can send a fresh exact command. The original inbound history continues using its existing write semantics, and the revision does not claim new history deduplication guarantees.

## Proportion

Tier 2 correction to the existing emergency-stop action. Six design drafts were examined, followed by narrowly scoped independent reviews of the staged tree. The multi-round review was needed for authority, lost-message, and replay defects. The frozen candidate passed 337 focused tests and 291 pre-push rule tests. TypeScript passed.

## Independent closure

- Staged tree `c2cbc0d6938340919cf6d1b74399a7dfe75c1cbd`. The independent report `independent-review-c2cbc0d6.md` blocked the first candidate on verified owner fallback, SQLite outage and an old replay selecting a different session.
- Staged tree `04a6f604cf71aeb9ba4342b47231e317b2d55eaa`. The independent report `independent-review-04a6f604.md` required the clock allowance, literal exact forms and a visible response when bot identity is unavailable.
- Staged tree `8ae1abcb5d20bb80e8bc15543b01225894d50b85`. The independent report `independent-review-8ae1abcb.md` concurred with the two conditions that the period variant live in the existing enumeration and that judge deadline release precede reporting.
- Staged tree `b72da87256f966101d3a593752c0e8724c749ee7`. The final reread is appended to `independent-review-8ae1abcb.md`. It verified both conditions, the nonthrowing reporter and the matching design text. The Chief of Staff returned CONCUR in handoff `ccda3096-d30f-4309-9c23-35c2c0eed84c` and authorized the design stamp.

## Convergence verdict

The final independent design and code review cleared the accepted scope on December 2, 2026. No material finding remains open within that scope. The limits above remain visible and tracked.
related-work-review-sha256: 0488bbcb73ad74493e525d8fc6ac13f1475fbea9b0e98fd0732a1e04adb0a1f1
