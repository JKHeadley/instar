# A stuck Codex conversation is restarted

## What Changed

A Codex conversation whose first message was typed but never sent gets no conversation number, and Instar then refuses every later message to it. A rule already restarts such a conversation, but the restart was always refused: the check for running work needs the conversation number to look for helper tasks, and without one it answers "busy". The rule now has its own caller class. Its restart goes ahead when the window is clearly idle and a second look still finds the same Codex conversation without a number. A window that is working, or cannot be read, is left alone, and every other restart is judged as before.

## What to Tell Your User

If a Codex conversation gets stuck before it has begun, I can now restart it by myself, so that it takes messages again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 one machine's server asked for this restart three times and was refused each time as busy; the conversation took no message for more than a day. Unit tests run the rule, the restart and the real check for running work together: an idle conversation without a number is restarted; a working or unreadable one, one whose number arrives during the check, one whose lookup fails, and one replaced by another are left alone. The change has not yet run on a live server.
