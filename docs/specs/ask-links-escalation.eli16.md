# A stronger response when an ask repeats without its links

The trial starts from a confirmed finding about a message the agent already sent. The same message counts once for a given rule, even when multiple reviews report it. The first finding calls for a learning note, the second calls for a targeted reminder, and the third adds a draft check. Each rule has its own history.

At the draft-check step, the review tool can check a draft marked as containing an ask for the request section and its links. If the agent chooses to keep a draft that needs links, it records a short reason. That reason applies to the exact text and topic, so changing the draft requires a fresh check. The draft tool gives advice and does not decide whether a message can be sent.

This trial is off by default. The initial route accepts the ask-links rule and delivered agent replies only. It is ready for a reviewer to call on a test agent. Existing message sending and the current outbound review keep their behavior. The tests replay repeated findings, a different rule and a recorded override.

A later repair made the trial's small database close cleanly. If the agent shuts down while a request is using it, the shutdown closes it. If its tables cannot be set up, it closes at once instead of staying open. The trial also has its own documentation page now, which lists its three routes and its on-off setting.

A second repair registered the trial's on-off setting properly. Instar keeps a list of every feature that ships switched off, and a plan for each one describing how it gets proven and turned on. This trial was off, but it was missing from that list because it was off only inside the code that reads the setting. Now the shipped defaults say it is off, so it appears on the list, and it has its own plan entry, kept apart from the older check about waiting asks. Nothing changes for any agent today: the trial stays off until an owner turns it on for one development agent.
