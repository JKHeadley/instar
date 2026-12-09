# One Decision Card: approvals that nobody collected are gone (plain overview)

Some parts of the server asked for your approval but never actually waited for it, or kept a PIN step that only undid a choice you had made. Those asks are gone.

- **Outside actions that need your approval are refused, not quietly run.** Before, the safety check told the agent "approval required" while letting the action go ahead anyway. Now, if an action needs your yes and there is no card to ask you, it does not run, and the agent tells you why. Actions you set to ask still come to you as a card.
- **Only people you allowed can restart the server from the attention topic.** If you never set an allowlist, nothing changes.
- **When you move the lead machine by hand, that choice stays until it expires on its own.** There is no early undo any more.
- **A route for giving a real user a test-reserved name is removed.** Such a user simply picks another name.

Nothing starts a repair session or restarts the server by itself. Nothing to set up. It arrives with the next update.
