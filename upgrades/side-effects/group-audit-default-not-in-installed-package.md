# Side-Effects Review — Group: the audit log default never writes into an installed package

**Version / slug:** `group-audit-default-not-in-installed-package`

**Change class:** capability — ladder: not applicable: no config flag, audit lines whose default folder is inside an installed instar package go to the agent state or per-user audit folder

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| SafeGitExecutor's default audit folder moves to the agent state or per-user audit folder when the working directory is inside node_modules/instar (never dropped, noted once); an empty override counts as unset; one new unit test | audit-default-not-in-installed-package.md | the new test and SafeGitExecutor's importers through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, a focused screen, and the mock Pi supplement (Tier 2: SafeGitExecutor is at the safety floor, Ladder Operations 263ed4a0).

## Self-action
unbounded-self-action: none; none added: signal-only audit path.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for the audit log default
- **Found:** ad1b (tests only, 19 Dec)
- **Differs:** the production default

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for 163a8ead (Ladder Operations bac369b8): an isolated probe of both path functions confirmed empty-override handling, state and home routing, the set override, the disable switch and the single stderr note. Tier 2; focused screen and mock Pi evidence are named in the description.
