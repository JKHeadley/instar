# A letter waits for a free place, a slow line does not use up the lockout check, and a machine that takes over reads everything first

**Change class:** correction — corrects: observed: on 26 December 2026 seven letters to conversations without a session were given up after five minutes because too few session places were free; on 22 December 2026 fourteen refused reads were not judged because calls without any answer had used up the limit of the day; on 26 December 2026, on a machine that had received the messages of a conversation but had not worked in it, the first recovery text held only the oldest lasting words of the operator and did not say that newer ones were missing — surface: what happens to a letter that finds no room to start its conversation and the device-limit judge and its daily count and the text an agent gets when a session starts after another machine took over

These three small changes share no file and are tested together.

When one session writes to a closed one and no place is free, the letter now waits for a place instead of being given up after five minutes. If none comes free in time, the sender is told.

Your agent checks whether a Codex account has been locked out when its allowance cannot be read. On a slow connection these checks failed and used up the number allowed for the day. Now only checks that got an answer count.

When another of your computers takes over a conversation, its first session there now has read your earlier messages in. If there are very many, a middle part can be missing at first, and the agent is told so.

To undo all three, revert the change.

## A letter to a closed conversation waits for a free session place

The sessions of an agent write letters to each other. When a letter goes to a conversation that has no running session, the agent starts one, so that the letter can be read. But the computer must not be filled up: a few places always stay free. If no place was free, the letter was tried for five minutes and then given up. The other conversation never learned of it.

That happened to seven letters on one day. The senders were told, but four of the letters had to be passed on by hand.

Now such a letter waits. The agent looks every two minutes whether there is room, starts the conversation as soon as there is, and delivers the letter. The same holds when six conversations were already started within the hour: the letter waits until the hour is over. The sender reads at once that the letter waits and need not be sent again. A letter does not wait for ever. Every letter has a time after which it no longer counts, eight hours for an ordinary one. If there is still no room by then, the sender hears it once, with the reason.

Nothing else changes. A conversation that the owner stopped or paused is not started by a letter, and the free places stay free.

To undo the change, revert it.

## A slow line no longer uses up the daily checks for a locked-out Codex account

A Codex account can be locked out because it is signed in on too many devices. Then every question about its remaining allowance is refused. The agent reads the refusal and asks a small, fast model, Jev, whether it means a lockout. If Jev is unsure, a second model is asked.

These questions have a limit for each day, so that a fault cannot ask without end. Every attempt counted, also one that nobody answered.

When the internet connection is slow, two things happen at once. The question about the allowance fails, which looks like a refusal, and the models do not answer either. The agent asked Jev and got nothing. It then asked the second model over the same slow connection and got nothing again. Both attempts counted.

On 22 December 2026 the limit was used up in this way. Fourteen later questions were turned away. If an account had really been locked out that day, nobody would have noticed.

Now the agent stops after the first question that runs out of time. Asking somebody else over the same slow connection does not help. The next refused read asks again. And a question that got no answer does not count, so the checks of the day are still there when the connection is back.

What decides about an account has not changed. It still takes two refusals that were judged, some minutes apart, before an account is paused.

To undo the change, revert it.

## A machine that takes over a conversation reads all its messages in first

When your agent runs on more than one computer, another one can take over a conversation. It has a copy of your messages. Before it can show the agent what you said to last, it has to read those messages in.

It did that in portions, the oldest first, one portion each time a session was prepared. So the first session after a takeover knew only what you had said long ago. The newest things, which count most, came several sessions later. Nothing told the agent that something was missing.

Now everything is read in before the first session gets its text. That takes a fraction of a second.

If there is so much that it would hold up the start, the reading stops after one second. Then the newest messages are already in, and the text says how many older ones are missing. The next time it goes on from there.

A conversation that is already read in behaves exactly as before. To undo it, revert the change; nothing stored has to be repaired.
