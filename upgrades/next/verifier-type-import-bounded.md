# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The local verifier's version is a hash over the code it actually runs, found by following its imports while skipping imports that only bring in types. The pattern that recognized a type-only import was too loose: a type alias such as `export type Alias = string;` let it run on across lines to the next `from '...'`, which deleted the real import or re-export after the alias from the hashed graph. A change to that hidden file would then not change the verifier version. The pattern now matches only real type-only forms (`import type {...}`, `import type * as X`, `import type X`, `export type {...}`, `export type *`). On today's verifier code the hashed file list is the same, 92 files before and after. Because the fixed file is part of its own hash, installing this voids pending local-verify records once, as any edit to the verifier does.

## What to Tell Your User

Nothing to do. I fixed a gap in how my test checker recognizes its own code, so a change to it can't slip past unnoticed. Work waiting on a local check gets re-checked once after the update.

## Summary of New Capabilities

No new feature. A fix in how the verifier version is computed.
