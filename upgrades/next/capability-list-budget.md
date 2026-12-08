<!-- bump: patch -->
## What Changed
The always-loaded part of an agent's instructions ends with a list of capabilities that live in the reference files. It used to name every one of them, so each new feature note made the always-loaded text longer, and unrelated changes kept failing the size check.

The list is now capped at 6,000 characters. Each topic names its most important capabilities first (a short fixed list that is always shown), then others in template order, and ends with how many more it holds and which reference files list them in INDEX.md. INDEX.md still lists every capability, and the rule to check it before saying a capability doesn't exist is unchanged. The section is renamed "Capabilities in the reference files".

Existing agents get it on update: the instructions are rebuilt from the template on every update.

## What to Tell Your User
Nothing changes in what your agent can do. Its always-loaded instructions stay a steady size as new features are added, instead of growing every week.

## Summary of New Capabilities
None. This is a size bound on existing text.

## Evidence
Measured on a real agent's 408 capabilities: the list is 5,635 characters (148 named, 260 counted), and still under 6,000 with 200 extra worst-length entries added. Unit tests in `tests/unit/claude-md-reference-layout.test.ts` cover the budget, the allowlist, the per-topic floor, honest overflow counts and part-file names.
