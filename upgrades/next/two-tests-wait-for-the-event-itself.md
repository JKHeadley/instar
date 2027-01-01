# Two tests wait for the event itself

## What Changed

Tests only: two tests wait for the event itself instead of a fixed moment.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a Linux machine that was made to stand still for 400 milliseconds again and again, every case of both files ran 20 times in the new form, none red. In the old form two cases of the relay test were red in all 20 runs: three senders whose messages wait for a recipient, and the count of open connections after everybody has left. In the model list test one case was red in the old form when the stand-in program needed three seconds. The other cases were not red in the old form under this load; for them the change only removes the fixed moment, it does not prove a repair. For these runs the test relay's own limits for logins and messages were lifted. Five cases send the same message numbers in every run, which the relay refuses within five minutes; for them that memory was emptied before each run.
