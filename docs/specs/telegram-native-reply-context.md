---
title: Telegram Native Reply Context
slug: telegram-native-reply-context
parent-principle: "Signal vs. Authority"
author: echo
status: approved
approved: true
approved-by: "echo, after recorded Chief disposition and independent security and cross-model focused concurrence"
eli16-overview: docs/specs/telegram-native-reply-context.eli16.md
review-convergence: "2026-12-04T08:07:29.951Z"
review-iterations: 6
review-completed-at: "2026-12-04T08:07:29.951Z"
review-report: "docs/specs/reports/telegram-native-reply-context-convergence.md"
related-work-review-sha256: 1062f3dcfed5608e065f419d53b0a610f8c3f8ba6c545e2ad717d3568190d9fd
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 6
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Telegram Native Reply Context

## Problem statement

When a person uses Telegram's Reply action in an Instar conversation, the receiving session needs the original message ID and enough context to understand the reply. A normal message in a Telegram topic can carry a link to the topic's creation service message. It must still reach the session as an ordinary message. This design follows Judgment Within Floors by restricting provenance and treating preview as contextual evidence, Never Silently Cut the Data a Decision Depends On by disclosing an incomplete or absent preview, and Live-User-Channel Proof Before Done by requiring an ordinary user-role delivery check before broad rollout.

## Proposed design

Carry an optional `Message.replyTo` with a platform-native `messageId` and optional `preview` containing `text` and optional `author`. The wire ID is an opaque string. Telegram converts a positive safe-integer ID to its base-10 string and never coerces a malformed input. For example, native target 301 yields `{ messageId: '301' }` on Lifeline, in history and on replay. The shared type reserves the same string shape for Slack to use in its own native-reply change. The field is contextual data scoped to the receiving conversation. It never proves identity or authorizes a lookup or action. Persist the ID in Telegram history. Carry the preview only in existing authorized delivery custody.

### Native ingress and route binding

