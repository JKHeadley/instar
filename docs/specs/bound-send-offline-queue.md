---
title: "Bound sends to an unreachable machine queue instead of failing: Spec"
slug: "bound-send-offline-queue"
author: "echo"
status: "draft"
tier: 2
parent-spec: "docs/specs/anti-replay-sender-retry.md"
---

# Bound sends to an unreachable machine queue instead of failing (CMT-108)

Draft started 2026-11-29 12:35 PT; converged spec due Mon 2026-11-30 18:00 PT. Built as its own PR after the CMT-103 PR (split per CoS 2505230b), PR due Wed 2026-12-02 20:00 PT.

## 1. Problem (observed)

On 2026-11-29 at 10:56 and 10:57, two Studio-to-Mama sends (c4c98b32, 69df2663) were refused at send time. Mama PC's server was down on every route: Tailscale and LAN timed out, and the tunnel answered Cloudflare 530/1033 or 502.

The cause is in `MessageRouter.ts:545`. When `messageSessionGeneration` is on and the sender cannot obtain a signed session-generation proof (`readPeerMessageGeneration`), the message is saved and immediately marked `failed`, with "no receiving session generation was proved". Unbound sends to the same offline machine would have queued in the relay lane and been delivered when it returned.

So with bound sends on, an outage drops messages instead of delaying them. CMT-100 (bound sends default-on) is blocked until this is fixed (CoS 2f75b6c8, 436d1ec2).

## 2. Distinguish "unreachable" from "refused"

`readPeerMessageGeneration` returns a reason string today. It needs a typed outcome:
- **unreachable:** timeout, network error, 502/503/530, the budget exhausted on every rope. The machine may come back, so queue.
- **refused or invalid:** a signed answer saying no unique running session, a proof that does not verify, or a 4xx. Fail now, as today.

## 3. Who receives a queued message (decided, CoS d88ed230, 2026-11-29 12:33)

At send time the sender records the target generation it last saw from that machine: the session id from its last successful proof or presence read for that role. When a queued message's proof finally succeeds:

1. **The last-seen session is still the one holding the role:** deliver.
2. **It was replaced by a session resumed with its history** (the same conversation identity, through the refresh path): deliver, and tell the sender "delivered to a resumed session". After an outage, the session is almost always a new one (today's Windows App respawn), so refusing these would refuse most of the messages the queue exists to save.
3. **It was replaced by a fresh session with no history:** do not deliver silently. Hold the message, and send the sender one notice to re-send it with context.
4. **No last-seen session was recorded:** deliver to whichever session holds the role then (option (a)).

**How the receiver proves "resumed with history" (proposed for round 1).** The signed generation answer (`POST /api/messages/session-generation`, `machineRoutes.ts:1414`) already carries `{ target, sessionId, observedAt }`, bound into the relay-answer signature by `generationProofId`. It gains one field, `conversationKey`: a SHA-256 of the Claude conversation the session is running (the saved conversation the refresh path resumes "from the topic's saved conversation", `routes.ts:14852`), domain-separated as `session-conversation-v1|<agentId>|<conversation uuid>`. It is a hash, so the raw conversation id never leaves the receiver.

Mixed versions: today's `generationProofId` hashes exactly `[target, sessionId, observedAt]`, and both sides recompute it, so adding a field to that list would make every old/new pair fail to verify. Instead the field is opt-in and versioned. A new sender sends `{ target, want: ['conversationKey'] }`. A receiver that understands it answers with `observation.conversationKey` and signs `session-generation-v2:` over `[target, sessionId, observedAt, conversationKey]`. An old receiver ignores `want` and answers v1, which a new sender still accepts (case 3 handling below). An old sender never sends `want`, so it always gets v1. The sender accepts v2 only when it asked for it.

- The sender stores `{ sessionId, conversationKey }` from its last verified proof per (machine, role).
- At delivery, a new `sessionId` with the same `conversationKey` is case 2 (resumed with history). A new `sessionId` with a different or absent `conversationKey` is case 3 (fresh). The sender never infers either; it compares two values the receiver signed.
- A receiver on an older version omits the field. The sender then treats a changed `sessionId` as case 3 (hold and notice), the safe side, and records `conversation-key-absent` so the rollout can be watched.
- When the session's conversation is not yet known (a session in its first seconds, before its first hook event sets `claudeSessionId`), the receiver sends `conversationKey: null` and the sender treats it like absent.

Open for round 1: whether a Codex session's thread id should feed `conversationKey` the same way (it has no Claude conversation).

## 4. Queue mechanics (sketch)

- Durable: the message is already saved in the outbox; the relay retry lane re-resolves each pass.
- Backoff with jitter, bounded by the message's `ttlMinutes`.
- The sender gets one notice if the TTL lapses: "not delivered: the receiving machine was unreachable until the message expired".
- It composes with the anti-replay retry (§2.3 of the parent spec): every proof read and relay goes through `signedMachineFetch`, already the case once the CMT-103 PR lands, so this PR is based on it.

## 5. Tests (sketch)

- Unreachable then reachable: the message is delivered once, to the right generation.
- Refused: it fails immediately, unchanged.
- TTL lapse: one notice.
- While queued: the last-seen session survives (delivered); it is replaced by a resumed one (delivered, with a 'delivered to a resumed session' notice); it is replaced by a fresh one (held, with one re-send notice); there is no last-seen record (delivered to the current holder).
