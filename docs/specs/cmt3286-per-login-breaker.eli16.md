# Pause only the busy login: the plain version

**What this is.** Your agent runs background checks that each ask an AI model a question. Those calls go out on your Codex subscriptions, spread across several logins. A safety switch, called a circuit breaker, pauses calls for a while when the model provider says "slow down", so the agent does not keep hammering a provider that is refusing.

**What went wrong.** The switch was shared by every Codex login. When one busy login was told to slow down, the switch paused background calls on all of them, even the logins that had plenty of room left. Checks stalled for no good reason.

**What already exists.** When a login reports that its usage limit is used up, that exact login is already set aside for a while. That landed on 9 December. The switch itself, and the way the agent picks a login for each call, also already exist.

**What is new.** Each login now has its own switch. A "slow down" from one login pauses only that login, and the agent picks another login for the next call. If the agent cannot tell which login was refused, the shared switch works exactly as before.

**The safeguards.** Nothing about your accounts, settings or which session uses which account changes. Timeouts and ordinary errors pause nothing. A paused login is tried again after its wait, as before. In a rare case a refusal names a different login than the one asked, and the asked login is now released too, so it is never stuck paused until a restart.

**What to decide.** Nothing for a person. It is one ordinary correction, read once by Token Pacing as a non-author, and it can be undone with one revert.
