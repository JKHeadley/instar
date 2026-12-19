# Side-Effects Review — One Retry of the Code-Owner GitHub Reads

**Version / slug:** green-pr-automerge-codeowners-read-retry
**Date:** 2026-12-18
**Author:** Echo, Small Failures
**Second-pass reviewer:** Scaling the Test Line (non-author)
**Change class:** correction — corrects: observed: on 18 Dec 2026 #4759 passed on current main at 21:31:54 PT and its hand-off answered code-owners-unverifiable at 21:32:07 because a single GitHub read of CODEOWNERS or the PR file list failed once, so the PR waited a watcher pass and the M5 run in flight was spent on a base about to move — surface: merge watcher code-owner check (greenPrAutomergeWiring codeOwnedPaths)

## Summary of the change

Tier 1. `codeOwnedPaths` in `src/monitoring/greenPrAutomergeWiring.ts` reads two things from GitHub: the CODEOWNERS file at the pull request's base, and the pull request's changed files. Before this change, any failed read answered "cannot tell" (`unverifiable`). The hand-off then left a passing pull request waiting for the watcher's next pass. A local `readTwice` helper now gives each of the two reads one more try. A read that succeeds, or a CODEOWNERS answer of HTTP 404, is used at once. Any other failure is read exactly once more. Two failures answer `unverifiable` exactly as before.

## Decision-point inventory

- `codeOwnedPaths` CODEOWNERS read: modified. One retry on a non-404 failure.
- `codeOwnedPaths` PR files read: modified. One retry on any failure.
- The reviews read (owner approval) and every other check in the watcher: unchanged.
- `GreenPrAutoMerger`'s use of `unverifiable` (the PR waits): unchanged.

## 1. Over-block

None added. A pull request that was verifiable stays verifiable. One that hit a single transient failure is now answered instead of left waiting.

## 2. Under-block

None. The retry repeats the identical read. It never substitutes a default, so a code-owned file is still found on the second read or the PR still waits. A 404 for CODEOWNERS meant "nothing is code-owned" before and still does. It is not retried, so the answer is unchanged.

## 3. Level-of-abstraction fit

The retry lives inside the one function that decides code ownership and covers only its two reads. The shared GitHub executor and its journal are unchanged, so other callers keep their own behaviour.

## 4. Signal vs authority compliance

The retry only lets the existing check reach an answer. It grants no merge authority. GitHub's ruleset remains the authority at merge.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment. A fixed count of at most two attempts, with the 404 rule unchanged.

## 5. Interactions

Every attempt goes through the existing read journal, so a recovered failure is still recorded. The worst-case added time is one extra GitHub call per failed read, inside a watcher pass that already makes several.

## 6. External surfaces

No new route, credential, storage format or endpoint. At most two extra GitHub API reads per hand-off, and only after a failure.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes. A PR held for two failed reads shows the same `code-owners-unverifiable` reason as before.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change: greenPrAutomergeWiring.ts is not in the hashed verifier import graph. The second-pass reviewer read the installed 1.3.2240 graph from the seven verifier roots: 99 files, none of them this one. No paired install. Each machine picks it up with its ordinary update.

## 8. Rollback cost

Revert the commit. There is no state, config or migration to undo.

## Migration parity

No agent-installed file, config default, template or hook changes.

## Unverified, stated plainly

How often a single transient read fails is not measured beyond tonight's case. The journal will show recovered failures from now on.

## Seen before

- **Searched:** upgrades/side-effects for code-owner, GitHub read retry and transient read reviews.
- **Found:** 2026-11-06 (safe-merge-ruleset-code-owner-approval), which made `codeOwnedPaths` read the owner's approval when GitHub gives no review decision.
- **Differs:** That change fixed what the check concludes from a good read. This one lets a failed read be tried once more before the check gives up.

## Second-pass review

**Reviewer:** Scaling the Test Line, 18 December 2026. Review 3a64198f verified diff 70c8d25b and the commit message b195c52a, and checked the test fake against 5ac5911d. Both reads stop after at most two attempts. The helper skips the retry on either 404, a missing file list still fails closed, and only a missing CODEOWNERS yields empty rules. The installed import graph has no greenPrAutomergeWiring.js, so no paired install. Static review only. The focused screen (unit 1695/1695, integration 105/105, e2e 80/80, tsc 0) ran on the code-only commit eea32057.
