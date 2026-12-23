# The first message of a restarted Codex conversation is sent

## What Changed

When Instar starts or restarts a conversation, it pastes a first message and then presses Enter, but only if the screen shows that message in the input box. The check read the last eight lines of the screen. Codex shows a paste of up to about 1,000 characters in full, and Instar's restart message is about 900 characters on 15 lines, so its beginning was above those eight lines. Enter was never pressed, and the log named a menu that was not there. The check still reads those eight lines; in addition it accepts the beginning of the message directly after the last prompt sign, however high that is.

## What to Tell Your User

When I restart a Codex conversation, it now receives its first message, so it knows what it was doing and can take new messages.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 one server pasted 17 first messages into Codex conversations in under four hours and submitted none of them. The check refused all eight messages that were still kept, on screens drawn from the known Codex layout, and accepts all eight with this change. Unit tests cover a long message shown in full, and nine screens on which Enter must still not be pressed. The change has not yet run on a live server.
