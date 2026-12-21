# A Pasted Message to Claude Code Gets Its Enter at the Right Time

**Change class:** correction — corrects: fb-3675796e-061 — surface: a bracketed paste into a Claude Code session whose first Enter is dropped gets exactly one recovery Enter, and an answered turn no longer draws recovery keys or an unsubmitted report

## What this is

Instar hands some messages to a Claude Code session by pasting them into the input box and then pressing Enter. Sometimes Claude is not ready for that Enter yet, so the words just sit in the box. Instar already watches for that and presses Enter again, but it pressed the first Enter only half a second after the paste. It also sometimes misread the screen: Claude shows old messages with the same arrow it uses for the input box, so an old, already answered message could look like a message still waiting.

## What changes

- On a Claude Code session, a pasted message now waits one second before its first Enter. That is when the old second try used to land anyway. Codex, other programs and short single-line messages keep their old timing.
- The check that decides whether to press Enter again now reads only Claude's current input box. It reads text that runs over several lines, and it treats a later answer on the screen as proof the message went through.
- A message really left in the box still gets the existing recovery: exactly one extra Enter in the tested cases. An answered message with an empty input box gets no extra key and no "unsubmitted" warning.
- If the screen does not look like Claude's usual layout, Instar falls back to its old reading, limited to the current input box.

## Known limit

When Claude draws a border around the input box, the old reading still only recognizes a one-line message. A message of several lines left in a bordered box is missed there, the same as before this change.

## How to undo it

Revert the change. There is no saved state or setting to repair.

## Seen before

- **Searched:** main's history and source for the paste submit timing, the stuck-input check and its earlier fixes.
- **Found:** a fix on 2026-12-14 that recovers a stuck paste every time, a fix on 2026-11-30 that made the wait after a paste an awaited timer, and earlier fixes that read only the live input line and fence the recovery ladder; none of them read Claude's answered history correctly or changed the Claude paste timing.
- **Differs:** this is the first Claude-specific reading of the input box and the first change to Claude's settle time.
