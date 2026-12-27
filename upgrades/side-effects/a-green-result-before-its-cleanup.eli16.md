# A green test result no longer waits for the deletion of its folders

Before a change goes live, another computer tries it out with many thousands of tests. When everything is green, the change may go in.

That computer was tidy in the wrong order. It finished the tests, cleaned the room, and only then said: all green. The cleaning took about eight seconds, and everybody waited, every time.

Now it says “all green” first and cleans afterwards. It does not start the next work before the room is clean, so nothing gets mixed up.

If something was red, it does as before. Then some things are left lying on purpose, so that one can look at them, and the message says where they are.

If the cleaning fails, the green result stays green. The next run removes what was left.

To undo the change, revert it.
