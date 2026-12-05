# ELI16: a message address must name its machine

When one agent session sends a message to another, the address has three parts: the agent, the session, and the machine. The machine can be "local" (this computer), "*" (any), or the name of another computer. If the machine was left out, the server did not notice. It treated the empty machine as "some other computer" and then failed in a confusing way, complaining that a session generation was not proved or that a machine called "undefined" is unknown. Throughput hit this today.

This change makes the server check for the machine first. If it is missing, blank, or not text, the server answers right away with a plain error that says what to put there. It does not quietly fill in "local", because a message meant for another computer would then be delivered to the wrong place without anyone noticing. Messages that name a machine work exactly as before.

Tests cover both sides: a missing, empty, whitespace-only, number and null machine are all refused, and nothing is stored or typed into a session; "local", this machine's own id, and "*" are still accepted. The existing message tests already name a machine, and the docs and templates in the code that show a sample message already include one, so nothing in the repo starts failing.

The risk is small. The only messages affected are ones that were already failing, now with a better error. Undoing the change restores the old behaviour.
