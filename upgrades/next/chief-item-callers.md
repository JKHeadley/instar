# Ordinary sessions can use the measured-item and project-question calls

<!-- bump: patch -->

## What Changed

The Chief of Staff calls that move a measurable done item to agents (`classify`, `review`, `designate`, `move-notice`, `agent-report`) and the project-question call accepted only a scoped session token. The server gives that token only to sessions that serve people with limited access. Every ordinary session holds the full agent key, so each of these calls was refused.

An ordinary session now sends the id and the name the server gave it at launch, `X-Instar-Session-Id` and `X-Session-Name`. The server accepts them only with the full agent key, when both match one session running on that machine under that id, and reads the session's conversation from its live topic registry. A request never names its conversation. The rules on who may do what are unchanged: only the Chief of Staff's session designates, only the project's session reports or asks, and a reviewer must work in another conversation.

The key alone, a mismatched id and name, an ended session, a dashboard session, or a session whose topic was released or handed on is still refused.

## What to Tell Your User

None. Nothing changes on their screens until the Chief of Staff moves an item, and that sends them a notice with a one-tap way back.

## Summary of New Capabilities

None. The calls shipped earlier; they now work from ordinary sessions.

## Evidence

Seen on a live server on 21 December: a reviewer's first call was refused with 403. New integration tests start real sessions in tmux through the real session manager. Each session calls the real routes with only the key, id and name in its own environment.
