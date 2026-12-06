# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Local Verify gains an optional rule-tests-first step for pull-request verifies, controlled by the setting `monitoring.localVerify.ruleTestsFirst` (`off`, `observe` or `enforce`; anything else reads as `off`). It ships `off`, so nothing changes until a machine's operator turns it on.

When set to `observe`, a pull-request verify runs the files listed in the merged tree's `tests/rule-tests.json` (at most 12, bounded at 60 seconds) after build, lint and the focused preflight, and before the full lanes; a listed file that fails is run once more inside the step. It records the result as a `ruleTests` field on the verify record and writes a `rule-tests-first` log event. The full lanes always run afterwards, whatever the step found, and a pass here never counts toward green. `enforce` currently behaves exactly as `observe` and records `enforced: false`; ending a run early on a repeated rule-test failure comes in a later slice <!-- tracked: CMT-2777 -->.

`main` verifies, preflight replays and bypass retries never run the step. When it runs, the run's active-time allowance grows by 60 seconds. An error inside the step (for example the step leaving the merge worktree changed) ends that attempt as an error and the retry runs without the step. The `ruleTests` field is carried on the record and checked by the same validation used for records imported from peer machines; older machines ignore it.

Agents learn about the setting from a new awareness entry; no CLAUDE.md template or migration changes.

## What to Tell Your User

- **Earlier warning on repository rule checks**: "There is a new, switched-off option for the test machines that runs the quick repository-wide rule checks at the start of each pull-request test run, before the long run. For now it only watches and records what it finds, so it never changes whether a change passes. The plan is to use what it records to decide when it can safely stop a run that is certain to fail, which saves a full test run each time."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Rule tests first, watch only | Set `monitoring.localVerify.ruleTestsFirst` to `observe` on a verifying machine; read the `ruleTests` field on the pull request's verify record |
