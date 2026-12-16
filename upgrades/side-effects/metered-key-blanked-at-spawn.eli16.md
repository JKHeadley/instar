# The agent never picks up a pay-per-use key by accident (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 one machine's tmux server global environment held a whole development .env including ANTHROPIC_API_KEY, and the agent server plus a Claude sign-in session it started both inherited the paid key (fixed by hand for that session only, lost if the lifeline recreates the server) — surface: tmux new-session launches of the agent server and of Claude sign-in, doctor and adapter sessions

Agents run on subscriptions, never on the pay-per-use API. But the background terminal system they start in passes along every setting from whoever first opened it, and on one machine that included a pay-per-use key. The agent's server and a sign-in window both picked it up. Now every place that starts the server or a Claude window clears that key first. An agent that has a key deliberately written into its own settings still gets it; nothing else does.

## Seen before

- **Searched:** earlier work clearing keys when sessions start.
- **Found:** none found for these seven (searched 15 Dec 2026); most session starts already cleared it.
- **Differs:** this closes those seven, including the server itself.
