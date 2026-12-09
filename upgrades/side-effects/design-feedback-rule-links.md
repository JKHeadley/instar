# Feedback Entry Rule Links: Side Effects

## Summary

Pure component under approved design-standard-enforcement section5. It reads supplied Markdown and parsed standard structure, emits typed shape/link observations and does not activate the complete entry lint. This is not a card writer or an authority to publish, waive or merge.

## 1. Over-block

No application block/allow surface. The entry format is deliberately canonical: the metadata table, diagnosis and added/sharpened table must have their documented headings. A differently formatted entry yields a structural finding for review rather than an invented approval.

## 2. Under-block

No source-authentication or publication clearance. Changelog exactness, base-entry history, gate-miss fix links, owner quote redaction review and actual server-feedback family binding are explicitly listed as unevaluated. Complete activation remains on the approved design project's existing carrier. Metadata text cannot authenticate a sender or card approval.

## 3. Level-of-abstraction fit

Pure structural signal over explicit document inputs. Uses the already-shipped Markdown lexer and recursive token children; no separate fence grammar or candidate code execution. Existing server sender/card verification remains the authority for live source facts.

## 4. Signal vs authority compliance

Complies with docs/signal-vs-authority.md. mergeAuthority:false, sourceVerification:false and publicationPrivacyReview:false are constants. Matching an email shape or rule identifier never grants a waiver or blocks a user action.

## 4b. Judgment-point check

No new heuristic at a competing-signals decision point. Filename/entry numbers, required metadata, known rule IDs, reciprocal provenance and exact numbered-problem links are structural invariants. Semantic diagnosis correctness and quote redaction still need review.

## 5. Interactions

No I/O, timer, mutable state or installed CLI path. The existing manual command still honestly excludes feedback-entry lint. Code and HTML examples are removed recursively; inline rule citations and original written problem numbers are preserved.

## 6. External surfaces

No new endpoint, command, messaging or external call. Results do not echo arbitrary source-header prose or matched non-synthetic email addresses. Filenames and identifiers remain diagnostic inputs, not a guarantee that the document is safe to publish.

## 7. Multi-machine posture

Pure function by design; equal standard/documents produce equal observations. Markdown options are pinned explicitly. No machine-local authority or state can strand on transfer.

## 8. Rollback cost

Revert the component and tests. No data migration or agent configuration needs repair.

## Verification

Fifteen focused tests pass, independently replayed by the test reviewer. The real entry yields 15 problems and 22 earned-rule rows. Tests cover duplicate entry numbers, forbidden filenames, missing/coded metadata, common private email shape, absent/one-sided earned links and wrong/missing problem links. Review found wrong-existing-problem links and fenced examples mistaken for citations; genuine RED/GREEN regressions cover both fence closing and nested code. Correctness, boundary and test reviewers gave qualified concurrence after corrections. TypeScript no-emit passed on the recursive projection; final validation is repeated before commit. No full-suite or full-lint activation is claimed.

Update 2026-11-27, after merging the updated inspector (3683) and main: main gained DF-0002, DF-0003 and DF-0004, whose rules (DS-LAYOUT-12, DS-ACTION-8, DS-LAYOUT-13) name entries these tests do not pass, so the zero-error checks failed with `earned-entry-missing`. The tests now read the live standard through `tests/fixtures/designStandardForEntries.ts`, which keeps the rules DF-0001 earned and the rules no entry earned, and removes only rules earned solely from other entries (and their summary rows). On that standard DF-0001 still yields 15 problems and 22 earned-rule rows with no errors (checked directly on the merged tree). Entries that do not yet use this entry format (on 2026-12-09, DF-0005 and DF-0008 to DF-0015) are reported by this check rather than exempted; bringing them into the format is tracked separately.

## Class-Closure Declaration

Defect class unbounded-self-action, closure n/a: this pure function creates no child process, retry, timer or self-triggered action.

Artifact second-pass: boundary reviewer concurs with the exact pure-component and false authority/privacy limits. No material finding.

Migration (2026-11-27): DF-0002, DF-0003 and DF-0004 are brought into this entry format without removing any sentence: a header table (entry, date, card, source message, relay), the owner's own words from the 2026-11-22 message alongside the relayed wording, rule citations on each numbered problem, and the rules table linking each earned rule to the problems that cite it. DF-0004 cites its implementation card; DF-0002 and DF-0003 cite their commitments (CMT-2367, CMT-2368) as "card pending", because no source-bound card exists yet. Over the real entries this check now reports exactly two findings, `entry-card-missing` for DF-0002 and DF-0003, by the Chief of Staff's decision to report rather than exempt them until their cards exist.

Update 2026-12-09, replayed onto main: the parents (3683 to 3687) were squash-merged, so this change was re-applied as its own delta (455855a59 to 7b443cbe6) on current main, with no content change. Main has since added DF-0005 and DF-0008 to DF-0015 in a shorter record shape (no header table, numbered Diagnosis list or rules table). None of them earns a rule in the standard, so they cause no reciprocal-link errors, but over the full collection this check would report `entry-id-mismatch`, `entry-card-missing`, `entry-source-missing`, `entry-diagnosis-missing` and `entry-rules-table-missing` for each of them, alongside the two card findings above. Nothing calls this check automatically: its only caller is its own test, and the manual inspector still lists `feedback-entry-lint` as not evaluated.

## Second-pass review

**Reviewer:** a fresh, independent Claude Opus 5.5 second-pass reviewer, not the author, started by the Design Standards session on 2026-11-27 (rule 7 pre-queue review, 12:22 to 12:24 PT); final verdict concur, with any wording findings fixed in this head.

**Reviewer (2026-12-09 replay):** a fresh, independent Claude Opus 5.5 reviewer, not the author, started by the Design Standards session at 00:40 PT on the exact replayed tree. It confirmed the staged diff is byte-identical to the original delta, that every import resolves on current main, and that the fixture and DF-0001 assertions still hold; its two findings (stale lines in this file) are fixed in this head. Harm pass: the change only reports, has no caller outside its test, and publishes no new private content beyond what the original reviewed head carried.
