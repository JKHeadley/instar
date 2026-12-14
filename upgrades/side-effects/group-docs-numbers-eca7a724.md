# Side-Effects Review — Group: the remaining design feedback source numbers removed, one member, on eca7a724

**Version / slug:** `group-docs-numbers-eca7a724`

**Change class:** correction — corrects: observed: three design feedback documents and the design standard's identifier examples still show private conversation and message numbers after the earlier cleanup landed — surface: four documents under docs/ only; no code, test, script or settings file

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Three design feedback documents and two example lines lose their private conversation numbers | design-feedback-source-numbers-followup.md | Mini run on this code: the 11 test files that read these documents |

The member's own record carries its change class, rollback and self-action declaration.

## Decision points
- **Joined by re-application:** the member was written on main before the earlier cleanup landed; it changes other lines of the shared design standard and applies without conflict.
- **Re-run on the new base:** its required list is every test file that reads docs/DESIGN-STANDARD.md or docs/design-feedback (9 unit, 1 integration, 1 e2e), run on this code.
- **Scope:** five lines by ruling; other numbers in public documents are a separate question for the owner.

## Self-action
unbounded-self-action: none; documentation only.

## Signal vs authority
Documentation only; no gate, check or decision changes.

## Multi-machine posture
Same on every machine.

## Rollback cost
Revert the commit; the removed numbers are not put back.

## Seen before

- **Searched:** the earlier change that removes the same numbers from the Design Standards documents (pull request 4411, written 2026-12-07) and its Seen-before search; the commit that added the three feedback documents (665094ea, 2026-12-09).
- **Found:** 2026-12-07, pull request 4411 removes the same kind of number from ten other documents; 2026-12-09, commit 665094ea added these three documents after that change was written, so it did not cover them.
- **Differs:** this change covers only the five lines the earlier one could not see; whether such numbers may appear in the public repository at all is a separate question for the owner, and nothing beyond these five lines is changed here.

## Second-pass review

**Reviewer:** ODC, non-author (did not write this change). Read the whole diff against main word by word: four documents, five lines. In the three design feedback documents each source line drops only the message and topic numbers and says they are kept in the agent's private records, the same wording as the earlier cleanup; date, time, photos and the authorship note are unchanged. In the design standard the two worked examples keep their meaning with a four-digit placeholder, short enough that the publish gate's privacy step does not refuse it. No other line changes; no code, test, script or settings file. Checked the record's Seen-before section and Change class against the diff; the one sweep of the public documents on the earlier revision of this change found nothing else that this change's scope covers. CONCUR.
