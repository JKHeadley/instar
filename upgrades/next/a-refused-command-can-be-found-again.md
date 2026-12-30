# A command that nobody could read can be found again later, with the answer it got

## What Changed

When the hook answers for a shell command that Claude Code could not read, it leaves a fingerprint of that command on this machine, with the answer. With it the exact command can be found in the transcript of the session. The command itself is not written.

## What to Tell Your User

Nothing to announce. If somebody asks why such a command was refused or went on: your agent can find exactly that command again and say whether the answer was right.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change exactly one case fails, the new one: no fingerprint is there. It covers both answers, the size limit and a place that cannot be written. The hook runs as a program. A command with several lines and special letters, handed over in two pieces cut through the middle of a letter, gets the right fingerprint. The file can be read by its owner only. A file beyond its limit is moved aside in one run, whole, and the next line stands in the new file. In a real session of Claude Code two refused commands were found again by their fingerprint, each exactly once.
