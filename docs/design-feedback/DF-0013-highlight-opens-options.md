# DF-0013 · Highlighting text should open an options menu, not a comment box

Status: recorded, not yet diagnosed in code. No fix or live deployment is claimed.

Source: Justin, Chief of Staff conversation (source: Telegram message, 2026-11-28; its message and topic numbers are kept in the agent's private records) (2026-11-28T22:40:09Z), verified in the Studio topic history by Project Alignment. Surface: Document page, text selection. Any screenshot stays in the private agent records and is not published here.

## Owner's words
> Also, highlighting text should not auto-create a comment modal. It should auto-show an options menu, which includes (for now) creating a comment and selecting that should bring up the comment modal

## What happened
Selecting text immediately opens a comment box, which interrupts ordinary selection.

## Rules and proposed repair
| Problem | Standard rule | Proposed repair |
| --- | --- | --- |
| Unrequested modal on selection | DS-ACTION-2, DS-LAYOUT-10 | Selection shows a small options menu next to the selection; "Comment" in that menu opens the comment box |

## Next step
Diagnose against the code and the owner's capture, confirm or correct the rule mapping, and attach the repair to the owning project's work.
