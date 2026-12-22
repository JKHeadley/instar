Harm. Two update paths can tell an agent to enable full sending just to fill missing logins. We have zero confirmed recipients of the conflicting advice in our fleet before installation.
Smallest change. Share the current safety line with both update paths and replace three exact earlier defaults.
Left out. Customized safety lines, permissions, settings and transfers stay as they are.

# Safety instructions for one-time fills

**Version / slug:** group-sync-wording
**Date:** 2026-12-22
**Author:** Echo
**Change class:** correction — corrects: observed: two update paths contradict the instructions for filling missing logins — surface: installed agent guidance

## Summary of the change

The template and the two upgrade paths use the same instruction for ordinary pushes.

## Decision-point inventory

When adding the section or its missing safety line, insert the fresh install wording. On an existing page, replace a full line only if it matches one of the three shipped defaults.

## 1. Over-block

The old instruction could discourage a fill that the updated sender supports.

## 2. Under-block

The full push still requires the setting. The text for a one-time fill warns that older senders can ignore the option.

## 3. Level-of-abstraction fit

Sharing the generated sentence keeps new and upgraded agents aligned.

## 4. Signal vs authority compliance

The guidance describes the existing decision. It cannot grant access.

## 4b. Judgment-point check

A customized line may retain old advice. A byte-for-byte match to an old default is treated as shipped text wherever that line appears.

## 5. Interactions

The separate one-time fill paragraph retains its existing check against duplication.

## 6. External surfaces

There is no network operation in the correction.

## 6b. Operator-surface quality

People can ask for a one-time fill without enabling ordinary sending.

## 6c. Delight the user

The agent can give one consistent answer after an update.

## 7. Multi-machine posture

Each installation updates its own instructions. The sender still needs to support the option.

## 8. Rollback cost

Reverting stops future replacements. It does not restore old text already replaced.

## Self-action

No automatic fill or retry is added.

## Related work

The existing approved specification is docs/specs/missing-secrets.md.

## Seen before

- **Searched:** The installed section writer, the safety-line upgrade and the old and current templates.
- **Found:** Two upgrade paths and an older default template could supply the conflicting line.
- **Differs:** The shared wording also repairs already installed defaults.

## Evidence pointers

The unit file compares generated and upgraded lines and runs a second update with default and customized input.

## Class-Closure Declaration

unbounded-self-action: n/a. The existing update reads the document once for this correction and schedules no work.

## Second-pass review

**Reviewer:** Ladder Operations

The reviewer verified patch db0224cc against 32a1ce62, both migration paths, the exact historical lines and preservation of the edited line after a repeat update. The reviewer read the two passing results and identified no further safe cut.
