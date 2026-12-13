# Stuck messages to another agent stop reaching the owner (plain-language overview)

Agents send messages to other agents. Sometimes the other agent is offline, so the message waits in a queue. Instar has a watcher, the "peer-dark notice", that notices when another agent has gone quiet and messages to it are piling up.

When that watcher is switched fully on, it used to put a card in the owner's Attention list: "Messages to <agent> are stuck", and sometimes "Agent relay unreachable from this machine". That breaks a rule the owner set on 24 November: anything an agent can deal with itself must never become a card for the owner. A queued message to another agent is exactly that kind of thing. The sending agent can wait, retry, or pick another route, and the owner cannot do anything useful about it. Worse, 21 of the 30 past alerts of this kind were false.

What this change does: while the watcher is fully on, the server no longer gives it the ability to raise owner cards at all. The watcher still does everything else. It writes a line to its log every time it would have raised a card, and the sending agent still gets the sentence "still queued" when it sends. So the information is not lost; it just goes to the agent, not to the owner.

What stays the same: in the watcher's practice mode (dry-run) and when it is off, nothing changes. The older per-message card still goes out in practice mode, so there is never a period where nobody hears anything.

This was built once before, on 8 December, as part of a larger batch of fixes. That batch was reviewed but never reached the main code. This rebuilds just this one item on today's code. Undoing it is a single revert, or switching the watcher back to practice mode.
