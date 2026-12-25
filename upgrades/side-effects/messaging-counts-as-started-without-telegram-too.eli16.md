# Messaging counts as started without Telegram too

When your agent's server starts, it notes which parts are ready: the timetable, the memory, the messages and so on. Anybody who asks how it is doing gets this list.

For messages the note was made only when Telegram had started. That was once the only channel. Later WhatsApp, Slack and iMessage were added, but nobody taught them to make the note.

So an agent that uses only Slack answers messages all day, and its list says: messages, not started.

This is like a shop that is open and full of customers, with a sign on the door that says closed, because only the front door has a switch for the sign and everybody comes in from the side.

The sign did no damage by itself. But a regular check reads it and reports a fault, again and again. Somebody then looks for a fault that is not there.

One line changes that. When the other channels have been started, the server looks: is there no Telegram, but one of the others? Then it notes that messages are ready.

If a channel could not start, it does not count. If none could, the list still says not started, and that is then true.

To undo the change, revert it.
