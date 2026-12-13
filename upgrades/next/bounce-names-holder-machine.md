# A message to a session on another machine now says which machine holds it

**What changed.** When one of the agent's sessions sends a message to another session by name, without naming a machine (or naming this one), and no session on this machine holds that name, the sender's failure notice now says which machine does hold it, if exactly one other machine runs a session of that name. The notice reads "held on machine <id>, not this one: resend with to.machine set to it". The message itself is not forwarded; the sender resends it in one step.

**Why.** On 9 Dec 2026 two orders sat undelivered because the sender did not know which machine held the session, and each was relayed by hand.

**What stays the same.** When no other machine, or more than one, runs that name, or a machine does not answer in time, the notice reads exactly as before. Messages that name another machine, and every other failure reason, are unchanged.

## What to Tell Your User

Nothing. This only changes the notices the agent's own sessions receive.
