# Side-effects review: the attempt-clone carve-out names every check clone

## Summary
Tier 1 (a revert fully undoes it). One source line (the directory pattern) plus comments, one test file. Second pass required, because SafeGitExecutor is a gate.

## What changes
- `src/core/SafeGitExecutor.ts`: `FEEDBACK_ATTEMPT_CLONE_DIR` admits `-head`, `-gate` and `-reference` beside the bare workspace, `-publish` and `-base`. These are exactly the clones `FeedbackExecutorService.attemptPaths` defines and `verifyFix`'s `freshClone` creates with `createClone`. Verbs, the `update-ref` shape (`isAttemptBaseRefPin`), the `.worktrees` parent requirement and the `feedbackAttemptCloneOk` opt-in are unchanged.
- `tests/unit/feedback-factory/execute-attempt-git.test.ts`: the new suffixes match; `-review` and `-reports` do not; a drift test calls `attemptPaths` and requires every clone to match and the review, reports and temp folders not to.

## Questions
1. **Over-block:** before, every attempt that reached the head check was refused (`Refusing to run feedback-execute pin base main ref against the instar source tree`, requested dir `…-a6-head`, tick result `degraded`, 2026-11-29 07:55 PT). After, none is.
2. **Under-block:** the widening admits git in three more folder names, all created by the executor's trusted code (`freshClone`: `createClone` at the base SHA, then the change set applied by trusted code). The attempt session's sandbox write set does not include them. A confined check run may write the one clone it runs in (its `workspace` is that clone, FeedbackExecutorService.ts:1312), so trusted git there runs on the hardened config with hooks and repository helpers off, exactly as in the workspace and base clone already admitted. A folder an attacker names `feedback-x-a1-head` under `.worktrees` would gain the same narrow verb set the bare workspace name already had, so the exposure class is unchanged.
3. **Level of abstraction:** the guard owns which folders are attempt clones; the drift test binds it to the executor's one definition of those folders.
4. **Signal vs authority:** no new authority. An existing allowance is completed to cover folders it was always meant to cover.
5. **Interactions:** `repoBirthObserver` also skips attempt clones (line 1422), so check clones no longer register as new repositories, which is correct: they are deleted with the attempt. `-review` stays out on purpose: the review folder is read by file comparison, not git.
6. **External surfaces:** the executor can now finish verification and open fix PRs within its unchanged limits (2 concurrent, 6 starts a day, 4 open PRs).
7. **Multi-machine posture:** machine-local by design. Each machine's executor makes its own attempt clones.
8. **Rollback cost:** revert the commit. No state.

## Second-pass review
**Reviewer:** independent fresh subagent (no author context, read-only), CONCUR on staged tree `824afd6a4aedd9a05aca502cb44a21a9de02acec`, then CONCUR again on `d0f2fbf58c52c33369ae70d784b5b767b695f2f6` after its one optional edit was applied (the drift test now classifies every folder `attemptPaths` returns and fails on an unclassified one). It confirmed the suffix set is exactly the clones `createClone` makes, that verbs, the `update-ref` shape, the `.worktrees` parent check and the opt-in are unchanged, and that the line references are accurate.
