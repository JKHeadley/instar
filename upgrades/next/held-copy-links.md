# The checked copy of the running version is no longer refused over a link

## What Changed

After an update each machine keeps a checked copy of the version it runs, so that a damaged install can be repaired without a download. When the install had been made with stricter file permissions than the server uses, the check refused every copy: links carried another permission number. That number has no effect on a link and a copy cannot carry it over, so it is no longer compared. Path, target, size and the permissions of files and folders are compared as before.

## What to Tell Your User

If my installed program is ever damaged, I can put back the exact version I was running from a copy on the same machine.

## Summary of New Capabilities

None. One wrong reason to refuse a planned copy is gone.

## Evidence

On 25 December 2026 a whole install of 25,782 entries was copied the way the server does it and compared: 19 entries differed, all of them links, and only in that number. A restore from such a copy was tried in a throwaway folder and the program ran after 14 seconds. The new test is red without the change on macOS; on Linux all links carry the same number. Not yet observed on a running server: that will show in the record of the first pass after the update.
