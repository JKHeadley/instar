# Keep deferred work open when a long task ends

## What Changed

Use the existing judge to recognize an instruction to defer the remaining work while the task is held. Save one receipt for the work still open from that set.

## What to Tell Your User

If a long task is waiting on unfinished work, say “leave that for later.” The agent normally puts the remaining work off without asking again. If the answer comes too late, the work stays open and you need to say it again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The tests exercise a set of 132 files, repeated messages, a changed list, a hold that ends during judgment, the paired app, and a reply from another person. The real model read ten invented examples repeatedly. In 13 of 113 attempts, the model gave no answer within 30 seconds. All 100 answers matched the expected decisions. The cause of the timeouts was not measured.
