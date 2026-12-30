<!-- bump: patch -->
## What Changed

The workflow that publishes threadline-mcp first runs the five test files that drive the built package against an Instar agent. A failed or skipped case stops the release. The workflow now also runs when src/threadline or these test files change on main.

## What to Tell Your User

Nothing. Only the way the package threadline-mcp is tested before its release changed.

## Summary of New Capabilities

None; a release of the package threadline-mcp is checked more thoroughly.

## Evidence

- The change: 16 of 16 cases pass in 3 files, 0 skipped (our Linux machine, result mcpfive8G).
- The change: 16 of 17 cases pass in 3 files, 1 skipped.
- The change: 19,232 of 19,238 cases pass in 133 files, 6 skipped (our Linux machine, result mcpfive9G).
- The change: 798 of 799 cases pass in 18 files, 1 skipped.
- The change: 743 of 743 cases pass in 13 files, 0 skipped.
- The change: 28 of 28 cases pass in 8 files, 0 skipped.
- The change: 28 of 28 cases pass in 8 files, 0 skipped.
- Damaged on purpose (the new cases on the old workflow): 10 of 11 cases pass, exactly 1 fail (our Linux machine, result mcpfive8R).
