# Side-Effects Review — mark a message's unverified sender session name

**Version / slug:** `reply-sender-label`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`, author helper
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: POST /messages/send storing a caller-written from.session that names no session, with nothing telling the receiver — surface: agent-to-agent message sender label

## Summary of the change

Rung 6 (coordination errors), Chief fan-out order 11 Dec, package E2. Message 71d05d7f (11 Dec 07:42Z) from echo-increasing-throughput was stored with from.session "codex-amrch", a Codex account name. That session's own transcript shows the model hand-wrote the name; the account name was in its context through its skill-root paths. Spawn sets INSTAR_SESSION_NAME correctly (codexSpawn.ts). The route's forceLocalSender keeps from.session unchanged, and senderSessionNotice only warns the sender after the save.

An earlier version relabelled the reply from inReplyTo. It was removed after the Chief's concern (c7f467b0): a message id is not a secret and /messages/send reads no independent evidence of the caller, so a relabel could make a wrong label look right.

- `src/messaging/MessageRouter.ts`: new `markUnverifiedSender(from, to, inReplyTo)`. When from.session is no running session of this agent here, it returns from with session unchanged plus `senderUnverified: { reason, repliesToSession? }`. `repliesToSession` is set only when the original is stored here, was addressed to this agent, and the reply goes back to the original's sender (same agent and session); it is the original's delivery.resolvedSession, else to.session. A caller-written marker is dropped. Any error returns from unmarked.
- `src/messaging/MessageFormatter.ts`: inline and pointer headers show "sender unverified: <reason>[; it replies to a message delivered to <session>]" when the marker is set, sanitized like the body.
- `src/server/routes.ts`: /messages/send passes the marked sender to the send only. The order record, purpose stamp and sender notice keep the label as given.
- `src/messaging/types.ts`: optional `from.senderUnverified`.

Harm removed: the receiver cannot tell that a sender name is no session, so its answer goes nowhere and sender checks trust a wrong label.

## Decision-point inventory

- One new marker at send time. It never refuses, delays, relabels or reroutes a message.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

The marker reflects running sessions on the sending machine at send time. A message from another agent (/messages/relay-agent) carries no server-set marker; a marker that agent wrote itself is removed at intake (dropRelayedSenderMarker), so it is never shown. Messages picked up from the drop directory (DropPickup.ts) are not stripped: a planted marker there would show a false doubt, never a false certainty, and decides nothing.

## 3. Level of abstraction

At the one route every local send passes through, and in the one formatter every delivered agent message passes through.

## 4. Signal vs authority

A pure signal. The marker and hint decide nothing; the label stays as written. Only the server sets the marker on /messages/send.

## 5. Interactions

The same-session check sees an unchanged from.session, so behaviour there is as today. The marker rides in the message and is covered by the local-route envelope signature like the rest of from. forceLocalSender's requested record is kept.

## 6. External surfaces

One extra header line in agent-to-agent messages to sessions, only when the marker is set. No message to a person changes.

## 7. Multi-machine posture

The check uses this machine's running sessions, where the sender runs. The marker travels with the message to another machine and is shown there.

## 8. Rollback cost

Revert the commit and ship a patch. Stored messages may keep an optional field that older readers ignore; nothing to migrate.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Gap Fixes Go Live, briefed without secrets, read-only (first pass 00:19 PT Fri 11 Dec 2026: HARM, a follow-up from a mislabelled sender to its own recipient would be corrected into a self-send and refused 400; fixed by correcting only replies addressed back to the original's sender, with two follow-up tests; re-check 00:21 PT: CONCUR, the harm is gone and the guard adds none). Impersonation judged no worse than today, because from.session was already caller-written and unverified. Nothing was run.

Re-check after the Chief's concern (c7f467b0), same reviewer, 00:30 PT: CONCUR on the marking design (tree 9692051). A caller cannot make a wrong sender look verified, because from.session never changes and a caller-written marker is dropped first; the hint states a true, sanitized fact; nothing is refused, lost or delayed; the relay-agent strip runs after signature verification and nothing re-verifies the stored envelope. Notes, none holding: DropPickup envelopes are not stripped; no test covers dropping a caller-written marker on send (the code does drop it).

Tests a screen should run: tests/unit/message-router-reply-sender.test.ts, tests/unit/MessageRouter*.test.ts, tests/unit/MessageFormatter*.test.ts, tests/unit/message*.test.ts, tests/integration/messages*.test.ts, tests/integration/messaging*.test.ts, tests/e2e/messag*.test.ts.
