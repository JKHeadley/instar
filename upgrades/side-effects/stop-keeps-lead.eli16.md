# The note on the door

Imagine a group of five friends who play a game with one leader. The rule is simple: there must never be two leaders at once. If the leader leaves the room, the others may choose a new one after a while.

When the leader leaves for a moment and comes back, they have to find out: am I still the leader? So they ask everybody. Four answer at once: "nobody else has taken over". The fifth is asleep. To be safe, the leader asks three times and waits almost a minute, because perhaps the sleeper took over before falling asleep. During that minute nobody gets an answer from the leader.

There is a better way, and our server knows it already. Before the leader goes out on purpose, they put a signed note on the door: "I am back in under four minutes, I am still the leader until then." When they come back and the note is still valid, it is enough that one friend says: "right, nobody else has taken over". The sleeper does not matter, because the leadership was never free.

But the server wrote this note only when it had planned the restart itself. When somebody stopped it from outside, for example to install a new version, it went without a note. This morning that cost more than a minute.

The repair: whenever the leading server is told to stop, it writes the note first. Writing it takes a moment, and everything else about leaving stays the same.

Can there be two leaders now? No. If a friend did take over, that is a newer leadership, and the returning server sees it and gives way, exactly as before. And if the server is cut off so suddenly that it cannot write the note, it asks everybody and waits, as it does today.

One thing changes for the others: if the leader goes out and never comes back, they wait a little longer before one of them takes over, because the note is valid for just under four minutes instead of at most three.

If something is wrong with this, we take it back in one step.
