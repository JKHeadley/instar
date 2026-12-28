# A New Leader Asks For Tests By Itself

We keep a second machine ready in case our main one stops. This morning we tried it for real. The main machine was switched off, and the backup was to finish one waiting change alone: have it tested, then add it to our program.

It could do almost everything. But it never asked for the test. Somebody had to do that by hand.

There were three reasons. The backup looked at the waiting changes only ten minutes after it took over, and that first look only looks. It also wants to know that the current program is healthy before it asks for any test, and a machine that has just taken over does not know that yet. And it wants a change to have rested for five minutes, which it counted from its own first look.

Now the backup looks after half a minute and acts a minute later. If it simply does not know yet whether the program is healthy, it asks for the test anyway. If it knows of a fault, it waits, exactly as before. And it takes the time of the last change from GitHub instead of starting its own clock.

Asking for a test is harmless: it only uses the test machine. The rule for what may be added to the program is not touched.

Two things remain as they were. If the main machine stops while a test is running, the backup cannot see that, so the test may run a second time. And while the backup leads, the program has no daily check of its own; each change is still fully tested on the newest version before it is added.
