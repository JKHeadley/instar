# Instar can keep answering while Chrome’s download folder is slow to open

## What Changed

A separate process lists the folder and checks when unfinished downloads last changed. After five seconds the server stops waiting, asks the system to end that reader and keeps the browser open. It skips that folder for an hour.

## What to Tell Your User

On a Mac, Instar can answer you while it checks a slow download folder. If the check times out, the browser stays open. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, the check reads directly and ignores the substitute reader. It misses a launch failure, a reader that never finishes, the retry after an hour and a malformed answer. The source check also fails because the expected reader program, launch and stop instructions are absent. A simulated reader never exits, even after a stop request. Another timer fires while the check waits. The cases cover a shared folder, a different folder, both sides of the hour and real files with recent and old changes. The lifecycle case checks the maintenance response for a browser kept after a failed launch.
