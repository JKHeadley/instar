# Tests that do not make the whole drive wait

When a program saves a file, the computer first keeps it in fast memory and writes it to the drive a moment later. That is quick, but if the power goes out in that moment, the file is lost. For important files our product therefore says: write it to the drive now, and tell me when it is really there.

On a Mac, "now" is expensive. The drive empties its whole waiting list, not only our one file, and everything else on the computer that works with files has to wait. We measured it: a small write normally takes a thousandth of a second. Next to four programs that keep asking for "now", the same write takes about twenty times as long.

Our tests ask for "now" tens of thousands of times. Many tests run side by side, so they hold each other up. But a test cannot pull the power plug. Its files are thrown away a few seconds later. The waiting proves nothing.

With this change, tests get the answer "done" at once if the file is really open. If the file is closed, or is not a file at all, they get the same error as in real life. Tests that check what happens when saving fails still do that with their own stand-in. One test still asks for the real thing.

The product itself is not changed. On your machine, important files are saved exactly as before.

What we lose is small: the full test run no longer notices if a drive itself refuses such a request. One switch brings the old behaviour back, for one test or for all of them.

How much time the whole test run gains is not known yet. The first full run on the main test machine will show it.
