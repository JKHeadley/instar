# More project chats open at once, and work goes on after a usage limit

**Change class:** correction — corrects: observed: On 30 December 2026 the server log said repeatedly that chats of the projects of the owner were left out of the first list an app reads.; A running Antigravity session was stopped by its usage limit in the middle of its work and stood still for hours after the limit was over. — surface: the chat list in the iPhone and Mac app and work that a usage limit stopped goes on by itself when the limit is over

These two small changes share no file and are tested together.

When you open the app, it asks for the first page of your chats, and the chats of your projects come along. Long last messages took so much room that some chats did not fit, and nobody said so. Now each of these chats brings only the beginning of its last message. More chats fit, the main chat of each project comes first, and the answer says how many are still missing.

An agent works with an account that has a usage limit. When the limit is reached in the middle of a task, the work stops. Some hours later the account can be used again, but nobody told the session, and it stood there waiting. Now the server types one line into it: "The usage limit is over, please go on." A session that you have paused stays paused.

To undo both, revert the change.

## More chats of a project come with the first page of the app

Mia sends her grandmother a parcel with letters from all her friends. The parcel is small. Some friends write very long letters, so the parcel is full before every friend has had a turn. Grandmother thinks: "Oh, the others did not write at all."

Now Mia puts in only the first line of each letter. Suddenly there is room for many more friends! The leader of each club goes in first. And if somebody still does not fit, Mia writes a note: "Three letters of the garden club are still here."

Grandmother knows at once who has written. When she wants to read a whole letter, she asks for it and gets it. She never has to guess whether something is missing. The next parcel brings the letters that had to wait, and nobody is forgotten.

To undo the change, revert it.

## A session stopped by its usage limit goes on when the limit is over

An agent works with an account that has a usage limit. When the limit is reached, the work stops. Some hours later the limit is over and the account can be used again.

You would expect the work to go on then. It did not. The session just stood there, in the middle of its task, and waited for somebody to write to it. Nobody knew that it was waiting. We saw one that stood still for hours after its limit had ended.

Now the agent's server looks once a minute whether a limit is over. If it is, it types one line into each session that this limit stopped: "The usage limit is over, please go on." The session reads it and goes on where it was.

How does it know that a session was stopped by the limit, and is not simply finished? Each session writes a log. If the last thing in it is the limit, and no work came after it, the session was stopped.

Some sessions are left alone. One that you have paused stays paused. One that shows a menu gets no key, because a typed line could choose something there. One that has worked since does not need the line.

Sometimes the account says it is free and then refuses again at once. Then the server waits ten minutes before the next line, then twenty, and so on, up to five hours. So it does not keep knocking every minute.

There was a second fault. After a restart, the server read the old log again and believed that the old limit had just begun. That could keep a session asleep even longer. It now looks at the time written next to the limit.

This works for sessions with the Antigravity program that belong to a conversation. With the real program we have seen that a typed line wakes such a session after its limit. We have not yet seen the server do it by itself at the right moment. We will look at the first real case after the installation.
