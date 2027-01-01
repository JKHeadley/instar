- **Harm:** When another computer takes over messaging, it needs the same verified destination for an invited agent.
- **Smallest change:** Let eligible computers of the same agent exchange the public key from a verified invitation and its withdrawal. The latest decision about an agent counts on every computer. Use the key only for outgoing ordinary messages.
- **Left out on purpose:** Sharing trust remains a separate choice. Local pairing rules and the existing sending mode stay in force. A withdrawal made while the computers cannot reach each other is known only when contact resumes. Times are compared as recorded, so a wrong clock can put two decisions in the wrong order.

# Side-Effects Review — Group: your agent can keep messaging an invited agent after a computer takes over

**Version / slug:** `group-keep-invited-agents-in-reach-after-a-handover`

**Change class:** correction — corrects: observed: the computer taking over messaging needed the verified invitation destination — surface: outgoing Threadline messages

## Summary of the change

A standby computer can save a signed record from the computer that verified an invitation. The health report compares known invitations with the keys available for sending.

## Composition

The single member is upgrades/side-effects/keep-invited-agents-in-reach-after-a-handover.md, with its plain record upgrades/side-effects/keep-invited-agents-in-reach-after-a-handover.eli16.md and its release fragment upgrades/next/keep-invited-agents-in-reach-after-a-handover.md.

## Decision-point inventory

The sender checks the requesting computer before offering records and again for each page. The recipient checks the signed record, key and local rules before use.

## 1. Over-block

An unfamiliar recipient or a missing page alone does not stop an ordinary send. A locally verified invitation counts unless a later withdrawal is known.

## 2. Under-block

In enforcement mode a known withdrawal that is the latest decision, or conflicting keys, prevents using ordinary routing as a substitute. Two decisions with the same time count as a withdrawal. The existing observation and off modes keep their behavior.

## 3. Level-of-abstraction fit

Simplest sound route: The sending computer chooses the destination. The existing pairing service still decides trust and permissions.

## Framework generality

Threadline handles the exchange independently of the agent framework.

## 4. Signal and authority

Only eligible active computers of the same agent exchange these records. The invitation comes from the computer that verified it. The record grants no permissions or credential access. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The computer uses the saved invitation, current machine membership and local policy. A model makes no trust decision.

## 5. Interactions

An explicit opt-out or local policy restriction stops exchange and ends the use of saved keys. Known withdrawals still count. Trust inheritance remains opt-in. Older computers can continue their ordinary synchronization.

## 6. External surfaces

Authenticated Threadline health reports the state and counts for known, missing and withdrawn invitations. No new setting or notice is added.

## 6b. Operator-surface quality

The authenticated health response reports coverage on request. It contains counts and a state. There is no new decision, button or page.

## 6c. Delight the user

A person investigating a handover can check whether expected keys have arrived. 
- Screenshots: no visible change — the keys and their state appear only in the authenticated health answer; no page, card or button is drawn or altered.

## 7. Multi-machine posture

A standby without a local trust list can sign a reply that leaves an existing copy in place. That reply cannot restore a discarded copy. A fresh exchange can restore coverage.

## 8. Rollback cost

Revert the change. Older versions ignore the two saved files and use ordinary routing again. No stored pairing is changed.

## Conclusion

A computer that has received the invitation record can keep using it for ordinary messages after a handover. Without the change the outgoing message check gets no invited key. The other planned cases first compare the available components with the expected invitation service. They cover older readers, unsolicited requests, changes in permission before receipt, use or the next page, disabled sharing, standby replies, publication retries, saving withdrawals and removing a saved page. They also cover a withdrawal during a pause, an offline restart, late replies, damaged saved pages, health recovery and delivery to the intended computer. Further cases cover a later pairing on another computer, a later withdrawal, equal and missing times, a changed key, edits of a withdrawn record, and agents checked by words instead of an invitation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Existing status checks initiate the exchange. Each transfer ends when the listed pages arrive or a check fails. A later check can try again. No extra timer is added.

## Evidence pointers

tests/e2e/threadline-verified-pairing-alive.test.ts, tests/integration/mesh-rpc-route.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/unit/threadline/pairing-replication-merge.test.ts, tests/unit/working-set-ownerof-wiring.test.ts. Without the change the outgoing message check gets no invited key. The other planned cases first compare the available components with the expected invitation service. They cover older readers, unsolicited requests, changes in permission before receipt, use or the next page, disabled sharing, standby replies, publication retries, saving withdrawals and removing a saved page. They also cover a withdrawal during a pause, an offline restart, late replies, damaged saved pages, health recovery and delivery to the intended computer. Further cases cover a later pairing on another computer, a later withdrawal, equal and missing times, a changed key, edits of a withdrawn record, and agents checked by words instead of an invitation.

## Seen before

- **Searched:** Verified pairing, ordinary message delivery and machine policy.
- **Found:** The existing pairing exchange can carry trust when enabled.
- **Difference:** The outgoing key has a separate record and leaves that choice alone.

## Constitution check

One run on 1 January 2027 at 08:19 Pacific on the text of this record: 113 standards, four possible findings.

1. Cross-Machine Coherence Under Degraded Conditions: correct as a limit. Times are compared as recorded and a wrong clock can put two decisions in the wrong order. The existing inheritance of pairings compares the same times. A changed key never depends on a time: it always refuses.
2. Nothing that mattered is silently lost: a failed save is kept in memory, tried again at the next exchange and shown as degraded in the health report. Only two failed saves followed by a restart can lose a change, and the computer that made the decision sends it again at the next contact.
3. Judgment Within Floors: two decisions with exactly the same time count as a withdrawal only if one of them IS a withdrawal. Two confirmations with the same time both stand.
4. Testing Integrity: not claimed. The cases change the holder with the real trust records and real signatures, but they do not elect a new holder. The end-to-end case checks the health report on a running server.

## Second-pass review

**Reviewer:** No Security Stalls, and Identity and Security Levels as second reader

**Verdict:** PASS on the code. Neither reader wrote the change.

The first reading found two gaps, and both are repaired with cases. An older withdrawal on one computer used to outweigh a newer pairing of the same agent on another. An agent checked by words, or a pairing not yet finished, was treated like a withdrawn invitation.

After the repair thirteen situations were run with the real trust records and invented agents: by invitation, by words, unfinished, failed, paused, paired again elsewhere and with a changed key. Each gave the intended answer, also at the place where a message is sent. The check for credentials gives the same answer as before.

Check finding on stopping, slowing or asking: none. The limits are named in the papers: recorded times are compared as they are, a withdrawal made without contact is known when contact returns, and two failed saves can lose a change at a restart.
