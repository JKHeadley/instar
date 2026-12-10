# A session that gives a wrong reply name is told so when it sends

**What changed.** When one of the agent's sessions sends a message to another, replies go back to the session name the sender wrote. If that name belongs to no running session on this machine (for example the agent's own name, `echo`, or an old name), every reply failed with "no session holds this role" and the answer never reached the asker. The send still goes as before, but its answer now carries a `senderNotice` sentence saying replies cannot reach the sender and how to name itself (the `INSTAR_SESSION_NAME` value in its shell).

**Why.** On 10 Dec 2026 the test-line session twice could not reply to the Scaling session, which was sending as `echo` (Ladder Compass car 8).

**What stays the same.** Nothing is refused or delayed. A sender that names its own running session sees no change.

## What to Tell Your User

Nothing. This only helps the agent's own sessions reach each other.
