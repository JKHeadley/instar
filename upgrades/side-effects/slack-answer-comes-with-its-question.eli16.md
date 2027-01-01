# A short answer in a Slack thread comes with the message it answers

People answer briefly. You ask a friend: "Shall we water the orchard in the north or in the south?" and the friend says: "South." Between friends that is enough, because both remember the question.

The agent often did not. In Slack you can answer right under a message, in a thread. You saw the question and your answer one below the other. But the agent was handed a note with a single word on it: "South." The question was missing. If little had been written since, it could find it in a file. If the channel had been busy, it was not there either.

Now the note carries both: the beginning of the question, and below it your answer. When the server still remembers the question, it takes it from there. When it does not, it asks Slack once and waits two seconds at most. If Slack does not reply in that time, your answer still arrives, only without the question.

The agent quotes only what it wrote itself. If somebody else began the thread, nothing is put in front. The same holds for words you wrote in the app and the agent posted in Slack for you: they are yours, so it must not say "my message".

If you write two answers quickly, they arrive in the order in which you wrote them, even when the first one had to wait for the question.

There are limits. A long question is cut after 300 characters, with three dots at the end so that the agent sees the cut. If you answer something in the middle of a long thread, the agent sees the first message of the thread, not that one.

To undo the change, revert it.
