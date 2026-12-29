# Read progress once per project metrics list

## What Changed

Share the first progress read across the projects in each metrics list and keep each project’s calculation separate.

## What to Tell Your User

The project metrics page can open faster. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before the change, five live requests per view took a median of 1.32 seconds for the overview and 1.39 seconds for the local view. The server recorded six pauses of at least a second on this route in half an hour, totaling 8.9 seconds. On a disposable copy, each list read the journal once instead of 43 times. After warming up both versions, we alternated versions and compared three trials per version per view. All twelve answers matched field by field within each view. Median processor time fell from 1,028 to 86 ms for the overview and from 1,006 to 81 ms for the local view. Elapsed time fell from 841 to 67 ms and from 821 to 64 ms respectively. These figures cover the journal comparison. Live requests also read real metric files and may contact other computers. We will measure both live views again after installation. Building the project metrics list repeatedly read the same progress history and could delay other requests.
