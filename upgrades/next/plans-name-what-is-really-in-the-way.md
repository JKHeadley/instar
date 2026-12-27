# The page Plans counts as in the way only what somebody worked on; automatic flags are one line

## What Changed

On the page Plans, "In the way" holds what a person or a session wrote or worked on. Automatic flags that nobody has looked at are one closed line, "Possible blockers", with their true number.

## What to Tell Your User

On the page Plans the list "In the way" is now short and real. Under it a closed line, "Possible blockers", counts messages that sounded as if something was put off; nobody has checked those, and a tap shows them.

## Summary of New Capabilities

The list of entries can be asked for one side only: GET /blockers with view=worked or view=untouched.

## Evidence

A test puts one entry written by hand and 61 automatic flags into the real store and works on one flag: the first list then holds exactly the two, whatever is newer, and the second gives the other sixty in two reads. The page was opened with made-up entries at 390 and 1280 pixels: "50 in the way" became "2 in the way", and the flags are one closed line with their true number. One tap reads fifty, the next tap the rest. An entry counts as untouched only if the watcher made it, nothing was ever done with it, and it was never opened again. An entry of any other origin always stays in the first list.
