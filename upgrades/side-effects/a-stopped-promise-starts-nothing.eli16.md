# A promise made before a stop does not start the conversation again

Your agent sometimes says: I will tell you by three o'clock how it went. If three o'clock passes without a word, the server steps in. It tells you that the update is late, and it gives the promise back to the agent, so that you do get your answer.

Now imagine you stopped the conversation at two. The session ends and everything is quiet. But at three the server still found the old promise. It did not ask whether you had said stop. So it could have written to you that the update was late and started the very conversation you had just ended.

We did not see this happen. We found it while reading every way in which a stopped conversation could come back.

Now the server first looks in its saved list of stops. If you stopped after the promise was made, the promise waits. It is not deleted and not marked as done. When you write in that conversation again, it is taken up at the next pass. And if you had stopped the work itself, the session is told to say so briefly instead of starting it over.

This holds for conversations in Telegram.

To undo the change, revert it.
