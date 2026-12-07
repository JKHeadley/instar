# DF-0012 · Approve appears to do nothing

Status: recorded, not yet diagnosed in code. No fix or live deployment is claimed.

Source: Justin, Chief of Staff conversation (source: Telegram message, 2026-11-28; its message and topic numbers are kept in the agent's private records) (2026-11-28T22:40:09Z), verified in the Studio topic history by Project Alignment. Surface: Document page, Approve. Any screenshot stays in the private agent records and is not published here.

## Owner's words
> [photo] clicking “Approve” here seems to do nothing. We need to fix that.

## What happened
Pressing Approve on the document page showed no visible result.

## Rules and proposed repair
| Problem | Standard rule | Proposed repair |
| --- | --- | --- |
| No result after the main action | DS-STATE-4, DS-STATE-3 | Approve shows progress, then either the approved state or a plain error with a way forward |
| A control that does nothing | DS-ACTION-7 | A control is shown only when it can act; otherwise it explains why it cannot |

## Next step
Diagnose against the code and the owner's capture, confirm or correct the rule mapping, and attach the repair to the owning project's work.
