# A message from the app should reach the agent once, even when another machine takes over

## What goes wrong today

When you send a message from the Instar app and the phone cannot reach the agent, the phone keeps the message and sends it again later with the same label, so the agent can tell it is the same message. On one machine that works: the machine remembers the label and does not pass the message on twice.

But the agent runs on several machines, and the one serving you can change, for example when a machine restarts. If your first send reached machine A, A passed it to the agent, and then your phone lost the answer, the phone's second try can land on machine B. B does not know A already handled it, so the agent gets your words twice. You see the message once in the app, but the agent may act on one instruction twice. Tests on 29 November showed this every time, even when B had already been told that A delivered it.

## What changes

The stored records cannot prove the agent actually acted on a message: they show the message reached a session, and that machine may have gone down mid-answer, or the message may have slipped past a busy session. So no machine starts throwing messages away on the strength of those records. What changes, first on the development agent and then, once a live test on two machines passes there (planned within days), for everyone:


When a machine passes on a message that its records show was already passed on once, it adds one line that only the agent sees: this may be a repeat, check what was already done before acting again. You still see your message once.

Four further steps were reviewed but are not in this change, because they alter what gets delivered and the last review round still found open questions in them. They move to the follow-up due Friday 4 December: each machine keeping its own note of why it stopped or refused a message (only those steps would use it), passing on a message another machine could not deliver (today's queue skips it, so it can be lost), answering a resent, already-handled history command with its original answer, and passing on (with the warning line) a message another machine noted as delivered.

Losing a message is worse than receiving it twice, so when in doubt, the message goes through.

## What it does not fix yet

If the first machine's records have not reached the second at all, there is no warning line, and the agent may get it twice. A full fix needs the agent's replies to record which message they answer; that is planned separately. A typed stop command still runs on B, because B may be where your session now lives, but only while the request is recent, so an old stop can never stop newer work.

## What needs deciding

Nothing from you. The Chief of Staff, the Echo conversation that coordinates the projects, set the rules for each case on 29 November, and the review tightened them toward delivering when unsure.
