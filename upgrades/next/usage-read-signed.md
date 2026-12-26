<!-- bump: patch -->
# The usage numbers of another machine are read signed

## What Changed

The leading machine now reads the usage numbers of the other machines with a signed question, like the other views across machines. Before, it sent its own access key, and a machine with a key of its own refused it. A page of these numbers is now at most 3 MiB.

## What to Tell Your User

If you use your agent on several computers: the notice that another computer refuses the calls of this one no longer comes up after each start just because of the usage numbers. Where the other computer keeps a usage record, its numbers arrive.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen on our own machines: nine starts since 24 December 2026, and after each one the same notice for two machines, about a minute after the start.
