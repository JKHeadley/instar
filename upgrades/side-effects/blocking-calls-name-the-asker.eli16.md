# The list that said "the telephone" and not who was calling

Imagine an office with one telephone. Sometimes nobody can work, because the line is busy all the time. So somebody keeps a list: every five minutes he writes down what used up the most time.

On the list stood: "The telephone, 1,176 calls, almost six seconds." That is true, but it does not help. About forty people in the office use this telephone. Who of them calls so often? The list did not say, and so nobody knew whom to ask to call less.

Now the list has one more word in this case: "The telephone, for Anna, 900 calls", and on the next line "The telephone, for Ben, 276 calls". Now we can go to Anna and find another way for her, for example a letter instead of a call.

In our program the telephone is a helper that reads what stands on a terminal screen. While it reads, the whole server waits. Every read is short, but over a thousand of them add up. The list is a log file that the server writes about itself.

What changes? Only this one entry in the list. The calls are counted as before and timed as before. No call becomes faster or slower through this change. It is a better pair of glasses, not yet the repair.

What may stand in the list has not changed either: the name of a piece of the program, its file and the line. Never what was on the screen, never a path, never a secret. The new name goes through the same filter as the old one.

One line can now become several, one for each person who calls. The list still shows only the twenty largest entries, and everything else is added up in one entry for the rest, so no time is lost.

If something is wrong with it, we take the change back in one step. Nothing is stored that would have to be repaired.
