# A message that arrived in an Antigravity conversation is no longer reported as lost

## What Changed

After typing a message into a session, Instar reads the screen to see whether it left the input box. Antigravity draws a sent message between two ruled lines, which the check took for Pi's input box. It then pressed Enter again and could record "The message is NOT delivered" for a message that had arrived. Antigravity marks both the sent message and its box with ">" right under a ruled line, and the box is the last one. A message with such a box further down now counts as sent.

## What to Tell Your User

Nothing changes in what you see. When I work on Antigravity, I no longer record a message of yours as lost when it did arrive.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22, two of five messages of a person to one Antigravity conversation were read as unsent; one was recorded as not delivered. Antigravity's own transcript shows both in the same second they were typed. A recorded screen of Antigravity 1.5.21 gives the wrong answer before the change and the right one after it. On all recorded screens, with every visible line taken as the message, 1 of 259 answers changes, and it is this one. The change has not yet run on a live server.
