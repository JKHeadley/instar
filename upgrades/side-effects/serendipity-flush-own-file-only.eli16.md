# Finding captures no longer wait on every disk (plain-English overview)

**Change class:** correction — corrects: observed: the Studio main check on 3e90b23c and the #4723 rerun on 14 Dec failed the serendipity capture test because the capture script's `sync` flushed every disk on the Mac and waited 33 s on an external drive that another job was writing — surface: `src/templates/scripts/serendipity-capture.sh` patch copy step

When a helper agent saves an idea with a patch, a small script copies the patch and makes sure it is safely on disk. It did that with a command that, on a Mac, waits for every disk to finish writing, not just the one it used. While a large copy ran to an external drive tonight, that wait lasted over half a minute and the test gave up. Now the script waits only for its own file. Agents get the new script on their next update; until then the old one still works, it can just be slow while a disk is busy.

## Seen before

- **Searched:** earlier fixes to this test.
- **Found:** 2026-12-11, the test was given more time on a busy machine.
- **Differs:** that gave it more time; this removes the slow step.
