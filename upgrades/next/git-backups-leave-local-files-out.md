# Git backups exclude settings, machine keys and the secret store

## What Changed

Instar now stops a Git backup before it uploads settings, machine keys or the secret store, even for an existing destination. Earlier copies stay unchanged.

## What to Tell Your User

Instar leaves the files on your machine. If a backup stops, check its status before retrying.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Made-up folders and made-up contents only. A bare repository on the same disk stood in for the destination. Nothing went over a network, and no real copy was opened. Twelve new cases with made-up folders, eleven of which fail without the change: an ignore file that is there gets the missing rules, in both ways to make a backup; a shared ignore file stays as it is; a rule that takes a file back in stops the commit; a file staged by force is taken off the stage and not committed; a history that holds such a file is not sent, also if the file was removed later; and a clean copy still goes to a new destination. One case holds before and after: another branch does not stop the one that is sent.
