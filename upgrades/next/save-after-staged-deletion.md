# Saving the agent folder works again after a staged deletion

## What Changed

Saving the agent folder can continue after Git has already recorded a deletion for the next commit.

## What to Tell Your User

No action is needed unless the save log reports a staged copy that needs review. In that case, preserve any version you need before removing it from the staging area.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the first ordinary startup that saves after installation, check that one commit is made and inspect its paths for unintended additions without opening the files. A staged deletion was observed blocking later saves. Temporary repositories cover staged deletions alone and with new work, renames, a first commit, literal filenames, files that must stay local and failed checks. The two policy tests check both the files to stage and the files selected for saving. Each list must contain exactly the ordinary file and no machine-local or private replay data. Both tests also check that the selection has no staged conflict. The lease test skips the earlier pull and checks that the save preserves unrelated staged entries byte for byte. When a remote commit is waiting, the earlier lease refresh can still lose a version that exists only in staging. A separate local measurement with 100,000 invented untracked files returned 6,790,000 bytes in 0.632 seconds, within 32 MiB and 30 seconds. A real startup after installation remains to be checked.
