# When an agent goes quiet, it starts again by itself

You write to your agent. It takes the message, and then nothing happens. No answer, no error, just silence. This is rare, but when it happens you wait for something that will never come.

The agent already noticed this after ten minutes. But noticing was all it did. On 29 December 2026 we tried it with six invented conversations: none was started again within half an hour. Then we pressed the ordinary restart by hand on four of them. All four remembered the conversation, had the waiting message and answered within about half a minute.

So the missing piece was small: somebody has to press that restart. Now the agent does it itself, but carefully, because a restart in the wrong moment would throw away work.

First it looks whether anything still moves. Is the screen changing? Is the session writing to its own record? Is a program running? Is a question open on the screen? Did you stop it yourself? If any of these is true, or cannot be read, the session is left alone. A long job that shows any sign of work may take as long as it needs.

Only when everything stands still does a model read the screen and say whether the session has really stopped, and whether your message calls for an answer at all: after a mere "thanks" nothing is restarted. If the model is unsure, nothing happens. If it cannot be reached, the agent asks again later.

If the answer is clear, the session is started again. The conversation goes on where it was, and your message is not lost. On Telegram it comes back with the history, on Slack it is quoted in the first text of the new start. This happens once for a message, never in a loop, and the agent remembers that even if its own server restarts.

What it does not solve: a session that says "I'm looking into it" and then stops counts as having answered. A screen that is frozen while it says "working" is left alone, because it looks exactly like real work. Both are rare. And an agent that has only one account, the very one that is stuck, may have no model left to ask; then it stays as it was.

You see no new message and have nothing to set. In most of these cases the answer then comes a little late instead of never.
