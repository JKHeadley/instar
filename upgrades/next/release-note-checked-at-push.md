# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The push gate now always refuses a push that changes shipped files without a release note, using the landing tool's own check and its own reason (release-relevant-no-fragment). Before, a machine set to paperwork warn mode let such a push through with a warning, and the landing tool then refused the same head only after its full test run of about fifty minutes. The other paperwork checks at push keep following the warn switch. The landing tool is unchanged.

## What to Tell Your User

Nothing changes for you. For people who build Instar: a change that is missing its release note is now turned back in seconds when it is pushed, instead of after a long test run.

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| A missing release note is refused at push, before the long test | automatic |
