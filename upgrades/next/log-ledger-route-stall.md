<!-- bump: patch -->

## What Changed

First history reads of quiet Telegram topics stop reading the whole message log, the placement reader reuses its page across one tick, the claim corpus is compacted once a day instead of per claim, the parallel-activity index keeps its file reads for 30 seconds, and the Echo POST guard checks the path before loading its files.

## What to Tell Your User

Echo should open quiet conversations faster and stall less while it works. You do not need to do anything.
