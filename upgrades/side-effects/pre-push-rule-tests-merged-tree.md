# Side-Effects Review — pre-push rule tests run main's list on the merged tree and fail closed

**Version / slug:** `pre-push-rule-tests-merged-tree`
**Date:** `2026-12-07`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent, concurred in round 3 (see Second-pass review)`

## Summary of the change

- `scripts/pre-push-rule-tests.mjs` (runs before a push, beside the smoke tier):
  - **Picks the canonical main as the merge target**: the remote whose fetch URL is github.com/JKHeadley/instar (`pickCanonicalRemote`), never a fork's main, which can be months old. Without such a remote it falls back to `resolvePrePushBase` with a warning. It fetches the target first; a failed fetch only warns.
  - **Judges the commits being pushed**: it reads the hook's stdin refs, skips deletions, and checks each pushed commit. With no stdin it checks HEAD.
  - **Builds the merged tree** with `git merge-tree --write-tree HEAD <base>`. A conflict refuses the push ("no longer merges cleanly; rebase").
  - **Reads the rule list** from main and from the branch (`unionRuleTestLists`), and keeps the files that exist in the merged tree.
  - **Runs the listed tests on the merged tree**: in place when the merged tree equals the branch's tree, otherwise in a temporary detached checkout of a temporary commit of that tree (`git commit-tree`). `node_modules` is linked from the repository or the nearest folder above it that has `node_modules/.bin/vitest`; agent worktrees share their parent's. In a `finally`, the folder is removed and only this checkout's own worktree registration is deleted (no repository-wide `git worktree prune`). The test process runs with `INSTAR_RULE_TESTS_NO_BUILD=1`, which makes `tests/setup/build-dist.globalSetup.ts` skip the dist and registry build: the listed tests import TypeScript source and read files as text.
  - **Fails closed:** a missing or unusable list, an unreadable base, a merge-tree error (with a shallow-clone hint for unrelated histories), no `node_modules` with vitest, an exception while preparing the checkout, and a runner that stops without naming a failed file all refuse the push with the reason. Before, each of these printed a warning and let the push go. `INSTAR_PRE_PUSH_RULES_SKIP=1` remains the deliberate opt-out.
- `scripts/lib/rule-tests.mjs`: new pure `unionRuleTestLists({ baseText, headText, exists })`.
- `docs/specs/pre-push-rule-tests.eli16.md`: the safeguards section is rewritten for the new behaviour, and the "known limit" is closed.
- `tests/setup/build-dist.globalSetup.ts`: returns early when `INSTAR_RULE_TESTS_NO_BUILD=1`.
- Tests: the unit wiring test now asserts fail-closed instead of fail-open, plus `unionRuleTestLists` and `pickCanonicalRemote` cases. A new integration test drives the real runner in a temporary git repository with a stand-in `npx`.

Why: Justin's target on 7 Dec 2026 (13:02) is non-passing full runs under 10 percent by Friday. Pipeline Strategy's table (`.instar/reports/pipeline-strategy/daily/2026-12-07-rule-enrollment.tsv`) shows 25 verify runs from 3 to 5 Dec that failed a listed rule although this check existed:
- in 20, the source head did not carry the rule's enrollment;
- of the 5 that did, 4 were 1 to 88 commits behind their verify base (measured with `git merge-base`);
- #4282 was level with its base, so its check either did not run or ended without a result, and the old runner let that through.

The Chief assigned the repair to Small Failures (a55cfd6a).

## Decision-point inventory

One gate changes: the pre-push rule check. It now refuses a push in four more situations (no usable list, unreadable base, a merge-tree error, no result) and one new one (the branch conflicts with main). It refuses for a failing rule exactly as before, now judged on the merged tree.

## 1. Over-block

- **Offline push:** the fetch fails, the check warns and uses the local main. That is not a block.
- **A branch that conflicts with main is now refused at push.** The full verify would refuse it anyway (merge conflict), so this is the same verdict 20 minutes earlier. It can block pushing a work-in-progress branch to share it; the logged opt-out covers that.
- **A runner that cannot start** now blocks. A missing install (no `node_modules/.bin/vitest` in the repository or any folder above it) is named; the message says to run npm install. A worktree that shares its parent's `node_modules` is the normal layout here (198 of 444 Echo worktrees), and is handled. This is the deliberate trade the Chief asked for: a check that cannot answer must not pass.
- **A shallow clone** whose merge base is cut off is refused with a hint to unshallow or rebase. All 300 local branches checked have a merge base with JKHeadley/main today.

## 2. Under-block

- A push with `INSTAR_PRE_PUSH_SKIP=1`, `INSTAR_PRE_PUSH_RULES_SKIP=1` or `--no-verify` still skips everything. The Laptop publishers unset only `INSTAR_PRE_PUSH_SKIP`; that is reported to their owner and not changed here.
- `INSTAR_PRE_PUSH_FULL=1` runs the full push suite on the branch tree, not the merged tree (unchanged).
- A repository with no remote pointing at github.com/JKHeadley/instar falls back to the old base choice, with a printed warning.
- In place, the tests see the working tree, uncommitted edits included (as before). A merged run sees committed content only.
- A rule test that one day needs `dist` would fail by name under the no-build switch, never pass silently.
- Main moving between the push and the verify is still possible; the window shrinks from "since the branch was cut" to "since the push".

## 3. Level-of-abstraction fit

The same script and hook point as before. The merge logic uses git plumbing only, with no checkout of the author's working tree.

## 4. Signal vs authority compliance

The pre-push check is a local gate on the author's own push. The full verify remains the merge authority. This change makes the local gate agree with it more often and stops it approving by silence.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment: the checks are deterministic.

## 5. Interactions

- **Cost:** one `git fetch` of main (bounded at 30 s), one `merge-tree`. When the branch is behind main, which is nearly every push, also one temporary checkout of the merged tree: about 320 MB written and about 6 s (the reviewer's measurement), removed afterwards. No `tsc` runs there, because of the no-build switch. Without that switch the push setup would have run a whole `tsc` build in every such checkout, an unbooked heavy load the first draft missed.
- **Temporary objects:** one dangling commit per behind-main push. It is unreferenced and collected by git gc.
- **Concurrency:** each run uses its own `mkdtemp` folder and its own worktree registration, and removes only that registration. Two pushes in different worktrees do not collide, and no other worktree's registration is touched.
- **The smoke tier** is unchanged and still runs on the branch tree.

## 6. External surfaces

None: developer push path only. No agent runtime code changes. No route, config or migration.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface. Messages go to the author's terminal at push, in plain words, with the fix and the opt-out.

## 6c. Delight the user (Delight the User standard)

No screen changes.

- Screenshots: no visible change — a developer push-time script; nothing a person sees in the product moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local by design.** It runs on whichever machine pushes, against that machine's checkout. No state is kept.

## 8. Rollback cost

Revert the commit. The old fail-open runner comes back; nothing else depends on it.

## Conclusion

Closes the measured leak: the rule list now comes from main, rules run on the tree the verify will run, and a check without an answer no longer counts as a pass.

## Second-pass review (if required)

Round 1 (independent subagent, 7 Dec 13:19 PT): did not concur. Findings:
1. A broken `node_modules` link in the merged checkout for worktrees that share the parent's.
2. A stale fork main chosen as the merge target.
3. The cost understated, because the push setup runs a whole `tsc` in a fresh checkout.
4. Only HEAD judged, not the pushed refs.
5. A repository-wide `git worktree prune`, and uncaught exceptions.
6. No shallow-clone hint.
7. The in-place versus merged difference undocumented.

Test hygiene: `split('=')`, the outer skip variable leaking into the tests, and timeouts. All are fixed in this version and recorded above.

Round 2 (same reviewer, 13:29 PT): every round-1 fix was confirmed, from a linked worktree and through a real `git push`. The review also confirmed, by reading, that the four listed rule tests read neither dist nor the packed standards registry. It did not concur, narrowly, on one new defect and three low ones:
- An annotated-tag push was refused. The tag object was passed to commit-tree. Fixed: each pushed SHA is peeled to its commit and de-duplicated, with an integration case for a branch plus its tag.
- A relative `gitdir` (worktree.useRelativePaths) was missed by unregister. Fixed: the path is resolved against the entry's folder.
- A folder link on Windows needs privileges. Fixed: it is now a junction.
- An empty stdin silently fell back to HEAD. Fixed: it now says so.

The reviewer's residual risk, that something in templates.ts's import graph reads a generated asset at load, would surface as a named failure, not a pass. It is covered by running the four rule tests in a fresh worktree under the no-build switch on the Mini screen. Round 3 (13:30 PT): **concur.** All four round-2 fixes were verified by reading and a hand run, including a relative gitdir reached through the /tmp to /private/tmp link. One cosmetic nit remains: a push of only non-commit tags prints the "only deletions" message.

## Evidence pointers

- `tests/integration/pre-push-rule-tests-merged.test.ts`: the real runner in a temporary repository: an enrollment that predates the branch still runs, on the merged tree; a named failure; a no-result refusal; a no-list refusal; a conflict refusal; the opt-out.
- `tests/unit/pre-push-rule-tests.test.ts`: `unionRuleTestLists` and the fail-closed wiring.
- Hand run on the Studio, 7 Dec 13:12 PT (the same three runner outcomes, temporary checkout removed each time).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. It is not a self-triggered controller.
