# A signed read needs no address approved for the token

## What Changed

Some views of all machines, and the watcher for full disks, left out a machine because of the kind of address it has. That rule protects the access token. These reads are signed and send no token, so the rule no longer stops them.

## What to Tell Your User

Views of all your machines no longer leave one out because of the kind of address it has, and its full-disk warning reaches you too.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen live on 24 December 2026 on version 1.3.2471: one machine was refused in five of 23 views, three times out of three where it was repeated. The disk watcher has recorded 255 posts since 20 November and none of them concerns that machine; nothing shows that a warning was lost. The new tests read a second machine with a refused address through three views, the job list and the disk watcher, and check that no token is sent.
