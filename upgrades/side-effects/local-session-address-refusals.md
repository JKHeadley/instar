# Local session address refusals

**Change class:** correction — corrects: observed: a local send returned HTTP 201 when the router recorded a terminal no-holder or ambiguous refusal — surface: the sender receives HTTP 502 and can check full local session names before retrying

## Seen before

Searched: MessageRouter.send, resolveSessionTarget, the renamed-session review and the cross-machine send review.
Found: 2026-11-18, messages-reach-renamed-sessions-a already refuses ambiguity and records terminal misses. messages-send-cross-machine-honest returns an explicit failure for unreachable peers.
Differs: local callers checking only HTTP status could mistake a failed send for acceptance. This correction makes the refusal explicit and suggests full names without redirecting delivery.

## Summary

The router passes a terminal address refusal back to the initiating local send. The existing HTTP route answers 502 before recording an order. Sender notifications and the refusal audit keep their existing paths.

## 1. Over-block

Exact, renamed, pending and queued deliveries keep their existing status. A known role waiting for a holder stays in the retry lane. Clients that retry all 502 responses should check the reason first.

## 2. Under-block

A suggested address requires a separate send. Only whole hyphen-delimited components are compared. Short addresses get up to five distinct suggestions, excluding jobs, standing-down conversations and sessions that started too late.

## 3. Level-of-abstraction fit

The resolver knows the eligible local names. The router knows whether the refusal is terminal. The HTTP route already handles failed sends with delivered set to false.

## 4. Signal vs authority

Suggestions inform the authenticated local caller. They do not change resolution, ownership, signing, recipient pins, retries or the stored destination.

## 5. Interactions

The router records the same refusal and attempts the same sender notice. The existing refusal log still supplies the distinct-message count.

## 6. External surfaces

POST /messages/send changes HTTP 201 to 502 for terminal local no-holder and ambiguous outcomes. The JSON retains the message ID and phase.

## 6a. Migration parity

The server and its packaged awareness text update together. Configuration, hooks and saved data stay unchanged.

## 6b. Operator experience

The sender sees why delivery failed. The owner receives no extra notification.

## 6c. Delight the user

The sender can correct a mistake immediately without a message reaching the wrong recipient.

## 7. Multi-machine posture

Only the initiating local send returns suggestions. The receiver keeps them out of relay responses. No remote inventory is fetched.

## 8. Rollback cost

Revert this change and restart the server. Clients would again need to inspect the response phase for these refusals.

## Verification

Resolver tests cover exact, short, ambiguous and unknown names. HTTP tests check status, no typing, one notice and counters. The lifecycle test sends a short address to a booted server and verifies that only a separate full-address send is delivered.

## Second-pass review

An independent reviewer found that an unknown topic could still return HTTP 201. Both refusal paths now share a reason check covering unheld topics. The reviewer concurred on df1b5ed6 after checking the new HTTP assertions for an unknown topic and a known topic waiting for a holder. The review was static.
