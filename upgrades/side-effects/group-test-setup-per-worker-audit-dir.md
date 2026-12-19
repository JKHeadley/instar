# Side-Effects Review — Group: tests write the audit log to a per-worker folder

**Version / slug:** `group-test-setup-per-worker-audit-dir`

**Change class:** capability — ladder: not applicable: no config flag, the change only points the test suite audit log at a per-worker temp folder

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/vitest-setup.ts sets INSTAR_AUDIT_LOG_DIR to a per-worker mkdtemp folder after the INSTAR_* strip (log stays on), plus a guard test | test-setup-per-worker-audit-dir.md | the guard test and the setup through Turns, then one unit lane run before and after on the same machine; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** the unit lane once before and once after on one machine, no retry; kept only if faster and nothing new fails (Chief 926daaf1). Test setup only: no Pi check.

## Self-action
unbounded-self-action: none; none added: test setup only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for INSTAR_AUDIT_LOG_DIR and INSTAR_HOST_SPAWN_HOLDERS_PATH
- **Found:** test-worker-spawn-holders, group-36-test-setup (9 Dec, #4456)
- **Differs:** the same per-worker pattern, for audit-log speed

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for tests/vitest-setup.ts and the guard test at b90fa60f; the override is read at each call and set after the strip, cleanup removes only its own temp folder, and the guard checks a real write with logging on. Files that clear the variable can still write to the shared log.
