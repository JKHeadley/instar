# Design Standards documents: Telegram source numbers removed (plain-English overview)

Some of our public design documents say where an idea or rule came from. Ten of them did this by writing down the exact Telegram message number and conversation number of the owner's original message: the design standard and the design-feedback cards DF-0001 and DF-0008 to DF-0015. Those numbers point into a private chat, so they should not sit in documents that anyone can read. DF-0001 also repeated the same two numbers a second time, in a later paragraph about the request card.

**Change class:** correction — corrects: observed: the Design Standards documents publish private conversation and message numbers next to each design feedback item — surface: ten documents under docs/ only; no code, test, script or settings file

This change takes out only those numbers, in all eleven places. Each source line still says that the source was a Telegram message, still gives the date, and now adds that the message and topic numbers are kept in the agent's private records. Everything else stays exactly as it was: who said it, the existing wording, the notes about how the message was checked, and the internal tracker references. The change does not rewrite history and does not touch any code.

The new text is written in round brackets rather than the square-bracket source-marker style, so the part of Instar that reads source markers will not mistake it for a broken marker. Nothing reads these lines at runtime, so behavior does not change. If the wording ever needs to change, that is done with a further correction; the removed numbers are not put back into public documents. Other places the privacy sweep flagged as possible but unconfirmed are left alone for separate review.

## Seen before

- **Searched:** "Telegram message numbers in Design Standards documents", "private Telegram ids in public docs", "telegram id removal design feedback" (conversations on every machine, memory notes, Chief rulings, handoff folders, merged and open change titles, the failure log), plus a direct search of docs/DESIGN-STANDARD.md and docs/design-feedback on main for long numbers.
- **Found:** none found before this change was written on 2026-12-07. After it, on 2026-12-09, commit 665094ea added the same kind of private numbers (an owner message number and a conversation topic number, line 8) to DF-0002, DF-0003 and DF-0004, which this change does not touch.
- **Differs:** this change removes the numbers from the ten documents that had them on 2026-12-07; it does not stop new ones being written, so the three documents added on 2026-12-09 still carry them unless this change is widened to cover them.
