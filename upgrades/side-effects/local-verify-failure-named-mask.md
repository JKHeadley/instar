# Side-Effects Review — mask named failure text in the private local verify failure summary

**Version / slug:** `local-verify-failure-named-mask`
**Date:** `2026-12-13`
**Author:** `Echo (Project Momentum rebuild helper, #3739 named mask, inventory item 1, revision 2 after Identity review 10:52 PT)`
**Second-pass reviewer:** Project Momentum (Codex) and Identity (independent privacy review)

**Change class:** correction — corrects: observed: the private failure summary of a local verify run kept test names, assertion messages and suite messages without masking recognized credentials, which the original #3739 tested and the landed #4669 code left out — surface: the named failure text written to the private failure summary is masked for recognized credential formats, and cut assertion tails and uncertain fallback details are withheld, while long suite messages lose the last partial line or value
**Side effects:** upgrades/side-effects/local-verify-failure-named-mask.md (this file): src/localVerify/failureEvidence.ts masks named failure text in the private summary only and limits retention of text cut by the parser, with no change to parsing, raw report copies, rerun matching, file identity, verdicts, step outputs, policy, routes or config, plus regression unit tests with synthetic non-secret data and one awareness wording update

## Seen before

Searched: PR #3739 original head bf8a2dd1 (failureEvidence.test.ts "masks recognized credentials across assertion, process, suite and reporter evidence"), the #4669 group commit 33eff130 on main (src/localVerify/failureEvidence.ts), upgrades/side-effects/local-verify-failure-diagnostics-coverage.md (the 17-item inventory, 2026-12-13), upgrades/side-effects/local-verify-failure-evidence-scrub-fault.md (item 3, f7a95bda, 2026-12-13), src/localVerify/laneReport.ts bounds.
Found: 2026-12-13 bf6bde1856 (revision 1 of this change, unlanded) trimmed cut text and Identity's 10:52 review reproduced three disclosures in it; 2026-11-24 #3739 masked assertion and suite text through its own helper; 2026-12-13 #4669 landed masking for process output, labels and unhandled messages only; 2026-12-13 the coverage record listed assertion and suite masking as item 1, owed
Differs: revision 2 withholds uncertain assertion and fallback text (cut or notice-like assertion tails, uncertain fallback words and causes) behind fixed text instead of trimming it, and never echoes reporter notice text. Masking is done at capture time in the landed FailureEvidence summary with the existing marker-aware path (maskKeyBlocks then scrubForStore), and it accounts for the parser's earlier cuts (leading-cut tail at 8,000 characters, unmarked 400-character head), which #3739's interface did not have

## Summary of the change

Revision 2 on bf6bde1856 (original base f7a95bda02) addresses Identity's three findings of 10:52 PT.

