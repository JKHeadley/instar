# Side-effects review: a red Local Verify run always says why, and keeps its raw reports

**Version / slug:** `lane-report-file-level-message`
**Date:** `2026-12-05`
**Author:** `echo (Small Failures, Big Delays)`
**Tier:** `1`
**Second-pass reviewer:** `independent reviewers: CONCUR on a2d9ff7d (final-concurrence 299ccf45); the group review on 9be399a2 dissented on unbounded raw report reads, repaired in the follow-up commit (bounded regular-file reader)`
**Change class:** `Change class: correction — corrects: CMT-2811 — surface: the failure record and kept checkout of a red Local Verify run`

## Summary of the change

Studio main run 1680e43f (5 Dec 2026) failed one end-to-end file, `tests/e2e/job-launch-lifecycle.test.ts`. Its kept failure record said `"message": ""`, and the raw lane report had already been deleted with the run's temporary reports folder. Nobody could tell why the file was red, and 13 clean reruns on two machines could not reproduce it.

Two changes:
1. `parseVitestJson` (`src/localVerify/laneReport.ts`): a file that is red with no failed test and no vitest message now gets a fallback message built only from the report: its status and how its tests ended. An example is `file-level failure (status failed, no message from the reporter): 2 passed, 1 skipped`. The fallback is applied after every entry for that file is read, so a real message from any entry always wins.
2. `keepRawReports` (`src/localVerify/failureEvidence.ts`, wired in `orchestrator.ts`): a red run copies the run's raw lane and re-run reports into `<runDir>/.local-verify-reports/` of the kept failed checkout. Each file is copied only if it is at most 8 MB, all files together stay at or under 24 MB, and every copy is 0600 and write-once. This happens before the temporary reports folder is deleted. Anything left out is named in the `raw-reports-kept` log event.

Every report is read only through `readRegularBounded` (`src/localVerify/orchestratorSeams.ts`). It opens with O_NOFOLLOW and O_NONBLOCK, checks the open descriptor is a regular file, and reads at most the limit + 1 bytes. It returns the raw bytes, which are written unchanged and counted by their real length: never decoded, so a report cut inside a UTF-8 character keeps its bytes and digest. A FIFO, device, directory or symlink is skipped at once, and cleanup never waits on one. The per-file and total limits are judged on the bytes actually read, so a file that grows during the read is still caught. Without that reader, nothing is read.

## Decision-point inventory

None changed. The checks that branch on an empty message (orchestrator, clearing a file with `failed === 0`) never see a file with the fallback, because the fallback is only set when `failed > 0`. Nothing hashes or classifies the message. The copy runs inside its own try/catch after the verdict is fixed, and the kept-run bookkeeping (`keepFailed`) is unchanged.

## 1. Over-block

No issue identified: nothing gates.

## 2. Under-block

Not applicable.

## 3. Level-of-abstraction fit

The parser owns the per-file message, and the end-of-run cleanup owns what a kept checkout holds, beside the existing `.local-verify-failures.json`.

## 4. Signal vs authority compliance

Diagnostic signal only. No verdict, retry or hold reads the new text or files.

## 5. Interactions

- The isolation re-run text for a silently failing re-run now shows the fallback instead of `isolation re-run exit N`. This is display only.
- Kept runs are capped at 3 (`keepFailedWorktrees`), so the extra disk use is at most 72 MB. The copies are removed with the kept run by the existing sweep.

## 6. External surfaces

The failure record's message text, and a new folder inside the kept failed checkout on the verifying machine. The report contents are test names and failure text, which the kept checkout's own run output already holds, and they stay private to that machine (0600).

## 7. Multi-machine posture

Each verifying machine keeps its own runs; nothing is replicated.

## 8. Rollback cost

Revert the commit.

## Evidence

- Laptop, base e2c90e49 with this change, 2026-12-05 17:30: tsc clean, and 5 Local Verify unit files passed 293 of 293.
- New tests:
  - the fallback text, including the empty-results case;
  - the reporter message beats the fallback;
  - a later real message for the same file wins;
  - an unusual status is named as given;
  - a passing file stays empty;
  - the raw-report bounds and that oversized reports are named;
  - orchestrator wiring: a red run keeps the reports and a green run keeps none.
- An independent review found the same-file ordering issue, which is fixed here.
- A second group review (Pipeline, head 32a32a93 with #4215) found that decoding the bounded bytes to text and writing the text back changed a cut-off character (61 62 c3 became 61 62 ef bf bd), so the digest changed and the count was wrong. Fixed: the raw buffer is written as is and counted by its byteLength. A regression test checks the saved bytes, the digest and the count at the limit.
- The group review (Pipeline, head 9be399a2) found two problems. A path that is not a regular file was read whole and synchronously, which could stall cleanup. A file growing between its size check and its read could pass the limits. Both are fixed by the bounded reader. Tests cover a FIFO, a directory, a symlink, a missing file, growth past the cap, the room left under the total, no reader at all, and a FIFO among real run reports that does not stop the others from being kept.
