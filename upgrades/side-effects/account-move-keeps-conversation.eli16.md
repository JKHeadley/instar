# An Account Move Checks That the Conversation Can Come Along First

**Change class:** correction — corrects: observed: a hand-started account move stopped a topic session whose conversation the target login refused, so it came back empty and was reported as resumed; idle sessions were also refused as busy because Claude Code's own file watcher was counted as work — surface: a hand-started or proactive account move of a Claude session checks the conversation before the stop and refuses if it cannot be carried, a rescue from a full account reports a conversation it could not carry, and an idle session with only Claude Code's file watcher running can be moved

## What this is

Instar runs each conversation under one of several subscription accounts and can move a running conversation to another one. To do that it stops the session, copies the conversation to the new account and starts it again there. The copy was only attempted after the stop. On 20 December a session was running in a form that the copy step does not accept. It was stopped, the copy was refused, and it came back with an empty memory. The move still said it had resumed.

A second fault made ordinary moves harder. Claude Code keeps a small file watcher running for each folder a session works in. Instar took it for a running command, so an idle session looked busy and the move was refused.

## What changes

- For a move someone starts by hand, or one made only to spread the load, Instar copies the conversation first. If the copy is refused, nothing is stopped and the answer says why.
- When an account has run out of room, the automatic rescue still moves the session, because staying would leave it stuck. If the conversation could not be carried, the result now says so. If the session starts on a different account than the one asked for, the result makes no new claim.
- The check for a busy session ignores Claude Code's own file watcher. Any other running command still counts as work, including one started under the watcher.

## Known limits

It has been tested with real conversation files and with process lists taken from a live machine, but not on a running agent. It covers Claude sessions only. Restarts after a broken login or a failed resume are not refused, and do not report a lost conversation in their result. Other parts of Instar that ask whether a session is busy still count the file watcher.

## How to undo it

Revert the change. There is no setting or saved state to repair.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `placeResumeTranscript`, `swapped-and-resumed`, `session-busy`, resident helpers of the swap gate and `fsmonitor`.
- **Found:** 2026-12-11, #4570 (a swap is reported only after the restarted session answers), 2026-12-11, #4606 (Codex's resident helper no longer reads as work for the swap gate), 2026-12-12, #4657 (a session's own background tasks no longer block a move), and two open pull requests that conflict with main, #4118 and #4394, which also check the conversation before a move. An unbound session already has the check on main.
- **Differs:** topic-bound sessions get the check that unbound ones have, for hand-started moves as well as proactive ones, and the swap gate learns one more resident helper. This change does not close #4118 or #4394: restating the original brief after a lost conversation, and Codex moves, stay there.
