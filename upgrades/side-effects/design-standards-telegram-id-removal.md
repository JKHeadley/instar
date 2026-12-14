# Side-Effects Review — Design Standards documents: Telegram source numbers removed

**Version / slug:** `design-standards-telegram-id-removal`
**Date:** `2026-12-07`
**Author:** `echo (builder session on the Laptop)`
**Second-pass reviewer:** `not required (documentation only)`

**Change class:** correction — corrects: observed: the Design Standards documents publish private conversation and message numbers next to each design feedback item — surface: ten documents under docs/ only; no code, test, script or settings file

## Summary of the change

Documentation only. A privacy sweep of public documents found private Telegram message and topic numbers in ten Design Standards documents on `main`: the design standard itself and design-feedback cards DF-0001 and DF-0008 to DF-0015. Each document's source line now says the source was a Telegram message and that its message and topic numbers are kept in the agent's private records. DF-0001 also repeated the same two numbers in its later request-card readback; that sentence now names the source conversation and message without their numbers, in the same way. The date, the person, the owner's existing wording, the verification note and every internal tracker reference are unchanged. Nothing else in these files changes, and no history is rewritten.

**Proportion:** Tier 1, 10 documents, 11 lines (two in DF-0001), 1 commit.

## Decision-point inventory

No decision-point surface — documentation only.

## 1. Over-block
No block/allow surface — over-block not applicable.
## 2. Under-block
No block/allow surface — under-block not applicable.
## 3. Level-of-abstraction fit
The change is made where the numbers appeared: the source line of each document, and the request-card readback in DF-0001.
## 4. Signal vs authority compliance
- [x] No — this change has no block/allow surface.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new static heuristic at a competing-signals decision point.
## 5. Interactions
The replacement text uses round brackets, not the square-bracket source-marker form, so the attribution marker reader does not see a malformed marker. No code reads these document lines. The design standard parser reads rule blocks; the one changed line in the standard is in the growth-process prose, not in a rule block.
## 6. External surfaces
The public documents no longer carry the private message and topic numbers. The numbers remain in the agent's private records.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface — not applicable.
## 7. Multi-machine posture (Cross-Machine Coherence)
Not applicable to prose.
## 8. Rollback cost
Low. If any wording here needs changing, make a further forward correction. A rollback must not put the removed message and topic numbers back into public documents; they stay in the agent's private records.

## Conclusion
Documentation-only privacy repair with no runtime surface. Other candidates from the sweep that are not confirmed source numbers are left for separate review.

## Second-pass review (if required)
Not required.

## Evidence pointers
- Design standard parser, design policy inspection, git inspection and CLI lifecycle tests run on the change.

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. No self-triggered controller is added or modified.

## Seen before

- **Searched:** "Telegram message numbers in Design Standards documents", "private Telegram ids in public docs", "telegram id removal design feedback" (conversations on every machine, memory notes, Chief rulings, handoff folders, merged and open change titles, the failure log), plus a direct search of docs/DESIGN-STANDARD.md and docs/design-feedback on main for long numbers.
- **Found:** none found before this change was written on 2026-12-07. After it, on 2026-12-09, commit 665094ea added the same kind of private numbers (an owner message number and a conversation topic number, line 8) to DF-0002, DF-0003 and DF-0004, which this change does not touch.
- **Differs:** this change removes the numbers from the ten documents that had them on 2026-12-07; it does not stop new ones being written, so the three documents added on 2026-12-09 still carry them unless this change is widened to cover them.
