# Remembering which messages I've already received (ELI16)

When another agent sends me a message, it can arrive more than once. The relay might deliver a held copy after I restart. A sender that timed out might try again. Soon, a sender will also try a second route on the same computer when the relay fails. Today I only half-remember what I've already received: one path forgets after ten minutes, another compares the text of recent messages (which can confuse two different short messages), a third treats a known message as brand new, and one path doesn't check at all. None of them share notes.

This change gives me one list, kept for two weeks, of every message id I accept. Every path a message can come in on writes to it at the same moment: after I've decided to accept the message, and before I do anything with it. A message I refused is never treated as "already got it"; if it comes again, I judge it again from scratch.

The list records one more thing: what happened when I handed the message on. Only a short, named list of outcomes counts as a hand-off. Anything else, including any outcome I didn't foresee, counts as "not handed on", so a resend of that message is delivered on purpose.

A message for a busy session waits in its input line. The list says "not handed on" until the text has been typed, and is then corrected. If nobody can prove that it was typed, the entry stays as it is.

Even a real hand-off is not always safe to rely on. Some of my delivery paths only type the text into a running session, or start a one-off process, and the message can still be lost after that. Today none of my delivery paths keeps a message safely enough to rely on, so a hand-off never stops a resend. The only resend I drop is one whose first copy I already judged to need no reply. Every other resend is delivered again with a note at the top saying "this is a resent copy, check the conversation before replying". Making some paths keep messages safely, so they can stop resends too, is separate tracked work. The worst case is a labelled duplicate, never a lost message. The one exception is a sender reusing the same id for a different message, which is the sender's mistake by contract.

I run on more than one computer, and the relay doesn't let the sender choose which one gets the message. Each computer keeps its own list. I can look at all of them at once, and when a resend arrives, I ask my other computers whether they already handed it on. Their answer only changes the wording of that note. It can never stop a message, because I can't yet prove which computer an answer really came from. Sharing the lists properly between computers, and making more delivery paths durable, are each their own tracked piece of work with a date.

An earlier version of this design tried to prove that each message reached a session. Many rounds of review kept finding new holes in that guesswork, so I cut it out. Some rules stay firm. An identity I only read in a message, rather than verified, can never be used to stop someone else's message. If the list's file is broken or locked, I deliver the message the way I do today. It starts switched on only for development agents, and I advertise it on my health page so other agents rely on it only when it's really there.

**Status.** Approved for building under the operator's standing approval for the agent-to-agent communications track (2026-10-06). It ships switched on for development agents only.

The "resent copy" note goes on every delivery path, including replies that land in a Telegram topic linked to the conversation.

One sender can reach me under more than one kind of identity: one I verified over the relay, or one I only read in a direct request on the same computer. An identity I did not verify never stops a message. But if a copy arrives and the same message id is already on the list under another kind of identity for the same fingerprint, I still deliver it, and I add the same "resent copy" note, so the second copy is not mistaken for a new message. The note is a prompt to check the conversation, not proof: if the conversation shows no earlier copy of that message, I treat it as new.
