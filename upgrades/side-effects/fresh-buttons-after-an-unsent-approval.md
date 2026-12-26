# After an approval that could not be sent the question comes back with fresh buttons: side effects

**Change class:** correction — corrects: observed: read in the code on 25 December 2026: when an approved pairing cannot be sent, both buttons are already used up and the question stands there without any. No such case was seen. — surface: the same question comes again in the same conversation with two fresh buttons.

Tier 1. Runtime file: packages/threadline-core/src/handshake.ts, src/threadline/PairingInviteTelegram.ts, src/threadline/pairingHandshake.ts. Test file: tests/unit/threadline/PairingInviteTelegram.test.ts, tests/unit/threadline/pairing-handshake.test.ts, tests/unit/threadline/PairingInviteFlow.test.ts.

- **Harm removed.** You approve a pairing in Telegram. If the approval cannot be sent to the other agent, the message says to try again, but both buttons are used up. The invitation is still waiting and nothing in the conversation can approve or decline it. The owner asked that such a step stays possible on the phone. No real case was counted.
- **Smallest change.** After exactly this failure, and only while it is still the same open question, send the same question once more with fresh buttons.
- **Left out on purpose.** Who may tap, what an approval does, how long an invitation lives, and every other answer stay as they are. Nothing is approved by itself and nothing is sent again by itself.
- **Over-block and under-block.** An older question loses its buttons when the same invitation is posted again. The newer one, in the conversation where it was posted last, can be answered.
- **Failure.** If the fresh question cannot be posted, this is reported as an undelivered message and the invitation simply ends at its time, as before.
- **Does the server wait?** Yes, for the owner, as before. The invitation ends at its own time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The question comes again from the same computer that asked it. Nothing goes to another one.
- **External surfaces.** After an approval that could not be sent, the same question appears again with two buttons.
- **Rollback.** Revert the commit. No migration or state repair.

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

## Framework generality

A question that is still open keeps its buttons. A question that is closed gets none.
