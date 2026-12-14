<!-- bump: patch -->

## What Changed

When an approved job transfer between a person's machines fails part way, the receiving machine never again reports the rollback as complete while a file it may have written is still changed. If the file helper was stopped just after writing a file, that file is now checked. If it holds the new content, it is kept and the job is held back as interrupted, with a warning naming the file. Files the helper did report changing are put back, with up to three tries in about 10 seconds. A normal transfer still runs the helper exactly once per file.

## What to Tell Your User

If a job you sent from another of your machines fails to install, your files on this machine are put back, or I hold the job back and show it as interrupted. A failed transfer will not quietly leave one of your files changed.

## Summary of New Capabilities

None. This makes an existing rollback honest under load, at no extra cost.

## Evidence

tests/unit/job-portable-restore.test.ts (helper launches per clean import; the silent update and create cases are preserved and withheld; restore retries).
