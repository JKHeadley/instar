# Side-Effects Review — A failed GitHub call or merge step says why in the journal

**Version / slug:** `github-call-failure-journal`

**Change class:** capability — ladder: not applicable: record-only journal lines on the merge path, and nothing reads them to decide, so there is no switch to stage

## What changes
- `src/monitoring/githubReadJournal.ts` (new). `classifyGitHubFailure` turns a failed call's text into a fixed category: network-timeout, network-refused, rate-limited, auth-refused, not-found, conflict, server-error, no-identity or unclassified. The text itself is never kept. `githubCallLabel` names the call without numbers, hashes, owners or query strings (for example `pr view`, `api rules/branches/main`, `api user`); a file path under `contents/` (change-controlled text, such as a trace file name) collapses to `api contents`. `GitHubReadJournal` writes `github-call-failed` with the call, category, elapsed time and the failure's number in its streak, and `github-call-recovered` on the first success after a streak, with the streak's length and span. Two wrappers add the journal to the two `gh` runners and return their answers unchanged.
- `src/monitoring/greenPrAutomergeWiring.ts`: the merge watcher's `gh` runner is wrapped (source `merge-watcher`; the lines go to the watcher's audit journal).
- `src/localVerify/localVerifyWiring.ts`: the status reconciler's and floor gate's `gh` runner is wrapped (source `local-verify`; the lines go to `logs/local-verify.jsonl`).
- `src/core/githubRuntime.ts` and `src/localVerify/reconcilerSeams.ts`: a run killed at its 30 s timeout now carries `timedOut: true` (not set for an over-long answer, which is also a kill), so a timeout is named even when gh printed nothing.
- `src/monitoring/MergeRunner.ts`: each attempt's result carries `elapsedMs` and, when it did not merge or arm, `failureCategory` from `mergeFailureCategory`:
  - past the deadline: `merge-deadline`
  - GitHub's rate limit: `rate-limited`
  - a result line with a detail: classified from it (this covers safe-merge's own failed reads, whose error text it already puts in `detail`)
  - the merge command's own failure: classified from the tail of safe-merge's stderr
  - another refusal: `policy`
  - any other error: `unclassified`
- `src/monitoring/GreenPrAutoMerger.ts`: after the bookkeeping, an attempt that did not merge or arm writes `merge-step-failed` with the outcome, category, elapsed time and the PR's attempt count. A runner or spawn throw (whose outcome carries 40 characters of the thrown text) is written as the fixed `error:runner` or `error:spawn`. The write is isolated, so a throwing sink cannot turn the attempt into `error:post-run`.
- `src/localVerify/floorGate.ts`, `StatusReconciler.ts`, `LocalVerifyService.ts`: the floor gate keeps when GitHub's settings read last worked again after a `settings-unreadable` spell. The reconciler passes that time to the hand-off retry wake, and the `merge-handoff-retry-ready` line gains `sinceSettingsReadableMs` when that recovery happened during the hand-off. This is the 221 s the Chief asked to see (#4707: settings readable 07:03:01, retry ready 07:06:42). The wait itself is unchanged.
- Tests:
  - `tests/unit/githubReadJournal.test.ts` (new): every category, the labels, streaks and recovery, the line bound, and both wrappers (unchanged answers, rethrow)
  - `mergeFailureCategory`
  - one floor-gate case and two retry cases (the 221 s replay, and the field left out when the recovery predates the hand-off)
  - two watcher cases (the merge-step line, and no line for merged or armed)

## Decision-point inventory
- None. Each line is written after the call or attempt has answered. Nothing reads the new fields or lines. No retry, wait, hold, breaker or merge decision changes; the answers the runners return are byte-identical.

## 1. Over-block
None: nothing is refused.

## 2. Under-block
Not applicable; nothing was blocked before. Limits:
- The category is a fixed regex reading of untrusted text, so an unknown wording reads `unclassified`, never a wrong verdict acted on.
- `gh` calls outside these two runners (other services) are not journaled. The admit script's reads are Throughput's change.

## 3. Level-of-abstraction fit
The two runners are the single places the service sends `gh` on the merge path (watcher and reconciler/floor gate). Wrapping them covers every call without touching each call site. The merge step's category sits in MergeRunner, which already parses safe-merge's result line.

## 4. Signal vs authority compliance
Signal only: journal lines. No authority.

## 5. Interactions
- `MergeRunResult` gains two optional fields, and the existing `detail` and `reasons` are unchanged.
- The audit rows existing tests check are unchanged: the green-pr tests filter audits by event, and the retry-ready assertions use `objectContaining`.
- The new lines add rows to the two journals only on failure or recovery.

## 6. External surfaces
Two journals gain rows with fixed categories and scrubbed call labels. No raw error text, token, URL query or PR body is written. No route changes.

## 7. Multi-machine posture
Machine-local by design: each machine journals the calls it makes itself, in its own journal; a pool reader reads each machine's journal. Nothing is replicated.

## 8. Rollback cost
Revert the files. No stored state beyond journal lines.

## Self-action
unbounded-self-action: n/a. No action is taken. Lines are bounded: per call, failures 1, 2, 3, then each power of two, and at most 64 calls tracked.

## Evidence
- Chief, 14 Dec: #4707 sat green twelve minutes and #4708 took twenty minutes to be admitted, and in each case the journals could not say why.
- Source of this member's base, Small Failures' merge re-offer revision 4 (2ae93aad, on main 3f808b20): `parseResultDetail` keeps a category only for `refused:contexts-unverifiable` and `error:pr-unreadable`. The watcher's `gh` runner and the reconciler's `buildGhRunner` return stderr to callers that drop it.
- The Compass's trace of #4707: the hand-off's retry became ready 221 s after the floor read worked again (07:03:01 to 07:06:42), waiting for a status reconciliation.

## Keyword-intent ratchet
`classifyGitHubFailure` matches gh and GitHub error text (HTTP status, rate-limit wording, network errno) against fixed patterns. The keyword-intent ratchet flags it as a text match. It is the ratchet's cleared error-signature class, like `classifyReviewFailure` and `classifyTopicSendError`: it reads only GitHub's error output, never user or peer text, and its category is written to a record-only line that no decision reads. It is added to that test's ALLOWLIST with that reason, and the offender count stays at the baseline of 1.

## Seen before

Searched: github read failure category journal | merge step failure detail | floor read errors kept (git log -S on MergeRunner.ts and floorGate.ts, main, #4709's tree, open PRs, 2026-12-14)
Found: 2026-12-11, the floor gate began keeping each failed settings read's reason for the `settings-unreadable` hold; 2026-12-14, the merge re-offer member (#4709, revision 4 is this member's base) widens MergeRunner's kept category from contexts-unverifiable to pr-unreadable
Differs: every failed call and merge step on both runners, with elapsed time and attempt number, plus the recovery line and the 221 s field

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 14 Dec 2026 08:49 PT: CONCUR on 961a2498 over cad74c02 (patch a8d17a83). The audit closure runs after initialization. The fixed runner and spawn labels, collapsed contents paths, user classification and throwing-sink isolation address the four findings of the first read. The new fields are observational, and the timing field appears only when recovery follows the hand-off's start. Source review only.

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 14 Dec 2026 09:11 PT: CONCUR on b4f1348a (tree bf34ae8a), the delta after the first screen. The allowlist entry matches the ratchet's existing error-signature class: the classifier labels GitHub failures for reporting only, and the offender count stays at the baseline of one. The revised case checks that the refusal's own audit line survives, and an escaped sink error would write post-run-error. Source unchanged from 073b740c. Static review only.
