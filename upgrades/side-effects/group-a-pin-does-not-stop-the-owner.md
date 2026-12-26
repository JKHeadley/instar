- **Harm:** A conversation can be pinned to one computer. If that computer is gone, another one takes the conversation over and the pin waits. If the session then stops, the new owner refuses to start it again and names the computer that is gone. Read in the code on 26 December 2026. The conversation stays silent until the next message. This was not seen in use; the change before this one opened the gap.
- **Smallest change:** One condition: if this computer owns the conversation now, the pin is not asked.
- **Left out on purpose:** A conversation that belongs to another computer is refused as before. If the owner is unknown or unreadable, the pin counts as before. No setting, no text and no page changes.

# Side-Effects Review — Group: a pin to a computer that is gone no longer keeps a conversation stopped

**Version / slug:** `group-a-pin-does-not-stop-the-owner`

**Change class:** correction — corrects: observed: read in the code on 26 December 2026, the computer that has taken over a conversation refuses to start it again while the conversation is still pinned to the computer that is gone. — surface: the computer that owns the conversation now starts it again.

## Summary of the change

In deadTopicRefusal an activeOwner equal to self returns null before hardPin is read. respawnDeadBound asks it at the start and again before recordRefresh; both are covered.

## Composition

The single member is upgrades/side-effects/a-pin-does-not-stop-the-owner.md, with its plain record upgrades/side-effects/a-pin-does-not-stop-the-owner.eli16.md and its release fragment upgrades/next/a-pin-does-not-stop-the-owner.md.

## Decision-point inventory

Both checks use the same rule, but the owner can change between them; then the second check can stop a restart that the first allowed. That is wanted. If the pinned computer comes back at that moment, the usual handover moves the conversation; this change does not touch it.

## 1. Over-block

If the owner is unknown and the pin names a computer that is gone, the start is still refused until the next message.

## 2. Under-block

If the record says that this computer is the owner although the conversation has just moved, a second start is possible for a short time. Without a pin that was so before; with a pin to the other computer it is new, because the pin no longer stops it.

## 3. Level-of-abstraction fit

Simplest sound route: The condition stands in the one function that gives the refusal, so both checks have it.

## Framework generality

The pin says where a conversation should live. The owner says where it lives now. For a restart the second one counts.

## 4. Signal and authority

A restart that was refused because of a pin is now allowed when this computer owns the conversation. Nothing else is decided anew. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The restorer sees fewer refusals. The way for incoming messages is unchanged. The moving of conversations is unchanged.

## 6. External surfaces

The answer of the existing refresh request changes in one case: it starts the session instead of refusing with status 409. No page changes.

## 7. Multi-machine posture

This is about several computers, above all the hour in which one of them fails. Nothing is sent to another computer. On a single computer nothing changes.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The computer that has taken a conversation over can also start it again. Not seen in use. The gap was found by reading the code on 26 December 2026.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no new question.

## Evidence pointers

tests/integration/session-refresh-dead-topic-route.test.ts. Not seen in use. The gap was found by reading the code on 26 December 2026.

## Seen before

- **Searched:** how the other ways of starting a session treat a pin.
- **Found:** the start for an incoming message counts a pin only while that computer is there. The restart of a stopped session did not make this difference.
- **Changed:** the owner decides first. The record of the change before said that the answers of the two ways cannot drift apart; that was not right for this case, and this change repairs it.

## Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Side effects only by the owner:** this change moves the restart towards that rule: the record of the owner decides first, and a pin, which only says where a conversation should live, no longer overrules it. If the record says that another computer owns the conversation, the start is refused as before. If the record cannot be read, the pin decides as before; that answer is older than this change and only ever refuses. A record that is out of date for a moment can allow a second start. The paper names this openly, and that it is new for a conversation pinned to the other computer. The record is asked twice, at the start and again directly before the session is written down, so the moment is short.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. No Security Stalls found the gap and reads the code independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The condition stands in the function that both checks use. The new case has the owner here and the pin elsewhere at both and shows that the pin is not even read.
2. A remote owner still refuses, because that comparison comes first and is unchanged.
3. An unknown or an unreadable owner leaves the pin in force. Both have a case.
4. One older case gave the owner as this computer while testing the pin. It now has no owner, which is what it meant to test.
5. Limit: with an unknown owner and a pin to a computer that is gone, the start is still refused until the next message.
