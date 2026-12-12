# DF-0015 · Instar app messages lack the metadata Telegram shows

Status: recorded, not yet diagnosed in code. No fix or live deployment is claimed.

Source: Justin, Chief of Staff conversation (source: Telegram message, 2026-11-28; its message and topic numbers are kept in the agent's private records) (2026-11-28T22:42:36Z), verified in the Studio topic history by Project Alignment. Surface: Instar app conversation. Any screenshot stays in the private agent records and is not published here.

## Owner's words
> [photo] [photo] Why am I not seeing message metadata in the Instar messages like I do in Telegram?

## What happened
Messages in the Instar app do not show the metadata (such as time and sender details) that the same messages show in Telegram.

## Rules and proposed repair
| Problem | Standard rule | Proposed repair |
| --- | --- | --- |
| Same data, different shape across surfaces | DS-PARITY-1, DS-DATA-9 | Each message shows the same metadata on every surface, in one date and time format |

## Next step
Diagnose against the code and the owner's capture, confirm or correct the rule mapping, and attach the repair to the owning project's work.
