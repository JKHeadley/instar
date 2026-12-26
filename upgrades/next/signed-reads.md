<!-- bump: patch -->
# The other pages that show several machines read them signed too

## What Changed

The remaining pages that show several machines (attribution, quota pacing, subscriptions, passkeys and most app pages) now read the other machines with a signed question. Before, they sent the access key of the asking machine, and a machine with a key of its own refused it.

## What to Tell Your User

If you use your agent on several computers and one of them has an access key of its own: pages about quota and subscriptions now also show the part of that computer, and the notice that it refuses all calls comes up less often.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on one of our own machines on 25 December 2026: 93 refused questions in one hour and 159 in the next.
