# A named invite finishes by itself, and one session does not overrule another

**Change class:** correction — corrects: observed: a bound invite required a second Finish tap; and on 24 December a session that answers another agent told it that work was not approved and paused, although another session of the same agent had approved it a few minutes before — surface: pairing handshake, its Telegram notice and the instructions about it, and the instructions of a session that answers another agent

These two changes share no file and are tested together. Both concern the traffic with another agent.

Before two agents trust each other, a person sends an invite and the other person approves it. An invite can name the one agent that may use it. Even then the sender had to tap once more at the end. Now that last tap falls away when exactly the named agent accepts. The sender is told at once who it was and can undo it with one button. An invite that names nobody still waits for the tap.

The other change concerns the session that answers another agent. It is closed off on purpose and sees only its own conversation. Once it said that a piece of work was not approved, although another session had approved it; it simply could not see that. Now its instructions say that it never gives, refuses, pauses or changes a word from another conversation, and that it says where the question belongs.

There is nothing to set.

## A bound invite finishes with one tap

A pairing invite that names one expected agent fingerprint now completes the inviter's side automatically when that exact fingerprint returns. The person still approves the invite on the receiving agent. An invite with another fingerprint is refused as before, and an invite without a binding still waits for the inviter's Finish step.

The notice names the agent and its fingerprint. It also tells the person how to unpair it if the inviting agent chose the wrong name. The change does not alter the external-operation gate, approval rules, invite signatures, or private keys. The inviter's agent chooses the binding, so the notice makes that consequence explicit.

## An answering session does not overrule another one

When another agent writes to us, a session of its own answers. That session is closed off on purpose: it sees only what was said on its own threads, so that nobody's private notes can leak to the other agent.

But other sessions of ours write to the same agent too. On 24 December one of them had approved a piece of work. The other agent asked about it on a new thread, and the closed-off session answered. It could not see the approval, and it said so. Then it went one step too far: it wrote that there was no approval and that the work was paused.

"I cannot see it" is not the same as "it does not exist". The instructions of that session never said so.

Now they do. The session never gives, refuses, pauses or changes an approval, a hold or an order from another conversation. It says that it cannot see that conversation, that its answer changes nothing in it, and that the question belongs on the thread it came from. It answers everything else as before.

It still sees no more than before.
