# Phone list and journal stall fixes (car 8), in plain words

The phone asks Echo for the conversation list often, and each time Echo's server froze for about half a second, sometimes over three seconds. For every row it rebuilt the full set of hidden Work Board cards and re-read its journal. Now it builds that set once per request and reads the journal once. Unread counts also stop copying hundreds of rows per topic.

Two pool-wide reads also stop re-reading this machine's own journal when they don't need it, and when a machine is overloaded the overload check refreshes its view once per tick instead of hundreds of times.

Nothing is deleted and undoing the commit restores the old behaviour.
