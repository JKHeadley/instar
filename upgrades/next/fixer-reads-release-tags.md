# The feedback fixer can compare a fault with its release again

## What Changed

The feedback fixer reads the list of releases without a sign-in. It can compare a recorded fault with its release again, and it can tell which release first holds a merged repair.

## What to Tell Your User

Nothing to announce. The fixer starts work only within the daily limit that is set for it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With the installed code, the call without a sign-in listed the tags and compared a file as unchanged. The same call with a sign-in was refused by the read guard. One new case uses a real small repository, a sign-in and the real read guard. It fails without the change. The older case now expects a sign-in for fetch and push, and none for the tags.
