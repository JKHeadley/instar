# A conversation that changes its login no longer takes its space twice

## What Changed

On a Mac a record of eight mebibytes or more is cloned: both files share their blocks until one of them grows, and then only the new part takes space. The plain files of an attachment folder are cloned together, up to two hundred in one call, first into a folder of their own. Each then gets its name by a link, which refuses a name that is taken, so a file that is there or arrives meanwhile stays. If the clone fails, nothing of it is used and every file is copied in full as before. A clone keeps the old time of its source, so the copy gets the present time, as a written copy has.

## What to Tell Your User

On a Mac, a long conversation that goes on under another login no longer takes its space on the disk a second time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: a conversation that changed its login shares its blocks with the record it came from. Four cases, all red without the change, each on an assertion. The first two hold for both ways a record gets to another login that one clone is made and the full record stands there with the present time. The third takes two hundred and one attachments in two calls and holds that a file that was there and one that came meanwhile stay as they are. The fourth lets the clone die half way: the record and every attachment are whole and nothing unfinished is left. In these cases a stand-in takes the part of the copy program. The code reader tried the real one on a Mac: the clones took no space of their own, and a taken name was refused.
