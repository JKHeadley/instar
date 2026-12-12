# DF-0009 · Sending comments gives no visible confirmation

Status: recorded, not yet diagnosed in code. No fix or live deployment is claimed.

Source: Justin, Chief of Staff conversation (source: Telegram message, 2026-11-28; its message and topic numbers are kept in the agent's private records) (2026-11-28T22:19:30Z), verified in the Studio topic history by Project Alignment. Surface: Document page, Send comments. Any screenshot stays in the private agent records and is not published here.

## Owner's words
> [photo] I like how the send comments sends them to the original chat. This is correct. However it was not obvious that they had been successfully sent in the document UI, which made me click the button twice. We should fix that

## What happened
Sending comments to the original chat works, but the document page showed no clear sign that the send succeeded, so the owner pressed the button twice.

## Rules and proposed repair
| Problem | Standard rule | Proposed repair |
| --- | --- | --- |
| No success state after Send | DS-STATE-4, DS-WORDS-1 | After sending, the button and page show a clear sent state with a link to where the comments went |
| A second press could resend | DS-STATE-3 | The button is disabled while sending and after success; a repeat send is detected and not duplicated |

## Next step
Diagnose against the code and the owner's capture, confirm or correct the rule mapping, and attach the repair to the owning project's work.
