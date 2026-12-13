<!-- bump: patch -->

## What Changed

The built-in dangerous-command guard used to let a command through whenever it could not check it. This update closes four such gaps:
- **Unreadable input.** If the hook could not read the command (a garbled or missing hook event), the guard saw an empty command and allowed it. It now refuses and says it could not read the command.
- **Odd safety levels.** A safety level that was not a plain number, such as an empty setting, broke the guard's comparison and fell into the relaxed level-2 path. Now only an exact 2 relaxes, and anything else is the stricter level 1.
- **Level 2 skipping rules.** On level-2 agents, the "think twice" prompt ended the check early, so a command that also merged a pull request skipped the merge rule. The prompt now comes last, after every rule has run.
- **The pull-request merge rule.** It allowed the merge when it could not read the test results, and missed a PR number written after other options. It treated `--auto` anywhere in the command as safe, and never noticed a merge written after `;` or `&&`. It now reads each merge command properly and refuses when it cannot read the results. A plain merge now needs the repository named (`gh pr merge 1234 -R owner/repo --squash`), and a merge run through another program or after a settings change is refused. `--admin` is refused because it skips branch protection; use the safe-merge script or `--auto`, which also needs the PR and repository named and lets GitHub merge once the repository's required checks pass. A lookup that does not answer within a few seconds is refused, a merge pinned with `--match-head-commit` is checked against that head, and each merge decision is noted in a small log. A pull request with no tests at all now needs `--auto`.

## What to Tell Your User

Nothing changes in how you work with me. I am a little stricter about safety in rare cases: if I cannot check a risky command, or cannot read a pull request's test results, I stop instead of going ahead blind. When I merge a pull request myself, I now always name the repository and never skip its protections.

## Summary of New Capabilities

None. This makes the existing safety guard refuse instead of allow when it cannot check a command.

## Evidence

Every case was reproduced against the installed guard on 7 Dec 2026:
- Unreadable input, no input and a null safety level were all allowed.
- A level-2 command chained with a red-check merge was allowed.
- `cd x; gh pr merge N` was never checked.

`tests/unit/dangerous-command-guard-fail-closed.test.ts` runs each case under `/bin/bash` against the updated-agent and new-agent copies, and runs the input and safety-level cases against the setup template too (it has no merge gate).
