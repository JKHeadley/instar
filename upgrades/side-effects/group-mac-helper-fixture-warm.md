# Side-Effects Review — Group: Mac desktop helper test stand-ins are launched once before the timed calls

**Version / slug:** `group-mac-helper-fixture-warm`

**Change class:** correction — corrects: observed: the Mac desktop helper stand-in timed out in two tests on two days (desktop-displays 16 December, MacDesktopHostIdentity 20 December), each test's first helper call being the first launch of a freshly written program — surface: two desktop helper test fixtures

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| tests/helpers/warmFixtureProgram.ts, tests/unit/MacDesktopHostIdentity.test.ts, tests/unit/desktop-displays.test.ts | mac-helper-fixture-warm.md | the two test files |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: one fixture launch per test helper.

## Signal vs authority
No authority added.

## Multi-machine posture
None.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the verify records for mac-desktop-host-timeout
- **Found:** 2 timeouts on 2 days (16 and 20 Dec 2026)
- **Differs:** the stand-in's first launch happens before the timed call

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.
