# The nightly copy on a second computer also holds work that was never pushed

## What Changed

The nightly pack for a second computer now also holds commits no remote has and the unsaved changes of tracked files, each checked first.

## What to Tell Your User

If your agent runs on two computers, the copy it makes every night now also holds code that was never pushed. If one computer is lost, that work can be brought back from the other one. A completely new file that Git does not know yet is named, but not copied. Work that could not be copied is counted with its reason.

## Summary of New Capabilities

The nightly copy on a second computer also holds commits and changes that were never pushed.

## Evidence

Before this change twenty-one cases failed. Eighteen of them look for the saved work in the pack and do not find it, one looks for the counts in the answer of the server, and two hold the lists of Git commands that count as pure reading or as writing. Cases with real throwaway repositories: each saved commit and change is brought back in a separate clone and compared. A credential that was added and removed again, a large file with a credential in the middle, a history that is cut off, a broken work copy, a work copy of somebody else, and a repository that disappears during the night.
