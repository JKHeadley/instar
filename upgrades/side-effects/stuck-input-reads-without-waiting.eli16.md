# The watcher no longer makes everybody wait

Imagine a small post office with one clerk. The clerk serves customers at the counter. Every ten seconds she must also check nineteen letter boxes, because sometimes a letter gets stuck in the slot and is never collected.

So far she did it like this: she telephoned the person at box one, asked "Is a letter stuck?", and stood with the phone at her ear until the answer came. Then box two, then box three. During all those calls the customers at the counter waited. Each call was short, but together they made several seconds out of every five minutes.

Now she sends a short message to the box and goes on serving customers. When the answer comes, she looks at it at once and decides exactly as before. If the same letter has been stuck for two rounds, she gives it a push.

There are three things she must be careful about, and each has its rule.

First, she must not start a second round while the first is still running. Otherwise answers would pile up. So a new round begins only when the last one is finished.

Second, if she has closed the office, a late answer must not make her push anything. A late answer is thrown away.

Third, she must not decide on an old answer. So she looks at each box right after its own answer, and not at the end of the whole round. Before she really pushes, she still looks once more with her own eyes, as she always did.

One kind of box, the Codex one, is asked the old way. It is asked only when a letter is really waiting there, so there is nothing to win.

For the user nothing looks different. Stuck messages are found and sent as before. The program simply answers more evenly when many conversations are open. If something is wrong with this, we go back to the old way in one step.
