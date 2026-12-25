# The command guard lets more plain GitHub reads pass

An Instar agent has a guard that reads every command before it runs. One of its rules protects against a hidden merge. A merge puts a change into the main program, and it must never happen by a trick, for example when the word "merge" is only put together while the command is running. So the guard refuses every command that names the GitHub program and also holds a part that is filled in at run time.

That rule is right, but it is wide. It also stops commands that only read. Since 22 December there is a small exception: listing pull requests, showing one, and showing its checks are allowed, as long as the arguments carry no quotation marks. Real commands often carry them, because a filter or a search text needs them.

On one computer the rule stopped 86 commands on one day, in 26 sessions. How many of them were plain reads is not known, because the log does not keep the text of these commands. Two known cases of that day were both reads.

Now the exception knows a little more. Arguments may be quoted. Listing and showing test runs is allowed. So is reading a file or a pull request through the GitHub interface, but only with an address that begins with "repos/", and without any option that could send something. Such a call can only read.

A name that is filled in at run time may stand only inside double quotation marks. There it stays a single word. It could be the name of an option, but none of these reading commands has an option that changes anything.

Everything else stays refused as before: comments, edits, closing, approving, starting or stopping a test run, releases, secrets, and every other call that writes. There is one test for each of these kinds, and each test runs on both copies of the guard. If the guard does not know a command, it refuses it.

One gap stays on purpose. A read that contains the word merge, for example a question about when something was merged, is still refused in this situation.

There is no new setting. To undo the change, revert it.
