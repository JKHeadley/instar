# Side-Effects Review — The recovery-installation suites build each distinct runtime slot once per file

**Version / slug:** `recovery-fixture-setup`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** see the Second-pass review section
**Change class:** no-behaviour-change — test fixtures only: the four recovery-installation suites build each distinct recovery runtime slot once per file and give later byte-identical requests their own verified copy, no shipped file changes

This is a Tier 1 change: test files and one test helper, reversible by a revert. No file under `src/` changes.

## Summary of the change

The four recovery-installation suites (`tests/integration/recovery-installation-lifecycle.test.ts`, `-control-lifecycle`, `-update-lifecycle`, `-refusal-lifecycle`) give every test a fresh temp directory and prepare a recovery runtime slot in it. Preparing a slot copies the module graph and packages, copies Node, cold-starts the copied Node as a smoke check and hashes every file twice. The inputs were byte-identical from test to test, so the same slot was rebuilt each time: 23 real builds for 9 distinct slots across the four files (refusal 6 for 1, update 6 for 3, control 6 for 2, lifecycle 5 for 3; counted from source).

A new test helper, `tests/helpers/recoverySlotReuse.ts`, sits inside the suites' existing `prepareRecoveryRuntimeSlot` wrapper:

- The first request for an input runs the real builder exactly as before (owned interpreter, real smoke start), then copies the finished slot into a template folder owned by the helper.
- A later request for the same input copies the template into the requesting test's own slot folder and then calls production's `prepareRecoveryRuntimeSlot` on that slot's entrypoint. That is production's existing path for an already-installed slot (`src/recovery/RecoveryRuntimeSlot.ts:89-92`): it checks ownership and the manifest and re-hashes every file.
- "Same input" is a SHA-256 over every file under the staged source root, the interpreter's bytes and the entrypoint path. A `node_modules` link is keyed by its target path.
- Equal bytes are not enough to be served a copy. Before every reuse the helper checks again, against production's own rule (`owned` and `copy`, `src/recovery/RecoveryRuntimeSlot.ts:28`, `:102-103`), every source file the built slot's manifest lists: the module graph and `package.json` under the staged root, the interpreter (its real path), and each package file, read from the one folder its package can have come from (see the next point). Each must be a regular file of the recorded size, owned by this user or root, and not writable by group or others. Any miss, or any package that cannot be found again or has more than one possible source, sends the request to the real builder, so the refusal the test sees is the builder's own `recovery-runtime-source-invalid`. The check is made fresh at each request and is not part of the key: a chmod leaves the bytes equal, and the interpreter's mode and the package files sit outside what the key reads.
- The helper does not guess which copy of a package a build read. For each package name in the slot it gathers every folder that name can be found in: Node's lookup from the staged root, from each staged folder the slot took a file from, and from every package folder found that way, until nothing new turns up. Every source the builder used is in that set. Exactly one folder means only one possible source, and that folder is the one checked. Two or more (the same package at the root and nested under another package) is ambiguous, and the request goes to the real builder whether the copies look acceptable or not. The helper does not replay the builder's own resolution to pick one.

The helper also records slot work per test (`meta.slotTiming`: builds, build ms, reuses, reuse ms, split into setup and body) beside the existing `meta.phaseTiming` (setup ms, body ms), so one JSON report shows both. The timing is test-only and removable.

## Decision-point inventory

- Unknown input: real build. A build that throws records nothing, so a refusal is never served later.
- Known input, but a source file the build copied is no longer one the real builder would accept (owner, group or world write, size, or not found): real build. Nothing is cached from it, and the template stays for a later eligible request.
- Known input, but a package in the slot has more than one possible source folder: real build, every time. Reuse is only for inputs whose every package has exactly one possible source.
- Known input, state folder has no such slot: copy the template, then real full verification. If verification fails the copy is removed and the error is rethrown.
- Known input, state folder already holds the slot: real full verification of that slot as it stands. It is never replaced from the template.
- Slot root at capacity (`RECOVERY_RUNTIME_SLOT_CAPACITY`), or an entrypoint already inside a slot: always the real builder, so its refusal and its verify-only path stay real.

## 1. Over-block

None. Nothing is refused that was accepted before; a damaged template fails the test loudly instead of being rebuilt around.

## 2. Under-block

