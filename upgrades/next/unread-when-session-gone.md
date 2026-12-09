# A message typed into a session that has since ended now bounces to the sender

**What changed.** A delivered message is checked for being read 5 minutes after delivery. Until now that check only worked while the session the message was typed into was still running. If that session restarted or was moved to another account (it then gets a new session id), the check could not tell, so the message stayed "delivered" and nobody was told. Now the check looks in the ended session's own transcript first. If the message is there, it counts as read. If not, the message counts as not read: it is resent once, the resend finds the session gone, and the message fails as "session ended" with a notice to the sender.

**Why.** On 8 and 9 Dec 2026 sessions were moved between accounts many times a day, and messages typed into a session just before its move were lost without a trace.

**What stays the same.** A running session is checked exactly as before. A message with no pinned session, or to a session of another framework that is still running, still answers "cannot tell" and is left alone.

## What to Tell Your User

Nothing. This only changes how the agent's own sessions hear about a message that did not arrive.
