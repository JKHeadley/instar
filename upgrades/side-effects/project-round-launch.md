# Side-Effects Review — Project round launcher

**Version / slug:** project-round-launch
**Date:** 2026-11-24
**Author:** echo
**Second-pass reviewer:** independent launcher review

## Summary of the change

Tier 1 scoped bug fix. Project rounds use the existing conversation profile and SessionManager policy. The project's latest child result records the framework, model, actual exit code or signal, and a local diagnostic reference. The worktree retains the existing round loop and owner approval rules.

## Decision-point inventory

- Read the project conversation profile or the agent defaults.
- Use existing SessionManager billing, account placement, model compatibility and framework restrictions.
- Before starting the child, recheck the round's halt marker, membership and observed versions.
- Keep bounded scrubbed stderr on the runner and attach only the matching direct local read.

## 1. Over-block

Claude profiles whose policy requires an interactive session receive a start failure because the round requires a direct child. The prior invocation used an unsupported Claude option. The runner also refuses Grok inside the Instar source tree under the existing SessionManager policy.

## 2. Under-block

The diagnostic cannot recover output already discarded by an older executor. stderr may be empty even for a failed child. The latest complete capture is available on the runner; an incomplete capture carries a withheld indicator. A lost local file leaves the structured outcome readable.

## 3. Level-of-abstraction fit

The project runner owns a detached child, its stop conditions and merge verification. SessionManager supplies the launch. The authenticated project detail uses the existing project record.

## 4. Signal vs authority compliance

The new child result describes the process. It cannot change project approvals or satisfy the separate requirements for completing an item.

## 4b. Judgment-point check

There is no new authorization judgment. Routing follows the configured profile and existing launcher policy.

## 5. Interactions

Existing round locks, ownership checks, retry bounds and the git merge verifier remain. A real process fixture exercises the normal command, account and child exit paths.

## 6. External surfaces

The authenticated project detail adds child result data. Direct local reads can join stderr from a private file. Forwarded reads receive the structured result only.

## 6b. Operator-surface quality

The record distinguishes a process that did not start from one that started and exited. It names the selected framework/model and offers the existing project detail as the place to investigate.

## 7. Multi-machine posture

The structured result and its unique diagnostic reference use the existing project record. The local stderr is written with mode 0600 into the existing GitSync-excluded logs root. The diagnostic may carry local credential or path details, so it remains on the runner. The verifier neither stores nor forwards that text.

## 8. Rollback cost

The record fields are optional. The earlier software ignores them. A rollback removes projection of local diagnostics. No persistent setting, migration or launch authorization is added.

## Conclusion

Run the targeted unit, HTTP and scheduled lifecycle checks before handing the patch to release verification.

## Second-pass review

**Reviewer:** echo-pipeline-strategy (the Pipeline Strategy session, independent and read-only), CONCUR on 2026-11-28 at staged tree `456a775259e5b84278e3c9e27641bc11b42daf3c`, subject to the focused tests passing. On the current staged tree `63af7120f2095143663201d5efb85783b498b57f` (the same change after a main merge), `tests/unit/ProjectRoundExecution.test.ts` passes 20 of 20 (Studio, 2026-11-28 21:22 PT). The integration and e2e files listed below run in the verify lanes.

See the independent source inspection on the launcher-only worktree.

**Repair-lane second pass (2026-11-28):** echo-pipeline-strategy, CONCUR at staged tree `456a775259e5b84278e3c9e27641bc11b42daf3c`, subject to the focused tests passing. The engine profile is now resolved from the same project snapshot that gates the launch, so a re-link during preparation re-resolves on the retry. Covered by the unit test "a rebind during launch preparation re-resolves the engine from the new linked topic". A follow-up that does not block this PR: `targetRepoPath` is still read once per round.

## Evidence pointers

- tests/unit/ProjectRoundExecution.test.ts
- tests/integration/projects-api.test.ts
- tests/e2e/project-round-executor-alive.test.ts

## Class-Closure Declaration

The unbounded-self-action class does not apply to the changed launch preparation and diagnostics. They belong to one invocation of an already-authorized round and create no new retry trigger. The existing child retry loop keeps its finite maxResumeAttempts cap, covered by the executor's nonzero-exit test.

## December 4 conflict and account-pinning repair

The conflict was in the framework imports. The resolution retains the Antigravity import from main and the project round's Claude and framework resolver imports. The earlier head lacked the account safeguards in the repair handoff. The direct round now supplies its resolved model to the existing Codex placement policy and uses the same file-backed settings and live lease check as the regular headless launcher. A pinned Claude round uses its selected login home and clears the environment credentials and base URL that could override that login. Regular Claude callers still use their existing configured and inherited credentials.

The existing project owner and version checks precede the synchronous lease check and child launch. When a project is rebound during preparation, the retry resolves the new topic and the stale prepared child never starts. A changed or expired Codex lease causes a recorded start failure. Without a subscription lease, the direct Codex path keeps its previous launch settings. The local Codex provider still bypasses subscription selection. The tests use synthetic credentials and process fixtures and establish the arguments, environment and launch conditions. Actual Claude credential precedence is outside the fixture's proof scope.

The existing account selector supplies the decision. The round owns its child process, and the project record still owns the round. The repair adds no new account authority, retry loop, or persistent state. Placement uses the credential home on the machine running the round. A code revert restores the preceding launcher behavior without data migration.


The poller now waits for a successful version-checked bookkeeping write before dispatch. The executor checks the preflight owner and repository at entry and before spawn, including the legacy ownerless state. A change of owner or repository cannot reuse an old launch admission. This constrains future local starts and leaves the existing cross-machine project record and lock in charge. New background project work uses the same routine placement policy whether a person schedules the round or the scheduler advances it automatically. The pinned Claude guard removes competing inherited settings. The fixture does not characterize any credentials or helpers configured inside the selected CLI home.

The rule-test correction distinguishes ordinary absence from operational failures. A competing version-checked write still suppresses launch normally. Other bookkeeping failures report a structured error and close admission for that attempt. A missing local diagnostic is expected on another machine. A read or parse failure reports only the structured error and preserves the project's existing outcome, without including the local diagnostic contents or path.
