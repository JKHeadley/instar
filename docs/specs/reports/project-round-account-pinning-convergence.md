# Project round account pinning convergence

## Cross-model review: codex-cli:gpt-6.2-astra

The installed Codex CLI reviewed all six changed spec bodies. Internal Codex reviewers covered security, adversarial behavior, integration, scalability, decision completeness, lessons, and experience fit. The conformance endpoint returned specPath escapes specsDir for each isolated-worktree request. The related-work and maturation validators passed. The initial driver lacked a dependency. An existing isolated checkout supplied the installed Codex driver and its working dependencies for the completed reviews.

## ELI10 overview

A project round should start with the model and account appropriate to the project's current conversation. The runner checks that the project still has the owner and repository that passed its normal start checks. It uses the same Codex account and login settings as the regular launcher. If a reserved account changes, the runner records a start failure. For Claude it passes the chosen login home without inherited credentials that could override it.

## Original vs Converged

The original plan focused on account settings and rechecking the project after preparation. Review found that a bookkeeping write could fail or return the old state and still dispatch. The executor could then accept a new owner as its baseline. The revised plan requires the saved scheduling markers and checks the admitted owner and repository. It distinguishes inherited Claude credentials from the CLI's own settings, and local process admission from remote changes the launching replica cannot observe.

## Iteration Summary

| Round | Material findings or challenges | Disposition |
| --- | --- | --- |
| 1 | Stale owner at executor entry, repository change during preparation, manual vs scheduled work, synchronous recheck, and an overbroad Claude claim. | Bind the preflight owner and repository, gate dispatch on bookkeeping, apply the existing routine policy to both origins of autonomous background work, and scope the authentication claim. |
| 2 | A TaskFlow write can resolve with old state. A CLI credential helper or an old verdict can outlive a launch-state change. | Require exact returned bookkeeping and cover stale readback. Bound the repair to the inherited environment and new child admission. |
| 3 | Initial selector refusal and a transient remotely observed handoff needed clear limits. | State the existing selector refusal, fresh preparation after version drift, and the edge of a local observation. |
| 4 | Continuous snapshot churn and imprecise public wording. | Document the queued head's existing retry loop with its halt check. Clarify that the safeguard runs before spawn and does not establish provider identity. |
| 5 | An explained policy refusal could qualify as successful rollout evidence. | Require a successful eligible development launch. An explained refusal shows reporting only, and an unexpected refusal holds expansion. |
| 6 | A hypothetical null Claude home and more exhaustive lease fixture coverage. | The selected-account resolver has a string return contract and falls back to the enrolled home. The shared runtime predicate already checks both lease expiries, the account, and the resolved home. Keep the independent negative account-switch proof and distinguish these source checks from a measured fixture result. |

Standards-Conformance Gate unavailable on rounds 1 through 6. It rejected the isolated path as outside its configured specs directory.

## Experience fit

The repair request asked to preserve account placement and launch ownership. The ordinary path starts a worker under the existing authority and passes the project's configured profile. When the current local owner or repository differs from admission, the old launch cannot start a worker. A stale Codex lease is reported as a start failure. A stale project admission can stop before there is a child diagnostic. The fixtures use synthetic credentials and actual local child processes. They do not verify paid provider sessions or CLI-native credential precedence. Shared verification applies to the published head.

## Proportion

Tier 2, six rounds. The credential and readiness decisions warranted independent review. The change corrects existing launcher paths.

## Left behind

- The existing version retry path checks halt on each pass and can wait on continuous record churn. The repair introduces no retry trigger.
- Local admission does not fence a process that has already started or change the owner's existing completion rules.
- CLI-native settings and configured credential helpers still apply within the selected Claude home.
- The exact focused proof covers a changed Codex account and a successful unchanged lease. The expired initial lease, expired fresh lease, and changed same-account home are checked in shared code. Separate synthetic cases were suggested by the external reviewer and are not claimed as results.
- A new process cannot start without a current admitted owner and repository in the local record. No cross-host atomicity is claimed.

## Full Findings Catalog

Round 1 integration and security independently identified the handoff race and stale target. The external reviewer challenged the project check order and exclusive account wording. The code retains project checks and runs the synchronous selector in the same event-loop turn before spawn.

Round 2 traced a resolved TaskFlow write to its authoritative returned projection. The poller requires the exact saved version, consumed marker, incremented count, owner, and repository. The external reviewer challenged the CLI helper case. The fix is deliberately limited to inherited credentials.

Round 3 security and integration concurred on exact source tree 4ac2a238. The external reviewer asked about the sequence of owner changes and initial selector outcomes. The spec describes the normal refusal and how version drift discards the prepared child before a retry. It excludes unseen remote transitions.

Round 4 internal review found no remaining design change within this launch boundary. The external reviewer asked for a cycle counter in the pre-existing version mismatch branch. That behavior is inherited, checks halt on each pass, and neither sends nor starts additional work during the mismatch. It is recorded as a known limit.

Round 5 distinguished rejection reporting from successful rollout observation. The final criterion requires a successful eligible development launch in addition to test receipts.

Round 6 independently verified the exact spec digest, four frontloaded decisions, zero cheap tags, zero contested or open operator decisions, and the two shared helper call sites. The external reviewer posited a resolver result without a config home. The existing typed selector requires an enrolled home and the local credential gate returns it as fallback. Neither the pool selection nor the placement home resolver introduces an absent-home result. The external reviewer also asked for independent synthetic cases for each clause of the lease comparison. Those are evidence breadth requests and do not change the runtime behavior already checked in source.

related-work-review-sha256: 913719fef2cf7161e3383bf3a537f41ed79e87e64b82df322a0989bf4d1cabe4

The final internal read confirmed that normalizing the decision table header and adding explicit basis and source references did not change the reviewed design.

## Publication rule readback

The first dry push surfaced the ladder field's exact required spelling and unreported fallbacks in project-round bookkeeping and diagnostic reads. The ladder spelling now follows the rule parser with no change to rollout. Unexpected failures report a structured error through the existing degradation reporter. A normal version mismatch still refuses dispatch and a missing optional local diagnostic still returns no output. The repository's fallback classifier finds no additional entries in changed runtime files on the corrected source.

## Convergence verdict

Six rounds completed. The final read left no in-scope runtime design change. Publication still requires exact focused verification and the normal precheck, commit and push gates.
