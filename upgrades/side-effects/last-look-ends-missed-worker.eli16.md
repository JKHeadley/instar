# One more look before saying "someone is still here"

When our test line runs a command, the command may start helpers of its own. Before the next big step begins, all of them must be gone. So the line sends them home, waits, and takes one last look at the list of running programs.

That last look had the final word. If it saw anyone, the whole test counted as failed, even if that program was only just leaving.

On 24 December this happened on a very busy computer. The looks before had been empty. The last one saw a program that was just starting or ending. A check of 46 minutes ended red for that reason, and everybody waited for it to run again.

Now, if the last look finds someone, that program is told to stop at once, the line waits up to five seconds, and looks a second time. If the room is empty, all is well. If someone is still there, the answer is no, as before. There is no third look.

We also corrected a small mix-up: a second part of the line sometimes counted its own list-maker as a guest.
