# ELI16: new agents get the "before each prompt" hooks from day one

When you send a message to an agent, a few small helper programs (hooks) can run just before the agent reads it. One adds the current time and the Telegram topic's recent history; another keeps the agent's model setting in sync. They are the "before each prompt" hooks.

When someone set up a brand-new agent, setup copied those helper programs onto the machine but never wrote the settings line that tells the agent to run them. Only the update step wrote that line, so a new agent stayed without them until its first update. One visible effect: a user message that arrived while the agent was busy summarizing could not cut in, because the hook that handles it never ran.

This change writes those settings lines during setup, using the very same list the update step uses. Both now read it from one shared place, so a future hook added there reaches new and updated agents alike.

To keep it from quietly drifting again, a new test sets up a fresh agent, then runs the update step over its settings and checks that the update step has nothing left to add for any kind of hook. It also checks the new list is added in order, never duplicated, and leaves a user's own hooks alone.

The risk is small. Existing agents already have these entries, so the update step does nothing for them. The two hooks were already running on every updated agent. Undoing the change restores the old behaviour.
