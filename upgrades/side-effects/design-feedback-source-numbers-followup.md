# Side-Effects Review — Design feedback documents: the remaining source numbers removed

**Version / slug:** `design-feedback-source-numbers-followup`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `ODC (non-author)`

**Change class:** correction — corrects: observed: three design feedback documents written after the earlier cleanup, and the design standard's own worked examples, still show private conversation and message numbers — surface: four documents under docs/ only; no code, test, script or settings file

## Summary of the change

Documentation only. The earlier change that removes private Telegram message and topic numbers from the Design Standards documents was written on 2026-12-07. On 2026-12-09 three new design feedback documents (DF-0002, DF-0003, DF-0004) were added with the same kind of numbers in their source line, and the design standard's rule on identifiers uses real conversation numbers as its examples of bad titles. This change replaces those five lines: each source line now says the owner's message was in the Chief of Staff conversation and that its message and topic numbers are kept in the agent's private records (the same wording as the earlier change), and the two example lines now use the placeholder 1234.

**Proportion:** Tier 1, 4 documents, 5 lines, 1 commit.

## Decision-point inventory

No decision-point surface — documentation only.

## 1. Over-block
No block/allow surface — over-block not applicable.
## 2. Under-block
No block/allow surface — under-block not applicable.
## 3. Level-of-abstraction fit
The change is made where the numbers appeared: the source line of each feedback document and the two example lines of the identifier rule.
## 4. Signal vs authority compliance
- [x] No — this change has no block/allow surface.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new static heuristic at a competing-signals decision point.
## 5. Interactions
The replacement text uses round brackets, not the square-bracket source-marker form, so the attribution marker reader does not see a malformed marker. The two example lines sit inside a rule block of the design standard; the parser reads the rule's fields, and only the example values change, not the field names or the rule's meaning.
## 6. External surfaces
The public documents no longer carry these private numbers. The numbers remain in the agent's private records.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface — not applicable.
## 7. Multi-machine posture (Cross-Machine Coherence)
Not applicable to prose.
## 8. Rollback cost
Low. A rollback must not put the removed numbers back into public documents; any wording change is a further forward correction.

## Seen before

- **Searched:** the earlier change that removes the same numbers from the Design Standards documents (pull request 4411, written 2026-12-07) and its Seen-before search; the commit that added the three feedback documents (665094ea, 2026-12-09).
- **Found:** 2026-12-07, pull request 4411 removes the same kind of number from ten other documents; 2026-12-09, commit 665094ea added these three documents after that change was written, so it did not cover them.
- **Differs:** this change covers only the five lines the earlier one could not see; whether such numbers may appear in the public repository at all is a separate question for the owner, and nothing beyond these five lines is changed here.

## Conclusion
Documentation-only privacy repair with no runtime surface, limited to five lines by ruling.

## Second-pass review

**Reviewer:** ODC, non-author (did not write this change). Read the whole diff against main word by word: four documents, five lines. In the three design feedback documents each source line drops only the message and topic numbers and says they are kept in the agent's private records, the same wording as the earlier cleanup; date, time, photos and the authorship note are unchanged. In the design standard the two worked examples keep their meaning with a four-digit placeholder, short enough that the publish gate's privacy step does not refuse it. No other line changes; no code, test, script or settings file. Checked the record's Seen-before section and Change class against the diff; the one sweep of the public documents on the earlier revision of this change found nothing else that this change's scope covers. CONCUR.

## Evidence pointers
- The test files that read docs/DESIGN-STANDARD.md and docs/design-feedback run on this change before it is published.

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. No self-triggered controller is added or modified.
