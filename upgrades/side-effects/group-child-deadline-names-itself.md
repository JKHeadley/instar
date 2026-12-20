# Side-Effects Review — Group: a fired child-process time limit names itself

**Version / slug:** `group-child-deadline-names-itself`

**Change class:** correction — corrects: observed: a child call ended by its own timeout was reported like a real failure, in main-check failures that then passed alone since 12 Dec — surface: an isolated preflight's timed-out ps read and the grok --version probe now say their timeout fired, with no timeout value changed

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/localVerify/orchestratorSeams.ts: realExec's isolated-group ps read records when it was ended by its own timeout (killedByOwnTimeout), and a non-quiescent result then carries groupReadDeadlineKilled; src/localVerify/orchestrator.ts adds the optional field to ExecResult; runFocusedPreflight.ts and runRuleTestsFirst.ts word their cleanup error through groupNotQuiescentReason; src/providers/adapters/grok-build/policy.ts words a timed-out --version probe through versionProbeFailureReason; three new unit test files | child-deadline-names-itself.md | the touched tests and the importers of the five src files through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: messages and one optional result field.

## Signal vs authority
No authority added. Every gate decides as before.

## Multi-machine posture
Per-process results and messages, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** isolation-passed main-check failures since 12 Dec, child-process time limits of 5 s or less in src, deadlineKilled
- **Found:** three main-check failures on 19 Dec 2026 in two test files, each passing alone when isolated: realExecPreflight twice (first isolated 14:30 PT on main 432c2155 and 15:26 PT on a613b1fc) and grok-build-adapter-policy once (15:27 PT on a613b1fc); these are isolation times, not exact failure times; deadlineKilled already names realExec's own deadline
- **Differs:** the group read and the Grok probe now name theirs

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. On ad9ad3ae they verified the bundle, the manifest (the dist-loaded realExecPreflight test included), parent 35f19795 and the code diff, and found that the last ps read resets the mark, ETIMEDOUT sets it, only an isolated non-quiescent result carries it, both cleanup sites still refuse, and the version probe keeps its 5 s bound and its original error fallback (72db2548). Their stated limits: source and test review only, and the signal inference is specific to this private execFile call, which has no other way to be cancelled, not a general proof of a timeout. The recut a453eda0 on c7de5a85 carries the same code diff (Ladder Operations d374b7fe), and its focused screen with the built CLI passed: unit 2790 of 2791 (one live-Claude test skipped by design), integration 145 of 145, e2e 78 of 78 (Turns 0d148353).
