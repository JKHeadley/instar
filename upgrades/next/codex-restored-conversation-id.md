# A restored Codex conversation accepts messages again

## What Changed

With tracked message delivery on, Instar types a message into a Codex conversation only when it knows the conversation's id, so it can check in the transcript that the message arrived. Codex reports that id only when a turn starts. A restored conversation had no id in its new record, so its own first message was refused, no turn ever started, and every later message was refused too. Instar already knows the id when it restores the conversation. It now records it just before it types the first message, once Codex shows that it is ready, and only if that conversation's transcript is found where the session runs.

## What to Tell Your User

If you use Codex conversations, one that was restarted or restored now takes your messages again instead of staying silent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Unit tests run a restored Codex session with delivery tracking on. While Codex is still loading, another message is refused. Once it is ready, the id is recorded and the first message is typed once. When the transcript is missing, nothing is recorded and the message is still refused. The change has not been run on a live agent.
