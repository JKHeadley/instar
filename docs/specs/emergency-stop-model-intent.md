---
title: Emergency stop intent and message custody
slug: emergency-stop-model-intent
status: draft
parent-principle: Structure Decides Alone Only on an Exact Match
eli16-overview: emergency-stop-model-intent.eli16.md
review-convergence: "2026-12-02T20:17:19.417Z"
review-iterations: 6
review-completed-at: "2026-12-02T20:17:19.417Z"
review-report: "docs/specs/reports/emergency-stop-model-intent-convergence.md"
related-work-review-sha256: 0488bbcb73ad74493e525d8fc6ac13f1475fbea9b0e98fd0732a1e04adb0a1f1
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 10
cheap-to-change-tags: 0
contested-then-cleared: 0
amendment-r2: "December 28, 2026: a stop that a model judged interrupts and delivers, it no longer ends a session; the judge may read the messages before. NOT YET APPROVED. It describes behaviour that is already in the code; it gives no check a new power."
approved: true
approved-by: "echo-chief-of-staff, final independent concurrence in handoff ccda3096-d30f-4309-9c23-35c2c0eed84c"
---

# Emergency stop intent and message custody

Telegram users reported ordinary messages being mistaken for stop commands and stop messages disappearing from chat. Both ingress paths append the original text through existing history logging before taking a claim or performing a stop. Also include it beside the actual result in the stop reply. This revision does not change general history deduplication. Stop messages and receipt retries must not wake a replacement session.

## Operator basis

Telegram topic 141385, messages 152756 and 152766, supply the original problem and the instruction to use Jev or Luna. The later direction for this change keeps official whole-message commands immediate. The direct exception compares against the existing normalized whole-message command list. The existing `FAST_STOP_EXACT` enumeration adds the literal `stop.` form alongside `stop`, `stop!`, `stop!!`, and `stop!!!`. An unlisted form does not gain model-free authority. Telegram encodes a group slash command as the listed command followed by `@username`. The server decodes that platform form only when the username identifies this bot and the whole message contains no additional text. The existing pause behavior remains separate.

## Admission and model decisions

Use the configured owner or the single verified operator resolved by the approval-button authority. Require verified lifeline ingress and original Telegram coordinates for a forwarded delivery from the local lifeline. The source must be the configured main or issues forum that owns the destination topic. Private messages retain ordinary delivery and cannot command or echo into a different group’s session. Forwarded content, bots, send-as-chat, via-bot and unverified events cannot stop work. An apparent exact stop with missing authority is consumed with a fixed explanation when it comes from the known owner or when no verified owner is configured. Ordinary messages still reach normal delivery.

Check Telegram’s original send time at actuation. A stop more than two minutes old, or one whose send time cannot be trusted, cannot act. Save the stale outcome when the store is available and tell the operator to send a new exact command. The two-minute age bound is a deterministic replay fence selected by the Chief of Staff in the December 2 scope decisions (handoffs d4662fd5-1406-4164-a1ac-22a82bd76a47 and c98934e1-8cc4-415c-b629-ae783c6a1469). A genuine command delayed beyond it is refused with a fresh-command instruction. A Telegram timestamp up to thirty seconds ahead of the local clock is tolerated. It is not proof of single execution within the window on two different machines. See the independent custody follow-up below. <!-- tracked: CMT-2636 --> Lifeline queue records written by this version carry the original chat, sender restrictions and original time. The queue scopes deduplication to the source chat. Old queue rows remain deliverable but do not gain new stop authority. Upgrade the server and lifeline together.

