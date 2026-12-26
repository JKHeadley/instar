# Disk cleanup on another computer reaches the two advertised caches

## What Changed

Computers with different local sign-ins can now request a cleanup from one another. On an updated recipient this clears only the npm cache and eligible Xcode build files.

## What to Tell Your User

You can ask for cleanup on the computer named in a disk space notice. The report says what it freed. A preview can stay silent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One preview failed before the change. After installation, check the next requested remote run for acceptance and its separate result on the named computer. No live cleanup was used to test this. Tests use invented machines, a signed connection, a stand-in runner and temporary files. The child test first checks that an old transcript span and an interrupted update are eligible. Both survive the remote cleanup. The notice excludes their sizes. Tests also cover disabled and preview-only automatic settings, a busy runner, replay, wrong recipients, a missing handler and an uncertain response.
