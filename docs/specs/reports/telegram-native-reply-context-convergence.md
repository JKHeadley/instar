# Convergence Report — Telegram Native Reply Context

## Cross-model review: codex-cli:gpt-6.2-astra

Six full or interim spec passes ran. The Chief of Staff disposed of the round-six safety finding by requiring the stricter replay rules and a focused readback. Independent security and the cross-model reader concurred on exact candidate `c90633e9b6359ce65c9c28ed2bb87372c08872916ea7cacc40202dbc73cc7d99`. The final focused readback has no design finding. This is spec concurrence. Implementation and live evidence are pending.

## ELI10 Overview

When you use Reply in Telegram, Instar can identify the earlier message for the agent. It can include a short safe preview from that conversation. Ordinary topic messages keep their normal delivery.

If Telegram omits the target or Instar cannot establish the quote belongs in the session, the current message still arrives. An explicit decision to omit reply context stays in effect when a message is retried.

## Original vs Converged

The original draft clipped source text and allowed older forwarded target fields to supply context. The revised design filters topic-root association records, distinguishes old confirmation metadata from a current reply object, and shows only a complete screened preview or an explicit ID-only note. It binds retry context to the original receipt and destination. An explicit denial survives envelope loss and ledger-only use requires a positive stored verdict. The live canary checks the present message body as well as the quote.

## Iteration Summary

| Pass | Evidence and resulting decision |
|---|---|
| 1 | Security, integration, lessons, Identity, Gemini Support, and cross-model found topic-root, legacy input, preview, custody and live proof gaps. Conformance ran, 106 standards, 3 flags. |
| 2 | Independent readers evaluated the revised scope. Gemini and Identity concurred on their named design fixes. Remaining findings narrowed to display and replay evidence. Conformance ran, 106 standards, 6 flags. |
| 3 | Intermediate cross-model review found that a stored excerpt could look complete and a normal-send canary could fail to witness a topic-root association. Conformance ran, 106 standards, 4 flags. |
| 4 | Security, integration, lessons and cross-model reviewers called for complete or omitted previews and a replay rule for conflicting records. Conformance ran, 106 standards, 4 flags. |
| 5 | Intermediate cross-model review required separate ID-only replay and preservation of the current message on malformed optional metadata. Conformance ran, 106 standards, 2 flags. |
| 6 | Security, integration, lessons and cross-model reviewers found the explicit null replay gap and missing live current-body assertion. Conformance ran, 106 standards, 3 flags. |
| Focused readback | Under the Chief's disposition, independent security and cross-model concurred after readback of durable denial, separate ID-only and admitted ledger recovery, caption disclosure and exact live current-body delivery. |

## Experience fit

The ordinary journey starts with Telegram's real Reply action. The candidate keeps short safe reply context visible and shows when it cannot carry a complete preview. A normal topic send remains an ordinary message. Synthetic fixtures can establish scope and replay rules. An authorized Telegram user-role canary must still establish live delivery, and an ordinary Slack send checks shared-type compatibility.

## Proportion

Tier 2 ingress and recovery change. Six reviews reached the tier cap, followed by one focused disposition with two readers.

## Left behind

- Precision. Carry caption provenance in Telegram-only delivery metadata, outside the shared reply reference. Compare identical plain text and caption fixtures. The focused reader concurred with the design and requested this implementation disclosure.
- Precision. Related-work evidence covers the visible registry and selected ingress and type paths. Coverage limits are explicit in the spec. Continue to check consumer conflicts when integrating the reviewed tree.
- The user's selected quote, outgoing reply targeting and Slack reply context have separate delivery work. The authorized live canary is pending and belongs to release verification. The ladder marker records version-based advancement because this approved design has no runtime switch.

## Full Findings Catalog

- Round 1. Topic-root false positives, older Lifeline fields, fixed preview limits, scope, screening, recovery and live proof. The next candidate separated target from confirmation input and added scope and delivery criteria.
- Round 2. Missing context could be invisible, the stored representation was underspecified, and owner approval proof and the wire ID type needed explicit invariants. The next candidate added explicit omission, opaque string IDs and current-message proof.
- Round 3. Complete stored preview was required. The canary now correlates the exact ordinary send to any topic-root association before claiming live suppression.
- Round 4. Opening excerpts and replay conflicts could mislead. Chose complete-or-ID-only and fail closed on target or scope conflict.
- Round 5. Bound ID-only must replay with a visible omission. Malformed optional metadata must not prevent current-body delivery.
- Round 6 and focused disposition. Authenticated explicit null had to govern over any competing ledger data, and an absent envelope could not erase that denial. Made the admission verdict durable. Live proof now asserts the distinct current body markers once, including the ordinary send. Security and the cross-model reader concurred on the exact corrected draft.

## Convergence verdict

Converged after the authorized focused readback. The acceptance tests, exact staged-tree review and live canary remain outstanding.

related-work-review-sha256: 1062f3dcfed5608e065f419d53b0a610f8c3f8ba6c545e2ad717d3568190d9fd
