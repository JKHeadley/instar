# The safety check before commands prints no warning of its own

Before your agent runs a command, a small safety check reads it. Part of that check is written in Python.

One line of it was written in a way that newer Python versions warn about. The check still worked, but for some commands it printed that warning. For example, an ordinary "git push origin my-feature" was let through, and the warning came with it. The record of automatic answers could then say "guard said something unknown" instead of "guard passed".

One letter now tells Python to take that piece of text exactly as it stands. The warning is gone, and the same commands are refused as before.

A new test reads every Python part of the check and turns each such warning into a failure, so a line like this cannot come back unseen.

To undo the change, revert it.
