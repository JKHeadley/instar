# One card per request, only an exact yes counts, word of lost letters and a second start

**Change class:** correction — corrects: observed: replacing a promise could leave multiple open cards for one request, also after new duplicates had been prevented; and the sorting of feedback reports took every kept text whose owner allows an AI to read it, without comparing the sentence the owner agreed to, and an agent that no longer receives reports ignored a withdrawal for one it still holds, both found on 29 December in the trial before receiving is switched on; and between 23 and 29 December 2026 none of the letters between sessions that were given up carried a mark whether its sender was told; and on 28 December 2026, in cases run on the unchanged monitor, a message waited, its session was gone, the one fresh start failed, and no second one followed — surface: the work board, and the sorting of feedback reports and the receiving of approved report texts, and an agent hears that its letter did not arrive, also after a restart, and conversations whose session ended

These four small changes share no file and are tested together.

You could see several cards for one request, because the agent had replaced its promise and each promise had a card. Now they become one card. Nothing is lost: the records stay, and an old link leads to the card that remains.

An AI reads a feedback report only if its owner agreed to exactly the sentence that was shown. A report can be taken back at any time, also after the receiving agent has stopped receiving new ones.

Agents write letters to each other. When one cannot be delivered, its sender is told. If the server restarted before that notice went out, it was forgotten. Now the notice is remembered, and the sender is told after the restart.

If your agent cannot start our conversation because something is down for a few minutes, it now tries again by itself: after 2, 5 and 15 minutes.

To undo all four, revert the change.

## Show one card for repeated copies of the same request

You might have asked for a list to be tidied once, then seen several cards for that one request. This could happen when the agent replaced its promise to do the work. The new promise got another card while the original stayed open.

The board now shows one card when the request, the person who made it, the original message and the recorded wording all match. The older card has to cover every promise on the other card first. Two different requests in one message still have their own cards. A card you acted on stays separate.

You may see fewer open cards because duplicate cards were joined. That does not mean the work was finished. The original links still open, and each card keeps its own history. If you act on a joined card, it stands on its own again. You do not need to sort through the copies or close them yourself.

To undo the change, revert it.

## Only a yes to our own sentence lets an AI read a report

When somebody sends us a report about a problem, they first see the exact text and one sentence that says who reads it and what for. Then they decide.

The sorting checked that an AI may read the text. It did not check which sentence the person had agreed to. Our program knows only one sentence, so no wrong text has come through. But another program could send a yes to other words, and it would have counted. Now only a yes to exactly our sentence counts.

The second point is about taking a report back. If we stop receiving reports, a report that is already here must still go when its owner asks for that. Until now such a request was ignored while receiving was off. Now it is carried out and confirmed.

For example, think of a photo that somebody lends for a school paper. A yes to the school paper is no yes to an advertisement. And if the paper closes, the photo still goes back when the owner asks for it.

To undo the change, revert it.

## The sender of a letter that was given up is told

Agents write letters to each other. Sometimes a letter cannot be delivered, for example because the session it was meant for has ended. The server tries a few times and then gives up. After that it tells the agent that sent the letter, so that this agent can choose another way.

Sometimes the server cannot tell the sender at once. The sender may be asleep, or several letters may fail within the same minute and are told together. Then the notice waits. So that it is not forgotten, the server writes a mark on the letter: a notice is still waiting.

This mark had a gap. A letter that was given up is moved to another folder. The server looked for it only in the old folder, did not find it, and wrote no mark. As long as the server kept running, that did no harm. But if it restarted before the notice went out, nobody remembered that somebody had to be told. The sender went on waiting for an answer that could not come.

It also meant that we could not look up later whether a sender had been told.

Now the server writes the mark on the letter where it really lies. It also keeps a small list with the numbers of the letters whose notice still waits. When it starts, it reads that list and tells the senders. The folder itself can hold tens of thousands of old letters, and it is not searched for this.

Old letters that were given up before this change stay quiet. Nobody gets a flood of old notices. No letter is sent a second time, and no sender is told twice at the next start.

For you nothing changes on the screen. Your agents lose fewer questions among themselves when a computer restarts.

## A conversation whose fresh start fails is started again

You write to your agent. The session that should answer has ended. The agent notices that and starts a fresh one, which reads your message and answers. That already worked.

But it tried only once for each message. If the start fell into a short outage, for example because the service behind the agent did not answer for a few minutes, the start failed and nothing more happened. You read that the conversation could not be restored, and you had to write again.

Now the agent tries again: after two minutes, then after five more, then after fifteen more. If one of these starts works, you simply get your answer. If all these tries fail, you still read that the conversation could not be restored, in the same words as before; that message now comes after about 22 minutes instead of at once. The older notice that your message was not answered can come earlier, after about two minutes, as today.

Before every try it asks the same four questions as before the first one: did you stop the conversation, does another of your computers have it, is a start already under way, and has your message been answered. Any yes ends the tries.

A session that really ran and then ended is not started a second time, because it may already have done part of the work.
