# A letter gets one more try shortly before the server gives it up

## What Changed

A letter waits for a conversation that has ended. After four minutes the conversation runs again. Half a minute before the end the letter is tried once more, is typed once and is not given up. If the conversation stays away, there is that one try more, then one notice to the sender.

## What to Tell Your User

A message to an agent whose session comes back within a few minutes now reaches it more reliably, instead of being given up too early.

## Summary of New Capabilities

None. This is a correction.

## Evidence

When the session a letter is meant for does not run, the server tries again for five minutes and then gives the letter up. The pauses between the tries double: about 15, 45, 105 and 225 seconds after the start. The next try would come after the five minutes are over. A session that came back in the last minutes was therefore never tried again, and its letter was given up while it was running. One case lets a conversation come back after four minutes and finds the letter typed exactly once and not given up. The other keeps it away and finds one try in the last half minute, none after the end and one notice. On the release this change is built on, joined with the main line of that evening, 63 test files ran on a Mac: 1216 cases passed, none failed, and 4 were left out by the tests themselves; none of the 4 concerns this change. The changed file passes with all 73 cases in three more runs on the Mac and once on Linux. Without the change exactly the two new cases fail and the other 71 pass. Types of the whole program are green. The clock and the sessions are stand-ins in these cases.
