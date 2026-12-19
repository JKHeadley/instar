# Side-Effects Review — Group: reference pages that bring docs coverage back above its floor

**Version / slug:** `group-docs-reference-safety-session-components`

**Change class:** capability — ladder: not applicable: documentation pages only, no code, test or config change

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Two reference pages for 59 components and one link paragraph in file-structure.md; Docs Coverage class 54% to 57% | docs-reference-safety-session-components.md | the docs-coverage check and the importer screen through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then the screen.

## Self-action
unbounded-self-action: none; none added: documentation only.

## Signal vs authority
No authority added.

## Multi-machine posture
None.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for docs coverage work
- **Found:** the per-component reference pages
- **Differs:** new components covered

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Verified the six paths and all 59 source links, and re-ran node scripts/docs-coverage.mjs --check independently: pass, class and overall 57% (Ladder Operations 711945bf, 595b6d6a). The audit wording was corrected in review.
