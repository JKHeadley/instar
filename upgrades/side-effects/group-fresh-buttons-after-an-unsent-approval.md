- **Harm:** You approve a pairing in Telegram. If the approval cannot be sent to the other agent, the message says to try again, but both buttons are used up. The invitation is still waiting and nothing in the conversation can approve or decline it. The owner asked that such a step stays possible on the phone. No real case was counted.
- **Smallest change:** After exactly this failure, and only while it is still the same open question, send the same question once more with fresh buttons.
- **Left out on purpose:** Who may tap, what an approval does, how long an invitation lives, and every other answer stay as they are. Nothing is approved by itself and nothing is sent again by itself.

# Side-Effects Review — Group: after an approval that could not be sent the question comes back with fresh buttons

**Version / slug:** `group-fresh-buttons-after-an-unsent-approval`

**Change class:** correction — corrects: observed: read in the code on 25 December 2026: when an approved pairing cannot be sent, both buttons are already used up and the question stands there without any. No such case was seen. — surface: the same question comes again in the same conversation with two fresh buttons.

## Summary of the change

PairingInviteTelegram keeps the open question in memory and ties its buttons to it. Before a tap acts, and again before fresh buttons are sent, it must be the same question, with the same inviter, check code and end. The pairing handshake hands out the list of waiting invitations, which that check needs and which was missing there.

## Composition

The single member is upgrades/side-effects/fresh-buttons-after-an-unsent-approval.md, with its plain record upgrades/side-effects/fresh-buttons-after-an-unsent-approval.eli16.md and its release fragment upgrades/next/fresh-buttons-after-an-unsent-approval.md.

## Decision-point inventory

The failure is recognised by the first words of the answer of the pairing program. Tests drive the real program, so a change of those words turns them red. The failure line names no technical cause. The details live in memory, so after a restart no fresh question is sent.

## 1. Over-block

A tap on an older question is refused after the same invitation was posted again. The buttons of a question now also end with the invitation instead of after a day; an ended invitation could not be approved before either.

## 2. Under-block

A failure with other words gives no fresh buttons, as before.

## 3. Level-of-abstraction fit

Simplest sound route: The place that used up the buttons is the place that gives new ones.

## Framework generality

A question that is still open keeps its buttons. A question that is closed gets none.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The check who may tap runs for each fresh button as for the first. The dashboard page of the pairing is not touched. The record of the conversation of an invitation now also gets the real end of the invitation, which it was meant to have. So the entry of a received invitation is dropped 48 hours after that end, as the record describes; before, it stayed.

## 6. External surfaces

After an approval that could not be sent, the same question appears again with two buttons.

## 7. Multi-machine posture

The question comes again from the same computer that asked it. Nothing goes to another one.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

An open question keeps a way to be answered. No real case was seen. The gap is shown with made-up invitations: without the change the tap on Approve leaves a failure line and no button.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The approval of an invitation is the one question where a failed send leaves the invitation open; finishing a pairing is left as it is.

## Evidence pointers

tests/unit/threadline/PairingInviteTelegram.test.ts, tests/unit/threadline/pairing-handshake.test.ts, tests/unit/threadline/PairingInviteFlow.test.ts. No real case was seen. The gap is shown with made-up invitations: without the change the tap on Approve leaves a failure line and no button.

## Seen before

- **Searched:** every step from a tap to the answer, and what the pairing program keeps after a failed send.
- **Found:** it takes back what it had noted for the other agent and keeps the invitation, so a second try is safe. Only the buttons were gone.
- **Changed:** one place, the answer to a tap.

## Constitution check

One completed run, 112 standards, 4 possible points, answered here.

- **Statement and source:** right. The record now names the wish as recorded by the project that follows up the owner's requests, and says that no real case was seen.
- **Recognised by words:** the first words of the answer are written by the pairing program in the same product. A test drives the real program and turns red if they change. An equivalent failure with other words gives no fresh buttons, which is the state before this change and never a wrong approval.
- **Only on the asking computer:** the open invitation itself, with its secret, lives only in the memory of that computer. After a restart there is nothing left that could be approved, so a stored question would lead nowhere.
- **Shown in the real Telegram:** made-up invitations drive the message handler and the real pairing program. One look at the demo conversation follows after the installation and is on the list of the ordering session.

The run read an earlier draft of this change. Since then the buttons were tied to their question and the list of waiting invitations was made readable; both answer findings of the readers.

## Second-pass review

**Reviewer:** Claude Builder Two, a separate session that did not write any of it, read the code. Increasing Throughput gave the order and finished the change itself, so its own reading does not count here. The security reader read the difference as well.

**Verdict:** PASS on the code, on 25 December 2026, by reading, after one finding that was repaired: the pairing class used by the product did not hand out the list of waiting invitations, so the fresh buttons would never have come. The proof is the run named in this record, not this reading.

1. Fresh buttons come only after the one answer whose own code has taken back a new entry and kept the invitation.
2. Order: the short answer, the failure line without buttons, then the question with new buttons last.
3. Before a tap acts, and again directly before the fresh question goes out, it must be the same question, inviter, check code and end.
4. If the invitation is posted again while the owner is being answered, the older question neither gets nor keeps working buttons, and its end takes nothing from the newer one.
5. No existing caller loses its approve tap. Finishing, refusing and unpairing carry no question and are untouched.
6. Small limit: if the invitation is posted again exactly while the short answer is being sent, the failure line can still say that one can try again below, while the newer question stands above it.
