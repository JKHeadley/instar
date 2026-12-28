# The health view says when git goes through too many files

## What Changed

The health view names it when git has to go through more than 50,000 files, with the number and the fullest folders.

## What to Tell Your User

Nothing to set. If the line appears, ask your agent to look at the named folders. Only folders that git sync does not carry belong in .gitignore.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In one home the load of git fell by more than nine tenths once the fullest run-time folders were ignored. The limit of 50,000 is a proposal: no value in between was measured. Three new cases fail without the change: more files than the limit names the number and the folders and keeps folder names out of a fault report; exactly at the limit it passes; the server hands over the home. The first two use a real git folder with a handful of files.