- `src/localVerify/failureEvidence.ts`: exported `maskedFailureText(text, kind)`. `capture()` builds each named entry with the test name masked ('whole'), the assertion message masked ('tail') and the file-level message masked ('head'), into new objects; the parsed report is not changed.
  - 'tail' (failedTests[].full, parser boundedTail at IMPORT_RELATED_RERUN.failureFullChars = 8,000 including the leading disclosure): text opening like a cut notice (`/^\s*\[\s*BOUNDED INPUT/i`), whether the parser's disclosure or a reporter's imitation, is replaced whole by the fixed `TAIL_WITHHELD` notice. No notice text from the input is echoed (finding 1), and no part of a cut tail is kept, so a key block whose BEGIN line was cut away cannot leak its body (finding 2). Text not opening like a notice is whole (boundedTail adds its notice whenever it cuts) and is masked.
  - 'head' (counts.message, sliced to FAILURE_MESSAGE_MAX = 400 with no marker): text starting `file-level failure (status ` (the parser's fallback, or an imitation) is rebuilt from fixed words only (finding 3). The status and test-outcome words are kept only when every one is in the closed list passed, failed, skipped, pending, todo, disabled, unknown, missing (status words were cut at 40), and the fixed "none found" sentence is kept. A lane reporter cause (cut at 240 with an ellipsis by unhandledErrorsReporter, below the 400 bound) is always replaced by `FALLBACK_CAUSE_WITHHELD`. Anything else gives `FALLBACK_WITHHELD`. Other head text of 400 characters or more drops its last partial line, or on one line its last non-space run, and adds ` [cut at the parser bound: the last partial value is left out]`. Shorter text is whole and only masked.
  - 'whole' (test names, listed by the parser only within IMPORT_RELATED_RERUN.nameChars = 300, never cut): masked only.
  - Then maskKeyBlocks (a BEGIN with no END masks to the end, an END with no BEGIN masks back to the start) and scrubForStore (fails closed with its scrub-error marker). Any other throw withholds the text as `[REDACTED:failure-text-mask-error]`.
  - Removed from revision 1: the LEADING_CUT prefix echo and `CUT_NO_LINE_END` (a cut tail is now withheld whole).
  - Unchanged: clean text byte for byte, file paths, the default "File failed without an assertion message", named-failure priority over process entries, the 64 KB budget (sizes are measured after masking), raw report copies (still unmasked), parsing, rerun matching, verdicts, retries, step outputs.
- `tests/unit/localVerify/failureEvidence.test.ts`: the named-mask describe now has 23 cases. Three revision-1 cases now require the stronger protection (cut tail withheld whole, cut tail with no line end withheld, cut tail that lost the opening key marker withheld). New parser-through-serialization cases with synthetic inputs: finding 1 forged notice with a recognized value on its line (plus leading-space and lower-case imitations); finding 2 overlong unterminated key block whose BEGIN was cut, with a body canary after the first newline; finding 3 reporter cause cut at 240 with an ellipsis in a 324-character summary, file status cut at 40, unknown or mis-cased status words, a suite message imitating the fallback opening; clean fallback controls (plain and "none found"); unchanged parsed input for the fallback; a one-line suite message cut at exactly 400 mid-value; a suite message cut at 400 inside an unterminated key block. Every other existing test is retained unchanged.
- `src/data/awareness/local-verify-failure-diagnostics.md`: the masking sentence states the revision-2 limits.

## Inventory of the original #3739 tests and awareness notes

The 17 items of the coverage record (upgrades/side-effects/local-verify-failure-diagnostics-coverage.md). Only item 1 changes here. Item 3 was addressed separately in f7a95bda. Every other item keeps the outcome that record gives it.

1. failureEvidence "masks recognized credentials across assertion, process, suite and reporter evidence": ported. Process parts by #4669; assertion names, assertion messages and suite or file-level messages here (named-mask describe in failureEvidence.test.ts, revision 2), with cut or uncertain parts withheld. Raw report copies remain unmasked by design.
2. failureEvidence "masks before taking a diagnostic tail and omits oversized input": unchanged (ported by #4669).
3. failureEvidence "omits raw text if credential masking throws": unchanged here (ported for process evidence in f7a95bda). This change adds a fail-closed case for named text as part of item 1.
4. failureEvidence "process tails + exact zero reporter count": unchanged (tails ported by #4669, zero ported via the raw copy).
5. failureEvidence it.each reporter states: unchanged (present 0 and above zero ported; unavailable, missing and malformed owed).
6. failureEvidence "failed-suite context without passed suite": unchanged (context ported; owed in intent).
7. failureEvidence "never copies successful process output": unchanged (ported).
8. failureEvidence "summary allowance and escaped UTF-8 bound": unchanged (ported by #4669 with a changed design).
9. orchestrator "verdict when capture throws, logger false/true": unchanged (false carried; true covered separately by Group 27, outside this member).
10. orchestrator "raw process stderr and suite context after cleanup": unchanged (ported).
11. orchestrator "raw reporter counts and messages before deleting reports": unchanged (ported).
12. orchestrator "missing reporter state as unknown": unchanged (owed).
13. tests/helpers/verificationDiagnosticsFixture.ts: unchanged (ported).
14. tests/integration/local-verify-failure-diagnostics.test.ts: unchanged (ported).
15. tests/e2e/local-verify-failure-diagnostics-alive.test.ts: unchanged (ported).
16. src/data/awareness/local-verify-failure-diagnostics.md: ported, with its masking sentence updated here for item 1.
17. Other #3739 records: unchanged (carried by #4669).

## Decision-point inventory

None. The summary is diagnostic and never decides a verdict, a retry or a merge.

## 1. Over-block

Nothing is blocked. Over-withholding, all disclosed by fixed text: every assertion message longer than 8,000 characters is withheld whole (the raw report copy keeps it); an ordinary assertion message that happens to open with the cut-notice words is withheld; a fallback cause is always withheld, even when it was short and whole; a fallback with a status word outside the closed list is withheld; a clean 400-character suite message loses its last value.

## 2. Under-block

Residual risk: only recognized credential formats are masked in text kept as whole. Whole text is text below the parser's bound, so no cut fragment remains in it, but a credential in a format no pattern recognizes passes through. The 400-character head drop removes only the last partial line or value: a value split across a line end at the cut keeps its earlier part on the previous line when that part alone is not recognized. Test names are never cut and are masked only. Raw report copies are unmasked. The checkout stays private.

## 3. Level-of-abstraction fit

Masking sits in FailureEvidence, the only writer of the summary, reusing maskKeyBlocks and scrubForStore. The parser is not changed, so rerun matching and file identity keep the raw names.

## 4. Signal vs authority compliance

Signal only: a private diagnostic file. No authority changes.

## 5. Interactions

failureEvidence.ts now imports FAILURE_MESSAGE_MAX from laneReport.ts (type import already present, no cycle). The orchestrator and its tests are not changed.

## 6. External surfaces

One awareness paragraph reworded. No route, config or message.

## 7. Multi-machine posture

Not applicable: a local file written per run.

## 8. Rollback cost

Revert the commit; no stored state depends on it.

## Evidence pointers

- Focused screen: tests/unit/localVerify/failureEvidence.test.ts, tests/unit/localVerify/failureEvidence-scrub-fault.test.ts, tests/unit/localVerify/orchestrator.test.ts (unchanged, reads the summary), tests/integration/local-verify-failure-diagnostics.test.ts, tests/unit/awareness-entry-registry.test.ts.
- Tests written, not run (Token Pacing rule). Full tsc --noEmit -p tsconfig.json: see the commit note.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 5ad8e22680. I checked the fixed notice for cut assertions, the restricted fallback wording, the separate treatment of partial suite messages and how the byte budget is applied after masking. Identity independently confirmed the synthetic markers did not survive serialization for the forged notice, truncated block, cause or status cases. Raw reports remain private and unmasked. A credential split across lines may still have an unrecognized fragment in the retained part of a suite message.
