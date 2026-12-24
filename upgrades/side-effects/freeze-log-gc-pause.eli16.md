# The freeze log gets a name for one more cause

The server does most of its work in one line, one thing after another. If one thing takes a second or longer, everything else waits. We call that a freeze. The server writes a line for each freeze and names the step that took the longest.

For more than half of the freezes that name does not help. On 23 December the log had 94 freezes in about an hour, almost three minutes together, where the longest step it knew was far shorter than the freeze itself. Something else held the server up, and the log could not say what.

One thing it could never name is the server cleaning up its own memory. While that happens, a program may have to stand still. The more it keeps in memory, the longer this can take.

The runtime already reports each of these pauses. The log now listens to those reports and treats a pause like any other step. If memory cleaning was the longest step in a freeze, the line says "garbage collection" and how long it took. If it never appears, we know to look elsewhere.

Nothing about how the server uses its memory changes. It is one more name in a log.