Check the whole-message command before the Telegram judge. It uses no model. For other wording, both models see the same bounded, credential-scrubbed message, with no surrounding conversation history unless the owner has turned that on (r2, below). A clear Jev yes or no is final. If Jev cannot decide, Luna receives the same message and must answer exactly yes or no. A yes of a model interrupts and delivers; only the whole-message command, or the owner's plain order to pause this project, ends a session (r2, below). When a judgment was tried and failed (timeout, malformed output, no provider answering), Telegram delivers the message with the warning sentence of r2 and interrupts the running step. A message that was never judged (no judge configured, too large, credentials that could not be removed) goes on as an ordinary message. A shared eight-second outer deadline bounds model waiting once classification starts, including a provider that ignores cancellation. This bounds the wait attributable to each earlier judgment on the existing serial poller. Earlier deliveries can still delay the command reaching its handler. The stop itself bypasses model work when its handler starts. A bot-addressed slash form requires a known bot username. A cold identity lookup waits at most one second and can use the last verified username after the cache expires when refresh fails. A verified foreign addressee follows ordinary delivery without stop judgment. When there is no verified bot name, the request is consumed with a fixed instruction to send plain /stop. That outcome stays terminal on redelivery. Jev confidence bands and deadlines and Luna's provider deadline are operational limits, not permissions. Slack and signed app ingress keep the standard sentinel classification.

## What a judged stop does (r2, December 28, 2026)

A model reads one message and can be wrong. Its yes therefore costs at most one interrupted step.

- **Only two things end a session: an exact stop command, and the owner's plain order to pause this very project** (cos-owner-pause-record §3.2b). Neither asks a model. The list and the checks above are unchanged.
- **A stop that a model judged interrupts and delivers.** On Telegram the same happens when a judgment was tried and failed; in Slack and in the app such a message is delivered as an ordinary one, without an interruption. The running step of the session is interrupted. The session gets the whole message. On Telegram this sentence stands in front: "This may be a stop. Read it first; if it is one, stop. If it is not, answer it and go on with your work." In Slack and on the app's own route the message comes without the sentence; a signed app message that arrives through the Telegram forward route has it. The session knows the conversation, so it decides what was meant. An order that also names another project is treated the same way.
- **An open difference.** The registry article *Structure Decides Alone Only on an Exact Match* still says that a stop inferred by a model ends a session on its own. The code follows the owner's reports of sessions ended by ordinary messages, and the owner has been told how it behaves now. That this sentence of the article says otherwise is a question to the owner, who alone changes it; the question is on its way.
- **A repeated delivery.** On Telegram the outcome is stored, and in the app a real verdict is remembered for fifteen minutes; a repeated delivery is then not judged again. Slack passes no message key and judges each delivery anew.
- **Another machine.** A Telegram message for a session on another machine is delivered there with the sentence in front. That session is not interrupted yet; it reads the message at its next step.
- **The conversation before the message.** With `externalOperations.sentinel.readConversation` on (missing means off), both models get up to three messages that stand directly before in the same conversation, at most 700 characters of each, credentials removed first. They are asked two questions in one call, and both answers must be clearly yes. The first model then has five seconds and the second starts beside it after two; the shared eight seconds stay. The record of the judgment does not keep the earlier messages. A conversation that cannot be read means that the message is judged alone. Slack and the app do not use this.

## Per-message record and session

The store keys an original Telegram request by source chat, topic and Telegram message ID, under the verified owner authority. Signed app messages have a separate key space. Store a normal decision before ordinary delivery so later redelivery cannot turn it into a stop. Ordinary decision rows omit message text. If the store is unavailable, ordinary delivery still continues. Its later replay does not have the additional protection of a recorded ordinary decision. Both Telegram ingress paths reserve a stop atomically before acting. The record stores the original history text, selected session generation, decision source, and current outcome. A verified Telegram stop also creates an exclusive claim in the same state directory. The claim records the original text and captured session before actuation and stores the finished result and acknowledgment. A verified exact command can act when SQLite cannot open, read or reserve. A model-confirmed stop requires the SQLite reservation and the claim. Only the process that acquires the claim can attempt the stop. For a verified Telegram delivery, an existing SQLite stop row or exclusive claim is checked before ordinary dispatch. A valid completed claim supplies the receipt when present. A previously recorded ordinary decision takes precedence over a claim that lost the SQLite reservation race. If SQLite is healthy but has no row, consult the claim as well, including for conversational wording or unresolved bot identity. If the file cannot be claimed or read, report uncertainty without issuing a second stop.

