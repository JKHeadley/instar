# Stop paying twice for the same background check: the plain version

**What this is.** Behind the scenes your agent asks an AI model to double-check some of its own behaviour. One check looks at why a session stopped working. Another checks the tone of a message to you before a failed delivery is retried. Each check costs a model call on one of your subscriptions.

**What went wrong.** In one busy half hour, most of the background calls on one Codex login came from checks that block nothing yet: the stop check is still only watching. Many of those calls judged exactly the same input they had judged a moment before. A retry of a failed message also had its tone checked twice each time it was tried, once by the retry service and once by the reply route.

**What already exists.** The cheaper half of this work already landed: skipping a link check when a message has no links, and combining three watch-only reviewers into one call.

**What is new.** While the stop check is only watching, it remembers its last answer for a few minutes. If the same session stops again with exactly the same input, it reuses that answer instead of asking the model again. When the check is switched on for real, it asks fresh every time, exactly as now. The retry service also remembers when a message's exact text already passed its own tone check, and skips that one repeat check on the next try. The reply route still reviews the message.

**The safeguards.** Any change in the message, another session or another delivery means a fresh check. A failed or uncertain check is never reused. A rejected message stays rejected. The memories are small, short-lived and emptied by a restart.

**What to decide.** Nothing for a person. It is one ordinary correction, checked once by a non-author, and it can be undone with one revert.
