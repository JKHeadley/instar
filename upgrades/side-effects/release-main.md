# Keep a running check across a stable release

**Change class:** correction — corrects: observed: the version commit after a stable release retired a running change and queued another full main check — surface: verification queue, main health and merge handoff

## Decision-point inventory

The coordinator compares the direct parent and complete release delta at retirement and main scheduling. At handoff it verifies the same edits on the proposed merge with the exact tested change.

## 1. Over-block

A missing tree, incomplete preview or changed release format costs a normal verification. A release with a conflicting edit cannot use the old result.

## 2. Under-block

The bot name and subject alone prove no content. The two package blobs must match the expected version substitution byte for byte. Only a new version guide and removal of pending Markdown notes are allowed beside them. The merge preview must reproduce each old and new blob on the same path.

## 3. Level-of-abstraction fit

The repository reader checks immutable Git objects. The coordinator retains responsibility for identity, lease, scheduling and health.

## 4. Signal vs authority compliance

The release subject selects an evidence check. It cannot override a changed base, an expired baseline, an unhealthy parent or any merge policy. Git authorship identifies a format and is not a signature.

## 5. Interactions

Existing independent checks remain due. The verifier never rewrites a tested record or claims an equal tree. GitHub reads add latency only to the release proof and preview check.

## 6. External surfaces

The audit names the kept attempt, release credit and preview comparison. There is no new operator setting.

## 7. Multi-machine posture

The current lease holder applies the existing local coverage requirements. No new receipt is trusted across a restart.

## 8. Rollback cost

Revert this change. No state migration is needed.

## Seen before

- **Searched:** The verifier journal, release workflow and main coverage rules.
- **Found:** On 2026-12-15 release 1.3.2216 changed 568 paths. The running check of pull request 4730 was retired and the new main lacked an associated pull request.
- **Differs:** Complete tree comparisons now cover releases larger than a commit response. The proposed merge must carry the same release edits.

## Self-action

A refused proof leaves ordinary scheduling and the existing fresh verification path in charge.

## Second-pass review

**Reviewer:** Studio Turns and Jobs and Projects, non-authors, concurred on the code through 46a9f130.

Jobs and Projects found that a release seen during its parent check could leave health on the parent. Both completion orders now use the same guarded health update. The late parent test checks that only the actual run sets the baseline time.
