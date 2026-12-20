# Side-Effects Review — Group: constitutional review throughout the bug-fix pipeline (carries #3383)

**Version / slug:** `group-bug-fix-constitutional-review`

**Change class:** correction — corrects: observed: a small fix could skip the constitutional check and a bug report could steer a builder toward an unreviewed remedy — surface: every tracked change prepares the warning-only advisory with the full governing constitution, and bug reports put the observation before any remedy

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Every tracked change prepares a warning-only constitutional advisory against the complete governing purpose and rule book (trace writer, conformance gate with governing context, feedback executor prompt, skill migration to existing agents), and bug reports put the observation before any remedy; refreshed onto main dc108dfd with main's #4030 whole-input behaviour kept and three corrections to the original code (record section "Refresh on current main (2026-12-19)"); design converged in docs/specs/bug-fix-constitutional-review.md (6 rounds) | bug-fix-constitutional-review.md | the manifest from Turns (touched tests, importers and the standards-conformance gate test); receipt named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author delta review (Ladder Operations), then a focused screen.

## Self-action
unbounded-self-action: none; one advisory request per trace generation, no retry loop.

## Signal vs authority
The advisory is signal-only. It never blocks a commit; the existing reviewers keep authority.

## Multi-machine posture
Ships in the package and the built-in skill migration on every machine.

## Rollback cost
Revert the commit. Installed skills keep the appended clause, which is guidance only.

## Seen before

- **Searched:** the conformance gate, the trace writer's Tier-1 branch, the feedback executor prompt and bug-report guidance
- **Found:** on 2026-11-18 Justin's report in the Echo Bugs conversation: a small fix took the Tier-1 path with no constitutional check, and a bug report proposed a remedy before any review
- **Differs:** every tracked change now gets the advisory with the full governing constitution, and bug reports lead with the observation

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19: ruled the conflict resolution (keep #4030's whole-input behaviour and the end-marker test, 37c1c09c) and returned the three round-5 code corrections to the owner with a regression each (ecc51a34). Independent delta review of this head is still owed before issue.
