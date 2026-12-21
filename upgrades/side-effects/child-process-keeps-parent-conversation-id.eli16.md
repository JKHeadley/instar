# A Helper Process No Longer Changes Its Parent's Conversation Record

**Change class:** correction — corrects: observed: a helper process started inside a session reported its own conversation id under the parent session, so the record named the wrong conversation for a while, three times within 12 seconds on 20 December — surface: a hook event from a helper process that runs inside a Claude session no longer changes which conversation the parent session is recorded as holding; a restart, a resume, a cleared or a compacted conversation still changes it

## What this is

Instar remembers which conversation each session holds, so that it can open the same one again after a restart or a move to another account. It learns this from small messages, called hook events, that Claude Code sends while it works. The newest message wins.

A session can start a helper, for example a second Claude or Codex run for a small task. The helper carries the same Instar session name, so its messages looked as if they came from the session itself. For a short time Instar then remembered the helper's conversation. If the session was restarted or moved in that moment, it could come back with the wrong conversation.

## What changes

- Before Instar accepts a new conversation id, it looks at which process sent it. If that process runs under the session's own Claude process as a separate Claude or Codex run, the id is not accepted.
- The two places that look up the conversation before any message has arrived follow the same rule.
- If the list of processes is a moment old and does not show the sender, Instar reads it again once before it decides.
- The log says once per session and id that an id was refused.
- A restart, a resume, a cleared conversation and a compacted one still change the record.

## Known limits

It has not been run on a live agent. When Instar cannot see the process, for example because it has already ended, the id is accepted as before. A record that is already wrong is not repaired by this change; the session's next own message corrects it.

## How to undo it

Revert the change. There is no setting or saved state to repair.

## Seen before

- **Searched:** merged and open pull requests for `claudeSessionId`, and main's source for every reader and writer of it.
- **Found:** 2026-06-06, #935 (the newest reported id wins, because an id that was kept forever broke recovery after a restart), 2026-10-22, #2288 (one incarnation per injection check), 2026-11-13, #3127 (the id is also read from Claude Code's own process record). Open pull request #4118 only reads the id.
- **Differs:** #935 assumed that every hook event carries the main conversation's id. A separate command-line helper inherits the Instar session id from its environment and breaks that assumption. The newest id still wins, except when the process tree shows that a helper sent it.
