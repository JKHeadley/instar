# Side-Effects Review — Project Momentum step 1, slice S5 (typed checks and the command runner)

**Version / slug:** `project-momentum-s5-commands`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `required (runs commands on the host); see Second-pass review below`

## Summary of the change

This is slice S5 of docs/specs/project-momentum-registry-additions.md §5.2, built on S4. The upgrade note lists the files. Tier 2, because it executes commands on the host, inside or outside a sandbox. It is dark behind `projectMomentum.enabled`, which is read live.

## Decision-point inventory

- **May this command run?** An invariant over an enumerable domain: an allowlist of four tools in exact shapes, plus a short per-tool flag list. Everything else is refused. A refusal is couldn't-check, never a failed check.
- **Did the check pass?** Exit 0 from a sandboxed run this server performed, bound to the hash of the tested artifact's real path. For a test run, a JSON reporter must also show more than zero tests and no failures.
- **Which machine runs it?** The origin machine, with ownership checked before and after the run.

## 1. Over-block

- Only vitest, jest, tsc and eslint can be command checks. Everything else is refused: other runners, scripts, make, version control and so on. A project that needs another kind of proof uses a read-only check (PR merged, CI green), or adds its tool to the allowlist in a reviewed change.
- No flags outside the short list: no config, root or directory overrides, no pass-with-no-tests, no fix or watch modes.
- Every check needs the sandbox runtime. Where it isn't installed, every command check is couldn't-check.
- A working directory that is or contains the agent home is refused. Many of Echo's own sessions work there, so their command checks are couldn't-check. Work in a worktree instead.
- App conversations can't run command checks yet.

## 2. Under-block

- **The test code itself is project code.** A test file the session wrote runs inside the sandbox. The sandbox denies reads of home, the agent home and credential paths, and allows writes only to the tree (never its .git, .claude or .instar) and a temp directory. A test can still pass dishonestly (for example `expect(true)`); the judge's check acceptance is the guard there.
- **The output scrubber is pattern-based.** The tail is clamped to 2,000 characters before it is replicated.
- **The semaphore's own degraded mode** (`fail-open-admit`, when its bookkeeping fails) admits a run without a slot.
- **Test filters can widen a run.** A named test file is a substring filter to vitest and a regex to jest, so the run can include other files whose names contain it. That is harmless for safety, but the reported count can cover more than the named files.
- **A borrowed `node_modules` is refused.** A tree whose `node_modules` is a symlink to another checkout makes the tool resolve outside the tree's own `node_modules`, so the check is couldn't-check (`tool-not-installed`). This is the safe side, not a bug.

## 3. Level-of-abstraction fit

The runner reuses the feedback executor's sandbox runtime and confinement policy, the host test-runner semaphore, the credential scrubber and the session ownership registry. The allowlist policy is new, because no TypeScript command classifier exists. It is far stricter than the autonomous real check's bash denylist.

## 4. Signal vs authority compliance

The policy holds blocking authority over an enumerable domain, and its failure direction is safe: a refusal is couldn't-check. Check results are evidence for the judge's done ruling; nothing marks a node done here.

## 5. Interactions

- **Test slots:** every run asks for a semaphore slot. Up to 5 test files use the targeted lane, the default limit; more use the suite lane. A refused or timed-out acquisition is couldn't-check and doesn't count toward the streak.
- **Cadence:** the runner floor is 30 minutes per node, with one run in flight per node revision. A durable `started` record precedes each run.
- **Ticks and backoff:** the check service ticks every 3 minutes. Couldn't-check backs off from 30 minutes, doubling, to a day. A check with no reader is written once per revision. Read-only checks write only terminal readings.
- **Rerun requests** are kept until the node is due, capped at 50 per conversation, and only for nodes in the project's own tree.
- **The judge (S4)** ignores couldn't-check and `started` records.

## 6. External surfaces

- Two new POST routes, off by default, needing the session's bind token.
- Host commands run while the feature is on, under the floors above.
- A machine-local file per project under `.instar/project-momentum/env-allowlists/`, named by a hash of the conversation key, mode 0600, holding variable names only. It is never replicated.

## 7. Multi-machine posture

Unified, with execution locality. Results are replicated `check-result` records. A command runs only on the machine that wrote the node revision. Its schedule is a pure function of replicated data, so no machine needs another to send it a run. Read-only checks run on the lease holder. After a conversation moves, the old origin's runs end couldn't-check (not the owner) until the session now bound on the new machine writes the next node revision, which moves the check there, as §5.2 says.

- machine-local-justification: physical-credential-locality. The environment allowlist names variables in this machine's own environment, and the values are read on this machine at run time. A copy elsewhere would name variables that machine may not have.

## 8. Rollback cost

Dark by default. Turning `projectMomentum.enabled` off stops new runs at the next tick. Reverting the code removes it. The allowlist files are inert.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 18:01 PT, reviewing the uncommitted S5 tree.

First verdict: Concern raised (critical). For unsandboxed Claude Code sessions, the policy was a bypassable denylist: version-control force pushes through a directory flag, a program wrapper that runs removal, configured aliases that run a shell, a token print, and npx fetching an outside package all passed. A pass-with-no-tests flag, or a filter that matched nothing, recorded a pass with zero tests run.

Resolution: the policy is rewritten as an allowlist of exact command shapes. Every check is sandboxed, with no unsandboxed path at all. Each finding is handled:
1. The allowlist.
2. A JSON reporter and a test count are required for a pass.
3. No npx flags, and the binary only from the tree's own node_modules.
4. Real paths for every path and the artifact.
5. No framework or cwd guessing.
6. The agent home is refused as a workspace.
7. A request inside the floor is kept.
8. Couldn't-check backoff, and no-reader recorded once.
9. The claims in this artifact are corrected.
10. Package managers are refused outright.
11. Auth failures are recognised only from known tool lines with no test report.
12. Hashed allowlist file names, with a random temp suffix.
13. Requests only for nodes in the project's tree, capped per conversation.
14. A durable `started` marker.
15. A moved conversation is documented in §7, per §5.2.

Second verdict (18:10 PT, same reviewer, fresh read with a 22-command probe): every critical and major finding is fixed, and nothing new is above minor. Concur with the review.

Its minor notes, handled after that verdict:
1. **The test count** is now read only from the runner's report file in the check's own temp dir (`--outputFile`), never from console output a test could print. Tested.
2. **The artifact is hashed before and after the run;** a change is couldn't-check (`artifact-changed-during-run`). Tested.
3. **Stale wording:** the runtime header and the spec's §5.2 sentence about unsandboxed Claude runs are corrected.
4. **Wider test filters** and **5. borrowed node_modules** are now in §2.
6. **"Asks for a slot"** is the wording throughout, and the degraded mode is stated.

Concur with the review

Third verdict (18:13 PT, same reviewer, delta read): all five fixes are in the tree.
- `--outputFile` is valid with vitest's `--reporter=json` (it is in this repo's vitest 2.1.9 `--help`) and with jest's `--json`.
- The report file in the run's own temp directory is sound: it is unique per run, read with `lstat` as a regular file only, and removed in `finally`.

Residual note, accepted: a test or a global teardown could overwrite the report with a fake count, since the sandbox can write to its temp directory. That is the same deliberate-gaming class as a session writing a trivial test. The judge's check acceptance and its later review are the guard there.

Concur with the review