The risk is a test passing on shared or stale state. It is closed three ways: every test gets its own copy (never the template, never another test's folder); only the slot folder is copied (no config, no sibling slot, no admission state); and every copy passes production's full-content verification before use. `tests/unit/recovery-slot-reuse.test.ts` proves mutation isolation, rebuild on any changed input, no caching of a refused build and no carry-over of updated state, using the real verifier.

A second risk was found in review (Throughput's hold on tree 60d956c9): the key is bytes plus the executable bit, so a source made group- or world-writable with the same bytes got a copied slot although the real builder refuses it. It is closed by the fresh eligibility check above. The regression test makes an entrypoint, a bundle file and `package.json` group- or world-writable with unchanged bytes and executable bit, shows the key is unchanged, and passes production's own `prepareRecoveryRuntimeSlot` as the builder: the call throws `recovery-runtime-source-invalid`, no slot is left, and once the mode is restored the same input is served from the template again. A further test does the same for the interpreter and for a package file (the builder is asked instead of a copy being served), and for a package file whose size changed.

A third risk was found in review (Throughput's hold on tree 13fe3d12): with a package of the same shape at the root and nested under another package, the check matched a slot package to the first folder that held files of the recorded sizes. That could be the acceptable root copy while the nested copy, the one production really copies, was writable by group or others; a copied slot would then stand in for the builder's refusal. It is closed by the one-possible-source rule above. The regression test builds a root `dep` and an `outer/node_modules/dep` with identical file sizes, makes the nested `index.js` world-writable with the root copy untouched, shows the key is unchanged, and passes production's own `prepareRecoveryRuntimeSlot` as the builder: the call throws `recovery-runtime-source-invalid` from the nested source and no slot is left. With the mode restored the builder is still asked, because the ambiguity remains. A second test keeps reuse for a nested package that exists in only one place, shows the nested file's mode is the one read, and shows that a second copy appearing at the root ends reuse.

What the tests do not reach: a source owned by another user (a test cannot chown without root; the uid comparison is the same expression as production's), and production's own refusal of a writable interpreter, which reads `process.execPath` and so can only happen inside the suites' child build.

Two real builder side effects do not happen on a reuse: the capacity check (kept real by sending a full root to the builder) and the short-lived allocation record in the admission store. No test in the four suites asserts on either; the admission store is opened again by `RecoveryEnrollment.prepare` straight after (`src/recovery/RecoveryEnrollment.ts:106`).

One assumption, now narrower: the bytes of installed packages behind the `node_modules` link do not change, at equal size, while one test file runs. The link target is part of the key and the package contents are not hashed, but each package file the slot was built from is checked for owner, mode and size before every reuse. Two reachable copies of one package no longer reach this check at all: that input always goes to the real builder. The gathering follows the `node_modules` folder walk only; a package reached some other way (a `NODE_PATH` entry, which the suites' child build sets empty) would not be found, and not found means the real builder.

## 3. Level-of-abstraction fit

The reuse lives at the one boundary the suites already replace (the `prepareRecoveryRuntimeSlot` mock), so the code under test (`RecoveryEnrollment`, `RecoveryInstallation`, `LaunchdRecoveryControl`, slot verification) is unchanged and unaware.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: test fixtures only; no signal or authority changes.

## 4b. Judgment-point check

None added.

## 5. Interactions

Each of the four files keeps its own helper instance (Vitest gives each file its own module graph), so nothing is shared across files or workers. The helper removes its template folder in `afterAll`. `tests/integration/recovery-runtime-slot.test.ts` and the unit tests that call the real builder are not changed.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine. The checked-in npm lockfile gives each of the 46 packages the recovery slot takes (from `better-sqlite3` and `ssh2`) exactly one copy, so the suites keep their reuse on an npm install; an install layout with two reachable copies of one of them would show as zero reuses in the booked count, not as a wrong pass. On a filesystem without copy-on-write the copies are plain copies, which is still less work than a build.

## 8. Rollback cost

Revert the commit. To switch only the reuse off, make the mocked `prepareRecoveryRuntimeSlot` call `build` directly.

## Evidence

Studio run `9ef2bd8039d0fb5e81f3776aba7479a7` (head 4729b502, finished 2026-12-12 00:13 PST): the refusal, update and control files took 259.8 s, 189.0 s and 154.3 s (three of the four slowest files in the run) and the lifecycle file 97.8 s. The split between setup and body in that run is inferred from source, not measured, and this car has no paired Studio or M5 timing. Mini runs 644 and 650 passed concurrently with identical names and outcomes for all 17 recovery cases. The four file spans totaled 78.93 s on the baseline and 57.62 s on the candidate. The candidate recorded nine builds and 14 verified reuses. Whole-screen time was 8m 56s and 8m 36s respectively. These measurements describe the shared-load Mini pair.

## Conclusion

Each distinct slot is still really built and smoke-started once per file, every test still has its own writable slot, and every slot a test uses has passed production's full verification. Only the repeat builds of identical inputs go.


## Seen before

Searched: recovery installation slow setup | recovery runtime slot build per test (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-11 merged #4591 (the tests that run the real recovery slot builder allow 90 seconds for it); 2026-12-12 the test-line team's recovery-fixture handoff records (three passes, this change)
Differs: #4591 gave the real slot build more time; this change builds each distinct slot once per file and gives later byte-identical requests their own verified copy, so most of that time is not spent.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change: non-author concurrence on source tree 36635f4a51d5b45385ff3cdea619347b541c27fb. Re-applied unchanged on main 62c15b6d (13 Dec 2026): the six test files are byte-equal to that tree, and src/recovery has not changed on main since its base 325b8f50.
