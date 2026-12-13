# Side-Effects Review — local verify keeps the output of every failed process on a red run

**Version / slug:** `local-verify-failure-diagnostics`
**Date:** `2026-12-13`
**Author:** `Echo (Project Momentum rebuild helper for PR #3739)`
**Second-pass reviewer:** Project Momentum (Codex)

**Change class:** capability — ladder: not applicable: the change keeps masked process output in the local verifier's private failure file and masks credentials in a build or lint failure reason, and neither decides a verdict or a merge, so there is no switched-off behaviour to stage
**Side effects:** upgrades/side-effects/local-verify-failure-diagnostics.md (this file): credential masking of new process output and labels, named failures kept ahead of process output, no verdict change

## Seen before

Searched: origin/main history of src/localVerify/failureEvidence.ts and orchestrator.ts for failure evidence, raw reports and process output (git log, git grep captureUnitExit/keepRawReports), and open PR #3739
Found: PR #3739 (opened 2026-11-24, head bf8a2dd1) proposed this with masking and parsed report diagnostics; #4563 (2026-12-10) landed raw lane-report copies (`.local-verify-reports/`) and a unit-lane-only process exit tail (`captureUnitExit`) plus full unit transcripts
Differs: main already carries #3739's report and reporter-file evidence (the raw files are copied whole), so this rebuild carries only the missing part: the output tail of failed npm ci, build/lint, non-unit lane and re-run processes, masked for credentials (revision r1, after Momentum's hold on c87523e4: the first rebuild left that new output unmasked and let it push out named failures; revision r2, after Momentum's hold on 17f97b90: incomplete and oversized private key blocks could still pass the shared scrubber, which matches only a complete pair with a body of at most 8192 characters; revision r3, after Momentum's hold on eec014ed: a block whose BEGIN fell before the 32 KB window cut and whose END never came showed neither marker in the window and was kept, revision r4, after Momentum's hold on c38f6da6 (screen 919): the tail-cut fixture ran the synthetic key straight into z characters, which the shared pattern takes as part of the key, so the input became one marker with no cut; r4 changes only that test fixture and its assertions)

## Summary of the change

**Revision r4 (2026-12-13, after Momentum held c38f6da6, screen 919):** test fixture only, no production change. The tail-cut test now puts a space after the synthetic key, then PROCESS_TAIL_CHARS - 11 z characters, so the key ends at the space. It asserts that a plain cut would keep the last ten key characters, and that the masked tail is cut to PROCESS_TAIL_CHARS and equals the last ten characters of the redaction marker plus the clean suffix, with no leak. A companion test keeps the original uninterrupted input and asserts one marker and no cut.

**Revision r3 (2026-12-13, after Momentum held eec014ed):** `maskedTail` now carries the key-marker state across the window cut. When output is longer than the 32 KB window, one pass over the key markers before the cut (an iterator, no copy of the text, so working memory stays bounded) finds whether the last one is a BEGIN; if so, `maskKeyBlocks` treats the window as starting inside a block and masks from its start to the first END, or the whole window if there is none. The cut signal on oversized input, the dropped partial first line, the unbroken-line marker and clean windows are unchanged; the raw report policy is unchanged.

**Revision r2 (2026-12-13, after Momentum held 17f97b90):** a new `maskKeyBlocks` runs before the shared scrubber on every label, message and output tail. It masks private key blocks by their BEGIN and END markers alone, in one linear pass over at most the 32 KB window (labels and messages are short), with no limit on body length: a BEGIN with no END is masked to the end of the text, an END with no BEGIN is masked back to the end of the previous mask or the start of the text, and a complete block of any length is masked whole. It replaces r1's window-only start-of-window replacement, which missed a short tail holding only the end of a key and skipped a window whose first END followed a BEGIN. Clean text without key markers is unchanged.

**Revision r1 (2026-12-13, after Momentum held c87523e4):** every piece of new process evidence is credential-masked with the shared store scrubber (`scrubForStore`, all `DURABLE_SECRET_PATTERNS` kinds, fail-closed on a fault) before it is cut or kept: the step label (`maskedLabel`; the build/lint command is masked, then cut to 80 characters, and the same masked label is used in the `build-failed:` / `lint-failed:` run reason), both output tails (`maskedTail`: the last 32 KB are masked over whole lines, the partial first line of a cut window is dropped, every private-key block, whole or in part, is masked by its markers (r2), and only then is the 2048-character tail cut), and the unhandled-error messages (masked, then cut to 400). The budget order is reversed: a named test failure always outranks process output. When the budget is full, a new process entry is left out, and a new named failure pushes out process entries, whichever arrived first; `truncated: true` discloses either.

