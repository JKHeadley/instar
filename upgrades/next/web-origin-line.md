## What Changed

The web chat can now show the origin line under agent messages that have one:
worded like Telegram's, such as which machine answered and which
engine and model, or that the message was automated. Nothing is shown when
origin display is switched off, or when a conversation is first opened
on a server too old to send the line. After a display setting changes,
an open conversation may show older lines until it is reopened and paged
back. A
reply that arrives while an app conversation is open shows its line once a
history read returns it with a line.

## What to Tell Your User

In the web chat, my messages can now carry a small line like the one Telegram
shows under them: the machine that answered and the engine and model, or that it
was automated. If a message has no recorded origin, or origin display is switched off,
nothing is shown. The line follows the current setting of the machine that
answers the read (for Slack, the machine holding the conversation), and a
conversation already open when the setting changes may keep older lines
until it is reopened.

## Summary of New Capabilities

Web chat bubbles for agent messages render the server-built origin `line`
as is, for app, Telegram and Slack conversations. Telegram history reads
from the web chat ask for `includeOrigin=1`.
