# The hand-started test of the messaging tools knows all of them again

## What Changed

A test that developers start by hand knows all 21 messaging tools again. A note beside an older bundle in the same package says that it offers four tools and is not part of the published package.

## What to Tell Your User

Nothing to do. The messaging tools are the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With the 21 tools of the server the old check gave one false fault, "Exactly 15 tools (got 21)", and the new one none. The new check refused all 65 wrong lists it was given, among them 42 with the right number but a wrong name. No failing run was planned. The changed test is started by hand and no automatic run calls it; part of it speaks with the live relay, so it was not started as a whole. Done by hand, and not a test run: a comparison of the old and the new check with the tools of the server, and a check of the syntax. The automatic run named in this record holds the general tests that read documents and scripts of the whole project.
