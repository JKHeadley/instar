# Side-Effects Review — Test Git Repos Start With Auto-Maintenance Off

**Version / slug:** test-setup-git-template-maintenance-off
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only gives test git repos made with the default test template a setting that turns off git auto-maintenance

## Summary of the change

Tier 1, test setup only. The class fix for the branch-manager cpSync ENOENT (Chief f03bd7ca). bm1 is that file's own containment.

After a commit, git runs auto-maintenance in the background. The child creates and deletes objects/maintenance.lock directly in .git/objects. A test that copies or deletes a just-committed repo can meet that file mid-walk. A vanishing file in .git/objects during fs.cpSync gives exactly "ENOENT ... (cp)" on copy/.git/objects, the branch-manager signature (reproduced on the Studio; that it caused the failures is a hypothesis). The M5's #4787 failure line, recovered from its run-detail log, is the same message.

tests/vitest-setup.ts sets GIT_TEST_MAINT_AUTO_DETACH=false (#4659, 12 Dec), but ABOVE its own GIT_* strip (#4476, 9 Dec), which deletes every GIT_* name. So the switch never reached any test's git (found by Ladder Operations, 90a4a85c). Even when set, Homebrew git 2.56.1 honours it and Apple's /usr/bin/git 2.50.1 ignores it, also with global and system config off. A config setting would reach every git, but SafeGitExecutor drops GIT_CONFIG* and points the global and system files at /dev/null.

The setup now sets both, AFTER the GIT_* strip (the strip itself is unchanged, so inherited values are still removed):
- the switch moves below the strip, so Homebrew git now runs maintenance in the foreground;
- a per-worker git template folder, with GIT_TEMPLATE_DIR set to it. It holds:
- a config with maintenance.auto=false;
- git's own default info/exclude and description, byte for byte;
- an empty hooks folder.
Every git init and git clone a test or the code under test starts copies it into the new .git. On both gits a new repo then reads maintenance.auto=false and starts no maintenance; I checked init and clone under the sanitized env. SafeGitExecutor keeps GIT_TEMPLATE_DIR (it is not on its denylist). The folder is removed on exit with plain fs.rmSync, like the spawn-holders folder. The existing switch stays.

A guard test, tests/unit/test-setup-git-template.test.ts, checks that both settings survive the strip, the folder, and that a repo made through a real SafeGitExecutor init reads maintenance.auto=false and keeps hooks and info/exclude.

The existing strip test, tests/unit/vitest-setup-git-env-strip.test.ts (#4476), allowed only the four identity names after the strip, so the first version of this change failed it on the M5 (#4795, 19 Dec): the setup now sets two more GIT_* names on purpose. The test now also allows exactly those two, each at the exact value the setup writes ('false', and the setup's own folder: in os.tmpdir(), named instar-vitest-git-template- plus six characters, and equal to the folder the setup records for itself in a globalThis slot outside process.env, so another worker's well-formed folder also fails; Scaling 2271ae63). Any inherited GIT_* name, or an inherited value under either name, still fails it (Chief c023a2a8: not a relaxation).

## Decision-point inventory

None: test setup only.

## 1. Over-block

None.

## 2. Under-block

Repos that pass an explicit --template (three local-verify scratch inits in src, which use --template=) do not get the setting. They are bare scratch repos and nothing copies them during a commit. Repos that existed before the setup ran, and copies of them, are unchanged.

## 3. Level-of-abstraction fit

One setting for every test repo instead of a line per fixture. The inventory found 7 test files that both copy and commit a repo (cpSync with commit), plus every other test that commits and then deletes.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

A new test repo now differs from git's default in two ways: the maintenance block in .git/config, and no sample hooks. Checked on both gits: the file set (apart from the samples) and the core config are identical. No test reads git's sample hooks or a git-written .git/config. Product code that writes .git/hooks or .git/info/exclude (GitSync.ts:746, GitStateManager.ts:156, ProjectRoundWorktrees.ts:106) finds those folders as before. No product code runs git maintenance or gc.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. No paired install.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

The lock race is a reproduced mechanism, not a proven cause of each failure. Since the switch never reached git, the Studio's 03:26 run (Homebrew git) is no longer an exception to it. If the signature recurs after this lands, the cause is elsewhere.

## Seen before

- **Searched:** tests/vitest-setup.ts and upgrades/side-effects for GIT_TEST_MAINT_AUTO_DETACH, GIT_TEMPLATE_DIR and maintenance.auto.
- **Found:** #4659 (12 Dec, the env switch, placed above the #4476 GIT_* strip so it never applied); bm1 (today, this file's containment); #4795 (today, this change's first version, red on the #4476 strip test).
- **Differs:** both settings now come after the strip, and a template folder reaches every git.
