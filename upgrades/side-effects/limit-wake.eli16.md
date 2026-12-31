# A session stopped by its usage limit goes on when the limit is over

An agent works with an account that has a usage limit. When the limit is reached, the work stops. Some hours later the limit is over and the account can be used again.

You would expect the work to go on then. It did not. The session just stood there, in the middle of its task, and waited for somebody to write to it. Nobody knew that it was waiting. We saw one that stood still for hours after its limit had ended.

Now the agent's server looks once a minute whether a limit is over. If it is, it types one line into each session that this limit stopped: "The usage limit is over, please go on." The session reads it and goes on where it was.

How does it know that a session was stopped by the limit, and is not simply finished? Each session writes a log. If the last thing in it is the limit, and no work came after it, the session was stopped.

Some sessions are left alone. One that you have paused stays paused. One that shows a menu gets no key, because a typed line could choose something there. One that has worked since does not need the line.

Sometimes the account says it is free and then refuses again at once. Then the server waits ten minutes before the next line, then twenty, and so on, up to five hours. So it does not keep knocking every minute.

There was a second fault. After a restart, the server read the old log again and believed that the old limit had just begun. That could keep a session asleep even longer. It now looks at the time written next to the limit.

This works for sessions with the Antigravity program that belong to a conversation. With the real program we have seen that a typed line wakes such a session after its limit. We have not yet seen the server do it by itself at the right moment. We will look at the first real case after the installation.
