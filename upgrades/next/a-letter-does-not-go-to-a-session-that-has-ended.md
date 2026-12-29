# A letter does not go to a session that has ended

## What Changed

When the session for an exchange with another agent has failed, the next letter starts a fresh one instead of going into the empty window.

## What to Tell Your User

If a conversation between your agent and another agent got stuck because a session had failed, the next message now gets it going again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: whether the message “No conversation found” still comes up again and again for the same exchange with another agent. The cases send one letter through the real routing with an entry whose conversation file is missing: a dead window brings one new session and no attempt to put the letter in; a running one, an unreadable one and an unknown answer bring the letter into the session as before. Without the change the case with the dead window fails. The reader also tried it with a real tmux of its own and invented entries.
