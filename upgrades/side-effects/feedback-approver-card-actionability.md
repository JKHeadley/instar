# Feedback fixer approval card review

**Tier 1.** Reversible presentation correction under the approved Feedback Triage and Execution specification.

**Change class:** `Change class: correction — corrects: observed: an executor held by stale unreadable identity evidence at a zero start cap appeared as an owner approval — surface: Feedback, Development and Needs You`

## Decision and scope

The executor reports whether the existing refusal calls for an owner decision. The signal requires a live configuration, a positive daily limit, an unaccepted refusal, and a reason set made entirely of affirmative dependence evidence. An unreadable or unknown reason keeps the refusal informational. The action list and dashboard consume that signal. Older status payloads omit the signal and show the informational state.

Executor admission, the existing plan and commit routes, the accepted reason set and the refusal history preserve their current behavior. The presentation decision reads the canonical executor status. The current cross-machine read route carries the additive field along with the existing status. A rollback restores the previous presentation with no state migration.

## 6b. Operator-surface quality

I inspected screenshots of the actual Development page renderer and the Feedback Drain headline and Triage renderers with the repository styles at 390 × 844 and 1280 × 728. An isolated Chrome fixture supplied read-only synthetic responses for a real decision, a paused check, and an older response without the explicit decision field. It did not submit a plan or an approval.

When there is a decision, the Development page puts its explanation and “Let it run anyway…” preview button above the expandable sections. Feedback Drain puts “Review and decide” in its headline card, above the detailed Triage panel. The paused and older-response cases omit that approval action at both sizes. Triage describes the pause in ordinary words. Raw refusal codes, field names and identifiers do not appear in the approval or pause copy.

The changed card contains no destructive or withdrawal action. The visible button opens the existing review or preview step. Separate settings controls retain their placement. The inspected text wrapped within both viewports and the fixture measured no horizontal overflow. Visible approval buttons were at least 44 CSS pixels high. Needs You presence and removal are covered by the focused action-list tests. The headless viewport check covered the Development and legacy Feedback pages, not a live phone or a live approval.

## 6c. Delight the user

The old screen gave a paused worker the same prominence as a real owner decision. With the same paused response, Development and the Feedback Drain headline now read as quiet. The Needs You row and count disappear when it was the only request. Triage still describes the pause in sentences where someone looking into it can find it. The action for a genuine decision still leads, with no change to the type hierarchy, spacing or preview controls. The changed text presents no IDs or raw refusal fields.

The paired screenshots use a local Chrome fixture with the base and updated renderers, their repository styles, and the same synthetic read-only inputs. They show the console and legacy dashboard at 390 × 844 and 1280 × 728. The Needs You fixture uses the actual feedback row producer and the existing strip renderer. No native iPhone or Android app view changed, and the fixture did not connect to a live agent or exercise an approval.

**Development, phone viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/development-390x844-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/development-390x844-after.png

**Development, desktop viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/development-1280x728-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/development-1280x728-after.png

**Feedback Drain headline, phone viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/feedback-drain-390x844-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/feedback-drain-390x844-after.png

**Feedback Drain headline, desktop viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/feedback-drain-1280x728-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/feedback-drain-1280x728-after.png

**Feedback Triage, phone viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/triage-390x844-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/triage-390x844-after.png

**Feedback Triage, desktop viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/triage-1280x728-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/triage-1280x728-after.png

**Needs You strip, phone viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/needs-you-390x844-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/needs-you-390x844-after.png

**Needs You strip, desktop viewport**
- Before: .instar/approval-card-evidence/screenshots-089e7e55/needs-you-1280x728-before.png
- After: .instar/approval-card-evidence/screenshots-089e7e55/needs-you-1280x728-after.png

## Second-pass review

**Reviewer:** Independent approval-card review session

Pictures reviewed in corresponding before-and-after pairs:

- `development-390x844-before.png` and `development-390x844-after.png`.
- `development-1280x728-before.png` and `development-1280x728-after.png`.
- `feedback-drain-390x844-before.png` and `feedback-drain-390x844-after.png`.
- `feedback-drain-1280x728-before.png` and `feedback-drain-1280x728-after.png`.
- `triage-390x844-before.png` and `triage-390x844-after.png`.
- `triage-1280x728-before.png` and `triage-1280x728-after.png`.
- `needs-you-390x844-before.png` and `needs-you-390x844-after.png`.
- `needs-you-1280x728-before.png` and `needs-you-1280x728-after.png`.

## Verification

Exact source and test tree `cb627026880baf8d2f032c243a09331a89e5f6b6` passed 66 UI tests and 132 executor tests in two approved Mini runs. The executor case exercises an existing acceptance followed by a new unreadable-login observation and a restored login. The direct browser-model check exercised the real Needs You producer for true, false and missing signals. Canonical verification and the live replay follow publication.
