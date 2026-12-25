An agent keeps its memory in files on a computer. If that computer breaks, the memory is gone, unless there is a copy somewhere else. So the agent can send its files to a server on the internet. That is the online backup.

Sending can fail. A password runs out, or the internet is down. Until now the program treated "it failed" the same as "there was nothing to send". So a backup could stand still for weeks, and one would only notice on the day one needs it.

Now the program looks once an hour. It does not ask "did I try?" but "what has arrived?". If the last copy that arrived is more than a day old, it looks again an hour later. If it is still old, it writes to the owner: my online backup has not worked since that day; the data is still on this computer; there is nothing you need to do. When the copies arrive again, it writes that too. In between it says nothing.

Why does it look twice? Imagine a laptop that was closed for a weekend. When it opens, the last copy is of course old. Within the hour a new one goes out, and the second look sees that all is well.

An agent that has had nothing new for a week is not a problem either: then everything there is has already been sent.
