# Side-Effects Review — tests run git auto-maintenance in the foreground

**Version / slug:** `git-maint-foreground`

**Change class:** correction — corrects: observed: on a 12 Dec 2026 Studio main check tests/unit/branch-manager.test.ts failed its first pass with ENOENT on .git/objects inside fs.cpSync, run right after its beforeAll `git commit`, while git 2.56's detached auto-maintenance child was still working in .git/objects — surface: tests/vitest-setup.ts (every vitest config)

## Summary of the change

Test setup only. `tests/vitest-setup.ts` sets `process.env.GIT_TEST_MAINT_AUTO_DETACH ||= 'false'`. git 2.56 runs auto-maintenance after a commit, detached by default. With this switch it runs in the foreground, so `git commit` returns only when the repo is quiet. Every git child a test starts inherits it, including through SafeGitExecutor.

Harm prevented: a test that copies or deletes a fixture repo right after committing races a background git child that is still writing objects. The result is a first-pass failure that costs a retry, or the main check's clean reference.

## Decision points
- **Why an environment switch, not config:** SafeGitExecutor drops `GIT_CONFIG*` and points global and system config at /dev/null, so a config setting would not reach most test git calls. git reads `GIT_TEST_MAINT_AUTO_DETACH` whenever neither `maintenance.autoDetach` nor `gc.autoDetach` is set (run-command.c, git 2.56; the installed binary carries the name). It also passes SafeGitExecutor's env sanitizer.
- **`||=`:** a test or developer who sets the switch keeps their value.
- **Cost:** maintenance is the same work, just waited for. For the tiny fixture repos tests make, auto-maintenance is usually a threshold check that does nothing.
- **Scope:** the test process only. Product code and the agent's own git are unchanged.
- **Cause evidence:** the read is in the retry-causes record (rows 4 and 17): the error path matches Node's cpSync naming of a vanished source by its destination folder; no Studio sweep ran in that window; git 2.56.1 is installed.

## Self-action
unbounded-self-action: closed. Test setup only.

## Signal vs authority
No change.

## Multi-machine posture
Older git versions without the switch ignore it.

## Rollback cost
Revert the commit.

## Seen before

Searched: maintenance.lock | GIT_TEST_MAINT_AUTO_DETACH | autoDetach | ENOENT .git/objects cpSync (tests, src, this week's cars and ledger)
Found: nothing on main or in open cars sets the switch. The failure-cause-lines car (screen 809) only wraps this test's cpSync to name the error.
Differs: this removes the race for every test, not only branch-manager.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 12 Dec 2026 16:06 PT: CONCUR on exact tree b8c1bb88.

> Git v2.56 run-command.c uses GIT_TEST_MAINT_AUTO_DETACH as the default only when maintenance.autoDetach and gc.autoDetach are absent; an explicit existing environment value and repository config keep precedence. SafeGitExecutor's denylist preserves this key. No source evidence of a fixture that expects detached Git maintenance or a tight commit-specific deadline. Foreground maintenance can add commit latency when it actually runs; screen branch-manager and the affected test lanes.
