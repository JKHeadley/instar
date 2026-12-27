# The server takes one-touch answers, a stopped conversation keeps its link, and an honest wait passes

**Change class:** capability — ladder: not applicable: every phone keeps Face ID until its owner confirms that phone once, so there is no rollout to widen

These three small changes are tested together.

Every answer in the app needs Face ID, also a small everyday yes. Now the server can take such an answer with one touch, after one Face ID tap has confirmed your phone. Money, passwords, trust, pairing and everything sent outside keep Face ID. You will see it when a new version of the app offers it.

Your agent keeps a small note that says which session belongs to a conversation, so that it can pick the conversation up again. An old helper, which was only practising, wanted to throw this note away whenever a session ended. That helper is gone, together with its second rule, that only the leading machine may open a conversation. A newer check asks which machine a conversation lives on, and it stays as it is.

When an agent ends its turn after writing that it will do something now, a small check sends it back once. The check was too eager and also sent back endings that already said what the agent was waiting for. Now such an honest wait passes, and a promise for now is still sent back.

To undo all three, revert the change.

## Everyday answers in the app can be settled with one touch

When your agent asks you something in the app, you answer with Face ID. That is right for money, passwords and access. For an everyday answer it is more than is needed.

The server now makes the difference. Each time you want to answer, the app asks which proof is needed. For an everyday card the server says: one touch is enough. Your phone then signs the answer with the key it got when you paired it. Nobody else has this key.

Before that works, you use Face ID once more. With it you confirm that this phone is yours. After a new pairing you confirm again. Everything that costs money, opens an access or goes out to other people keeps Face ID every time.

All your machines must be able to read such an answer. If one is too old, or does not say what it runs, the app asks for Face ID as before.

The screens come with a new version of the app. Until then nothing looks different.

To undo the change, revert it.

## A stopped conversation keeps its link, and the old lease check goes

Your agent can stop a conversation and pick it up again later. To find it again it keeps a small note: this conversation belongs to that session.

There was an old helper that wanted to throw this note away each time a session ended. It was only practising, so it wrote down what it would have done and threw nothing away. But if somebody had switched it on for real, a stopped conversation could not have been found again.

The same helper had a second job. When an agent runs on several computers, it let only the leading computer open a conversation. That was a good rule long ago. Today each conversation has its own home computer, and that one should open it, even when another computer leads. A newer helper asks: who is at home here? It already works for agents in development and not yet for everyone.

So the old helper goes, with its switch and its list. The newer one stays exactly as it is. You do not have to change anything, and old settings still work.

To undo the change, revert it.

## An honest wait is not sent back at the end of a turn

When an agent ends its turn, a small program reads its last message. If the message says "I'll build it now" but the turn is ending, the program sends the agent back once: do the work, or say plainly that you are stopping and why. That is a good check. It was made because an agent once promised to go on and then simply stopped.

But the check was too eager. Agents often end a turn like this: "I'm waiting for the test run. Then I'll write the result." or "When the run ends, I'll check it." These endings already say why the agent stops. There is nothing to ask. Still, the check sent them back, and the agent had to write one more message that said the same again.

We counted it in our own sessions over three days in December. The check had sent back 150 endings. In 122 of them the agent had named what it was waiting for, or had promised nothing for that turn at all.

Now the check looks at two more things. First, the "now" must come after the promise. "The build is running now, and I'll read the result" is not a promise to act now. Second, a condition in front of the promise counts as an honest wait: "When the run ends, I'll check it." So does "I'm waiting" or "I'm stopping".

The real stalls are still caught. "I'll build that now. When it is done, I'll report." is sent back, because the "when" comes after the promise and explains nothing. The same goes for "The list was empty when it failed. I'll fix it now."

We tried the new rule on the real endings of those three days. Of the 150, 28 are still sent back. Of more than a thousand endings that had passed before, none is sent back now.

Nothing else changes. The check still asks only once, so an agent can never be caught in a loop.
