<!-- bump: patch -->
# A first message waits for a startup question to close

## What Changed

When a new session opened with a question on its screen, the first message was held back and only tried again after the next restart. It now waits up to one minute for the question to close and is then delivered.

## What to Tell Your User

If you write to a conversation that has just started on another machine, your first message is no longer lost because a startup question was on the screen.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 at 09:59 such a message was held on a second machine and never answered, while the next two were. A test shows the question for ten seconds and then the prompt: the message is sent once. If the question stays, nothing is typed and the message is held after one minute, as before.
