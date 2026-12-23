# The first message of an Antigravity conversation is sent

## What Changed

When Instar starts a conversation, it pastes a first message and presses Enter only if the screen shows that message in the input box. The check knew the prompt signs of Claude and Codex, not Antigravity's plain ">" in the first column. So on Antigravity Enter was never pressed, the log named a menu that was not there, and the message waited until a second one arrived. The check now accepts Antigravity's box when its last ">" line holds the beginning of the message or the "[Pasted text" note. Antigravity's menus put the same sign on the selected option and still get no Enter.

## What to Tell Your User

When a conversation runs on Antigravity, I now receive its first message right away. Before, I could stay silent until you wrote a second time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 the first Antigravity conversation in a Telegram topic had its first message pasted and not submitted; it went in five seconds later, joined to a second message. Two screens of Antigravity 1.5.21 with a pasted message were recorded and are used in the tests, together with the recorded menus. In a separate window of the same version, Enter half a second after the paste submitted a 14-line message and it was answered. The change has not yet run on a live server.
