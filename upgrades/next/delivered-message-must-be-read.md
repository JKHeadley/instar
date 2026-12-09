# A message between sessions now counts as read only when the recipient took it in

**What changed.** Five minutes after a message is typed into a Claude Code session, the server checks that session's own transcript for the message id. Found: the message is marked `read`. Not found: it is typed in once more. Still not found five minutes after that: it is marked `failed` with the reason "not read: the recipient session did not take it in, even after one resend", and the sending session gets a delivery notice.

**Why.** On 8 Dec 2026 two time-critical go-aheads between sessions were marked "delivered" and never reached the receiving session: the text was typed into its terminal while one long command was running, and the session never recorded it. One cost 18 minutes, the other 29, and both senders believed the message had arrived.

**What stays the same.** When the transcript cannot be read (a Codex or other non-Claude session, no transcript file, nothing written since delivery, or a very large unread tail), nothing changes: the message stays `delivered`. Delivery notices are never checked, so a bounce cannot bounce. A message still waiting in a session's own delivery queue is not resent.

## What to Tell Your User

Nothing. This only changes how the agent's own sessions learn whether a message to another session got through.