`FailureEvidence.captureUnitExit` is renamed `captureProcessExit` (same bounds: 2048-character stdout/stderr tails, the 64 KB artifact budget, truncation disclosed). The orchestrator calls it through one guarded helper at four points: npm ci exiting non-zero, a build or lint command exiting non-zero, any lane process (not only unit) that exits non-zero or by signal with no failing test file, and an isolation re-run that exits non-zero, by signal or at its deadline with no failing test file. Unit transcripts stay unit-only.

## Decision-point inventory

None. The artifact is diagnostic only and is written only for a kept failed run. No verdict, reason, retry or merge decision reads it.

## 1. Over-block

Nothing can block: every capture is wrapped so a fault logs `failure-evidence-capture-failed` and the run continues unchanged.

## 2. Under-block

Not applicable (no gate). Masking covers the shared scrubber's known credential shapes (provider keys, tokens, URL-embedded credentials, labelled `token=`/`password=` values, JWTs, bearer tokens, PEM blocks); a secret in an unknown shape is not caught, as everywhere that scrubber runs. One unbroken line longer than 32 KB keeps nothing (a marker says so), because it cannot be cut safely. Output that merely quotes a key marker (for example a test about key scrubbing) loses the text after a lone BEGIN or before a lone END to the mask: the safe side, at the cost of some diagnostic text in that rare case. A lane stopped early by another lane (aborted) returns before the capture, so stop-signal noise is not recorded.

## 3. Level-of-abstraction fit

The capture sits where each process result is already in hand; no new seam, module or route. The existing artifact and its byte budget are reused.

## 4. Signal vs authority compliance

Signal only: a private file for a reader of a kept failed checkout.

## 5. Interactions

The process entries share the 64 KB budget with named test failures. Named failures come first in either insertion order: a process entry never pushes one out, and a named failure pushes out process entries when room is needed; the artifact says it was truncated. The `build-failed:` / `lint-failed:` reason now carries the masked command label, identical to before for a command with no credential in it. Raw report copying (`.local-verify-reports/`, unmasked, 0600, from #4563) and unit transcripts are untouched by this change: they are not new output from this PR. The verdict is untouched.

## 6. External surfaces

One more set of entries in an existing private file. No config, route, message or migration.

## 7. Multi-machine posture

Machine-local; the artifact lives in the kept checkout on the machine that ran the check.

## 8. Rollback cost

Revert the commit; no state.

## Evidence pointers

- `tests/unit/localVerify/orchestrator.test.ts`: npm ci stderr kept; lint stdout kept; an e2e exit with no failed file is kept while the integration lane with a named failure is not; a re-run that hit its deadline is kept.
- `tests/unit/localVerify/orchestrator.test.ts`: a failed lint command's output carrying a synthetic token-shaped value is masked in the kept file.
- `tests/unit/localVerify/failureEvidence.test.ts`: named failures first in both insertion orders (a process exit after a full budget is left out; named failures after process output push it out and keep the same count as alone); a full budget of 200 process exits stays under 64 KB and keeps the named failure; synthetic sensitive values masked in step label, stdout, stderr and unhandled messages; a label and a tail are masked before cutting; a cut window drops its partial first line; an unbroken over-window line keeps nothing; a PEM block cut at its start is masked; r2: a block with no END (tail and label), a tail with only the END (tail and label), a complete block with a body over 8192 characters, several blocks complete and not, and clean text unchanged, all with synthetic markers and filler bodies; r3: a block opened before the window cut with no END is masked whole and the tail is marked cut, a block opened before the cut that closes inside the window is masked to its END with the clean suffix kept, and a block closed before the cut leaves the clean window unmasked. r4: a key ended by a space before a long suffix is masked before the tail cut (exact masked tail asserted), and a key run straight into key characters becomes one marker with no cut.
- Tests written, not run (Token Pacing rule); `tsc --noEmit` clean.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 972286af6a. The test now checks that ten synthetic key characters cross the raw tail boundary. The masked form leaves ten marker characters followed by the exact clean suffix. The original uninterrupted input remains covered and must produce one marker without a cut. No production or scrubber code changed in this revision. The previous review of marker state across the discarded prefix still applies. A new screen is required.
