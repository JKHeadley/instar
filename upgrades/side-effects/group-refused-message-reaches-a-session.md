Nine messages of three agents were refused between 7 and 22 December and nobody saw it, one with a request of the owner; the new case in `tests/unit/refused-peer-notice.test.ts` fails on today's main.
Give the existing notice one more place before the attention topic: a running session that looks after the agent's notices.
Left out: the refusal itself, the text of the message, pairing, new settings, new routes and a second notice.

# A refused message from another agent reaches a running session

**Change class:** correction — corrects: observed: notices about refused messages from other agents were filed in the attention topic and read by nobody — surface: refused peer message notice

## Summary of the change

Tier 1. `RefusedPeerNotifier` gets an optional `standInSession`. It is asked when the last writer is missing, not running or does not take the notice. The server names the running session of the Chief of Staff topic, else that of the attention topic. The attention topic itself stays the last place.

## Decision-point inventory

One question: which running session is told. The decision to refuse is untouched.

## 1. Over-block

Nothing new is blocked.

## 1b. Simplest robust route

No setting sends such a notice to a session. Making the attention topic loud would bring every such notice to the owner.

## 2. Under-block

A sender whose identity was not verified still goes only to the attention topic. If neither session runs, everything is as before.

## 3. Level-of-abstraction fit

The choice sits where the notice already chooses its place.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the notice is a signal. It opens no session, grants nothing and answers nobody.

## 4b. Judgment-point check

No judgment by a model. The order of places is fixed.

## 5. Interactions

The limits stay: once per message, three per sender and twenty in all per hour. A notice the session took is not posted to the topic as well, as before with the last writer.

## 6. External surfaces

Nothing leaves the agent.

## 6b. Operator-surface quality

The owner gets fewer posts in the attention topic, not more.

## 6c. Delight the user

A request that came by way of another agent is no longer lost.

## 7. Multi-machine posture

The machine that refused the message tells a session running on that same machine. If the session runs elsewhere, the attention topic gets the notice, which every machine can reach.

## 8. Rollback cost

A revert. Nothing is stored.

## Self-action

At most one notice per message, within the existing limits. No loop, timer or retry.

## Related work

#4737 introduced the notice.

## Seen before

Once, on 14 December, when two answers were found only by reading the store. #4737 repaired it for sessions that still run.

## Class-Closure Declaration

unbounded-self-action: closed by the existing limits per message, per sender and per hour.

## Tests

The new cases run the notifier itself in every order of places and read the server's wiring. No integration or e2e test is added: no route, setting or stored data changes, and the way from the refusal to the notifier is covered by `tests/unit/ThreadlineRouter-peer-place.test.ts`.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It read the draft against today's main and passed it: only the order of places changes, and a session that does not run or does not take the notice falls through to the attention topic. It asked to state that "told" means accepted by the message router, not read.

## Constitution check

One run at 23:19 Pacific on 23 December on the side-effects record, 111 standards, two advisory findings, no code change. Afterwards only the review sections were added.

- **"Rule 57: Judgment Within Floors", the hourly limits:** they are older than this change and stay. A held notice is logged, and the message stays in the store.
- **"Rule 63: Ownership-Gated Side Effects", which machine tells the session:** each message is received and refused on one machine, so there is one notice. It informs a session and changes nothing in a conversation. The session answers the owner through the ordinary checks, which know the owning machine.