Capture the session generation before model judgment and check it against the current binding. The production kill callback uses the captured, active ID. Refuse the action if the recorded generation started after the original Telegram time or if its start cannot be established. Telegram timestamps have one-second precision. A recorded start in that same second is allowed. A sufficiently slow local clock can make a later session appear older than the request. On replay without a saved claim, the residual window is the clock offset plus Telegram’s one-second timestamp precision. A changed or missing generation cannot authorize an effect against a replacement. After a stop has been reserved, a storage or reply failure never sends the stop text to the ordinary dispatcher. Other messages still follow normal ingress.

A retry with a saved result reads the original text and outcome without calling a model or killing a session. If the process stopped after reservation and before finalizing the result, check the recorded session ID. Report that it is stopped only when its durable status is killed. Report queued-work cleanup as unverified whenever recovery cannot establish it. Do not attempt cleanup on replay against the current binding. During the original operation, recheck the active binding and generation after the kill. Cleanup runs synchronously in the same serving process and without an intervening await, while that process owns the binding. If it can no longer establish that custody, the result says cleanup is unverified. If the recorded session does not show a durable killed status, record and report that the stop outcome is unknown and tell the operator to issue a new command if needed. An acknowledged result does not need to be sent again. An in-flight send is shared within each process. If delivery succeeds and the process exits before marking it received, Telegram may show a duplicate receipt. This does not repeat the session stop.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T19:14:23Z",
  "paths": [
    "src/core/MessageSentinel.ts",
    "src/messaging/TelegramAdapter.ts",
    "src/server/routes.ts"
  ],
  "keywords": [
    "emergency stop",
    "Telegram custody",
    "lifeline forwarding"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "locator": "evidence:local-projects-telegram-parity-20261202",
      "evidence": "Native project list returned active project telegram-parity.",
      "coverage": "checked",
      "matches": [
        {
          "ref": "telegram-parity",
          "decision": "extend",
          "reason": "Owns Telegram parity and the emergency-stop correction."
        }
      ],
      "matchCount": 1
    },
    "open-specs": {
      "locator": "repo:docs/specs",
      "evidence": "Searched the base worktree for emergency-stop, operator-channel and durable inbound queue specifications.",
      "coverage": "checked",
      "matches": [
        {
          "ref": "docs/specs/emergency-stop-forward-path-wiring.md",
          "decision": "extend",
          "reason": "Preserve both ingress sites and their existing authorization."
        },
        {
          "ref": "docs/specs/operator-channel-sacred.md",
          "decision": "reuse",
          "reason": "Keep the ordinary message delivery fallback."
        },
        {
          "ref": "docs/specs/durable-inbound-message-queue.md",
          "decision": "reuse",
          "reason": "Keep the existing queued-work stop custody."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "locator": "https://github.com/JKHeadley/instar/pull/4206",
      "evidence": "GitHub open PR title search found this single emergency stop PR.",
      "coverage": "checked",
      "matches": [
        {
          "ref": "#4206",
          "decision": "extend",
          "reason": "Use the existing PR for the corrected revision."
        }
      ],
      "matchCount": 1
    },
    "recently-merged-prs": {
      "locator": "https://github.com/JKHeadley/instar/pull/3966",
      "evidence": "GitHub merged title search returned the hosted Telegram retry tests and the documentation for expired confirmations.",
      "coverage": "checked",
      "matches": [
        {
          "ref": "#3966",
          "decision": "set-aside",
          "reason": "Hosted retry test determinism does not reserve stop effects."
        },
        {
          "ref": "#4101",
          "decision": "set-aside",
          "reason": "Documents confirmation expiry and does not change stop execution."
        }
      ],
      "matchCount": 2
    },
    "project-registry": {
      "locator": "evidence:local-project-registry-20261202",
      "evidence": "Local registry exposed a single echo project. It does not enumerate workstream-level entries.",
      "coverage": "partial",
      "matches": [
        {
          "ref": "echo",
          "decision": "reuse",
          "reason": "Instar worktree owns the runtime code."
        }
      ],
      "matchCount": 1,
      "limit": "Local registry scope only."
    }
  }
}
```


The existing forwarding design supplies both ingress paths. The operator-channel design supplies ordinary-delivery behavior. Its older substring rescue on capacity failure is superseded for Telegram, and the durable inbound queue remains the owner of queued session work. The new record supplies the stop verdict and receipt and therefore cannot be placed after the ordinary ingress deduplication branch.

## Verification

Cover exact commands during model or SQLite outage, group-addressed commands, bare punctuation, normal delivery after model error or deadline, verified approver fallback, missing ingress proof, stale requests and separate source chats. Test redelivery after a replacement starts, both for a stored result and a reservation whose outcome was interrupted. Confirm that a judged stop leaves the session alive, interrupts its step and delivers the whole message on Telegram, Slack and the app (r2). Confirm that the original text stays in history and the receipt and that a successful stop marks autonomous work inactive.

## Tracked follow-ups

<!-- tracked: CMT-2636 -->

PR #4206 records follow-up targets for December 9, 2026. <!-- tracked: CMT-2636 --> Move stop reservations to replicated Telegram custody and test replay immediately after holder transfer. Add a durable receipt-only retry for requests that never get redelivered, plus bounded retention and connection reuse. Evaluate the same stop-record contract on Slack and signed app paths. Measure and improve the wait for exact commands behind a backlog of other deliveries without disturbing arrival order. Evaluate the tradeoff of permitting an exact stop without an exclusive claim, a signed-app exact path without SQLite, and explicit degradation reporting when ingress cannot prove stop authority. The present design provides one local stop per reserved original message and rejects old replays.

> **CMT-2636** — “By December 9, follow up on replicated Telegram stop claims, durable receipt retries, retention and SQLite reuse, and the stop record for Slack and signed apps.” <!-- tracked: CMT-2636 -->

## Decision points touched

| Decision | Classification | Rationale |
| --- | --- | --- |
| Sender and addressed command | invariant | basis: external-constraint; evidence: Telegram authenticates the original sender and scopes message IDs to chats. The existing verified operator owner resolver must agree before a session can be stopped. |
| Exact command list | invariant | basis: enumerable-domain; evidence: the official commands and approved normalized variants are a finite list. The direct control must remain usable when model service is unavailable. |
| Conversational stop intent | judgment-candidate | Floor (r2): nothing ends and the message is always delivered; a yes interrupts one step, on Telegram also a judgment that failed. The session itself is the last arbiter. Jev judges first and Luna handles uncertainty. Forwarded messages and foreign bot addressees fail the mechanical admission check. The models are expected to treat quotations and questions as ordinary wording. |
| Captured session generation and durable reservation | invariant | basis: irreversible-consequence; evidence: killing a replacement session cannot be undone by repairing the conversation log. Only the first reservation for the original coordinates may perform the stop. |
| Late stop | invariant | basis: irreversible-consequence; evidence: a delayed control message can terminate newer, unrelated work. The two-minute bound selected for this revision is a limited replay fence. A genuine request delayed beyond the bound is refused visibly, and a new command is available. |

## Maturation plan

- **test-agent-live:** verify both Telegram ingress paths with a disposable state directory. Exercise absent owner configuration, unavailable SQLite, stale replay, a stuck judge and an interrupted stop.
- **dev-agent-live:** perform the complete M5 Pro verification on the exact pushed revision. Verify the lifeline and server versions are coordinated before enabling ordinary Telegram polling in a rollout.
- **fleet:** this corrects the existing user-facing emergency stop. Roll out through the standard coordinated release after the automated and disposable-agent evidence is complete.
- **graduation criterion:** known exact commands bypass model calls, delayed or repeated input never selects a replacement on the proven local path, and test receipts carry the original message and supported outcome.
- **dark-window:** none for the existing user-facing control once the required verification is complete.
- **ladder:** not applicable: correction to the existing Telegram emergency-stop surface.

## Open questions

None.
