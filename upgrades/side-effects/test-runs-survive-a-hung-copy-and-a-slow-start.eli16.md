# A hung browser copy or a slow program start no longer spoils a run

**Change class:** correction — corrects: observed: On 31 December 2026 a full test run was red although no case in it had failed.; On 31 December 2026 three cases of one test file failed in a full run and passed only at the second try. — surface: the test line and three test files

These two small changes share no file and are tested together.

A caretaker locks a room after a class. Sometimes a visitor has stayed inside, and the next class finds the door blocked. Now the caretaker looks once more, shows the visitor out and then hands over the key. Visitors in other rooms are left alone.

A referee gave the runners ten seconds to tie their shoes, and on a crowded day some were sent home for it. Now the referee waits twenty seconds, like everywhere else, and writes down the reason when somebody still does not start.

To undo both, revert the change.

## A hanging copy of the test browser no longer stops a test run

Some of our tests use a real Chrome. The first start can be slow, so the test setup starts one Chrome beforehand and closes it again. It has its own private folder. Two browsers must not run beside each other, so the setup then looks whether any program still uses that folder. If so, the test file stops.

On 31 December 2026 this Chrome split off a copy of itself while it started, and then stood still. After 40 seconds our setup closed the browser. That worked. But the copy was still there and still named the private folder. The setup saw that and stopped the test file before its first case. The whole test run was red, although no case had failed, and had to be repeated.

Now the setup does one thing more. If a program still uses that private folder two seconds after the browser was closed, the setup ends it and looks again. Then the tests go on.

It ends only programs that use the folder this very start has made. Another browser on the same computer is not touched, not even one whose folder has a similar name. A new test shows that with real programs.

If the leftover cannot be ended, the file stops as before. Why Chrome sometimes hangs is not known, and this change does not prevent it.

## Three tests give a program start enough time

Some tests start a small program of their own, a stand-in for a real one, and wait for its answer. Normally that takes a moment. When the computer is very busy, the start alone can take more than ten seconds.

The shared setup of our tests knows that and allows 20 seconds. Two test files had their own, shorter limit of 10 seconds. On 31 December 2026 that was too short: three cases failed although nothing was wrong, and passed at the second try. The two files no longer set a limit of their own.

A third check runs on a Windows computer. It starts PowerShell and gave it 6 seconds. It was red twice in the last days of December. Its log only said that the start had failed, not why. The time fits the limit, but that is not proven. Now it has 20 seconds as well, and if it still fails, the log says whether the time ran out or the program ended with an error.

A program that really hangs still fails the test, only some seconds later. Nothing changes in the program itself.
