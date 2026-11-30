# Related-work evidence before implementation

## What Changed

Instar's spec convergence stamp and existing development commit gate require a related-work section. The section records what was checked and how the spec will reuse, extend or set aside relevant work. The commit gate checks the reviewed version in Git's staging area.

## What to Tell Your User

When your agent works on Instar itself, a written design now has to record what related work already exists before it can be approved as finished: open projects, open designs, open pull requests, recently merged changes and the project list. The design says how it reuses or sets aside that work. This makes it much harder for two sessions to quietly build the same thing.

## Summary of New Capabilities

Spec convergence now requires a related-work section with a review stamp, and the development commit gate checks the staged copy of the spec for it. Agents receive the updated spec-convergence writer and its helper when they update.

## Evidence

The convergence writer tests cover valid evidence, missing evidence and edits after review. The development integration fixture exercises the actual commit gate using different staged and working copies. The installed migration fixture checks that the updated writer receives the helper.