- Accept a positive native target ID tied to the authenticated bot, configured source chat, topic and routed conversation. Reject topic-creation service targets and topic-root IDs when the forum thread ID identifies that root. Check this before handling absent target scope. A deliberate Reply to the opening service message is indistinguishable from the topic-root association and likewise reaches the session as ordinary text.
- Compare any supplied target chat and thread against the authorized source. A conflicting target drops the entire reference. In a specific forum topic, an absent target thread permits ID-only from a trusted native receipt if the target is otherwise compatible. In the general topic or a non-forum conversation, an explicit different thread still conflicts. Treat the absent thread as same-conversation only when the authorized source is the general or non-forum conversation and the native receipt confirms the target chat. Apply the configured main versus issues chat namespace on both paths. The [Telegram Bot API Message contract](https://core.telegram.org/bots/api#message) scopes the native target to the same chat and thread. The stricter ID-only case applies where a specific forum topic has no independently corroborated target thread.
- The new Lifeline always sends the explicit `replyTo` member, as a validated object or `null`, with the authenticated envelope and source coordinates. The receiver admits general reply context only from a present validated object. The receiving server checks the source against the configured routed destination. Legacy forwards carrying only the older confirmation target field lack the native-scope verdict, so they add no general reply context. Preserve the existing confirmation behavior and its own checks. An older receiver may ignore the optional field. An old stored row, malformed optional reply object or failed source binding must still deliver the current message through the existing path. Drop the malformed reference without affecting the current message, including when a forwarded wire object contains a numeric ID.

### Preview and recovery

- Treat author, caption and text as untrusted. Screen the original and normalized values before persistence, logging or injection. If credential screening cannot complete, use the native ID alone. Protected commands and pairing invites never contribute preview text. A media caption is identified as a caption without the target media. The session must obtain authorized context or ask when that context determines the answer. Mask credential values without exposing them in diagnostics. Durable custody can carry only the complete screened and normalized preview, or ID-only. Never persist an excerpt as if it were complete. Presentation fits the complete preview or omits it at delivery after the destination checks. If the retained data is incomplete or cannot be screened again, use ID-only. A display name is attribution supplied by Telegram and has no role significance.
- Carry the complete authorized screened text or caption when it fits the existing delivery framing. If it does not fit, show the compact ID and a preview-unavailable note. Never substitute an opening prefix for a complete source. An omitted final clause can reverse the meaning, and screening alone cannot tell which words the person needs. The session must obtain the missing context through an authorized path or ask when its answer depends on the target. A short source still receives a readable quote.
- Choose inline or private-file delivery from the ordinary tagged and media-transformed current message before adding optional context. For a near-boundary inline message, preserve the current body and attach the compact note as delivery framing. The existing threshold selects storage and does not constrain that framing. This change avoids creating additional durable copies of a quote merely to provide context to a short reply. Keep any full-source retrieval in the existing authorized conversation path. For a body already using a private file, place the compact note in the existing reference line and any screened preview in the framed content. Startup and bootstrap delivery must keep their current presentation path and disclose omitted preview. This slice does not present an opening excerpt as the user's selection.
- Render preview as escaped untrusted source material after command, credential and approval handlers. The live user message remains the only input to those handlers, including when a quote looks like a stop, approval, credential command or action target. The preview can help interpret the reply. Externally gated owner actions must derive proof from the authenticated current message. The established profile confirmation requires the current exact affirmative and its matching delivered prompt ID. Passing quote metadata cannot satisfy that handler or create a new proof. Include a test showing that a quoted approval leaves its associated action pending through live and replay delivery.
- Keep the reference bound to the original authenticated envelope, its existing identity and authorized destination through Lifeline replay, pending owner delivery and processing-ledger redrive. The ID must be present in the original authenticated envelope or trusted server-written ledger record for that native receipt. An authenticated original envelope with explicit `replyTo: null` is the binding denial for that receipt. Suppress the reference even if a ledger row carries a target. A bound ID-only record replays as ID-only, with the omission note. Persist the authenticated admission verdict, including explicit null, with the server-written receipt. The absence of the original envelope on a later read is not proof that no denial existed. When only the ledger is available, carry a reference only if the same receipt contains a durable positive admission for the same authorized destination. A legacy row with only a target or with no verdict does not supply that evidence. Deliver the current body without a reference when admission remains unproved. A preview must itself be present and authenticated as part of the original envelope or corroborated by the server-written ledger record. A matching route and target ID alone cannot corroborate the preview. Use evidence already present at the replay seam without adding a network or history lookup. If an available envelope and server-written ledger record for the same receipt disagree on the preview, keep ID-only when both corroborate the same target and destination. Drop the entire reference if the target or scope conflicts. A replay can retain it only when that binding is intact and screening succeeds for the current destination. Otherwise deliver the original message under the existing custody rules, with ID-only where the evidence still supports it. Quote content does not change deduplication identity. Failed-injection recovery with no original authenticated envelope must use the existing recovery behavior and carry no preview or new action authority. This change adds no retention of a full current body to that legacy recovery path.

## Decision points touched

- Native target and conversation binding — invariant; basis: irreversible-consequence; evidence: attaching one topic's content to another can disclose private text to the wrong session.
- Preview screening — invariant; basis: irreversible-consequence; evidence: retaining credential text before screening creates a persistent copy that can survive the originating message.
- Inline quote eligibility — invariant; basis: external-constraint; evidence: the existing SessionManager switches to private-file delivery above its inline threshold. Fit the complete screened preview in the actual remaining content space, or use the compact omission note. The data that remains visible makes no partial claim about the source. Add compact ID and unavailability metadata using the established message framing so the current message keeps its delivery path.
- Separation from commands and approvals — invariant; basis: irreversible-consequence; evidence: the original author could issue a command that the current sender merely quotes. Only current-message authority may reach action handlers.
- Replay destination and dedupe — invariant; basis: irreversible-consequence; evidence: losing the original envelope could rerun command or approval effects or expose a quote to another recipient.

## Frontloaded Decisions

Telegram inbound is first. Slack can use the pinned optional shape in its own ingress work. Selected quote support, outbound reply targeting and other platforms have separate scope. If scope or complete preview cannot be established, favor the original message and evidence-backed ID. Keep local synthetic verification as pull request evidence. Reserve release verification for an owned user-role demo canary.

## Open questions

None.

## Multi-machine posture

Reuse existing owner-routing and durable envelope paths. Compatible receivers validate the destination against the routed conversation and verify the envelope before consuming metadata. Older receivers ignore the optional field, and compatible receivers accept older records without guessing provenance. Telegram history stores the ID on the existing message record. Telegram credentials remain governed by their existing account binding, independent of the shared reference.

## Verification and Rollback

- Before pull request review, rerun focused tests on the revised candidate. Test real polling and authenticated Lifeline input for an ordinary topic-root association and for matching, missing and conflicting target scope. Test a legacy forward with the old confirmation field, including the topic root, and a verified forward with a malformed numeric wire ID. Assert the latter delivers one ordinary message without reply context. For the legacy case, assert the existing confirmation check still requires the exact prompt target.
- Exercise caption and author screening, credential-matcher failure, control character normalization, masked protected text and long source content whose final clause changes its meaning. Assert the exact session input for a captioned target, including the absent-media label. Check that a long source, including a final clause that reverses its opening, produces a preview-unavailable note and no partial quote, that the current text stays inline near the file threshold after sender and media framing, and that the complete preview remains untrusted source material. Assert current-message handler effects on polling, Lifeline and replay with quoted stop and approval commands.
- Validate durable owner delivery and queue drain through the real receiving seam and a session handoff with original envelope identity, same and changed destination, authenticated null with a competing ledger target, ledger-only recovery after an original denial and subsequent envelope loss, ledger-only recovery with a durable positive verdict, ledger-only legacy target without positive admission, a valid bound ID without preview, replay with competing quote data and target IDs, a changed delivery budget, old rows, and legacy failed-injection recovery. Verify the exact final session input as well as one delivery and no repeat action. Record exact invocations and counts. The earlier 62 tests passed on the previous candidate and do not certify the revision.
- Before broad rollout or a release-verified claim, observe a real Reply and an ordinary topic send from an authorized Telegram user-role client in the demo. A supervised driver may exercise the client if account custody permits it. Use different harmless current-body markers in the Reply and the ordinary send. Each marker must arrive once in the intended session. Also verify the Reply has the expected target ID and distinctive complete preview, and the ordinary send has no reply reference. Prove live root suppression only when ingress recorded a root association for that exact ordinary send. If no association appears, record ordinary delivery as verified and root suppression as unverified. Use a normal Slack inbound send as a compatibility control for the shared optional type. Slack reply context is a separate user journey and needs its own native Reply proof when built. Correlate Telegram current and target IDs to the actual session injection without retaining quote content in the receipt. Record verified delivery, a delivery mismatch, or no qualifying receipt. Studio Turns coordinates the authorized test window. Demo custody still needs to assign the user account. If unavailable, keep the proof pending and tell the Chief at the two-day checkpoint. Shared verification follows the ordinary queue. A recurring probe would require separately authorized live account access and is outside this delivery slice. Repeat the user-role canary on a material delivery change.
- Roll back by reverting the release. Earlier versions may omit the optional fields. Do not rewrite history or remove existing delivery records.

## Maturation plan

- **test-agent-live:** Use the isolated Telegram demo user-role canary to verify genuine reply context and ordinary forum delivery. Record the native and injected IDs and assertion outcomes.
- **dev-agent-live:** Use an eligible development-role agent such as Echo or Luna to check a native reply, the ordinary send and delayed delivery. Record the deployed build, original message IDs and session assertions on the feature's maturation track.
- **fleet:** Enable the standard release only after shared verification and two independent readings of the machine-checkable development proof through the existing maturation review. Existing authenticated callers and legacy records continue to work.
- **graduation criterion:** Correlate the demo receipt through real session injection and confirm the development delivery after deployment. An absent or failed qualifying receipt leaves advancement pending.
- **dark-window:** No permanent runtime toggle is proposed. Verify on the approved test build and one development agent before broad rollout.
- **ladder:** not applicable: no runtime flag, advancement follows approved version rollout

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T07:46:10Z",
  "paths": [
    "src/messaging/TelegramAdapter.ts",
    "src/lifeline/TelegramLifeline.ts",
    "src/core/types.ts"
  ],
  "keywords": [
    "native reply",
    "reply context",
    "reply metadata"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Queried the native Instar projects endpoint and filtered active chat and reply work.",
      "locator": "evidence:related-work-projects.json",
      "matchCount": 1,
      "matches": [
        {
          "ref": "telegram-parity",
          "decision": "extend",
          "reason": "This project owns the Telegram first slice."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Checked relevant origin and Slack relay designs and reviewed the existing owner, queue and ledger behavior against this change. Also searched spec filenames and used the claim-check spec keyword scan.",
      "limit": "The local scan does not cover every separately held or differently named draft.",
      "locator": "evidence:related-work-claim-check.txt",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/slack-session-reply-relay.md",
          "decision": "set-aside",
          "reason": "Slack agent reply delivery is distinct from incoming Telegram context."
        },
        {
          "ref": "docs/specs/message-origin-all-platforms.md",
          "decision": "reuse",
          "reason": "Keep source attribution separate from the target relation and retain its sender model."
        },
        {
          "ref": "docs/specs/telegram-slack-change-feed.md",
          "decision": "set-aside",
          "reason": "Incremental history cursors are distinct from optional reply metadata."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Ran the repository claim check against the Telegram poller, Lifeline and shared type paths.",
      "locator": "evidence:related-work-claim-check.txt",
      "matchCount": 13,
      "matches": [
        {
          "ref": "#4227",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4222",
          "decision": "set-aside",
          "reason": "Confirmation UI uses the current message as authority. This change preserves that boundary."
        },
        {
          "ref": "#4215",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4212",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4188",
          "decision": "set-aside",
          "reason": "The adapter overlap is performance instrumentation. Preserve its probes."
        },
        {
          "ref": "#4166",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4125",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4093",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4068",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4055",
          "decision": "set-aside",
          "reason": "Attention routing is independent of the native target."
        },
        {
          "ref": "#4026",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4022",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#3990",
          "decision": "set-aside",
          "reason": "Restart admission changes remain independent of reply metadata. Preserve existing queue behavior."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Ran the same path search with a two-day merge lookback.",
      "locator": "evidence:related-work-claim-check.txt",
      "matchCount": 4,
      "matches": [
        {
          "ref": "#4219",
          "decision": "reuse",
          "reason": "Retain verified operator binding and leave its authorization rules unchanged."
        },
        {
          "ref": "#4206",
          "decision": "reuse",
          "reason": "Keep the current-message-only stop boundary and existing custody."
        },
        {
          "ref": "#4180",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        },
        {
          "ref": "#4135",
          "decision": "set-aside",
          "reason": "Shared-file overlap for an independent concern. Retain its implementation and check integration against main."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "Read the native project registry and the compact project map. The registry showed active Telegram Parity.",
      "locator": "evidence:related-work-project-map.txt",
      "matchCount": 1,
      "matches": [
        {
          "ref": "telegram-parity",
          "decision": "extend",
          "reason": "Keep cross-channel work in separate slices and pin the shared field."
        }
      ],
      "limit": "Coverage is limited to the local agent project registry and visible project map."
    }
  }
}
```
