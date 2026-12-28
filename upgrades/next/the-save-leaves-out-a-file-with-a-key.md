# Both Git saves of an agent folder leave out a file that holds a key

## What Changed

A note or an old settings file that holds a key is no longer committed and pushed by either of the two Git saves of the agent folder.

## What to Tell Your User

Nothing to do. If a file is missing on another machine, the status of the save says that a key stands in it.

## Summary of New Capabilities

GET /git/status names under leftOutBecauseOfAKey each file that the last saves left out because it holds a key, with the kind of the key and never the key itself. When a file is missing on another machine, look there first; take the key out of the file and the next save takes it along. gitBackup.leaveOutKeys false in the settings turns the look off; that is the choice of the owner.

## Evidence

The same forms were tried on 27 December 2026 on the automatic saves between machines of 90 days: ordinary files pass, and an example or a chance match was rare. The save of the own history was not measured. The save reads the changed files once more; no model and no network. Six cases fail without the change. They run the real saves with real Git in an empty folder and an invented key: the file with the key stays out, the others and a removal go, the line in the log names file and kind and not the key; the staged content decides, not the disk; the way over the working copies does the same; the save of the own history does the same from its first commit on; and the status names the file until the key is out of it. A save whose staged content cannot be read commits nothing, and the next one goes. One more case shows that the owner can switch it off. Ordinary text with the word token in it goes.
