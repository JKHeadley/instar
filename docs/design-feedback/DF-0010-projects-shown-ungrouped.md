# DF-0010 · Project chats shown as "Not in a group yet"

Status: recorded, not yet diagnosed in code. No fix or live deployment is claimed.

Source: Justin, Chief of Staff conversation (source: Telegram message, 2026-11-28; its message and topic numbers are kept in the agent's private records) (2026-11-28T22:20:59Z), verified in the Studio topic history by Project Alignment. Surface: Conversations list. Any screenshot stays in the private agent records and is not published here.

## Owner's words
> [photo] UI feedback: chats that are obviously projects are showing as “Not in a group yet”

## What happened
Conversations that are clearly projects appear under "Not in a group yet" instead of under Projects.

## Rules and proposed repair
| Problem | Standard rule | Proposed repair |
| --- | --- | --- |
| Wrong group for known projects | DS-LAYOUT-13, DS-WORDS-4 | A conversation bound to a project is placed under Projects; the unplaced state is used only when placement is truly unknown |

## Next step
Diagnose against the code and the owner's capture, confirm or correct the rule mapping, and attach the repair to the owning project's work.
