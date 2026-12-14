# Side-effects review for real process and key tests

**Change class:** no-behaviour-change — only four unit files change setup, scheduling and observation of child exits

## Decision-point inventory

No runtime decision changes. The tests still exercise each shipped command guard, recovery commitment validation, holder identity checks, and the five-second minimum for the stop hook.

## 1. Over-block

The command table uses the test runner's concurrency limit. Each row has a private project and its own environment. A child that fails to start, times out or dies by signal cannot return the expected numeric status. The separate timeout cases run serially. A reused process ID in the stop check can make the test fail conservatively.

## 2. Under-block

Both recovery keys use the real derivation with a common random salt and different phrases. Each case copies the buffers and generates an independent primary key, commitment, replacement key and state folder. The real lock tests require the holder to exit by SIGTERM and its process ID to disappear. The marker test checks both process disappearance and absence of the file.

## 3. Level-of-abstraction fit

The parent that checks a lock cannot collect its own dead child while polling synchronously. A worker now owns that child. The twenty contenders still run the built library in separate processes. Each must report readiness, give a result and exit successfully. The winner must remain alive until every result arrives.

## 4. Signal vs authority compliance

No authority or production signal changes. The tests inspect existing exit codes, process identity, lock contents, audit records and cryptographic decisions.

## 5. Interactions

Only the independent command table overlaps. The timing checks stay outside that table. The process tests require the same operating system facilities as before and a built copy of the lock module.

## 6. External surfaces

No external request, credential, installed file, API or permission changes. The command guard uses the existing local stand-in for GitHub.

## 7. Multi-machine posture

The Mini sample on 4d39a70b recorded about 92 seconds across the four files. Those four files were identical on 3f808b20. The sample is a baseline, not a prediction of the reduction in full-run time. Existing machines receive the tests with the repository checkout. No migration or restart is needed.

## 8. Rollback cost

Revert these four test edits and their records. No production state needs recovery.

## Seen before

The Mini report showed two 3.82-second races, a timeout case lasting 8.21 seconds and a repeated cost of about 1.42 seconds for each recovery derivation. The command table exercised many independent children in sequence.

- **Searched:** the Mini per-file report on 4d39a70b and the history of the four test files.
- **Found:** 14 Dec 2026, the Mini sample on 4d39a70b: two 3.82-second races, an 8.21-second timeout case and about 1.42 seconds per recovery derivation, about 92 seconds across the four files.
- **Differs:** the tests now wait for the observed child events instead of fixed times and reuse the recovery key fixtures, keeping every case, real timeout and real key.

## Self-action

unbounded-self-action is inapplicable. The tests run finite inputs and the runner bounds each case. No production retry or automatic action is introduced.

## Second-pass review

**Reviewer:** Small Failures (non-author), 14 Dec 08:47 PT, CONCUR on four.patch 5a589c37 on 3f808b20, tree 956651a1. The review confirmed preservation of every case, real timeouts, real keys and processes, and the new check of the signal that terminated each old holder.
