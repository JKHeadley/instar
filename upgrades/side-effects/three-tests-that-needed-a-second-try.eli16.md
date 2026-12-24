# Three tests that sometimes failed although the program was right

**Change class:** no-behaviour-change — tests only: a stuck helper is cut off and tried again, a fake tmux may start slowly, and a second claim may lose in two ways

These three changes touch test files only and are tested together. Each takes away a reason why one test had to run a second time on a busy machine. The program itself is not changed, and what the tests check is the same.

## A stuck helper is cut off and tried again

One of our tests copies a file, lets a later step fail on purpose, and checks that the old file comes back. A small helper program does the copying.

Three times this month the helper hung while bringing the file back. In real use that is harmless: our program stops a stuck helper after three seconds and simply tries again. But the test had given the helper five minutes, so that a slow machine would not disturb it. So the test waited five minutes, had no time left for the second attempt, and turned red.

The test now stops the helper after four seconds in this one step. The program can then do what it does in real use: try again. If it hangs three times in a row, the test is still red. We do not know yet why the helper hangs; the test keeps printing how long each start took, so we can count it.

## A fake tmux may start slowly

Our program starts work sessions with a tool called tmux. One test checks that no password shows up in the command it uses. It does not need the real tool for that; it writes a tiny stand-in script and starts that.

In real use our program waits ten seconds for the tool and then gives up. Twice in five days our test machine was so busy that even the tiny script needed longer than that. The test turned red although nothing was wrong with the passwords. The likely reason: a Mac checks every new program file once before it starts it, one after the other, and our tests write many of them.

This test now starts a script that has been checked already, and it waits up to a minute. In real use it stays at ten seconds, and another test still checks exactly that limit.

We have seen only the message that ten seconds were over, not the check itself. To check the repair we made the script sleep for fourteen seconds on its first start. If it ever needs more than a minute, the test turns red again, because then something else is wrong.

## The second claim can lose in two ways

When our agent sends a message, only one worker may take it, or it would go out twice. One test lets two workers grab the same message at the same moment and checks that exactly one gets it.

The one that comes second can lose in two ways. Usually it is told that the message is taken. But if the disk is slow, the first one is still writing, and the second is told that the store is locked. In both cases it did not get the message, which is right.

The test knew only the first way. It now accepts both. What matters is checked as before: exactly one worker wins, and only that one may send.

We saw this once, on 21 December, on a busy machine. To check the repair we kept the store locked for one and a half seconds on purpose. If both workers were locked out, nobody would win, and the test would turn red. Our program itself is not changed.
