# The rule check before a push copies fewer files

## What Changed

The rule check writes fewer temporary files when it needs a separate copy of the merge. The exclusions apply only to that copy.

## What to Tell Your User

If you push code, the check has less copying to do. You can keep using the same commands.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The old runner has no exclusion list for the text check to read. Both the ordinary and linked checkout cases find old records in the temporary copy. The linked case reaches that failure before it compares staged entries. The examples check that the next release note remains, omitted paths are not reported as deletions and shared settings stay unchanged. The linked case compares staged entries and checks for a stray selection file. Windows was read, not tried.
