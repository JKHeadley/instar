# Files that stay local by design no longer create sync faults

## What Changed

Git Sync writes one count to the server log when it deliberately leaves files on this machine. It used to create a separate health fault for each file it skipped. The new log entry includes no file names.

## What to Tell Your User

You should see fewer misleading sync warnings. The same files stay local, and genuine sync failures still appear.

## Summary of New Capabilities

This corrects existing reporting.

## Evidence

On December 24 the feedback review grouped 51 open reports under this cause. The regression covers two distinct excluded paths, a duplicate entry, a second run with no changes and a recovery failure. Git Sync was off on the machine used to inspect the code.
